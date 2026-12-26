//! A headless harness for the dictation stop and cancel paths.
//!
//! Runs the real `stop_dictation_for_sidecar` and the real dispatch commands
//! against a full `AppState`, with four things faked at the platform edge:
//! the microphone (samples handed to `AudioCapture`), the recognizer (a fixed
//! transcript from `AsrManager`), the focused field (what the Accessibility
//! read would return) and delivery (insertion and the clipboard are recorded,
//! never performed).
//!
//! Each scenario is an ignored child test, started by a normal test in its
//! own process with its own data, config and temp directories and in-memory
//! credentials. The fakes are process-wide, so only that child ever sees them,
//! and nothing reaches the user's data, keychain, clipboard or microphone.

use super::*;
use crate::text_insert::DeliveryFieldFingerprint;
use std::sync::LazyLock;

const ROOT_ENV: &str = "PLAINSONG_STOP_HARNESS_ROOT";

/// What the platform edge does in this process.
#[derive(Default)]
struct FakePlatform {
    transcript: String,
    hold_transcription: bool,
    /// The next recognizer call fails with this error.
    fail_next_transcription: Option<String>,
    hold_insertion: bool,
    hold_checkpoint_staging: bool,
    checkpoint_staging_entered: bool,
    transcriptions: usize,
    focused_field: Option<DeliveryFieldFingerprint>,
    inserted: Vec<String>,
    clipboard: Vec<String>,
    clipboard_count: isize,
}

static FAKE: StdMutex<Option<FakePlatform>> = StdMutex::new(None);
static TRANSCRIPTION_GATE: LazyLock<tokio::sync::Semaphore> =
    LazyLock::new(|| tokio::sync::Semaphore::new(0));
static TRANSCRIPTION_ENTERED: LazyLock<tokio::sync::Notify> =
    LazyLock::new(tokio::sync::Notify::new);
static CHECKPOINT_STAGING_RELEASED: (StdMutex<bool>, std::sync::Condvar) =
    (StdMutex::new(false), std::sync::Condvar::new());

fn with_fake<T>(work: impl FnOnce(&mut FakePlatform) -> T) -> Option<T> {
    FAKE.lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .as_mut()
        .map(work)
}

/// True in a harness child: platform calls must not run.
pub(crate) fn installed() -> bool {
    with_fake(|_| ()).is_some()
}

pub(crate) fn fake_copy_to_clipboard(text: &str) -> Option<Result<(), String>> {
    with_fake(|fake| {
        fake.clipboard.push(text.to_string());
        fake.clipboard_count += 1;
        Ok(())
    })
}

pub(crate) fn fake_clipboard_change_count() -> Option<isize> {
    with_fake(|fake| fake.clipboard_count)
}

/// The field the Accessibility read would report as focused now.
pub(crate) fn fake_focused_field() -> Option<Option<DeliveryFieldFingerprint>> {
    with_fake(|fake| fake.focused_field.clone())
}

pub(crate) fn fake_paste(text: &str) -> Option<crate::text_insert::PasteOutcome> {
    wait_at_stage(true);
    with_fake(|fake| {
        fake.inserted.push(text.to_string());
        crate::text_insert::PasteOutcome {
            pasted: true,
            copied: false,
            direct_accessibility: true,
            confirmed: true,
            paste_requested: false,
            successful_strategy: None,
            error: None,
            secure_field: None,
        }
    })
}

/// Called once the checkpoint's temporary file is written, before it is
/// published. Blocks while the harness holds staging.
pub(crate) fn checkpoint_staged() {
    wait_at_stage(false);
}

fn wait_at_stage(insertion: bool) {
    let hold = with_fake(|fake| {
        let held = if insertion {
            fake.hold_insertion
        } else {
            fake.hold_checkpoint_staging
        };
        if held {
            fake.checkpoint_staging_entered = true;
        }
        held
    });
    if hold != Some(true) {
        return;
    }
    let (released, signal) = &CHECKPOINT_STAGING_RELEASED;
    let released = released
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let (_released, timeout) = signal
        .wait_timeout_while(released, Duration::from_secs(30), |released| !*released)
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    assert!(
        !timeout.timed_out(),
        "the test never released the held stage"
    );
}

pub(crate) async fn fake_transcription() -> Option<anyhow::Result<asr::TranscriptionResult>> {
    let (text, hold, failure) = with_fake(|fake| {
        fake.transcriptions += 1;
        (
            fake.transcript.clone(),
            fake.hold_transcription,
            fake.fail_next_transcription.take(),
        )
    })?;
    if hold {
        TRANSCRIPTION_ENTERED.notify_one();
        TRANSCRIPTION_GATE
            .acquire()
            .await
            .expect("transcription gate")
            .forget();
    }
    if let Some(error) = failure {
        return Some(Err(anyhow::anyhow!(error)));
    }
    Some(Ok(asr::TranscriptionResult {
        text: text.clone(),
        segments: vec![asr::TranscriptSegment {
            start_time: 0.0,
            end_time: 1.0,
            text,
            confidence: 0.9,
        }],
        measured_word_timestamps: false,
        speaker_turns: Vec::new(),
        language: "en".to_string(),
        confidence: 0.9,
        processing_time_ms: 1,
        model_name: "Fake".to_string(),
        model_id: "fake".to_string(),
        requested_provider: asr::AsrProviderType::Whisper,
        actual_provider: asr::AsrProviderType::Whisper,
        requested_engine: None,
        actual_engine: None,
        optimization_applied: false,
        fallback_reason: None,
        vocabulary_hint_terms_applied: 0,
        vocabulary_candidates: Vec::new(),
    }))
}

fn field(element: u64) -> DeliveryFieldFingerprint {
    DeliveryFieldFingerprint {
        pid: Some(4242),
        element_hash: Some(element),
        role: Some("AXTextArea".to_string()),
        identifier: None,
        frame: None,
        app_bundle_id: Some("com.example.notes".to_string()),
        app_name: Some("Notes".to_string()),
    }
}

/// One second of a tone loud enough to pass the short-capture check.
fn speech_samples() -> Vec<f32> {
    (0..16_000)
        .map(|index| 0.3 * (index as f32 * 440.0 * std::f32::consts::TAU / 16_000.0).sin())
        .collect()
}

pub(crate) struct Harness {
    pub(crate) state: Arc<AppState>,
    pub(crate) handle: crate::sidecar_handle::SidecarHandle,
    events: tokio::sync::mpsc::UnboundedReceiver<String>,
    seen: Vec<(String, serde_json::Value)>,
    root: PathBuf,
}

impl Harness {
    /// `None` outside a harness child, so running the ignored children
    /// directly does nothing.
    pub(crate) async fn start(transcript: &str) -> Option<Self> {
        let root = PathBuf::from(std::env::var_os(ROOT_ENV)?);
        assert_eq!(crate::paths::data_dir(), Some(root.join("data")));
        assert_eq!(crate::paths::config_dir(), Some(root.join("config")));
        crate::secrets::enable_ephemeral_credentials_for_sidecar();
        *FAKE.lock().unwrap() = Some(FakePlatform {
            transcript: transcript.to_string(),
            focused_field: Some(field(7)),
            ..FakePlatform::default()
        });
        let state = Arc::new(crate::build_app_state().await.expect("app state"));
        state.remote_processing_gate.set_allowed(false);
        {
            let mut manager = state.settings_manager.lock().await;
            let transcription = &mut manager.settings_mut().transcription;
            transcription.dictation_keep_audio = true;
            transcription.dictation_retention_preset = "never".to_string();
        }
        let (sender, events) = tokio::sync::mpsc::unbounded_channel();
        Some(Self {
            state,
            handle: crate::sidecar_handle::SidecarHandle::new(sender),
            events,
            seen: Vec::new(),
            root,
        })
    }

    /// A session recording into the fake microphone, the way a real start
    /// leaves it: claimed, recording, and owning the overlay.
    pub(crate) async fn begin_session(&self) -> u64 {
        let session_id = self.begin_session_without_audio().await;
        let state = self.state.foreground();
        let overlap = {
            let tracker = state.dictation_session_tracker.lock().await;
            tracker.order.overlaps().then_some(tracker.checkpoint_id)
        };
        state
            .audio_capture
            .lock()
            .await
            .begin_test_dictation_capture(session_id, &speech_samples(), 16_000, overlap);
        session_id
    }

    /// A claimed session whose microphone has not opened yet.
    pub(crate) async fn begin_session_without_audio(&self) -> u64 {
        let state = self.state.for_start(None).await.expect("capture available");
        let target = fake_focused_field().flatten().unwrap_or_else(|| field(7));
        let options = models::DictationStartOptions {
            context_app_name: target.app_name.clone(),
            context_app_bundle_id: target.app_bundle_id.clone(),
            focused_field_fingerprint: Some(target),
            ..models::DictationStartOptions::default()
        };
        let session_id = claim_dictation_start_session(
            &state.dictation_runtime_state,
            &state.dictation_session_tracker,
            &state.dictation_start_options,
            &options,
            chrono::Utc::now().timestamp_millis(),
            DictationInsertionMode::Auto,
            false,
        )
        .await
        .expect("claim a session");
        state
            .dictation_session_tracker
            .lock()
            .await
            .clipboard_at_start = fake_clipboard_change_count();
        *state.dictation_runtime_state.lock().await = DictationSessionState::Recording;
        if let Ok(mut overlay) = state.dictation_overlay_state.lock() {
            *overlay = DictationOverlayState {
                phase: "recording".to_string(),
                session_id: Some(session_id),
                ..DictationOverlayState::default()
            };
        }
        session_id
    }

    /// Tell the parent this child reached the point it should be killed at.
    pub(crate) fn ready(&self) {
        std::fs::write(self.root.join("ready"), b"ready").expect("ready file");
    }

    pub(crate) async fn stop(&self, session_id: u64) -> Result<String, String> {
        Box::pin(stop_dictation_for_sidecar(
            self.state.foreground(),
            &self.handle,
            "manual",
            Some(session_id),
            None,
        ))
        .await
    }

    pub(crate) async fn command(
        &self,
        method: &str,
        params: serde_json::Value,
    ) -> Result<serde_json::Value, String> {
        // Overlap tests hold several operations across awaits. Keep the
        // dispatcher's large future off the test thread's stack.
        Box::pin(crate::dispatch_command(
            &self.state,
            &self.handle,
            method,
            params,
        ))
        .await
    }

    /// Hold the recognizer inside its call until [`Self::release_transcription`].
    pub(crate) fn hold_transcription(&self) {
        with_fake(|fake| fake.hold_transcription = true);
    }

    pub(crate) async fn transcription_entered(&self) {
        tokio::time::timeout(Duration::from_secs(30), TRANSCRIPTION_ENTERED.notified())
            .await
            .expect("the stop path reached the recognizer");
    }

    pub(crate) fn release_transcription(&self) {
        with_fake(|fake| fake.hold_transcription = false);
        TRANSCRIPTION_GATE.add_permits(1);
    }

    /// Let the longest-waiting held recognizer call finish; later ones stay held.
    pub(crate) fn release_one_transcription(&self) {
        TRANSCRIPTION_GATE.add_permits(1);
    }

    /// The next recognizer call to start fails with `error`.
    pub(crate) fn fail_next_transcription(&self, error: &str) {
        with_fake(|fake| fake.fail_next_transcription = Some(error.to_string()));
    }

    /// Hold the stop path once its checkpoint's temporary file is written.
    pub(crate) fn hold_checkpoint_staging(&self) {
        with_fake(|fake| fake.hold_checkpoint_staging = true);
    }

    pub(crate) async fn checkpoint_staging_entered(&self) {
        let deadline = tokio::time::Instant::now() + Duration::from_secs(30);
        while with_fake(|fake| fake.checkpoint_staging_entered) != Some(true) {
            assert!(
                tokio::time::Instant::now() < deadline,
                "the stop path reached the checkpoint write"
            );
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    }

    pub(crate) fn release_checkpoint_staging(&self) {
        with_fake(|fake| fake.hold_checkpoint_staging = false);
        let (released, signal) = &CHECKPOINT_STAGING_RELEASED;
        *released
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner) = true;
        signal.notify_all();
    }

    pub(crate) fn transcriptions(&self) -> usize {
        with_fake(|fake| fake.transcriptions).unwrap_or_default()
    }

    /// Move focus to another field (or to nothing).
    pub(crate) fn focus(&self, element: Option<u64>) {
        with_fake(|fake| fake.focused_field = element.map(field));
    }

    pub(crate) fn inserted(&self) -> Vec<String> {
        with_fake(|fake| fake.inserted.clone()).unwrap_or_default()
    }

    pub(crate) fn clipboard(&self) -> Vec<String> {
        with_fake(|fake| fake.clipboard.clone()).unwrap_or_default()
    }

    pub(crate) fn data_dir(&self) -> PathBuf {
        self.root.join("data").join("Plainsong")
    }

    /// Dictation history rows and their final text.
    pub(crate) async fn history(&self) -> Vec<(models::Recording, Option<String>)> {
        let db = self.state.db.lock().await;
        db.get_recordings(None)
            .expect("read recordings")
            .into_iter()
            .filter(|recording| recording.source_type == "dictation")
            .map(|recording| {
                let text = db
                    .get_dictation_history_text(&recording.id)
                    .ok()
                    .flatten()
                    .map(|text| text.final_text);
                (recording, text)
            })
            .collect()
    }

    /// Files under the recordings folder (kept dictation audio lives there).
    pub(crate) fn kept_audio(&self) -> Vec<PathBuf> {
        let Ok(entries) = std::fs::read_dir(self.data_dir().join("recordings")) else {
            return Vec::new();
        };
        entries.flatten().map(|entry| entry.path()).collect()
    }

    /// Everything in the dictation checkpoint folder.
    pub(crate) fn checkpoint_files(&self) -> Vec<String> {
        let dir = self
            .data_dir()
            .join(crate::dictation_checkpoint::CHECKPOINT_DIRECTORY);
        let Ok(entries) = std::fs::read_dir(dir) else {
            return Vec::new();
        };
        entries
            .flatten()
            .map(|entry| entry.file_name().to_string_lossy().into_owned())
            .collect()
    }

    /// Every event emitted so far, oldest first, as `(name, payload)`.
    pub(crate) fn events(&mut self) -> &[(String, serde_json::Value)] {
        while let Ok(raw) = self.events.try_recv() {
            if let Ok(value) = serde_json::from_str::<serde_json::Value>(&raw) {
                let name = value["params"]["event"]
                    .as_str()
                    .unwrap_or_default()
                    .to_string();
                self.seen.push((name, value["params"]["payload"].clone()));
            }
        }
        &self.seen
    }

    /// Every `dictation-state-changed` payload, oldest first.
    pub(crate) fn all_states(&mut self) -> Vec<serde_json::Value> {
        self.events()
            .iter()
            .filter(|(name, _)| name == "dictation-state-changed")
            .map(|(_, payload)| payload.clone())
            .collect()
    }

    /// The `dictation-state-changed` payloads for one session.
    pub(crate) fn states(&mut self, session_id: u64) -> Vec<serde_json::Value> {
        self.all_states()
            .into_iter()
            .filter(|payload| payload["sessionId"].as_u64() == Some(session_id))
            .collect()
    }
}

/// What the next launch would offer from the data directory a child left.
pub(crate) fn next_launch_recovery(
    root: &Path,
) -> Option<crate::dictation_checkpoint::PendingDictationRecovery> {
    let dir = root
        .join("data")
        .join("Plainsong")
        .join(crate::dictation_checkpoint::CHECKPOINT_DIRECTORY);
    let now = std::time::SystemTime::now();
    crate::dictation_checkpoint::promote_leftover_dictation_checkpoint(&dir, now);
    crate::dictation_checkpoint::pending_dictation_recovery(&dir, now)
}

fn child_command(name: &str, root: &Path) -> std::process::Command {
    for dir in ["data", "config", "tmp"] {
        std::fs::create_dir_all(root.join(dir)).expect("child directory");
    }
    let test = format!("dictation_stop_harness::tests::{name}");
    let mut command = std::process::Command::new(std::env::current_exe().expect("test binary"));
    command
        .args([test.as_str(), "--exact", "--ignored", "--test-threads=1"])
        .env(ROOT_ENV, root)
        .env("HOME", root)
        .env("PLAINSONG_QA_MODE", "1")
        .env("PLAINSONG_QA_EPHEMERAL_SECRETS", "1")
        .env("PLAINSONG_DATA_DIR", root.join("data"))
        .env("PLAINSONG_CONFIG_DIR", root.join("config"))
        .env("TMPDIR", root.join("tmp"));
    command
}

/// Run one child scenario until it says it is ready, then kill it the way a
/// crash ends a process: no destructors, no cleanup.
pub(crate) fn kill_child_when_ready(name: &str, discard: bool) -> crate::test_fs::TempDir {
    let root = crate::test_fs::TempDir::new("stop-harness-crash");
    let mut command = child_command(name, root.path());
    if discard {
        command.env("PLAINSONG_STOP_HARNESS_DISCARD", "1");
    }
    // A file, because a full pipe would block the child. `--nocapture`, because
    // the child's test harness otherwise holds its output back until the test
    // ends, and a child that hangs never gets there.
    let output_path = root.path().join("child-output.txt");
    let output = std::fs::File::create(&output_path).expect("child output file");
    let mut child = command
        .arg("--nocapture")
        .stdout(output.try_clone().expect("child output file"))
        .stderr(output)
        .spawn()
        .expect("start the child");
    let ready = root.path().join("ready");
    let deadline = std::time::Instant::now() + Duration::from_secs(120);
    while !ready.exists() {
        let exited = child.try_wait().ok().flatten();
        if std::time::Instant::now() > deadline || exited.is_some() {
            let _ = child.kill();
            let _ = child.wait();
            let reason = match exited {
                Some(status) => format!("it ended first: {status}"),
                None => "it was still running at the time limit".to_string(),
            };
            let output = std::fs::read(&output_path).unwrap_or_default();
            panic!(
                "{name} never reached its crash point, {reason}. Its output:\n{}",
                String::from_utf8_lossy(&output)
            );
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    child.kill().expect("kill the child");
    child.wait().expect("reap the child");
    root
}

/// Run one child scenario in its own process and directories. Returns the
/// root so the caller can look at what the child left on disk.
pub(crate) fn run_child(name: &str) -> crate::test_fs::TempDir {
    let root = crate::test_fs::TempDir::new("stop-harness");
    let output = child_command(name, root.path())
        .output()
        .expect("start the child");
    let stdout = String::from_utf8_lossy(&output.stdout);
    assert!(
        output.status.success() && stdout.contains("1 passed"),
        "{name} failed:\n{stdout}\n{}",
        String::from_utf8_lossy(&output.stderr)
    );
    root
}

mod tests {
    use super::*;

    #[test]
    #[ignore = "child process for the stop harness"]
    fn child_fails_before_its_crash_point() {
        if std::env::var_os(ROOT_ENV).is_some() {
            panic!("the reason the child failed");
        }
    }

    #[test]
    fn a_child_that_misses_its_crash_point_shows_its_output() {
        let failure = std::panic::catch_unwind(|| {
            kill_child_when_ready("child_fails_before_its_crash_point", false)
        })
        .err()
        .expect("the child never gets ready");
        let message = failure.downcast_ref::<String>().expect("panic message");
        assert!(message.contains("it ended first"), "{message}");
        assert!(message.contains("the reason the child failed"), "{message}");
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_normal_stop() {
        let Some(mut harness) = Harness::start("hello from the harness").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        let text = harness.stop(session_id).await.expect("stop");
        assert!(text.contains("harness"), "{text}");
        assert_eq!(harness.inserted(), vec![text.clone()], "delivered once");
        assert!(
            harness.clipboard().is_empty(),
            "a confirmed insert leaves the clipboard alone"
        );
        let history = harness.history().await;
        assert_eq!(history.len(), 1, "one history entry");
        assert_eq!(history[0].1.as_deref(), Some(text.as_str()));
        assert!(
            !history[0].0.audio_path.is_empty(),
            "the entry keeps its audio"
        );
        assert_eq!(harness.kept_audio().len(), 1, "one kept audio file");
        assert!(
            harness.checkpoint_files().is_empty(),
            "the checkpoint is resolved"
        );
        let done = harness.states(session_id);
        let done = done.last().expect("a terminal state");
        assert_eq!(done["phase"], "done");
        assert_eq!(done["outcome"], "pasted");
        assert_eq!(
            *harness.state.dictation_runtime_state.lock().await,
            DictationSessionState::Idle
        );
    }

    #[test]
    fn a_normal_stop_delivers_once_and_keeps_history_and_audio() {
        let root = run_child("child_normal_stop");
        assert!(next_launch_recovery(root.path()).is_none());
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_cancel_while_recording() {
        let Some(mut harness) = Harness::start("never delivered").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        harness
            .command(
                "force_stop_dictation",
                serde_json::json!({ "sessionId": session_id }),
            )
            .await
            .expect("cancel");
        assert!(
            harness.stop(session_id).await.is_err(),
            "nothing left to stop"
        );
        assert!(harness.inserted().is_empty());
        assert!(harness.clipboard().is_empty());
        assert_eq!(harness.transcriptions(), 0);
        assert!(harness.history().await.is_empty());
        assert!(harness.kept_audio().is_empty());
        assert!(harness.checkpoint_files().is_empty());
        let aborted = harness
            .all_states()
            .iter()
            .filter(|payload| payload["outcome"] == "aborted")
            .count();
        assert_eq!(aborted, 1);
    }

    #[test]
    fn a_cancel_while_recording_delivers_nothing_and_leaves_nothing() {
        let root = run_child("child_cancel_while_recording");
        assert!(next_launch_recovery(root.path()).is_none());
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_cancel_while_transcribing() {
        let Some(harness) = Harness::start("never delivered").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        harness.hold_transcription();
        let state = Arc::clone(&harness.state);
        let handle = harness.handle.clone();
        let stop = tokio::spawn(async move {
            stop_dictation_for_sidecar(&state, &handle, "manual", Some(session_id), None).await
        });
        harness.transcription_entered().await;
        assert_eq!(
            harness.checkpoint_files().len(),
            1,
            "the stopped audio is checkpointed"
        );
        harness
            .command(
                "force_stop_dictation",
                serde_json::json!({ "sessionId": session_id }),
            )
            .await
            .expect("cancel");
        assert!(
            harness.checkpoint_files().is_empty(),
            "cancel removes the checkpoint at once"
        );
        harness.release_transcription();
        assert_eq!(stop.await.unwrap(), Ok(String::new()));
        assert!(harness.inserted().is_empty());
        assert!(harness.clipboard().is_empty());
        assert!(harness.history().await.is_empty());
        assert!(harness.kept_audio().is_empty());
        assert!(harness.checkpoint_files().is_empty());
    }

    #[test]
    fn a_cancel_while_transcribing_delivers_nothing_and_leaves_nothing() {
        let root = run_child("child_cancel_while_transcribing");
        assert!(next_launch_recovery(root.path()).is_none());
    }

    // ── Discard with undo ────────────────────────────────────────────────

    const UNDO_WINDOW_PASSED: Duration =
        Duration::from_millis(crate::dictation_discard::DICTATION_DISCARD_UNDO_MS + 700);

    /// Nothing of a discarded, not undone dictation is delivered, saved or
    /// recoverable, and the microphone is closed.
    async fn assert_nothing_left(harness: &Harness) {
        assert!(harness.inserted().is_empty(), "nothing inserted");
        assert!(harness.clipboard().is_empty(), "the clipboard is untouched");
        assert!(harness.history().await.is_empty(), "no history entry");
        assert!(harness.kept_audio().is_empty(), "no kept audio");
        assert!(
            harness.checkpoint_files().is_empty(),
            "nothing recoverable on disk"
        );
        assert!(
            !harness.state.audio_capture.lock().await.is_dictating(),
            "the microphone is closed"
        );
    }

    /// The undone dictation ends up as a normal one: inserted once, one
    /// history entry with its audio, and its checkpoint resolved.
    async fn assert_delivered_once(harness: &Harness, text: &str) {
        assert_eq!(harness.inserted(), vec![text.to_string()], "delivered once");
        assert!(harness.clipboard().is_empty());
        let history = harness.history().await;
        assert_eq!(history.len(), 1, "one history entry");
        assert_eq!(history[0].1.as_deref(), Some(text));
        assert!(
            !history[0].0.audio_path.is_empty(),
            "the entry keeps its audio"
        );
        assert_eq!(harness.kept_audio().len(), 1, "one kept audio file");
        assert!(
            harness.checkpoint_files().is_empty(),
            "the checkpoint is resolved"
        );
    }

    async fn undo_on_offer(harness: &Harness, session_id: u64) -> bool {
        let held = harness
            .state
            .dictation_session_tracker
            .lock()
            .await
            .discard_hold
            .as_ref()
            .is_some_and(|held| held.session_id == session_id);
        let open = harness
            .state
            .dictation_overlay_state
            .lock()
            .map(|overlay| crate::dictation_discard::discard_undo_open(&overlay, session_id))
            .unwrap_or(false);
        held && open
    }

    fn recent_text(harness: &Harness, session_id: u64) -> Option<String> {
        let results = harness.state.recent_dictation_results.lock().unwrap();
        recent_dictation_text_for_session(&results, session_id)
    }

    async fn discard(harness: &Harness, session_id: u64) -> serde_json::Value {
        harness
            .command(
                "discard_dictation",
                serde_json::json!({ "sessionId": session_id }),
            )
            .await
            .expect("discard")
    }

    async fn undo(harness: &Harness, session_id: u64) -> Result<serde_json::Value, String> {
        harness
            .command(
                "undo_discarded_dictation",
                serde_json::json!({ "sessionId": session_id }),
            )
            .await
    }

    fn assert_discarded_pill(harness: &mut Harness, session_id: u64) {
        let states = harness.states(session_id);
        let last = states.last().expect("a discard state");
        assert_eq!(last["phase"], "done");
        assert_eq!(last["outcome"], "discarded");
        assert_eq!(last["message"], "Discarded");
        assert_eq!(last["actions"], serde_json::json!(["undo"]));
        assert_eq!(last["holdMs"], 5000);
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_discard_while_recording_then_undo() {
        let Some(mut harness) = Harness::start("keep these words").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        assert_eq!(discard(&harness, session_id).await["undoAvailable"], true);
        assert_nothing_left(&harness).await;
        assert_eq!(harness.transcriptions(), 0, "held, not processed");
        assert_eq!(
            *harness.state.dictation_runtime_state.lock().await,
            DictationSessionState::Idle
        );
        assert_discarded_pill(&mut harness, session_id);
        assert!(undo_on_offer(&harness, session_id).await);

        let restored = undo(&harness, session_id).await.expect("undo");
        let restored_id = restored["sessionId"].as_u64().expect("a new session");
        assert!(restored_id > session_id);
        let text = restored["text"].as_str().expect("text").to_string();
        assert!(text.contains("words"), "{text}");
        assert_delivered_once(&harness, &text).await;
        let done = harness.states(restored_id);
        let done = done.last().expect("a terminal state");
        assert_eq!(done["phase"], "done");
        assert_eq!(done["outcome"], "pasted");
        // The discarded session stays tombstoned; the restored one is offered.
        assert_eq!(recent_text(&harness, session_id), None);
        assert_eq!(
            recent_text(&harness, restored_id).as_deref(),
            Some(text.as_str())
        );
        assert!(!undo_on_offer(&harness, session_id).await);
        assert_eq!(
            *harness.state.dictation_runtime_state.lock().await,
            DictationSessionState::Idle
        );
    }

    #[test]
    fn discard_while_recording_closes_the_mic_and_undo_delivers_it_as_a_normal_dictation() {
        let root = run_child("child_discard_while_recording_then_undo");
        assert!(next_launch_recovery(root.path()).is_none());
    }

    fn done_warnings(harness: &mut Harness, session_id: u64) -> String {
        let states = harness.states(session_id);
        let done = states.last().expect("a terminal state");
        assert_eq!(done["phase"], "done");
        done["warnings"].to_string()
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_undo_after_the_microphone_dropped_out() {
        let Some(mut harness) = Harness::start("keep these words").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        harness
            .state
            .audio_capture
            .lock()
            .await
            .fail_test_dictation_stream();
        discard(&harness, session_id).await;
        let restored = undo(&harness, session_id).await.expect("undo");
        let restored_id = restored["sessionId"].as_u64().expect("a new session");
        let warnings = done_warnings(&mut harness, restored_id);
        assert!(
            warnings.contains("The microphone stopped sending audio"),
            "{warnings}"
        );
        assert!(!warnings.contains("maximum length"), "{warnings}");
    }

    #[test]
    fn an_undone_discard_still_says_the_microphone_dropped_out() {
        run_child("child_undo_after_the_microphone_dropped_out");
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_undo_after_the_maximum_length() {
        let Some(mut harness) = Harness::start("keep these words").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        harness
            .state
            .audio_capture
            .lock()
            .await
            .hit_test_dictation_max_duration(600);
        harness.hold_transcription();
        let state = Arc::clone(&harness.state);
        let handle = harness.handle.clone();
        let stop = tokio::spawn(async move {
            stop_dictation_for_sidecar(&state, &handle, "manual", Some(session_id), None).await
        });
        harness.transcription_entered().await;
        discard(&harness, session_id).await;
        harness.release_transcription();
        assert_eq!(stop.await.unwrap(), Ok(String::new()));
        let restored = undo(&harness, session_id).await.expect("undo");
        let restored_id = restored["sessionId"].as_u64().expect("a new session");
        let warnings = done_warnings(&mut harness, restored_id);
        assert!(
            warnings.contains("maximum length of 10 minutes"),
            "{warnings}"
        );
    }

    #[test]
    fn an_undone_discard_still_says_it_reached_the_maximum_length() {
        run_child("child_undo_after_the_maximum_length");
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_discard_while_transcribing_then_undo() {
        let Some(harness) = Harness::start("keep these words").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        harness.hold_transcription();
        let state = Arc::clone(&harness.state);
        let handle = harness.handle.clone();
        let stop = tokio::spawn(async move {
            stop_dictation_for_sidecar(&state, &handle, "manual", Some(session_id), None).await
        });
        harness.transcription_entered().await;
        assert_eq!(
            harness.checkpoint_files().len(),
            1,
            "the stopped audio is checkpointed"
        );
        assert_eq!(discard(&harness, session_id).await["undoAvailable"], true);
        // The held words live in memory only: the checkpoint goes at once.
        assert!(harness.checkpoint_files().is_empty());
        harness.release_transcription();
        assert_eq!(stop.await.unwrap(), Ok(String::new()));
        assert_nothing_left(&harness).await;
        assert_eq!(
            recent_text(&harness, session_id),
            None,
            "not offered for re-paste"
        );

        let restored = undo(&harness, session_id).await.expect("undo");
        let text = restored["text"].as_str().expect("text").to_string();
        assert_delivered_once(&harness, &text).await;
        assert_eq!(
            harness.transcriptions(),
            2,
            "undo transcribes the held audio again"
        );
    }

    #[test]
    fn discard_while_transcribing_withholds_delivery_and_undo_delivers_once() {
        let root = run_child("child_discard_while_transcribing_then_undo");
        assert!(next_launch_recovery(root.path()).is_none());
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_discard_then_expiry() {
        let Some(mut harness) = Harness::start("gone for good").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        discard(&harness, session_id).await;
        tokio::time::sleep(UNDO_WINDOW_PASSED).await;
        assert!(
            harness
                .state
                .dictation_session_tracker
                .lock()
                .await
                .discard_hold
                .is_none(),
            "the held audio is dropped when the pill closes"
        );
        assert!(
            undo(&harness, session_id).await.is_err(),
            "undo after expiry is refused"
        );
        assert_nothing_left(&harness).await;
        assert_eq!(harness.transcriptions(), 0);
        assert_eq!(harness.states(session_id).last().unwrap()["phase"], "idle");
    }

    #[test]
    fn discard_then_expiry_drops_the_words_and_undo_does_nothing() {
        let root = run_child("child_discard_then_expiry");
        assert!(next_launch_recovery(root.path()).is_none());
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_discard_held_while_pointing() {
        let Some(harness) = Harness::start("still here").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        discard(&harness, session_id).await;
        harness
            .command(
                "hold_dictation_overlay_review",
                serde_json::json!({ "sessionId": session_id }),
            )
            .await
            .expect("hold");
        tokio::time::sleep(UNDO_WINDOW_PASSED).await;
        assert!(
            undo_on_offer(&harness, session_id).await,
            "pointing keeps Undo on offer"
        );
        harness
            .command(
                "release_dictation_overlay_review",
                serde_json::json!({ "sessionId": session_id }),
            )
            .await
            .expect("release");
        tokio::time::sleep(Duration::from_millis(1_000)).await;
        assert!(
            undo_on_offer(&harness, session_id).await,
            "leaving starts a fresh countdown"
        );
        tokio::time::sleep(UNDO_WINDOW_PASSED).await;
        assert!(!undo_on_offer(&harness, session_id).await);
        assert!(undo(&harness, session_id).await.is_err());
        assert_nothing_left(&harness).await;
    }

    #[test]
    fn pointing_at_the_pill_holds_the_undo_window_and_leaving_restarts_it() {
        let root = run_child("child_discard_held_while_pointing");
        assert!(next_launch_recovery(root.path()).is_none());
    }

    const SHORT_HOLD_LIMIT_MS: u64 = 1_500;
    const SHORT_HOLD_LIMIT_PASSED: Duration = Duration::from_millis(SHORT_HOLD_LIMIT_MS + 700);

    fn shorten_discard_hold_limit() {
        crate::dictation_discard::TEST_DISCARD_MAX_HOLD_MS
            .store(SHORT_HOLD_LIMIT_MS, std::sync::atomic::Ordering::SeqCst);
    }

    async fn holds_discarded_audio(harness: &Harness) -> bool {
        harness
            .state
            .dictation_session_tracker
            .lock()
            .await
            .discard_hold
            .is_some()
    }

    async fn point_at_pill(harness: &Harness, session_id: u64) -> Result<(), String> {
        harness
            .command(
                "hold_dictation_overlay_review",
                serde_json::json!({ "sessionId": session_id }),
            )
            .await
            .map(|_| ())
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_discard_held_past_the_limit() {
        let Some(mut harness) = Harness::start("not forever").await else {
            return;
        };
        shorten_discard_hold_limit();
        let session_id = harness.begin_session().await;
        discard(&harness, session_id).await;
        point_at_pill(&harness, session_id).await.expect("hold");
        assert!(undo_on_offer(&harness, session_id).await);
        tokio::time::sleep(SHORT_HOLD_LIMIT_PASSED).await;
        assert!(
            !holds_discarded_audio(&harness).await,
            "a parked pointer does not keep the audio past the limit"
        );
        assert!(undo(&harness, session_id).await.is_err());
        assert!(point_at_pill(&harness, session_id).await.is_err());
        assert_eq!(harness.states(session_id).last().unwrap()["phase"], "idle");
        assert!(harness
            .events()
            .iter()
            .any(|(name, _)| name == "window:hide-dictation-overlay"));
        assert_nothing_left(&harness).await;
        assert_eq!(harness.transcriptions(), 0);
    }

    #[test]
    fn a_held_discard_is_dropped_at_the_limit() {
        let root = run_child("child_discard_held_past_the_limit");
        assert!(next_launch_recovery(root.path()).is_none());
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_hidden_held_discard_past_the_limit() {
        let Some(harness) = Harness::start("not forever").await else {
            return;
        };
        shorten_discard_hold_limit();
        let session_id = harness.begin_session().await;
        discard(&harness, session_id).await;
        point_at_pill(&harness, session_id).await.expect("hold");
        harness
            .command("dismiss_dictation_overlay", serde_json::json!({}))
            .await
            .expect("dismiss");
        tokio::time::sleep(SHORT_HOLD_LIMIT_PASSED).await;
        assert!(!holds_discarded_audio(&harness).await);
    }

    #[test]
    fn a_hidden_held_discard_is_dropped_at_the_limit() {
        run_child("child_hidden_held_discard_past_the_limit");
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_undo_still_running_at_the_limit() {
        let Some(mut harness) = Harness::start("keep these words").await else {
            return;
        };
        shorten_discard_hold_limit();
        let session_id = harness.begin_session().await;
        discard(&harness, session_id).await;
        harness.hold_transcription();
        let state = Arc::clone(&harness.state);
        let handle = harness.handle.clone();
        let restore = tokio::spawn(async move {
            crate::dictation_discard::undo_discarded_dictation_for_sidecar(
                &state, &handle, session_id,
            )
            .await
        });
        harness.transcription_entered().await;
        tokio::time::sleep(SHORT_HOLD_LIMIT_PASSED).await;
        assert!(
            !harness
                .events()
                .iter()
                .any(|(name, _)| name == "window:hide-dictation-overlay"),
            "the limit leaves a running undo's pill alone"
        );
        harness.release_transcription();
        let restored = restore.await.unwrap().expect("undo");
        let text = restored["text"].as_str().expect("text").to_string();
        assert_delivered_once(&harness, &text).await;
    }

    #[test]
    fn the_limit_does_not_interrupt_a_running_undo() {
        run_child("child_undo_still_running_at_the_limit");
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_discard_then_new_dictation() {
        let Some(harness) = Harness::start("the newer words").await else {
            return;
        };
        let discarded = harness.begin_session().await;
        discard(&harness, discarded).await;
        let next = harness.begin_session().await;
        assert!(
            harness
                .state
                .dictation_session_tracker
                .lock()
                .await
                .discard_hold
                .is_none(),
            "a new dictation drops the held audio"
        );
        assert!(undo(&harness, discarded).await.is_err());
        let text = harness.stop(next).await.expect("stop the new dictation");
        assert_delivered_once(&harness, &text).await;
        assert_eq!(
            harness.transcriptions(),
            1,
            "the discarded audio was never processed"
        );
    }

    #[test]
    fn discard_then_a_new_dictation_drops_the_discarded_words() {
        let root = run_child("child_discard_then_new_dictation");
        assert!(next_launch_recovery(root.path()).is_none());
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_double_undo() {
        let Some(harness) = Harness::start("only once").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        discard(&harness, session_id).await;
        let (first, second) = tokio::join!(undo(&harness, session_id), undo(&harness, session_id));
        assert_eq!(
            [first.is_ok(), second.is_ok()]
                .iter()
                .filter(|ok| **ok)
                .count(),
            1,
            "{first:?} {second:?}"
        );
        let text = first.or(second).unwrap()["text"]
            .as_str()
            .unwrap()
            .to_string();
        assert_delivered_once(&harness, &text).await;
        assert!(undo(&harness, session_id).await.is_err());
        assert_eq!(harness.inserted().len(), 1);
    }

    #[test]
    fn a_double_undo_delivers_once() {
        run_child("child_double_undo");
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_undo_wrong_session() {
        let Some(harness) = Harness::start("mine only").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        discard(&harness, session_id).await;
        for wrong in [session_id + 1, session_id.saturating_sub(1), 0] {
            assert!(
                undo(&harness, wrong).await.is_err(),
                "session {wrong} refused"
            );
        }
        assert!(harness.inserted().is_empty());
        assert!(harness.history().await.is_empty());
        assert!(
            undo_on_offer(&harness, session_id).await,
            "a refused undo keeps the real one"
        );
        let text = undo(&harness, session_id).await.expect("undo")["text"]
            .as_str()
            .unwrap()
            .to_string();
        assert_delivered_once(&harness, &text).await;
    }

    #[test]
    fn an_undo_for_another_session_is_refused() {
        run_child("child_undo_wrong_session");
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_undo_after_focus_moved() {
        let Some(mut harness) = Harness::start("not here").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        discard(&harness, session_id).await;
        harness.focus(Some(8));
        let restored = undo(&harness, session_id).await.expect("undo");
        let restored_id = restored["sessionId"].as_u64().unwrap();
        let text = restored["text"].as_str().unwrap().to_string();
        assert!(
            harness.inserted().is_empty(),
            "the field check refused the insert"
        );
        assert!(
            harness.clipboard().is_empty(),
            "an undo never falls back to the clipboard"
        );
        let done = harness.states(restored_id);
        let done = done.last().expect("a terminal state");
        assert_eq!(done["phase"], "done");
        assert_eq!(done["outcome"], "error");
        assert_eq!(done["actions"], serde_json::json!(["paste", "copy"]));
        // Paste here and Copy work from the restored session's words.
        assert_eq!(
            recent_text(&harness, restored_id).as_deref(),
            Some(text.as_str())
        );
        assert_eq!(
            harness.history().await.len(),
            1,
            "saved like a normal dictation"
        );
    }

    #[test]
    fn an_undo_into_a_moved_field_shows_not_inserted_and_leaves_the_clipboard() {
        run_child("child_undo_after_focus_moved");
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_normal_stop_after_focus_moved() {
        let Some(mut harness) = Harness::start("not here").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        harness.focus(Some(8));
        let text = harness.stop(session_id).await.expect("stop");
        assert!(harness.inserted().is_empty());
        assert_eq!(
            harness.clipboard(),
            vec![text],
            "a normal stop still copies instead"
        );
        assert_eq!(
            harness.states(session_id).last().unwrap()["outcome"],
            "copied_instead"
        );
    }

    #[test]
    fn a_normal_stop_into_a_moved_field_still_copies_instead() {
        run_child("child_normal_stop_after_focus_moved");
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_discard_then_dismiss() {
        let Some(harness) = Harness::start("hidden").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        discard(&harness, session_id).await;
        harness
            .command("dismiss_dictation_overlay", serde_json::json!({}))
            .await
            .expect("hide");
        assert!(
            undo(&harness, session_id).await.is_err(),
            "a hidden pill offers no Undo"
        );
        assert_nothing_left(&harness).await;
    }

    #[test]
    fn hiding_the_discarded_pill_ends_its_undo() {
        run_child("child_discard_then_dismiss");
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_discard_before_capture() {
        let Some(mut harness) = Harness::start("never spoken").await else {
            return;
        };
        let session_id = harness.begin_session_without_audio().await;
        assert_eq!(discard(&harness, session_id).await["undoAvailable"], false);
        assert!(undo(&harness, session_id).await.is_err());
        assert_nothing_left(&harness).await;
        let aborted = harness
            .all_states()
            .iter()
            .filter(|payload| payload["outcome"] == "aborted")
            .count();
        assert_eq!(aborted, 1, "nothing to hold: the same outcome as cancel");
        assert_eq!(
            *harness.state.dictation_runtime_state.lock().await,
            DictationSessionState::Idle
        );
    }

    #[test]
    fn a_discard_with_nothing_captured_is_a_plain_cancel() {
        run_child("child_discard_before_capture");
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_discard_refused_once_committed() {
        let Some(harness) = Harness::start("already saving").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        harness
            .state
            .dictation_session_tracker
            .lock()
            .await
            .committed_session_id = Some(session_id);
        assert!(harness
            .command(
                "discard_dictation",
                serde_json::json!({ "sessionId": session_id })
            )
            .await
            .is_err());
        assert!(
            harness.state.audio_capture.lock().await.is_dictating(),
            "untouched"
        );
        harness
            .state
            .dictation_session_tracker
            .lock()
            .await
            .committed_session_id = None;
        let text = harness.stop(session_id).await.expect("stop");
        assert_delivered_once(&harness, &text).await;
    }

    #[test]
    fn a_dictation_already_being_saved_cannot_be_discarded() {
        run_child("child_discard_refused_once_committed");
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_discard_then_quit() {
        let Some(harness) = Harness::start("left behind").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        discard(&harness, session_id).await;
        assert_nothing_left(&harness).await;
        // The process ends here with Undo still on offer.
    }

    #[test]
    fn discard_then_quit_leaves_nothing_for_the_next_launch() {
        let root = run_child("child_discard_then_quit");
        assert!(next_launch_recovery(root.path()).is_none());
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_crash_while_transcribing() {
        let Some(harness) = Harness::start("crash").await else {
            return;
        };
        let discard_first = std::env::var("PLAINSONG_STOP_HARNESS_DISCARD").is_ok();
        let session_id = harness.begin_session().await;
        harness.hold_transcription();
        let state = Arc::clone(&harness.state);
        let handle = harness.handle.clone();
        let _stop = tokio::spawn(async move {
            stop_dictation_for_sidecar(&state, &handle, "manual", Some(session_id), None).await
        });
        harness.transcription_entered().await;
        if discard_first {
            discard(&harness, session_id).await;
        }
        harness.ready();
        loop {
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
    }

    #[test]
    fn a_crash_after_discard_does_not_bring_the_words_back() {
        let root = kill_child_when_ready("child_crash_while_transcribing", true);
        assert!(next_launch_recovery(root.path()).is_none());
    }

    #[test]
    fn a_crash_without_discard_still_offers_recovery() {
        let root = kill_child_when_ready("child_crash_while_transcribing", false);
        assert!(next_launch_recovery(root.path()).is_some());
    }

    // ── A late stop never touches the next session's checkpoint ─────────

    const HEADROOM_REFUSAL: &str = "Not enough verified memory headroom for native inference working buffers alongside other applications.";

    /// Session A is held in its recognizer and ended, by a discard then Undo
    /// or by a force-stop then a new dictation. The next session reaches its
    /// own recognizer, and only then does A finish. Returns the next
    /// session's stop, still held in its recognizer.
    async fn late_first_stop(
        harness: &Harness,
        undo_first: bool,
        fail_next: bool,
    ) -> tokio::task::JoinHandle<Result<String, String>> {
        // The steps are printed so that a child that hangs shows how far it got.
        let first = harness.begin_session().await;
        harness.hold_transcription();
        let state = Arc::clone(&harness.state);
        let handle = harness.handle.clone();
        let first_stop = tokio::spawn(async move {
            stop_dictation_for_sidecar(&state, &handle, "manual", Some(first), None).await
        });
        harness.transcription_entered().await;
        eprintln!("step: the first session is held in the recognizer");
        if fail_next {
            harness.fail_next_transcription(HEADROOM_REFUSAL);
        }
        let state = Arc::clone(&harness.state);
        let handle = harness.handle.clone();
        let next_stop = if undo_first {
            assert_eq!(discard(harness, first).await["undoAvailable"], true);
            tokio::spawn(async move {
                crate::dictation_discard::undo_discarded_dictation_for_sidecar(
                    &state, &handle, first,
                )
                .await
                .map(|value| value["text"].as_str().unwrap_or_default().to_string())
            })
        } else {
            harness
                .command(
                    "force_stop_dictation",
                    serde_json::json!({ "sessionId": first }),
                )
                .await
                .expect("cancel");
            let next = harness.begin_session().await;
            tokio::spawn(async move {
                stop_dictation_for_sidecar(&state, &handle, "manual", Some(next), None).await
            })
        };
        eprintln!("step: the first session was ended and the next one started to stop");
        harness.transcription_entered().await;
        eprintln!("step: the next session is held in the recognizer");
        assert_eq!(
            harness.checkpoint_files().len(),
            1,
            "the next session's audio is checkpointed"
        );
        // The first session was waiting longest, so it finishes first.
        harness.release_one_transcription();
        assert_eq!(first_stop.await.unwrap(), Ok(String::new()));
        eprintln!("step: the late first stop finished");
        assert_eq!(
            harness.checkpoint_files().len(),
            1,
            "the late stop left the next session's checkpoint alone"
        );
        next_stop
    }

    async fn late_first_stop_then_crash(undo_first: bool) {
        let Some(harness) = Harness::start("brought back").await else {
            return;
        };
        let _next_stop = late_first_stop(&harness, undo_first, false).await;
        harness.ready();
        loop {
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
    }

    async fn late_first_stop_then_failure(undo_first: bool) {
        let Some(harness) = Harness::start("brought back").await else {
            return;
        };
        let next_stop = late_first_stop(&harness, undo_first, true).await;
        harness.release_transcription();
        let error = next_stop.await.unwrap().expect_err("the recognizer failed");
        assert!(error.contains("kept for 24 hours"), "{error}");
        let dir = harness
            .data_dir()
            .join(crate::dictation_checkpoint::CHECKPOINT_DIRECTORY);
        assert!(
            crate::dictation_checkpoint::pending_dictation_recovery(
                &dir,
                std::time::SystemTime::now()
            )
            .is_some(),
            "the failed dictation can be retried now"
        );
        assert!(harness.inserted().is_empty());
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_late_discarded_stop_then_undo_crash() {
        late_first_stop_then_crash(true).await;
    }

    #[test]
    fn a_late_discarded_stop_keeps_the_undone_dictation_recoverable_after_a_crash() {
        let root = kill_child_when_ready("child_late_discarded_stop_then_undo_crash", false);
        assert!(next_launch_recovery(root.path()).is_some());
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_late_discarded_stop_then_undo_failure() {
        late_first_stop_then_failure(true).await;
    }

    #[test]
    fn a_late_discarded_stop_lets_a_failed_undo_keep_its_audio_for_retry() {
        let root = run_child("child_late_discarded_stop_then_undo_failure");
        assert!(next_launch_recovery(root.path()).is_some());
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_late_cancelled_stop_then_new_dictation_crash() {
        late_first_stop_then_crash(false).await;
    }

    #[test]
    fn a_late_cancelled_stop_keeps_the_next_dictation_recoverable_after_a_crash() {
        let root =
            kill_child_when_ready("child_late_cancelled_stop_then_new_dictation_crash", false);
        assert!(next_launch_recovery(root.path()).is_some());
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_late_cancelled_stop_then_new_dictation_failure() {
        late_first_stop_then_failure(false).await;
    }

    #[test]
    fn a_late_cancelled_stop_lets_a_failed_next_dictation_keep_its_audio_for_retry() {
        let root = run_child("child_late_cancelled_stop_then_new_dictation_failure");
        assert!(next_launch_recovery(root.path()).is_some());
    }

    // ── A cancelled undo request still finishes the dictation ───────────

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_cancelled_undo_request() {
        let Some(harness) = Harness::start("restored anyway").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        assert_eq!(discard(&harness, session_id).await["undoAvailable"], true);
        harness.hold_transcription();
        let state = Arc::clone(&harness.state);
        let handle = harness.handle.clone();
        let request = tokio::spawn(async move {
            Box::pin(crate::dispatch_command(
                &state,
                &handle,
                "undo_discarded_dictation",
                serde_json::json!({ "sessionId": session_id }),
            ))
            .await
        });
        harness.transcription_entered().await;
        // Electron's deadline or shutdown cancels the request.
        request.abort();
        assert!(request.await.unwrap_err().is_cancelled());
        harness.release_transcription();
        let deadline = tokio::time::Instant::now() + Duration::from_secs(30);
        while *harness.state.dictation_runtime_state.lock().await != DictationSessionState::Idle {
            assert!(
                tokio::time::Instant::now() < deadline,
                "the restored dictation never finished"
            );
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        let text = harness.inserted().first().cloned().expect("delivered");
        assert_delivered_once(&harness, &text).await;
    }

    #[test]
    fn a_cancelled_undo_request_still_finishes_the_restored_dictation() {
        let root = run_child("child_cancelled_undo_request");
        assert!(next_launch_recovery(root.path()).is_none());
    }

    // ── A discard never waits on the checkpoint write ───────────────────

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_discard_while_checkpoint_staging() {
        let Some(harness) = Harness::start("staged words").await else {
            return;
        };
        let session_id = harness.begin_session().await;
        harness.hold_checkpoint_staging();
        let state = Arc::clone(&harness.state);
        let handle = harness.handle.clone();
        let stop = tokio::spawn(async move {
            stop_dictation_for_sidecar(&state, &handle, "manual", Some(session_id), None).await
        });
        harness.checkpoint_staging_entered().await;
        let files = harness.checkpoint_files();
        assert!(
            files.len() == 1 && files[0].ends_with(".tmp"),
            "only the temporary file exists: {files:?}"
        );
        let discarded =
            tokio::time::timeout(Duration::from_secs(5), discard(&harness, session_id)).await;
        harness.release_checkpoint_staging();
        let discarded = discarded.expect("a discard does not wait on the checkpoint write");
        assert_eq!(discarded["undoAvailable"], true);
        assert_eq!(stop.await.unwrap(), Ok(String::new()));
        assert_eq!(harness.transcriptions(), 0);
        assert_nothing_left(&harness).await;

        let restored = undo(&harness, session_id).await.expect("undo");
        let text = restored["text"].as_str().expect("text").to_string();
        assert_delivered_once(&harness, &text).await;
    }

    #[test]
    fn a_discard_while_the_checkpoint_is_written_publishes_nothing_and_undo_still_works() {
        let root = run_child("child_discard_while_checkpoint_staging");
        assert!(next_launch_recovery(root.path()).is_none());
    }
    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_overlap_timing() {
        let Some(h) = Harness::start("timing sample").await else {
            return;
        };
        let mut times = String::new();
        for _ in 0..30 {
            let start = std::time::Instant::now();
            let id = h.begin_session().await;
            let capture = start.elapsed();
            let stop = std::time::Instant::now();
            h.stop(id).await.unwrap();
            times.push_str(&format!(
                "{} {}\n",
                capture.as_micros(),
                stop.elapsed().as_micros()
            ));
        }
        std::fs::write(h.root.join("timing"), times).unwrap();
    }

    #[test]
    #[ignore = "local synthetic timing probe"]
    fn overlap_timing() {
        let root = run_child("child_overlap_timing");
        println!(
            "{}",
            std::fs::read_to_string(root.path().join("timing")).unwrap()
        );
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_overlap_order() {
        let Some(h) = Harness::start("first sentence").await else {
            return;
        };
        let first = h.begin_session().await;
        h.hold_transcription();
        let stop = spawn_stop(&h, first);
        h.transcription_entered().await;
        let second = h.begin_session().await;
        assert!(h
            .command("discard_dictation", serde_json::json!({"sessionId": first}))
            .await
            .is_err());
        let next = spawn_stop(&h, second);
        wait_for_files(&h, 2).await;
        let third = h.begin_session().await;
        let last = spawn_stop(&h, third);
        wait_for_files(&h, 3).await;
        assert!(
            h.state.for_start(None).await.is_err(),
            "fourth capture refused"
        );
        assert_eq!(h.transcriptions(), 1);
        with_fake(|f| f.transcript = "second sentence".into());
        h.release_one_transcription();
        let a = stop.await.unwrap().unwrap();
        h.transcription_entered().await;
        with_fake(|f| f.transcript = "third sentence".into());
        h.release_transcription();
        let b = next.await.unwrap().unwrap();
        let c = last.await.unwrap().unwrap();
        assert!(
            a.to_lowercase().contains("first")
                && b.to_lowercase().contains("second")
                && c.to_lowercase().contains("third")
        );
        // The stop reply is the transcript. Insertion fits each continuation
        // to the same field by adding one space before the next sentence.
        assert_eq!(h.inserted(), [a, format!(" {b}"), format!(" {c}")]);
        assert_eq!(h.history().await.len(), 3);
        assert!(h.checkpoint_files().is_empty());
    }

    fn spawn_stop(h: &Harness, id: u64) -> tokio::task::JoinHandle<Result<String, String>> {
        let state = h.state.clone();
        let handle = h.handle.clone();
        tokio::spawn(async move {
            Box::pin(crate::dispatch_command(
                &state,
                &handle,
                "stop_dictation",
                serde_json::json!({"sessionId":id}),
            ))
            .await
            .map(|v| v["text"].as_str().unwrap().to_owned())
        })
    }

    async fn wait_for_files(h: &Harness, count: usize) {
        tokio::time::timeout(Duration::from_secs(10), async {
            while h
                .checkpoint_files()
                .iter()
                .filter(|f| f.starts_with("in-flight."))
                .count()
                != count
            {
                tokio::time::sleep(Duration::from_millis(2)).await;
            }
        })
        .await
        .expect("each released session has a checkpoint");
    }

    #[test]
    fn overlap_order() {
        run_child("child_overlap_order");
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_overlap_interleavings() {
        let Some(h) = Harness::start("original words").await else {
            return;
        };
        let scenario = std::env::var("OVERLAP_CASE").unwrap();
        let id = h.begin_session().await;
        match scenario.as_str() {
            "stop" => h.hold_checkpoint_staging(),
            "insert" => {
                with_fake(|f| f.hold_insertion = true);
            }
            "failure" => {
                h.fail_next_transcription("model fault");
                h.hold_transcription();
            }
            _ => h.hold_transcription(),
        }
        let first = spawn_stop(&h, id);
        if matches!(scenario.as_str(), "stop" | "insert") {
            h.checkpoint_staging_entered().await;
        } else {
            h.transcription_entered().await;
        }
        if scenario == "cancel_first" {
            h.command("force_stop_dictation", serde_json::json!({"sessionId":id}))
                .await
                .unwrap();
        }
        if scenario == "focus" {
            with_fake(|f| {
                f.focused_field = Some(DeliveryFieldFingerprint {
                    app_name: Some("Editor".into()),
                    app_bundle_id: Some("com.example.editor".into()),
                    pid: Some(5050),
                    ..field(8)
                });
                f.clipboard_count += 1;
            });
        }
        let second = h.begin_session().await;
        assert!(second > id);
        if scenario == "cancel_queued" {
            let waiting = spawn_stop(&h, second);
            wait_for_files(&h, 2).await;
            h.command(
                "force_stop_dictation",
                serde_json::json!({"sessionId":second}),
            )
            .await
            .unwrap();
            assert_eq!(h.checkpoint_files().len(), 1);
            let third = h.begin_session().await;
            let last = spawn_stop(&h, third);
            wait_for_files(&h, 2).await;
            assert_eq!(h.transcriptions(), 1);
            with_fake(|f| f.transcript = "last sentence".into());
            h.release_transcription();
            assert_eq!(waiting.await.unwrap().unwrap(), "");
            let a = first.await.unwrap().unwrap();
            let c = last.await.unwrap().unwrap();
            assert_eq!(h.inserted(), [a, format!(" {c}")]);
            return;
        }
        assert!(h
            .state
            .foreground()
            .audio_capture
            .lock()
            .await
            .is_dictating());
        if scenario == "stop" {
            h.release_checkpoint_staging();
        } else if scenario == "insert" {
            with_fake(|f| f.hold_insertion = false);
            h.release_checkpoint_staging();
        } else {
            if scenario == "discard" {
                assert_eq!(discard(&h, second).await["undoAvailable"], true);
                assert_eq!(h.checkpoint_files().len(), 1);
            }
            with_fake(|f| f.transcript = "another sentence".into());
            h.release_transcription();
        }
        let a = first.await.unwrap();
        if scenario == "discard" {
            let b = undo(&h, second).await.unwrap();
            let restored = b["text"].as_str().unwrap();
            assert_eq!(h.inserted(), [a.unwrap(), format!(" {restored}")]);
            assert!(undo(&h, second).await.is_err());
            return;
        }
        assert!(h
            .state
            .foreground()
            .audio_capture
            .lock()
            .await
            .is_dictating());
        let overlay = h.state.dictation_overlay_state.lock().unwrap().clone();
        assert_eq!(overlay.session_id, Some(second));
        assert_eq!(overlay.phase, "recording");
        with_fake(|f| f.transcript = "another sentence".into());
        let b = h.stop(second).await.unwrap();
        match scenario.as_str() {
            "failure" => {
                assert!(a.is_err());
                assert_eq!(h.inserted(), [b]);
            }
            "cancel_first" => {
                assert_eq!(a.unwrap(), "");
                assert_eq!(h.inserted(), [b]);
            }
            "focus" => {
                assert_eq!(h.inserted(), [b]);
                assert!(h.clipboard().is_empty(), "newer user copy must survive");
                assert_eq!(recent_text(&h, id), Some(a.unwrap()));
            }
            _ => assert_eq!(h.inserted(), [a.unwrap(), format!(" {b}")]),
        }
    }

    #[test]
    fn overlap_interleavings() {
        for scenario in [
            "stop",
            "insert",
            "failure",
            "cancel_first",
            "cancel_queued",
            "focus",
            "discard",
        ] {
            let root = crate::test_fs::TempDir::new("stop-overlap");
            let output = child_command("child_overlap_interleavings", root.path())
                .env("OVERLAP_CASE", scenario)
                .output()
                .unwrap();
            assert!(
                output.status.success()
                    && String::from_utf8_lossy(&output.stdout).contains("1 passed"),
                "{scenario} failed: {} {}",
                String::from_utf8_lossy(&output.stdout),
                String::from_utf8_lossy(&output.stderr)
            );
        }
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_overlap_crash() {
        crash_during_overlap(true).await;
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_overlap_live_crash() {
        crash_during_overlap(false).await;
    }

    async fn crash_during_overlap(released: bool) {
        let Some(h) = Harness::start("unfinished words").await else {
            return;
        };
        h.hold_transcription();
        let _first = spawn_stop(&h, h.begin_session().await);
        h.transcription_entered().await;
        let second = h.begin_session().await;
        if released {
            let _second = spawn_stop(&h, second);
            wait_for_files(&h, 2).await;
        }
        h.ready();
        std::future::pending::<()>().await;
    }

    #[test]
    fn overlap_crash() {
        for name in ["child_overlap_crash", "child_overlap_live_crash"] {
            let root = kill_child_when_ready(name, false);
            let first = next_launch_recovery(root.path()).unwrap();
            std::fs::remove_file(&first.path).unwrap();
            let second = next_launch_recovery(root.path()).unwrap();
            assert_ne!(first.path, second.path);
            assert!(first.bytes > 0 && second.bytes > 0);
            std::fs::remove_file(&second.path).unwrap();
            assert!(next_launch_recovery(root.path()).is_none());
        }
    }

    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "child process for the stop harness"]
    async fn child_overlap_release() {
        let Some(h) = Harness::start("previous sentence").await else {
            return;
        };
        let id = h.begin_session().await;
        let running = Arc::new(AtomicBool::new(true));
        h.state
            .dictation_session_tracker
            .lock()
            .await
            .capture_running = Some(running.clone());
        assert!(
            h.state.for_start(None).await.is_err(),
            "duplicate press during capture"
        );
        let admission = h.state.for_start(Some(id));
        tokio::pin!(admission);
        tokio::select! {
            biased;
            _ = &mut admission => panic!("cannot take the still live session"),
            _ = tokio::task::yield_now() => {}
        }
        h.hold_transcription();
        let stop = spawn_stop(&h, id);
        let new = admission.await.unwrap();
        assert!(
            !running.load(Ordering::Acquire),
            "the new press cuts the old release tail"
        );
        assert!(!Arc::ptr_eq(&h.state.audio_capture, &new.audio_capture));
        let second = h.begin_session().await;
        h.transcription_entered().await;
        h.release_transcription();
        let first = stop.await.unwrap().unwrap();
        assert!(new.audio_capture.lock().await.is_dictating());
        h.command(
            "force_stop_dictation",
            serde_json::json!({"sessionId":second}),
        )
        .await
        .unwrap();
        assert_eq!(h.inserted(), [first]);
        assert!(h.checkpoint_files().is_empty());
    }

    #[test]
    fn overlap_release() {
        run_child("child_overlap_release");
    }
}
