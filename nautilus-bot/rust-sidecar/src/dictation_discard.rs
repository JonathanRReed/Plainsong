//! Discard with undo.
//!
//! The pill's discard control, Escape and the tray cancel withhold a
//! dictation instead of throwing it away at once. Quit and internal cleanup
//! keep `force_stop_dictation`, the immediate cancel.
//!
//! Discard claims cancellation through the same tracker boundary as
//! force-stop, so once it returns the session cannot deliver, record history,
//! keep audio or offer its words for re-paste, and its crash checkpoint is
//! gone. The captured audio is held in memory only, never in the checkpoint
//! folder, for as long as the pill shows "Discarded": a crash or a quit loses
//! it, as a discard should.
//!
//! Undo runs the ordinary stop path again on the held audio, as a new
//! session: the same checkpoint, transcription, history, retention and focus
//! check a dictation always gets. The one difference is that a refused insert
//! does not fall back to the clipboard. The pill closing (5 seconds, longer
//! while the pointer rests on it, never past 30 seconds from the discard), a
//! new dictation, or the process ending drops the hold for good.

use super::*;

pub(crate) const DISCARDED_OUTCOME: &str = "discarded";
pub(crate) const DISCARD_STOP_REASON: &str = "discard";
/// The stop reason of the stop path an undo runs.
pub(crate) const UNDO_STOP_REASON: &str = "undo";
pub(crate) const DICTATION_DISCARD_UNDO_MS: u64 = 5_000;
/// The longest a discarded dictation stays restorable, however long the pill
/// is held.
const DICTATION_DISCARD_MAX_HOLD_MS: u64 = 30_000;
/// A shorter limit for the stop harness, whose tests run one per process.
#[cfg(test)]
pub(crate) static TEST_DISCARD_MAX_HOLD_MS: std::sync::atomic::AtomicU64 =
    std::sync::atomic::AtomicU64::new(DICTATION_DISCARD_MAX_HOLD_MS);
const UNDO_UNAVAILABLE: &str = "This dictation can no longer be restored.";

/// How a capture ended, so an undo warns as the stop path would have.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct CaptureEnd {
    pub(crate) hit_max_duration: bool,
    pub(crate) max_duration_seconds: u64,
    pub(crate) interrupted: bool,
}

/// One session's captured audio, held in memory.
#[derive(Clone)]
pub(crate) struct SessionAudio {
    session_id: u64,
    bytes: Arc<Vec<u8>>,
    end: CaptureEnd,
}

impl SessionAudio {
    pub(crate) fn new(session_id: u64, bytes: Vec<u8>, end: CaptureEnd) -> Self {
        Self {
            session_id,
            bytes: Arc::new(bytes),
            end,
        }
    }
}

impl std::fmt::Debug for SessionAudio {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("SessionAudio")
            .field("session_id", &self.session_id)
            .finish_non_exhaustive()
    }
}

/// A discarded dictation Undo can still restore. Memory only.
#[derive(Clone)]
pub(crate) struct DiscardedDictation {
    pub(crate) session_id: u64,
    audio: Arc<Vec<u8>>,
    end: CaptureEnd,
    options: models::DictationStartOptions,
    insertion_mode: DictationInsertionMode,
    copy_to_clipboard: bool,
}

impl std::fmt::Debug for DiscardedDictation {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("DiscardedDictation")
            .field("session_id", &self.session_id)
            .finish_non_exhaustive()
    }
}

fn discard_max_hold() -> std::time::Duration {
    #[cfg(not(test))]
    let ms = DICTATION_DISCARD_MAX_HOLD_MS;
    #[cfg(test)]
    let ms = TEST_DISCARD_MAX_HOLD_MS.load(std::sync::atomic::Ordering::SeqCst);
    std::time::Duration::from_millis(ms)
}

/// At the limit, drop the held audio and close a pill still offering Undo,
/// held or not.
fn schedule_discard_hold_limit(
    state: &AppState,
    handle: &crate::sidecar_handle::SidecarHandle,
    session_id: u64,
    discarded_at: tokio::time::Instant,
) {
    let overlay_state = Arc::clone(&state.dictation_overlay_state);
    let session_tracker = Arc::clone(&state.dictation_session_tracker);
    let handle = handle.clone();
    tokio::spawn(async move {
        tokio::time::sleep_until(discarded_at + discard_max_hold()).await;
        // Held until the pill is closed, so an undo or a new dictation cannot
        // slip in between and have its pill hidden.
        let mut tracker = session_tracker.lock().await;
        if tracker
            .discard_hold
            .as_ref()
            .is_none_or(|held| held.session_id != session_id)
        {
            return;
        }
        tracker.discard_hold = None;
        let closed = overlay_state
            .lock()
            .map(|mut overlay| {
                let open = discard_undo_open(&overlay, session_id);
                if open {
                    *overlay = DictationOverlayState {
                        idle_reset_epoch: overlay.idle_reset_epoch.wrapping_add(1),
                        ..DictationOverlayState::default()
                    };
                }
                open
            })
            .unwrap_or(false);
        if closed {
            handle.emit_event(
                "dictation-state-changed",
                serde_json::json!({
                    "phase": "idle",
                    "sessionId": session_id,
                    "stopReason": DISCARD_STOP_REASON,
                }),
            );
            handle.window_command("hide-dictation-overlay", &serde_json::Value::Null);
        }
    });
}

/// Whether the pill still offers Undo for `session_id`.
pub(crate) fn discard_undo_open(overlay: &DictationOverlayState, session_id: u64) -> bool {
    overlay.session_id == Some(session_id)
        && !overlay.dismissed
        && overlay.phase == "done"
        && overlay.outcome.as_deref() == Some(DISCARDED_OUTCOME)
}

/// Drop the hold for `session_id`, if it is still there.
pub(crate) async fn drop_discarded_dictation(
    tracker: &Mutex<DictationSessionTracker>,
    session_id: u64,
) {
    let mut tracker = tracker.lock().await;
    if tracker
        .discard_hold
        .as_ref()
        .is_some_and(|held| held.session_id == session_id)
    {
        tracker.discard_hold = None;
    }
}

/// The audio an undo handed to the stop path of `session_id`.
pub(crate) async fn take_undo_audio(
    state: &AppState,
    session_id: u64,
) -> Option<(Vec<u8>, CaptureEnd)> {
    let mut tracker = state.dictation_session_tracker.lock().await;
    match tracker.undo_audio.take() {
        Some(audio) if audio.session_id == session_id => {
            Some((Arc::unwrap_or_clone(audio.bytes), audio.end))
        }
        other => {
            tracker.undo_audio = other;
            None
        }
    }
}

/// Close the microphone, withhold delivery and hold the audio for Undo.
pub(crate) async fn discard_dictation_for_sidecar(
    state: &AppState,
    handle: &crate::sidecar_handle::SidecarHandle,
    session_id: u64,
) -> Result<serde_json::Value, String> {
    let discarded_at = tokio::time::Instant::now();
    let (finishing_audio, insertion_mode, copy_to_clipboard) = {
        let mut tracker = state.dictation_session_tracker.lock().await;
        if tracker.committed_session_id == Some(session_id)
            && tracker.active_session_id == Some(session_id)
        {
            return Err(
                "This dictation is already being saved and inserted, so it can't be discarded."
                    .to_string(),
            );
        }
        claim_dictation_cancellation(&mut tracker, Some(session_id))?;
        if let Ok(mut results) = state.recent_dictation_results.lock() {
            cancel_recent_dictation_result(&mut results, session_id);
        }
        // Inside the claim, so the stop path cannot write a checkpoint after it.
        if let Ok(dir) = crate::dictation_checkpoint::dictation_checkpoint_directory() {
            crate::dictation_checkpoint::discard_in_flight_checkpoint(
                &dir,
                &tracker.checkpoint_id.simple().to_string(),
            );
        }
        let finishing_audio = tracker
            .finishing_audio
            .take()
            .filter(|audio| audio.session_id == session_id)
            .map(|audio| (audio.bytes, audio.end));
        (
            finishing_audio,
            tracker
                .insertion_mode_at_start
                .unwrap_or(DictationInsertionMode::Auto),
            tracker.copy_to_clipboard_at_start.unwrap_or(false),
        )
    };
    let options = state.dictation_start_options.lock().await.clone();
    #[cfg(target_os = "macos")]
    release_session_selection_owner(state, session_id).await;
    let captured_audio = {
        let mut audio = state.audio_capture.lock().await;
        // An aside belongs to its meeting; it is cancelled, not held.
        let captured = if audio.is_meeting_aside() {
            None
        } else {
            let hit_max_duration = audio.dictation_hit_max_duration();
            let interrupted = audio.dictation_capture_interrupted();
            let max_duration_seconds = audio.dictation_last_max_session_seconds();
            // Stopping rather than aborting closes the microphone and keeps
            // the samples. A capture the stop path already ended has none.
            audio
                .stop_dictation_for_session(session_id)
                .ok()
                .map(|bytes| {
                    let hit_max_duration = hit_max_duration || audio.dictation_hit_max_duration();
                    let end = CaptureEnd {
                        hit_max_duration,
                        max_duration_seconds,
                        interrupted: !hit_max_duration
                            && (interrupted || audio.dictation_capture_interrupted()),
                    };
                    (Arc::new(bytes), end)
                })
        };
        audio.abort_dictation_for_session(session_id);
        captured
    };
    let held_audio = captured_audio
        .or(finishing_audio)
        .filter(|(audio, _)| !audio.is_empty());
    persist_finished_meeting_aside(state, session_id).await;
    let cleaned_current_session = reset_dictation_session_runtime_if_current(
        &state.dictation_runtime_state,
        &state.dictation_session_tracker,
        &state.dictation_start_options,
        session_id,
    )
    .await;
    if !cleaned_current_session {
        return Err(format!(
            "Dictation session {} changed while discard was cleaning up",
            session_id
        ));
    }
    stop_dictation_live_preview_for_session(state, session_id).await;
    state.dictation_model_release.notify();

    let held = match held_audio {
        Some((audio, end)) => {
            let mut tracker = state.dictation_session_tracker.lock().await;
            // A session claimed since then owns the pill; nothing is held.
            let current = tracker.next_session_id == session_id;
            if current {
                tracker.discard_hold = Some(DiscardedDictation {
                    session_id,
                    audio,
                    end,
                    options,
                    insertion_mode,
                    copy_to_clipboard,
                });
            }
            current
        }
        None => false,
    };
    let published = held && {
        match state.dictation_overlay_state.lock() {
            Ok(mut overlay) if overlay.session_id == Some(session_id) => {
                overlay.phase = "done".to_string();
                overlay.dismissed = false;
                overlay.review_held = false;
                overlay.message = Some("Discarded".to_string());
                overlay.clear_warnings();
                overlay.preview = None;
                overlay.partial_text = None;
                overlay.stop_reason = Some(DISCARD_STOP_REASON.to_string());
                overlay.outcome = Some(DISCARDED_OUTCOME.to_string());
                overlay.actions = vec!["undo".to_string()];
                overlay.history_saved = Some(false);
                overlay.hold_ms = Some(DICTATION_DISCARD_UNDO_MS);
                overlay.processing_stage = None;
                handle.emit_event(
                    "dictation-state-changed",
                    serde_json::json!({
                        "phase": "done",
                        "sessionId": session_id,
                        "stopReason": DISCARD_STOP_REASON,
                        "outcome": DISCARDED_OUTCOME,
                        "message": "Discarded",
                        "preview": "",
                        "actions": ["undo"],
                        "historySaved": false,
                        "holdMs": DICTATION_DISCARD_UNDO_MS,
                    }),
                );
                true
            }
            _ => false,
        }
    };
    if published {
        schedule_dictation_overlay_idle_reset(
            state,
            handle,
            session_id,
            DISCARD_STOP_REASON,
            DICTATION_DISCARD_UNDO_MS,
        );
        schedule_discard_hold_limit(state, handle, session_id, discarded_at);
    } else {
        drop_discarded_dictation(&state.dictation_session_tracker, session_id).await;
        // Nothing to restore: the same outcome as an immediate cancel.
        if let Ok(mut overlay) = state.dictation_overlay_state.lock() {
            if overlay.session_id == Some(session_id) {
                *overlay = DictationOverlayState::default();
            }
        }
        handle.emit_event(
            "dictation-state-changed",
            serde_json::json!({ "phase": "idle", "stopReason": "force-stop", "outcome": "aborted" }),
        );
        handle.window_command("hide-dictation-overlay", &serde_json::Value::Null);
    }
    Ok(serde_json::json!({ "undoAvailable": published }))
}

/// Restore a discarded dictation: run the stop path on its held audio as a
/// new session. Refused once the pill has closed, for another session, or
/// a second time.
pub(crate) async fn undo_discarded_dictation_for_sidecar(
    state: &AppState,
    handle: &crate::sidecar_handle::SidecarHandle,
    session_id: u64,
) -> Result<serde_json::Value, String> {
    let held = {
        let mut tracker = state.dictation_session_tracker.lock().await;
        let open = state
            .dictation_overlay_state
            .lock()
            .map(|overlay| discard_undo_open(&overlay, session_id))
            .unwrap_or(false);
        if !open
            || tracker
                .discard_hold
                .as_ref()
                .is_none_or(|held| held.session_id != session_id)
        {
            return Err(UNDO_UNAVAILABLE.to_string());
        }
        tracker.discard_hold.take().ok_or(UNDO_UNAVAILABLE)?
    };
    let restored_session_id = claim_dictation_start_session(
        &state.dictation_runtime_state,
        &state.dictation_session_tracker,
        &state.dictation_start_options,
        &held.options,
        chrono::Utc::now().timestamp_millis(),
        held.insertion_mode,
        held.copy_to_clipboard,
    )
    .await
    .map_err(|_| UNDO_UNAVAILABLE.to_string())?;
    {
        let mut tracker = state.dictation_session_tracker.lock().await;
        if tracker.active_session_id == Some(restored_session_id) {
            tracker.undo_audio = Some(SessionAudio {
                session_id: restored_session_id,
                bytes: held.audio,
                end: held.end,
            });
        }
        let mut runtime = state.dictation_runtime_state.lock().await;
        if tracker.active_session_id == Some(restored_session_id) {
            *runtime = DictationSessionState::Recording;
        }
    }
    if let Ok(mut overlay) = state.dictation_overlay_state.lock() {
        let epoch = overlay.idle_reset_epoch.wrapping_add(1);
        *overlay = DictationOverlayState {
            phase: "stopping".to_string(),
            session_id: Some(restored_session_id),
            idle_reset_epoch: epoch,
            ..DictationOverlayState::default()
        };
    }
    let text = stop_dictation_for_sidecar(
        state,
        handle,
        UNDO_STOP_REASON,
        Some(restored_session_id),
        None,
    )
    .await?;
    Ok(serde_json::json!({ "sessionId": restored_session_id, "text": text }))
}
