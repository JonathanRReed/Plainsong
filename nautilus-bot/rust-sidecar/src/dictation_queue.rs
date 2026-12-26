//! One foreground capture, at most two older stops. A slot owns its capture,
//! preview and session locks. Services and the visible overlay stay shared.
//! Only starts select a slot. An accepted stop keeps its original Arc even
//! after the next press moves control to a different slot.
use super::*;
use std::sync::{atomic::AtomicUsize, OnceLock};

use tokio::sync::{watch, Notify};

const LIMIT: usize = 3;
const BUSY: &str = "Dictation is running. Finish it, then try again.";

#[derive(Default)]
pub(super) struct DictationQueue {
    foreground: Arc<AtomicUsize>,
    index: usize,
    pub(super) starting: Mutex<()>,
    extra: [OnceLock<Arc<AppState>>; LIMIT - 1],
}

// A new slot shares the index, never the array that owns it.
impl Clone for DictationQueue {
    fn clone(&self) -> Self {
        Self {
            foreground: self.foreground.clone(),
            ..Self::default()
        }
    }
}

impl DictationQueue {
    pub(super) fn is_foreground(&self) -> bool {
        self.foreground.load(Ordering::Acquire) == self.index
    }
}

#[derive(Debug, Default, Clone)]
pub(super) struct SessionOrder {
    // Only an overlapping start allocates this marker. Dropping the tracker's
    // reference releases every successor, including when a middle one cancels.
    releasing: Option<Arc<Notify>>,
    finishing: Option<watch::Sender<()>>,
    earlier: Vec<watch::Receiver<()>>,
}

impl SessionOrder {
    pub(super) fn release_claimed(&mut self) {
        if let Some(waiter) = self.releasing.take() {
            waiter.notify_one();
        }
    }

    pub(super) fn finish(&mut self) {
        self.release_claimed();
        self.finishing = None;
    }

    pub(super) fn overlaps(&self) -> bool {
        self.earlier.iter().any(|w| w.has_changed().is_ok())
    }

    pub(super) fn predecessors(&self) -> Vec<watch::Receiver<()>> {
        self.earlier.clone()
    }
}

impl AppState {
    pub(super) fn foreground(self: &Arc<Self>) -> &Arc<Self> {
        let index = self.dictations.foreground.load(Ordering::Acquire);
        if index == 0 {
            self
        } else {
            self.dictations.extra[index - 1]
                .get()
                .expect("published capture slot")
        }
    }

    fn capture_slot(self: &Arc<Self>, index: usize) -> &Arc<Self> {
        if index == 0 {
            return self;
        }
        self.dictations.extra[index - 1].get_or_init(|| {
            let mut slot = self.as_ref().clone();
            slot.dictations.index = index;
            slot.audio_capture = Arc::new(Mutex::new(audio::AudioCapture::new()));
            slot.dictation_session_tracker = Default::default();
            slot.dictation_runtime_state = Arc::new(Mutex::new(DictationSessionState::Idle));
            slot.dictation_start_options = Default::default();
            slot.dictation_live_preview = Default::default();
            Arc::new(slot)
        })
    }

    // Called under the start gate. A release and a press can reach different
    // executor threads out of order. Wait only for that release to claim its
    // tracker, never for audio shutdown, recognition or delivery.
    pub(super) async fn for_start(
        self: &Arc<Self>,
        releasing: Option<u64>,
    ) -> Result<&Arc<Self>, String> {
        let current = self.foreground();
        let mut tracker = current.dictation_session_tracker.lock().await;
        if releasing.is_some()
            && tracker.active_session_id == releasing
            && tracker.stopping_session_id.is_none()
        {
            let claimed = Arc::new(Notify::new());
            tracker.order.releasing = Some(claimed.clone());
            drop(tracker);
            tokio::time::timeout(Duration::from_millis(100), claimed.notified())
                .await
                .map_err(|_| BUSY.to_string())?;
            tracker = current.dictation_session_tracker.lock().await;
        }
        if tracker.active_session_id.is_none() {
            tracker.order.earlier.retain(|w| w.has_changed().is_ok());
            return Ok(current);
        }
        if tracker.stopping_session_id.is_none()
            || tracker.cancellation_requested_session_id.is_some()
            || self
                .operation_coordinator
                .is_active(operation_coordinator::OperationKind::Capture)
        {
            return Err(BUSY.into());
        }
        let mut earlier = tracker.order.earlier.clone();
        earlier.retain(|w| w.has_changed().is_ok());
        if earlier.len() >= LIMIT - 1 {
            return Err(BUSY.into());
        }
        earlier.push(
            tracker
                .order
                .finishing
                .get_or_insert_with(|| watch::channel(()).0)
                .subscribe(),
        );
        if let Some(running) = tracker.capture_running.take() {
            running.store(false, Ordering::Release);
        }
        let last = tracker.next_session_id;
        drop(tracker);
        for offset in 1..LIMIT {
            let index = (current.dictations.index + offset) % LIMIT;
            let slot = self.capture_slot(index);
            let mut next = slot.dictation_session_tracker.lock().await;
            if next.active_session_id.is_none() {
                next.next_session_id = last;
                next.order.earlier = earlier;
                self.dictations.foreground.store(index, Ordering::Release);
                return Ok(slot);
            }
        }
        Err(BUSY.into())
    }
}
