//! Back-to-back dictation continuation for apps whose Accessibility tree does
//! not expose surrounding cursor text (terminals, web canvases, Electron apps,
//! VMs, and remote desktops).
//!
//! When Accessibility *does* expose text around the caret,
//! `text::cursor_fit::fit_to_cursor` uses the live document directly. When it
//! cannot, this tracker preserves the previous dictation's text and bundle ID
//! and checks macOS's HID hardware-input idle clock (`CGEventSourceSecondsSinceLastEventType`)
//! when the next dictation starts: if the user neither typed nor clicked nor
//! switched apps in between, the new dictation is fitted onto the previous one
//! using the exact same `fit_to_cursor` rules (spacing + sentence-aware casing).

use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

/// Maximum pause between back-to-back dictations that still join seamlessly.
const CONTINUATION_MAX_AGE: Duration = Duration::from_secs(60);

/// Small margin subtracted from the HID idle check so pressing a non-modifier
/// dictation chord itself does not look like intervening user typing.
const HOTKEY_PRESS_GRACE: Duration = Duration::from_millis(200);

#[derive(Debug, Clone)]
struct LastPaste {
    bundle_id: String,
    text: String,
    inserted_at: Instant,
    interrupted_before_start: bool,
}

#[derive(Default)]
struct ContinuationStore {
    last: Option<LastPaste>,
}

impl ContinuationStore {
    fn snapshot_start_activity(&mut self, now: Instant, seconds_since_hid_input: Option<f64>) {
        let Some(last) = self.last.as_mut() else {
            return;
        };
        let elapsed = now.saturating_duration_since(last.inserted_at);
        if elapsed > CONTINUATION_MAX_AGE {
            self.last = None;
            return;
        }
        if let Some(idle_secs) = seconds_since_hid_input {
            if idle_secs.is_finite() && idle_secs >= 0.0 {
                let idle = Duration::from_secs_f64(idle_secs);
                // If hardware keyboard/mouse input occurred strictly after the
                // last paste (allowing a short grace window for the hotkey that
                // just started this session), break the continuation.
                let window = elapsed.saturating_sub(HOTKEY_PRESS_GRACE);
                if idle < window {
                    last.interrupted_before_start = true;
                }
            }
        }
    }

    fn fit_continuation(
        &self,
        next_text: &str,
        target_bundle_id: Option<&str>,
        now: Instant,
    ) -> String {
        let Some(last) = self.last.as_ref() else {
            return next_text.to_string();
        };
        if last.interrupted_before_start {
            return next_text.to_string();
        }
        if now.saturating_duration_since(last.inserted_at) > CONTINUATION_MAX_AGE {
            return next_text.to_string();
        }
        let Some(bundle_id) = target_bundle_id.filter(|id| !id.trim().is_empty()) else {
            return next_text.to_string();
        };
        if !last.bundle_id.eq_ignore_ascii_case(bundle_id) {
            return next_text.to_string();
        }
        crate::text::cursor_fit::fit_to_cursor(next_text, &last.text, "")
    }

    fn record_paste(&mut self, target_bundle_id: Option<&str>, inserted_text: &str, now: Instant) {
        let Some(bundle_id) = target_bundle_id.map(str::trim).filter(|id| !id.is_empty()) else {
            self.last = None;
            return;
        };
        if inserted_text.trim().is_empty() {
            self.last = None;
            return;
        }
        self.last = Some(LastPaste {
            bundle_id: bundle_id.to_string(),
            text: inserted_text.to_string(),
            inserted_at: now,
            interrupted_before_start: false,
        });
    }

    fn clear(&mut self) {
        self.last = None;
    }
}

fn store() -> &'static Mutex<ContinuationStore> {
    static STORE: OnceLock<Mutex<ContinuationStore>> = OnceLock::new();
    STORE.get_or_init(|| Mutex::new(ContinuationStore::default()))
}

#[cfg(target_os = "macos")]
#[link(name = "CoreGraphics", kind = "framework")]
unsafe extern "C" {
    fn CGEventSourceSecondsSinceLastEventType(source_state_id: i32, event_type: u32) -> f64;
}

/// Minimum seconds since the user's most recent physical HID keyboard press or
/// mouse click. Uses `kCGEventSourceStateHIDSystemState` (1) so synthetic
/// `CGEvent`s posted by Plainsong's own Cmd+V are ignored.
#[cfg(target_os = "macos")]
fn seconds_since_last_user_hid_input() -> Option<f64> {
    const K_CG_EVENT_SOURCE_STATE_HID_SYSTEM_STATE: i32 = 1;
    // KeyDown (10), LeftMouseDown (1), RightMouseDown (3), OtherMouseDown (25).
    const USER_INPUT_EVENTS: [u32; 4] = [10, 1, 3, 25];
    let mut min_idle: Option<f64> = None;
    for event_type in USER_INPUT_EVENTS {
        let secs = unsafe {
            CGEventSourceSecondsSinceLastEventType(
                K_CG_EVENT_SOURCE_STATE_HID_SYSTEM_STATE,
                event_type,
            )
        };
        if secs.is_finite() && secs >= 0.0 {
            min_idle = Some(match min_idle {
                Some(current) => current.min(secs),
                None => secs,
            });
        }
    }
    min_idle
}

#[cfg(not(target_os = "macos"))]
fn seconds_since_last_user_hid_input() -> Option<f64> {
    None
}

/// Snapshot hardware user-input activity when a new dictation session begins.
pub(crate) fn snapshot_start_activity() {
    let idle = seconds_since_last_user_hid_input();
    store()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .snapshot_start_activity(Instant::now(), idle);
}

/// Fit `next_text` onto the previous uninterrupted dictation in the same app
/// when Accessibility could not read text around the caret.
pub(crate) fn fit_continuation(next_text: &str, target_bundle_id: Option<&str>) -> String {
    store()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .fit_continuation(next_text, target_bundle_id, Instant::now())
}

/// Record a successful dictation paste as eligible for continuation.
pub(crate) fn record_paste(target_bundle_id: Option<&str>, inserted_text: &str) {
    store()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .record_paste(target_bundle_id, inserted_text, Instant::now());
}

/// Clear any active continuation state (e.g., on failed or discarded dictation).
pub(crate) fn clear() {
    store()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .clear();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uninterrupted_back_to_back_dictation_joins_with_sentence_aware_spacing_and_casing() {
        let mut store = ContinuationStore::default();
        let t0 = Instant::now();
        store.record_paste(
            Some("com.mitchellh.ghostty"),
            "Because if we skip this,",
            t0,
        );

        let t1 = t0 + Duration::from_secs(3);
        // No user HID input since t0 (idle for 10s > 3s elapsed).
        store.snapshot_start_activity(t1, Some(10.0));
        assert_eq!(
            store.fit_continuation("And ship it anyway.", Some("com.mitchellh.ghostty"), t1),
            " and ship it anyway."
        );

        // After a full stop, the next dictation stays capitalized with a leading space.
        store.record_paste(Some("com.mitchellh.ghostty"), "Ship it today.", t1);
        let t2 = t1 + Duration::from_secs(2);
        store.snapshot_start_activity(t2, Some(12.0));
        assert_eq!(
            store.fit_continuation("Then write the notes.", Some("com.mitchellh.ghostty"), t2),
            " Then write the notes."
        );
    }

    #[test]
    fn physical_user_input_between_pastes_breaks_continuation() {
        let mut store = ContinuationStore::default();
        let t0 = Instant::now();
        store.record_paste(Some("com.apple.Terminal"), "First sentence.", t0);

        let t1 = t0 + Duration::from_secs(5);
        // User typed or clicked 1 second ago (within the 5s elapsed window).
        store.snapshot_start_activity(t1, Some(1.0));
        assert_eq!(
            store.fit_continuation("Second sentence.", Some("com.apple.Terminal"), t1),
            "Second sentence."
        );
    }

    #[test]
    fn switching_apps_or_exceeding_window_breaks_continuation() {
        let mut store = ContinuationStore::default();
        let t0 = Instant::now();
        store.record_paste(Some("com.apple.Terminal"), "First sentence.", t0);

        let t1 = t0 + Duration::from_secs(2);
        store.snapshot_start_activity(t1, Some(10.0));
        assert_eq!(
            store.fit_continuation("Second sentence.", Some("com.apple.Safari"), t1),
            "Second sentence."
        );

        let t_late = t0 + CONTINUATION_MAX_AGE + Duration::from_secs(1);
        assert_eq!(
            store.fit_continuation("Second sentence.", Some("com.apple.Terminal"), t_late),
            "Second sentence."
        );
    }
}
