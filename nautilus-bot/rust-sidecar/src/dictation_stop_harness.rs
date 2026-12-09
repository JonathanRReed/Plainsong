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

pub(crate) async fn fake_transcription() -> Option<anyhow::Result<asr::TranscriptionResult>> {
    let (text, hold) = with_fake(|fake| {
        fake.transcriptions += 1;
        (fake.transcript.clone(), fake.hold_transcription)
    })?;
    if hold {
        TRANSCRIPTION_ENTERED.notify_one();
        TRANSCRIPTION_GATE
            .acquire()
            .await
            .expect("transcription gate")
            .forget();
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
        requested_provider: asr::AsrProviderType::TranscribeCpp,
        actual_provider: asr::AsrProviderType::TranscribeCpp,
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
        let options = models::DictationStartOptions {
            context_app_name: Some("Notes".to_string()),
            context_app_bundle_id: Some("com.example.notes".to_string()),
            focused_field_fingerprint: Some(field(7)),
            ..models::DictationStartOptions::default()
        };
        let session_id = claim_dictation_start_session(
            &self.state.dictation_runtime_state,
            &self.state.dictation_session_tracker,
            &self.state.dictation_start_options,
            &options,
            chrono::Utc::now().timestamp_millis(),
            DictationInsertionMode::Auto,
            false,
        )
        .await
        .expect("claim a session");
        *self.state.dictation_runtime_state.lock().await = DictationSessionState::Recording;
        if let Ok(mut overlay) = self.state.dictation_overlay_state.lock() {
            overlay.phase = "recording".to_string();
            overlay.session_id = Some(session_id);
        }
        self.state
            .audio_capture
            .lock()
            .await
            .begin_test_dictation_capture(session_id, &speech_samples(), 16_000);
        session_id
    }

    pub(crate) async fn stop(&self, session_id: u64) -> Result<String, String> {
        stop_dictation_for_sidecar(&self.state, &self.handle, "manual", Some(session_id), None)
            .await
    }

    pub(crate) async fn command(
        &self,
        method: &str,
        params: serde_json::Value,
    ) -> Result<serde_json::Value, String> {
        crate::dispatch_command(&self.state, &self.handle, method, params).await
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

/// Run one child scenario in its own process and directories. Returns the
/// root so the caller can look at what the child left on disk.
pub(crate) fn run_child(name: &str) -> crate::test_fs::TempDir {
    let root = crate::test_fs::TempDir::new("stop-harness");
    for dir in ["data", "config", "tmp"] {
        std::fs::create_dir_all(root.path().join(dir)).expect("child directory");
    }
    let test = format!("dictation_stop_harness::tests::{name}");
    let output = std::process::Command::new(std::env::current_exe().expect("test binary"))
        .args([test.as_str(), "--exact", "--ignored", "--test-threads=1"])
        .env(ROOT_ENV, root.path())
        .env("PLAINSONG_DATA_DIR", root.path().join("data"))
        .env("PLAINSONG_CONFIG_DIR", root.path().join("config"))
        .env("TMPDIR", root.path().join("tmp"))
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
}
