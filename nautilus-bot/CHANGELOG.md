# Changelog

All notable changes to Plainsong are documented in this file.

## Unreleased

## [0.9.0-beta.8] - 2026-12-09

- A new switch, Send saved words to cloud speech services in Settings >
  Dictation, lets you dictate with a cloud speech service without sending the
  words from your dictionary and snippets. It is on by default, so nothing
  changes until you turn it off. Speech models on this Mac keep using them.

- The dictation pill finishes the job where you are. When your words did not
  land it offers Paste here and Copy, and names your paste-last shortcut. While
  you speak it says which app it is listening for, and "Can't hear you" with
  the microphone's name when it hears nothing. It stays open while your pointer
  is on it. Discarding a dictation, with the pill, Escape or the menu bar, now
  shows Undo for a few seconds before the words are gone. The pill is larger so
  its text and buttons fit at every size and position.

- A new dark theme, Bole: a warm black with gold that shifts from shadow to
  highlight, and vermilion kept for things that went wrong. Small text is
  larger, faint text is stronger and field borders are visible in both themes.
  Animations and smooth scrolling respect Reduce Motion.

- Dictation keeps your words. Cleanup no longer turns "do not, er, send" into
  "do send", "Do not however send" stays one sentence, "replace no with yes"
  leaves "nobody" alone, and snippets with code or exact spacing are inserted
  exactly as saved while the words around them are still formatted. English
  punctuation words are no longer applied to other languages.

- Pasting protects your clipboard. Two pastes close together can no longer
  leave a dictation where your copied text was.

- Meetings keep what they have. A re-transcription that fails or runs out of
  memory keeps the earlier transcript and the saved audio, and says so. Quit
  asks before interrupting a transcription and no longer waits on a meeting
  that already finished. A meeting can start while an audio file converts.
  Exports no longer treat years and amounts beside a currency as phone numbers,
  and ask before replacing a file.

- Plainsong asks before it deletes. Shortening dictation auto-delete says how
  many dictations will go and asks first. Deleting a profile, a snippet or a
  meeting aside asks first. Unsaved profile, dictionary and snippet edits are
  no longer lost when you switch away, and loading a profile no longer turns
  off Translate to English.

- Backups and restores survive interruptions. A restore that is still copying
  is no longer stopped at 15 minutes, a cancelled restore puts your library
  back, and an interrupted backup cleans up after itself.

- Reset removes leftover recovery audio and migration snapshots, and a disk
  fault during setup can no longer remove the database key. "Recover last
  dictation" only ever deletes the dictation it shows.

- Hands-free dictation recovers after a failed dictation, a microphone change
  and sleep, and its idle monitor wakes a quarter as often. The menu bar offers
  Retry Audio Service when the audio service stops responding, and asks first
  if a dictation or meeting is open.

- Setup no longer locks while a model downloads, Option shortcuts register,
  first run asks for Accessibility, and fixing one permission no longer
  restarts setup. Download progress and errors stay on the model they belong
  to. Missing API keys are described in plain words.

- Lists stay on screen while they refresh, Home says when it could not load
  and offers Retry, error toasts can be closed and no longer pile up, and the
  command palette responds to the mouse. A fresh install shows one Inbox;
  recordings in the second Inbox move into it.

- Cloud speech services are described accurately: with one selected, your
  saved dictionary words and snippet triggers are sent with the audio. Calendar
  names, Contacts names and nearby-screen spelling never are. Settings shows
  the update channel a beta build actually checks.

- A dictation started from a link shows the pill and says so, and a meeting
  link always opens the consent sheet. A second launch during startup no
  longer opens two windows. Retrying a failed update stages it again.

- Updated openssl, serde_json, quinn and url to versions that fix published
  security advisories.

## [0.9.0-beta.7] - 2026-11-01

- The dictation HUD releases its waveform canvas when idle in minimal mode.

- Meeting recaps now quote what was said instead of rewording it. Each line
  is a whole sentence from the transcript with the speaker and time, grouped
  under Decisions, Action items, Unclear action items, Questions raised and
  Key points. Only fillers, repeated words and spoken headings are removed, so
  names, numbers, negations and conditions stay as spoken. A correction or
  retraction appears right after the sentence it changes. The local model only
  chooses which sentences to show; decisions and commitments Plainsong
  recognizes are always included. Your written notes can appear as quotes too.

- Action items are the meeting's own words too. Each one quotes the sentence
  that made the commitment, with who said it and when, followed by any later
  sentence that corrects or confirms it, so "by the 20th, or rather the 24th"
  or "Not the 21st, the 28th." is shown as said. The owner and due date appear
  beside the item only when the final sentence states them. When someone
  hands a task to someone else ("so Ravi should book it" / "Fine, I'll book
  it"), the item is listed as the new owner's and quotes the whole exchange.
  Two commitments in one sentence are two items. A commitment whose owner or
  restated value is in doubt is still listed, quoted and marked "Unclear in
  the meeting", with its owner left out when the meeting disputes it.
  Commitments whose condition, scope or latest version is unclear are quoted
  under Unclear action items in the recap instead of being listed.

- Recap and action-item corrections are read more closely: "I mean" between
  two dates, "make it the 19th" from another speaker, "Thursday no Friday",
  "by the thirty" and a split "But only if …" now attach to the right
  sentence, and a correction of a nearby number ("we need 3 coaches.
  Actually, make that 4") no longer makes an earlier decision unclear.

- Fixed missing updater configuration in macOS releases. Packaging now checks
  the app, DMG and ZIP before accepting a release.

- On 8 GB Macs, meeting search indexing can run while you are away under the
  same idle, power and pressure checks as notes. It releases idle speech and
  notes caches first and stops its search helper when you return. Keyword
  search stays available before meaning search finishes.

- The minimal meeting pill now has an expand button that restores the full
  notes card. Before, the smallest view could not be made larger again.

- Finalized meetings now store mic and call audio as compact 16 kHz, 16-bit
  FLAC by default, with no stored mix. Playback rebuilds the mix locally and
  masks mic asides before measuring levels or mixing. Existing finalized
  meetings convert through the resumable idle journal. Pending, failed and
  incomplete meetings keep full-rate audio. Saved transcripts never change.
  Re-transcribing or relabeling speakers in an older meeting uses its compact
  16 kHz audio, so results can differ slightly from the original. Settings
  reports completed space savings. Capture and first-pass ASR are unchanged.

- Dictate during a recorded meeting. Aside text stays outside meeting
  transcripts, notes, search, Ask and searchable dictation history. Show or
  delete asides in meeting review. Dictation audio has private 24-hour capture
  recovery, including during a meeting pause or with another microphone, even
  with History off. Mic-only WAV and FLAC exports silence aside spans.

- macOS releases the main window after two minutes hidden when its workspace
  can safely close, then restores its view when reopened. Editors, setup and
  unsaved changes keep the window alive. Dictation and meeting HUDs retain
  separate renderers. Reopening shows a lightweight workspace placeholder.
  Removed experimental memory flags after they increased hidden idle memory.
- Fixed lossless storage conversion for 44.1 and 48 kHz PCM16 recordings and
  stereo tracks. Existing meeting WAVs retry through the same background
  journal. Native-rate conversion and playback decoding preserve the saved
  track's rate, channels and samples. Finalized meetings use compact storage
  as described above. Capture rates are unchanged.

- Idle notes, cleanup, search and cached speech models release sooner under
  memory pressure. Warning releases idle models on 8 GB Macs; critical releases
  them on every tier. Active requests finish before idle release, and later
  requests reload models on demand.

- Search power checks now use native macOS counters instead of starting
  `pmset` while indexing.

- Call detection now checks running apps through native macOS APIs instead
  of starting AppleScript for every poll.

- Before a vault database schema upgrade, Plainsong keeps an encrypted snapshot
  with the same vault key and retains the two newest copies. Snapshot failure
  blocks the migration; a failed migration rolls back its transaction.
- macOS release tooling submits only the signed DMG, retries interrupted uploads,
  and builds updater ZIPs from the stapled app. Releases include a `SHA256SUMS`
  file for checking downloads. The next candidate still needs live Apple checks.

- Added separate, off-by-default Calendar and Contacts spelling switches in one
  section. Calendar hints use attendee and organizer names from the past week
  and next two days. Local meetings prioritize the current or next event;
  dictation favors today's, frequent and recent attendees. Spelling lists stay
  in memory, with no new saved attendee lists or cloud prompts.
  In the frozen 104-clip evaluation, name flags fell from 37 to 35; the
  untouched split stayed at 15. This misses the 50% name-recovery target.
  No names were introduced across 6,184 absent dictionary-term checks and
  16,810 optional-name checks. Added vocabulary-stage p90 was 30.5 ms over
  40 paired observations, including list construction.

- Automatic keeps CPU speech ready for 30 minutes on 8 GB Macs instead of
  two. Memory pressure and other local model work release idle speech sooner,
  including on Always. Explicit timers and Automatic on other speech routes
  retain their durations.
  Headless tests on a 24 GB M4 Pro, with the 8 GB tier simulated, measured
  17 to 21 MiB of idle helper physical footprint for Parakeet v3. Its resident
  set reached 1.22 GiB, including reclaimable model pages. For 10 seconds of
  audio, the first helper request after 5 minutes idle fell from 2,870 to
  205 ms; after 10 minutes, from 2,292 to 209 ms. The helper reloads when the
  30 minute timer expires.

- On 8 GB Macs, automatic meeting notes can use a smaller memory reserve
  after three minutes without keyboard or pointer activity, on AC or with
  at least 50% battery and Low Power Mode off. Notes pause when you return
  or memory pressure rises, and resume from finished chunks. Speech keeps
  priority.

- Voice now defaults to digits for money, percentages, clock times, dates,
  phone numbers, measurements, explicit versions and counts of ten or more.
  Zero to nine stay words in ordinary prose, such as "two people" and
  "one of the reasons". Existing explicit words preferences remain words;
  users who kept the old default inherit digits. Selecting words also spells
  out digits from the recognizer.

- Recap verification prefers complete passages over redundant word-row fragments.
  Unique partial evidence remains available.

- Summary retries omit detected capture-label prefixes from the writer's input.
  Verification keeps the original transcript and citations.

- Recaps reject invented agreement uncertainty, conditions moved between tasks
  and unsupported responsibility claims. Capture labels and source commentary
  cannot stand in for meeting facts.

- Recaps keep later task conditions even when the model cites an earlier
  statement. First-person prose must identify the speaker.

- Summary retries preserve accepted sentences and their citations. Only new
  sentences need another verification pass.

- Older meeting playbook IDs keep summary verification enabled. Short default
  recaps get one verified retry before source excerpts. Notes reject leaked
  response fields and record fallback reasons without logging transcript text.

- Added regression checks for verified prose, legacy playbooks and leaked
  response fields in meeting notes.

- Added the synthetic b21 packaged meeting capture to the notes fidelity eval,
  including its overlapping word rows and partial phrases.

- Kept dictation tracks convert to native-rate FLAC during idle time on macOS.
  Conversion verifies every decoded sample, preserves WAVs on failure, and
  resumes interrupted work. Vault audio remains encrypted.
- Privacy settings show meeting audio storage and compression savings, add a
  one-week retention option, and offer a confirmed audio-only cleanup. New
  settings propose three months of audio with transcripts and notes kept.
  Automatic deletion waits for confirmation and protects pending, failed and
  incomplete transcription recovery.

- Light-tier Macs prepare trusted CPU speech models on first use instead of
  switching to an installed GGUF while preparation is pending. CPU preparation
  can run at warning pressure when native memory admission allows it. GGUF
  fallback still requires its own admission and reports the engine used.

- Dictation keeps audio privately for 24 hours after a memory-headroom refusal
  and offers Recover last dictation, even with History off. Background notes,
  search batches and new live meeting chunks yield to the final dictation.

- Open the workspace without waiting for the startup scan of old dictation scratch files. Cleanup still starts at launch.

- Default local meeting summaries retain verified sentences and remove unsupported ones.
  Pruned summaries stay in review. Source excerpts remain a fallback when fewer
  than two supported sentences survive. Checks reject unsupported group
  attribution, conclusions and causal claims, and accept article and number-word
  differences without changing the retained text.

- Dictionary name rescoring now checks every pronunciation form and considers
  pronunciation and CTC spelling when choosing candidates. User terms need a
  positive acoustic margin over the exact words being replaced.

- Text-only dictionary matching uses pronunciation forms instead of interpreting
  foreign name spellings as English. This prevents Zimina from becoming Szymon.

- Dictation keeps preferred spellings such as McKenzie, LangChain and PyTorch
  when the recognizer splits them at a capital letter. This uses the session
  vocabulary and preserves the recognized letters and punctuation. Vocabulary
  rescoring also rejects a candidate when another term has at least as close
  a spelling and a better acoustic score.

- Phonetic dictionary matching keeps acronyms such as SQL instead of replacing
  them with similar terms such as SQLite.

- Local meeting notes now recover explicit commitments with their owners and
  dates. Summaries that still fail grounding use cited source excerpts.

- Added a headless synthetic meeting-notes fidelity eval for local models.

- Meeting notes now read interleaved microphone and system speech as phrases
  within each track, avoiding citation loops caused by fragmented word rows.
  The original transcript stays unchanged.

- Fixed updates stalling when macOS reports an app or staging folder through
  a filesystem alias or symlink. Updates still verify the app, payload and version.

- Dictation now gives stalled live text more time before transcribing the full
  recording. If that handoff or the following transcription fails, each recording
  stays private for 24 hours with a recovery action, even when History is off.

- First-run setup opens before background readiness checks finish. Startup
  also avoids loading the hidden Dictation view and delays warming its popup
  until the main window is interactive.

- Fixed resident meeting speech being refused at warning memory pressure.
  Memory sampling now retries failures, and admission errors identify pressure,
  unreadable counters, or the measured memory shortage.

- Short, formatted dictation answers now skip optional AI cleanup and keep the local formatter's exact text.

- Dictation now prepares the target app during audio finalization and avoids an unnecessary activation delay.

- Fixed the compact meeting popup hiding its title and controls, clipping warnings, and showing text from other windows.

- Speech diagnostics now keep the engine that actually ran, including
  Core ML on the CPU and the Neural Engine, instead of showing provider default.

- Meetings now wait and retry when there is not enough memory to transcribe.
  If memory stays low, transcription remains pending with a retry action.
  The recording and any partial transcript are kept.

- Fixed first-time Parakeet preparation failing when model metadata changes
  during loading. Changed files are checked against their pinned checksum,
  and a temporary file-identity failure retries once after one second.

- On Macs with less than 12 GB of memory (8 GB Macs), Parakeet speech now
  decodes on the CPU instead of the Neural Engine, in the same small helper
  process with the same model. Word error is unchanged: in a 2026-10-25
  measurement on a 24 GB M4 Pro, the CPU route scored 7.25% on the 98-clip
  dictation corpus, with identical transcripts on 95 of 98 clips, and decoded
  a 10-second clip in about 94 ms against 51 ms on the Neural Engine (about
  0.02x real time either way). The first model load takes about 4 seconds,
  with no compiler spike. The change is the memory: while the Neural Engine
  runs the model, macOS wires 600–900 MiB for it outside the app, which put
  dictation at 1,173–1,406 MiB against the 1 GiB budget these Macs plan for;
  on the CPU the model's mapped weights stay reclaimable by the system and
  dictation measured 529–546 MiB in three packaged runs on 2026-10-27. Macs
  with 12 GB or more of memory keep the Neural Engine.
- Fixed voice commands on macOS can select a unique phrase, replace or capitalise
  the selection, delete the last verified insertion or its last sentence, move
  to the field's start or end, and insert line or paragraph breaks without a
  text model. Each edit has guarded undo. Changed or secure fields and ambiguous
  phrases are refused. See [voice editing](docs/voice-edit.md) for limits.
- Added **Save notes to a folder** in Settings > Meetings, off by default.
  New finished meetings and later note or action-item edits can save as Markdown
  in a folder chosen through the native picker, with an optional transcript.
  Saves use a durable retry queue and keep externally changed files. Meeting
  review shows save status and Retry. Deleting a meeting keeps its published
  file unless you select **Delete the published file too**.
- Added an opt-in "Spell names from nearby text" setting for macOS dictation.
  A bounded Accessibility read extracts a session-only vocabulary from the
  target window. Local spelling correction uses close matches and, in code editors, exact spoken
  identifier components. Short names, ordinary words and ambiguous matches stay
  unchanged. Changes use the existing review and undo controls. See
  [nearby spelling](docs/nearby-spelling.md) for limits and verification status.
- Startup no longer hashes local models, and Plainsong no longer keeps any
  record of checked models on disk. Each run of the app hashes a model file
  against its pinned checksum the first time it loads it. A low-priority
  background check covers the current dictation and meeting speech models
  shortly after launch. A file that fails its check shows as not installed and
  offers the download again. In a 2026-10-24 sidecar test on a profile with 32
  installed models (about 2.9 GB), launch took about 37 ms instead of about
  840 ms, with 0.02 s of CPU instead of 1.5 s. The background check then
  hashed the 705 MB dictation model in about 0.32 s.
- On Apple Silicon with macOS 14 or later, choosing Download for Parakeet
  fetches only its Core ML build (632 MB, or 464 MB when the
  transcription language is English) and, when dictation can be English, a
  103 MB vocabulary model: about 735 MB, or 567 MB for English. The 739 MB
  file other Macs use downloads only if the Core ML build can't run on
  this Mac, in the background with progress in Settings > Models; dictation
  with Parakeet says it is waiting for that download and, like any dictation
  that couldn't be transcribed, keeps the recording for a retry when your
  History settings keep audio. The first dictation after the download prepares the model for
  the Mac — about 10 seconds once on most Macs, about 4 seconds on 8 GB
  Macs, where the model needs no Neural Engine compile — and the dictation
  window says "Preparing model" meanwhile. Nothing downloads before that click. If Parakeet is
  already on your Mac, the missing files download in the background, with
  progress in Settings > Models, and nothing already downloaded is removed.
- Plainsong uses much less memory on 8 GB Macs. On Apple Silicon, Parakeet
  speech runs in a small helper process: on the Neural Engine on Macs with
  12 GB or more of memory, and on the CPU below that. The speech model loads
  when you start dictating or recording. On Automatic it stays ready for
  30 minutes on Macs with less than 12 GB of memory (5 minutes below 20 GB,
  otherwise 10), and memory pressure or other local model work releases it
  sooner. In three 2026-10-27 runs of the whole packaged app on a 24 GB M4
  Pro simulating 8 GB, the app's processes peaked at 208–231 MiB idle,
  529–546 MiB dictating, 690–703 MiB recording a meeting and 1,202–1,322 MiB
  writing notes and indexing search afterwards, against budgets of 300 MiB,
  1 GiB, 1.5 GiB and 2.5 GiB. Below 12 GB the speech model runs on the CPU,
  so macOS holds no extra Neural Engine memory for it; on larger Macs the
  system's wired memory rose by 481–718 MiB while the model loaded in an
  earlier test. Simulation sets Plainsong's own choices, not a real 8 GB
  Mac's memory bandwidth or what other apps use.
- Meeting notes and search indexing wait until a call ends and run one at a
  time. On Macs with less than 20 GB of memory, starting a dictation or a
  meeting stops notes generation at once; the notes are finished when speech
  ends. A new meeting always starts, even while the last one is still being
  processed.
- On Macs with less than 12 GB of memory, dictation and live meeting
  transcripts no longer wait for 2 GB of free memory on top of the speech
  model while macOS reports normal memory pressure. Beside a call app, a
  browser and chat, such a Mac often has only 1–3 GB free, and loading the
  speech model was refused. Speech now keeps 512 MB free at normal pressure.
  A dictation on a speech model that is already loaded asks only for its
  own working memory. At raised pressure the earlier, larger margins still
  apply, and at critical pressure speech is still refused. Notes, search and speaker
  labels keep the full reserve.
- Built-in notes finish on the small Light model. Generation that starts
  repeating is stopped, what was finished is kept, and only the missing part
  is asked again. On four test meetings at simulated 8 and 16 GB, all 48
  Light and Balanced runs wrote notes. A 30-minute meeting took 73 s on Light
  and 169 s on Balanced; their notes kept 36 and 37 of 42 checked facts.
  Light is still weak at action items with both an owner and a date.
- When a summary can't be written, the meeting keeps the decisions, tasks,
  figures and names quoted from the transcript under "Summary couldn't be
  written", records why, and offers Retry.
- Text appears sooner after dictation. Plainsong asked about 16 times which
  app was in front before inserting, starting a process each time (257 ms in
  total); it now reads this from the system in under a millisecond. In our
  2026-10-24 benchmark harness (36 clips played through the speaker into the
  built-in microphone), the median end-to-end time fell from 1.50 s to
  1.07 s. About 65 ms of that came from a cheaper test trigger.
- Dictation checks the audio for names and terms from your personal
  dictionary, from Contacts when **Spell names from Contacts** is on (off by
  default; names only, read on this Mac), and from a built-in list. A word
  changes only when the audio matches the name closely. Your own names are
  also matched by how they sound in English, including accented and
  multi-word names. On synthetic held-out clips that the thresholds were
  tuned on, correct names and terms went from 63 to 69 of 94 with no new
  errors and no change to control clips. On a fresh set, the last matching
  step added one name (80 to 81 of 154) and changed nothing else. The
  built-in list alone made no measured difference to unseen names. The check
  adds about 7 ms and 8 MB.
- Sound-alike spelling leaves English pet forms of known names alone, so
  "Lindy" is no longer changed into a similar dictionary name.
- With numbers as digits, including the default Voice style, spoken money
  is written the way it is typed: "three point two million
  dollars" becomes "$3.2 million", "twelve hundred and fifty dollars"
  becomes "$1,250" and "ten to fifteen thousand dollars" becomes "$10,000 to
  $15,000". An ambiguous range stays in words.
- Times after a weekday ("Friday at 4.45") or in a paired time zone
  ("9.30am Pacific, which is 12.30 Eastern") are written with a colon.
  Labelled numbers such as "room 1230" stay as written.
- A list counted aloud ("number one, budget review, number two, …") becomes
  a numbered list in multi-line fields of apps Plainsong has no category for.
  kitty, Alacritty, WezTerm, Hyper, Tabby and Rio are treated as terminals.
- Spoken phrase swaps ("change Smith to Smyth") no longer carry the
  trailing full stop into the replacement. Voice Edit prepares its model at
  the start of a dictation again.
- Dictionary rules no longer match inside accented, combining-mark or
  right-to-left words, and a replacement keeps a literal `$1`. Cleanup that
  would change a percentage, operator, emoji, accent, email address or URL
  is refused.
- Links opened from the app are limited to fixed destinations, support
  bundles remove shorter credential formats and credential headers, and model
  downloads require HTTPS, including redirects.
- The meeting chooser shows 50 meetings at first and loads more on request,
  and its search matches equivalent Unicode spellings.
- Reset Everything also forgets the notes folder and its save queue. Files
  already saved there stay.

The measurements below describe their dated test runs, not every recording or
Mac. See [beta.7 evidence](docs/evals/beta7-evidence.md) for datasets, counts,
conditions, source receipts and limits.

### Accessibility and permissions

- Setup keeps keyboard focus inside the dialog. Model choices, saved prompts,
  downloads, and meeting answers now report their names and status to screen readers.
- Error and follow-up notifications stay visible until dismissed.
  Confirmations pause while hovered or focused. Failed audio and calendar
  checks offer a retry.
- A missing or unverified speech model says so in plain words and points to
  Settings > Models.
- Accessibility status reflects the current macOS grant, including revocation
  after a successful insertion. Past insertion success stays in diagnostics.

### Privacy

- Opening Models or Search & AI no longer fetches every configured cloud
  provider's model list. Choose a provider, save its key, or use Refresh models
  to load that provider's catalog.
- The privacy document now explains model and executable downloads, provider
  catalogs, ChatGPT sign-in and account storage, Gemini audio cleanup, Apple
  speech assets, and calendar access and meeting metadata.
- Selected-text actions from the command palette now run only after a click or
  key press in the focused Plainsong window, and each request is admitted
  once.
- Reading the selection for a selected-text action puts back every type on the
  clipboard, including items a password manager marked private, and leaves a
  newer copy you made in the meantime alone.
- Support bundles keep only approved settings. Custom prompts, other free text
  and every absolute path, file URL and volume name are removed.
- The audit log no longer records export file names, recording paths,
  imported file names or auto-generated meeting titles. It keeps the format
  and a size or length instead, and removes those fields from older entries
  at launch.
- Turning off "Suggest meetings from your calendar" now stops Plainsong
  checking and reading the calendar until you turn it back on. Before, it
  only hid the meeting cues. The choice is saved in settings.

### Dictation

- New installs on Apple Silicon use the newer Parakeet build for dictation.
  On 630 real-speech clips tested on October 21, pooled word error rate was
  6.32%, against 7.59% for the older build. Peak memory was about 1.7 GB
  against 2.4 GB in that busy-host run. The older build stays inside the app as a fallback
  and is no longer listed as a second "Compatible" model. Existing installs
  on it switch at launch once the newer build is downloaded, with a one-time
  notice. Until then Settings > Models offers a download and switch action
  (about 735 MB on macOS 14 or later, 739 MB on earlier versions). Nothing downloads without that click. Any other model you chose stays.
- The microphone starts opening when you press the shortcut, while the
  speech model loads. The menu bar says "Opening microphone…" until
  recording starts, then "Listening". Audio spoken before the microphone
  opens can still be missed.
- With Keep the model warm enabled, Plainsong attempts to load the speech
  model at launch when memory permits. Pressing the shortcut also starts
  loading it. A cold load can still delay transcription.
- The hidden dictation pill no longer redraws in the background. An October
  22 packaged beta.7 candidate averaged 0.33% total CPU over 20 idle samples
  taken one second apart after a 30-second warm-up. This is one candidate's
  result.
- At warning-level memory pressure, a dictation you are waiting on can
  still run if measured free memory covers it plus a reserve for other
  apps. Critical pressure or an unknown memory state still refuses it.
  Background warm-ups and other optional work wait.
- On Apple Silicon at normal memory pressure, built-in AI cleanup now
  reserves one eighth of physical memory for other apps, between 2 and
  6 GiB, instead of a fixed 6 GiB. Raised or unknown pressure keeps the
  6 GiB reserve. This is an admission rule, not measured memory use. When
  cleanup is refused, Plainsong inserts the local text unchanged.
- Hands-free reuses the running microphone and its buffered trigger audio.
  This reduces the risk of losing the start of a dictation.
- Dictionary rules can replace phonetic matches, such as "Superbase" with
  Supabase. When field context is enabled and available, names in the
  focused field can also guide local correction. Recognition and matching
  can still miss a name.
- Spoken corrections resolve without AI: "v2, no wait, v3" keeps v3.
  "config underscore v3 dot yaml" becomes `config_v3.yaml` in code editors.
  "Invite Carlos, I mean Carla" keeps Carla, and "to 4:30, no wait, to five
  o'clock" keeps five o'clock. An apology ("I told Dana, sorry, Sam") is
  left as you said it.
- Spoken clock times read as times: "from 445 to 315" becomes 4:45 to 3:15
  when the sentence is about scheduling. A recognizer's "6.30pm", "4.45 EST"
  or "the meeting from 3.15 to 4.30" is written with a colon; any other
  decimal, such as a price, version, lab value or quote, stays as it is.
- German, Spanish, French, Italian and Portuguese dictation no longer get
  the English cleanup rules: German "um" and Portuguese "um" are kept, and
  Italian "i" is not capitalized. Your language setting, when it is not
  automatic, decides this.
- Ordinals and "oh" numbers are only written as digits when the reading is
  certain: "the 563rd night" and "21st century", but "three hundred and
  twenty second graders" stays in words. "it's eleven oh five" becomes
  11:05 and "flight fifteen oh eight" becomes flight 1508.
- "Pounds" becomes "£" only when the sentence is about money, so "The
  patient weighs one hundred and five pounds" stays a weight. A number is
  written as digits only when the whole phrase can be ("two thirds of a
  cup" and "one twenty over eighty" stay in words). A short German or
  Portuguese dictation keeps its "um", and a filler you are talking about
  ("Please write um exactly") is kept by local and AI cleanup alike. A
  short email ("Hi Sam, approved. Best, Jordan.") gets its sign-off on its
  own lines.
- An email sign-off joined by a comma ("..., best, Jordan") is laid out on
  its own lines, and TextEdit and Pages count as documents for lists and
  paragraphs.
- Cleanup checks for changes to filenames, flags, casing, questions, prices
  and applied dictionary spellings. A rejected rewrite keeps the source
  text. These checks do not catch every possible change. Turning Remove
  filler words off now applies to AI cleanup too.
- Statements are no longer turned into questions.
- In email, notes and task apps, a spoken list ("three things: first...,
  second..., and third...") becomes a numbered list, "new paragraph"
  said after a sentence starts one, and long dictation breaks into
  paragraphs. Emails get the greeting and sign-off on their own lines.
  Chat apps get a numbered list only when you announce it ("three things:
  first..."), and nothing else. AI prompts, code editors, terminals,
  single-line fields and fields Plainsong cannot identify get no added line
  breaks. Format for destination app turns this off.
- Local cleanup no longer adds a comma before "so far" or "for you"; a
  comma before "and", "but", "or" or "so" now needs a full clause on both
  sides, and none is added inside an "if" or "unless" condition.
- The experimental Parakeet GGUF route now loads when there's as much free
  memory as the standard Parakeet route needs, and it no longer marks
  non-English dictation as English.

### Inserting text

- The success sound and filled pill now mean a verified insert. Clipboard
  and preview results use a neutral sound; refused or failed inserts use
  the failure sound, including when a newer clipboard was preserved.
- Slow dictation says it is still processing, without promising the words
  are safe if the app quits.
- Plainsong notices when an app didn't take a paste, says it couldn't
  confirm the text, and leaves it ready to paste.
- When an automatic insert falls back to the clipboard, the popup says
  "Copied, press ⌘V" rather than reporting success.
- Optional per shortcut: press Return after the text is confirmed in the
  same field, for chat and AI prompt boxes. Off by default.
- Dictated text is marked so clipboard managers skip it.
- Paste works on Dvorak, AZERTY and other keyboard layouts.
- Escape cancels while the model is loading and while a shortcut chord is
  still held; the popup has a Cancel (discard) button.
- Paste last result always pastes your newest finished dictation.
- A microphone that disconnects mid-dictation is reported.
- Quit waits for a dictation that is still being processed, for as long as
  it takes, and asks what to do: wait, copy the words and quit, or discard
  the dictation. Before, a quit went ahead after 30 seconds and could drop
  the words of a long dictation.
- When you stop a dictation, its audio is kept in one private file until
  the result is recorded. If Plainsong closes before then, the next launch
  offers "Recover last dictation": it transcribes the audio again and shows
  the words with Copy and Discard. Nothing is pasted for you. A dictation
  that was still recording when Plainsong closed is not covered.
- If an insert fails after you copied something else, your copy is kept and
  the pill says "Clipboard kept". Before, the dictation could replace it.
- When Plainsong couldn't identify the field you dictated into, the words
  now go to the clipboard like any other failed insert.
- An app you quit while your words were being processed is no longer
  reopened to receive them; the words go to the clipboard instead.
- "Listening" and the start sound wait for the first audio from the
  microphone. With AirPods the sound plays about 0.3 seconds later, and
  about 1.2 seconds later with other Bluetooth headsets, so the headset
  doesn't swallow it.

### Learning and setup

- After you fix a word in another app, Plainsong offers to learn it with one
  click and shows what the rule will change. Nothing is learned without your
  approval, and Undo is available.
- Setup leads with the recommended model, finishes with "Start dictating",
  and recovers from a memory refusal by offering a smaller model.
- The speech step lists every other model this Mac can run right under the
  recommended one, one line each with what sets it apart and its size, so
  there is no "Choose another model" click. Experimental models stay in
  Settings. Settings > Models lists the same models in each task, with the
  recommended one first, and keeps only experimental models and cloud
  services behind "Show more".
- The Balanced preset is gone: on every Mac it would have been the same
  Parakeet v3 as Recommended.
- Setup offers to mute other audio while you dictate.

### Meetings

- A meeting that crashed in its first seconds now keeps its audio. At the next
  launch, or when you re-check a meeting's audio, Plainsong repairs the
  recording's header from what is on disk, including audio written after the
  last save point.
- In a Me + Them meeting, if one track stops saving, the other tracks keep
  recording and Stop saves the meeting instead of leaving it in an error.
  The meeting says which source failed and what was kept.
- Renaming a speaker you had confirmed as a remembered voice, choosing a
  different voice for them, or saying "Not them" now removes the sample that
  confirmation added and recalculates that voice.
- Call notifications have a Record action that opens meeting consent with
  the detected call filled in. Clicking the body opens Recordings.
- Quitting while a meeting is still being transcribed asks first: wait for
  the transcript, or quit and transcribe it later. The audio is already
  saved, and the next launch offers Retry transcription. Before, the quit
  ended the transcription without a word.
- You can type in Live notes in the meeting window: click the notes box, or
  choose Type Live Notes from the menu bar. The window lets go of the
  keyboard when you leave the notes, and starting a dictation never moves
  focus to it.
- Me + Them now records the other people on a call when you wear
  headphones, AirPods or a headset. On macOS 14.7 or later Plainsong records
  your microphone and all audio playing on the Mac, including other apps
  and notification sounds, as two separate tracks. Switching between
  speakers, headphones and AirPods no longer needs a new check. If the
  meeting audio stops arriving or changes format mid-meeting, Plainsong
  reopens it. Before, it listened only to the default output and refused
  most headsets, so with headphones on only your side was recorded. No audio driver or extra app is needed; BlackHole
  still works as an advanced option on older macOS.
- macOS asks for "Screen & System Audio Recording" only when you choose
  Allow meeting audio, in setup or when starting a meeting. The check is
  silent: Plainsong no longer plays a test tone through your speakers. If
  macOS has blocked it, Plainsong says so and offers Open System Settings.
- Choosing Me + Them now says plainly that it records every sound the Mac
  plays during the meeting, music, videos and notifications included, in
  the meeting start dialog, Settings and setup.
- The live meeting window shows two levels, "You" and "Meeting audio", so
  you can see that both sides are coming through. If no sound at all has
  arrived from the Mac after ten seconds, the meeting audio level says
  "Unverified: no sound yet" instead of looking like a quiet call.
- If the meeting audio stops arriving mid-meeting (the Mac sends pure
  digital silence, which a quiet call does not), the meeting window says
  "Meeting audio stopped arriving" after 30 seconds. Plainsong checks the
  permission again first: if macOS withdrew it, the warning says so and
  points to Privacy & Security.
- In long meetings the microphone and meeting audio tracks stay in step:
  Plainsong corrects the small clock difference between the two devices,
  so the two sides no longer drift apart as a call goes on.
- Without headphones, the far side heard through your microphone no longer
  shows up a second time as your own words. A microphone line is set aside
  only when its words are exactly the other side's words, at an echo's
  timing, and the recording shows the microphone following the speaker; a
  changed word, number, amount, name, condition or "not" keeps it, and so
  does repeating someone on purpose. Set-aside lines are left out of the
  transcript text, search and summaries but not deleted: the meeting view
  lists them under the transcript with a Show button.
- New installs on Apple Silicon use the same Parakeet download for
  dictation and meetings. In five AMI meetings, about 131 minutes, tested on
  October 21, the newer build had 23.0% word error rate on headset audio
  against 30.4% for the older build, and 28.0% against 37.6% on room audio.
  Peak memory was 1.0-1.1 GiB against 2.0-2.2 GiB. These were recorded-audio
  harness tests. A meeting slot on the older Parakeet v3 build moves with
  dictation once the newer build is downloaded; any other meeting model
  stays. Choosing another meeting-capable model during setup records
  meetings with that model instead, and until the newer build is downloaded,
  meetings use the older build when it is on the Mac.
- A meeting recorded while the Mac is short of memory waits for memory to
  free up, up to ten minutes per meeting, and says it is waiting. If memory
  is still short after that, the transcript is marked incomplete, the audio
  is kept, and Retry transcription can finish it later.
- The older Parakeet build now provides word timestamps. On the AMI test
  recordings the median timestamp error was 70 ms, with a 180-200 ms 90th
  percentile. Timestamps help align speaker labels but do not ensure the
  label is correct.
- ECAPA speaker labelling folds very small clusters into larger ones. On
  five AMI meetings with four speakers each, it found 3-5 speakers on headset
  audio instead of 60-183. A separate synthetic guest test kept a ten-second
  guest. Similar voices can still merge. Relabelling attempts to preserve
  the names you gave the voices.
- Fewer words are left without a speaker. A word where two people's turns
  overlap goes to the turn it sits deeper inside, and a word just outside a
  turn goes to the one speaker beside it. Across 16 AMI headset recordings
  tested on October 21, unlabelled aligned words fell from 6.5% to 0.6%.
  Correct labels rose from 88.6% to 92.6%; wrong labels rose from 4.9% to
  6.8%. Filling gaps can assign a word to the wrong person.
- Speaker labelling is no longer skipped silently. It waits out a memory
  shortage like transcription does, and if it still cannot run, Plainsong
  says why when the meeting finishes and how to try again.
- New local speaker model: pyannote community-1, with no fixed speaker
  count. On October 21 AMI tests, correct labels on aligned headset words
  were 93.2% against ECAPA's 92.7% on five meetings and 92.5% against 92.6%
  on eleven held-out meetings. On the first five room recordings, correct
  labels were 91.5% against 90.0%, and wrong labels 8.0% against 9.0%.
  It kept a guest who spoke for ten seconds; on one meeting it merged two
  similar voices. New installs on Apple Silicon, and Reset everything on this device, start on it;
  existing installs keep their speaker model and can choose it under
  Settings > Meetings > Speaker model (a 33 MB download).
  Remembered voices work with it through its own voice signatures; voices
  remembered with another model are kept, and Settings says which ones the
  model that will actually run cannot match. Model by pyannote, CC BY 4.0.
- Meetings never download a speaker model on their own. The meeting step of
  first-run setup names the speaker model and its size beside the meeting
  speech model, and one Download click fetches whichever of the two is
  missing; skipping meetings downloads neither. If the selected speaker model is missing, a meeting
  uses another one already on the Mac (pyannote community-1, then
  ECAPA-TDNN, then any other) and says which. With none, the meeting is
  saved without speaker labels, says so, and offers a Download button for
  the model, after which Label the speakers works on that meeting.
- Two downloads of the same model file, such as one from Settings and one
  from a meeting, no longer write over each other: the second waits for the
  first and uses its file.
- A long meeting's speaker labelling no longer makes a dictation you finish
  meanwhile fail: it hands the speech runtime to the dictation between
  steps and carries on afterwards.
- Relabelling a meeting's speakers, or transcribing the meeting again,
  clears every voice signature the earlier run left, whichever model ran,
  and keeps only the new run's. Earlier signatures no longer stay under
  speaker numbers that may now belong to someone else, or outrank the new
  ones when Plainsong suggests a name.
- Summary checks flag some unsupported names and statements for review.
  These checks can miss errors. Review the transcript before relying on
  a summary.
- Record a Meeting… in the menu bar (and plainsong://meeting/start) opens
  the consent sheet from any view, not only when Meetings is showing.
- The menu bar shows a paused meeting as paused, with a clock that leaves
  paused time out, and follows a new meeting started while the last one
  is still being transcribed instead of showing "Finishing" with Stop
  disabled.
- A mic-only meeting whose microphone is unplugged or drops out is stopped
  and saved, with a notification, instead of recording nothing until you
  press Stop. A meeting stopped before any audio was recorded is removed
  and the app says nothing was recorded, instead of leaving an error row.
- A meeting that will not start says why: a meeting-audio problem or a
  full disk is no longer reported as a disconnected microphone, a locked
  vault no longer asks for the consent notice, and a backup or dictation
  in progress no longer reads as "a meeting is already being recorded".
  The fix (Open Microphone settings, Unlock vault, Review models) is
  offered inside the consent dialog.
- Editing a long speaker turn keeps the turn's full time span, so playback
  highlighting, jump-to-time and subtitles stay right.
- Markdown, plain-text and Word exports use the speaker names you set (and
  Me / Them), and unnamed speakers keep their own number. Export files
  are never hidden by a title that starts with a dot.
- Re-transcribing a meeting no longer puts the old names on whoever the new
  run numbers the same; Me and Them keep theirs.
- Deleting a meeting also forgets the voice samples it taught remembered
  voices.
- Speaker suggestions appear as soon as a meeting's speakers are labelled,
  and a finished meeting with no speech says so instead of promising a
  transcript.
- Meeting errors, notes failures, speaker-labelling failures and
  speaker-model download failures are said in plain words with a next
  step, without model or audio-system internals. Ask's setup help points
  to Search & AI instead of a terminal command.
- Screen readers hear the meeting chip's phase changes, focus returns to
  the meeting list after a delete, and old notes failures no longer fire
  an alert per row.
- Ask questions are no longer written to the audit log.

### Searching past recordings

- Ask can find a passage that says the same thing in other words, with a
  search model built into Plainsong. No Ollama or account is needed, and
  your transcripts, questions and the index stay on your Mac. Choose it in
  Settings > Search & AI; new installs start with it selected, and the model
  (EmbeddingGemma 2, Apache-2.0, about 346 MB) downloads when you click
  Download. Until then, Ask matches words. Existing installs keep word
  matching. Google asks that EmbeddingGemma 2 be used in line with the Gemma
  Prohibited Use Policy, which Settings links beside the model.
- In an October 21 retrieval test using 98 hours of English AMI reference
  transcripts with candidate sources filtered by project, the default model
  returned a relevant passage in the top five for 75.0% of 124 hand-written
  questions, against 53.2% for word matching over the same passages. This
  measured meaning search alone, not Ask's combined ranking or its answers.
- Two other built-in models are offered: Qwen3 Embedding 0.6B (Apache-2.0)
  and EmbeddingGemma 300M (77.4% in the same test). EmbeddingGemma 300M comes
  under the Gemma Terms of Use, so Plainsong downloads and runs it only after
  you accept those terms and the Gemma Prohibited Use Policy in the app; it
  records the acceptance with its date. Ollama stays available for your own
  model, with three suggested models and a custom name.
- Search now indexes passages of about a hundred words. Meeting transcripts
  store one row per word, so meaning search used to compare single words
  and Ask received single words as its sources.
- New and edited recordings are indexed in the background, four passages
  at a time. Each batch waits until dictation, recording, meeting
  transcription, speaker labelling and summaries, and Ask or cleanup have
  been quiet for 3 seconds, and indexing stops in Low Power Mode or on
  battery below 20%. In the October 21 standalone indexing test, the default
  model processed 11,123 passages at 18.5 passages per second, or 6.1 seconds
  of processing per hour of reference transcript. This excludes background
  scheduling and does not predict completion time while you use the Mac.
- Ask combines meaning and word matches, so exact names and numbers (an
  order number, a surname) still surface, and recordings not yet indexed are
  searched by words.
- With word matching, Ask now reads the passage around each matching word
  instead of the word alone.
- Search-model downloads can be cancelled, any downloaded search model can
  be removed in Settings, and Rebuild re-indexes in the background.

### Dictation review and recovery

- Compare cleaned-up dictation with the original, restore individual passages,
  undo revisions, preview styles and save edits. Words that cleanup removed
  show struck through in the review, so "Tuesday. No wait, Wednesday" reads
  as a correction instead of an empty slot.
- Cleanup checks now cover more changes to negation, conditions, uncertainty,
  counted items and financial values. Rejected rewrites keep the source text.
- Recover unfinished edits and retry failed delivery from the retained text.
- Hide standalone empty-audio markers from live dictation previews.
- Stop live previews before final dictation processing. A stalled preview
  offers retry without starting a conflicting decode.
- Review correction suggestions before adding dictionary rules. Capturing
  corrections in other apps is optional and requires your permission.
- Choose Right Command or Right Option for hold or toggle dictation. Enable
  double-tap locking separately from the existing single-tap option.

### Meeting capture and review

- Recover failed final-note saves without replacing newer notes. AI drafts
  remain separate from your original notes.
- Open cited transcript evidence from meeting notes, browse occupied
  five-minute sections, filter speakers and jump to timestamps.
- Keep capture-loss warnings visible in meeting review and document exports.
  Subtitle exports explain that they contain saved timed cues only.
- Search older meeting transcripts. Concurrent transcript saves check for
  newer manual edits before writing.

### Models and privacy

- Two optional English alternatives in Settings > Models for dictation and
  meetings. Fluid Speech Mini by FluidVoice produced fewer stray words with
  nearby talkers in synthetic audio tests, but left more real-speech clips empty
  and made more critical errors in dictation tests than Parakeet v3, and can
  miss very short replies.
  Underdog Bark 3.0 Pro by Conway Research did better on short distant-microphone
  meeting clips in our tests; whole-meeting differences were within test
  variation, and dictation may lose capitals and punctuation. Neither is a
  default. Other transcription languages use Parakeet instead. The optional
  models download from Plainsong's GitHub release.
- Parakeet v3, Whisper base.en and Cactus Whistle use adaptive memory admission
  on Apple Silicon, with a reserve for other applications and verified memory
  pressure. Moonshine's short-dictation path also uses measured memory
  allowances. Other runtimes retain the conservative reserve.
- Built-in notes, Ask and S1 cleanup now use a separate local text helper.
  Notes offer Light, Balanced and Best, preselected from memory capacity.
  A saved choice takes priority. Light defaults to rules-only dictation cleanup;
  S1 is optional and loads on demand.
- In 18 admitted fixture runs on a shared 24 GB M4 Pro, with simulated 8 and
  16 GB capacities, helper-plus-sidecar peak bounds ranged from 0.473 to
  1.352 GiB. Light's maximum was 0.586 GiB. These exclude Electron and
  retained capture memory; the whole-app figures under Unreleased cover
  them. [Notes helper evidence](docs/evals/notes-helper-2026-10-23.md)
  records the cases, times, source manifests and limits.
- Long notes preserve speaker turns and source identities while summarizing
  in parts. Missing material source details remain as timestamped quotes.
  Unsupported details get review flags. Generated notes can still misstate
  a supported fact or miss a correction, so the quoted source stays available.
- Memory-waiting notes retry with backoff and survive restart. Canceling a wait
  stops future attempts and an active retry, and writes nothing afterwards. Apple on-device notes are available as an option
  when supported, but live generation was not admitted on the shared test host.
- Moonshine uploads native attention data in bounded slices. This avoids a
  full-size duplicate buffer; it does not fix omissions in longer recordings.
- Model choices warn about observed long-recording failures in experimental
  Moonshine and Qwen routes. Parakeet remains the recommended choice.
- Whisper checks recording-buffer memory before decoding audio.
- Search and filter model choices by task, hosting and readiness. Installed
  files and a working model are shown separately.
- Microphone and calendar permission descriptions explain optional cloud
  processing. Ollama setup distinguishes local models from cloud models.
- Removed the unreleased groundwork for a paid tier. Plainsong has no paid
  tier.
- The ERes2NetV2 speaker model is turned off while its license is
  unresolved. Plainsong no longer offers, downloads or runs it. Meetings set
  to use it run pyannote community-1 or another downloaded speaker model and
  say so; with none downloaded they are saved without speaker labels, as
  before. An earlier download stays on your Mac until you remove it in
  Settings > Meetings.

### Dependency security

- Update JavaScript and Rust dependencies to address reported advisories.

### Interface

- The microphone meter follows your voice and respects reduced motion and
  high-contrast settings.
- Longer AI tasks show what is running. Questions stay visible while Plainsong
  searches your meetings.

### Onboarding
- First-run choices include Parakeet v3, Whisper base.en, experimental Cactus
  Whistle and Moonshine Streaming Medium, and Whisper Large Turbo. Cactus
  requires Apple Silicon and supports up to 30 seconds per dictation. Existing
  ready configurations are preserved.
- Practice unlocks its controls when capture stops, fails or is cancelled from
  another window. Late results cannot overwrite a retry.
- Download completion is shown separately from verified practice. Memory
  refusals explain how to retry.
- Setup describes local meeting-model installation and History retention
  without assuming either is already configured.
- Microphone checks request macOS access before opening capture. A stalled
  check offers retry after 30 seconds and releases late microphone streams.
- Setup shows a successful system-audio test even while a model or microphone
  still needs attention.
- Shortcut and meeting-note choices support arrow-key navigation. Step changes
  no longer move focus away after you start using a control, and closing setup
  returns focus to the control that opened it.
- Meeting setup reads as three plain rows (the speech model, your voice,
  the other people on the call) instead of raw diagnostics; the details are
  one click away for support. A model that is not downloaded yet is a normal
  state, not a warning.
- "Skip meetings" goes on to the Ready summary instead of closing setup, and
  Ready says honestly what is and is not set up.
- The meeting notes step offers Plainsong's built-in text model on any Mac
  that can run it, with its name, download size and the memory it needs, and
  downloads it only when you click Download text model. "Transcripts only, no
  automatic notes" is its own choice. The meeting step shows the total
  download size, including the notes model when it is chosen, before anything
  downloads.
- Download sizes read in MB and GB, the practice dictation says plainly when
  it needs the model first, the shortcut cards line up, and the header says
  Setup.

### Fixes from hands-on testing
- Quit can finish after a renderer process exits. A live editor still gets a
  chance to save before shutdown.
- Starting a dictation from inside Plainsong (the practice dictation in
  setup, Start on the Dictation page) no longer sends focus to the app
  behind it (Finder, after a DMG install).
- Setup no longer starts over at step 1 when you click back to Plainsong:
  once open, it stays open until you finish or skip it.
- A dictation that heard nothing says "Nothing heard" instead of a check
  mark over "Transcription ready".
- Clicking Stop on the dictation pill no longer brings Plainsong forward, so
  the text goes into the field you were dictating into. If Plainsong itself
  ended up in front (its menu bar item or main window), the field you
  started in is brought back before inserting. If you switched to another
  app, Plainsong does not pull you back.
- When text can't be inserted (you switched apps, the field changed, the
  app refused), it is put on the clipboard and the pill says "Copied, press
  ⌘V". Before, it stayed only inside the popup. A password field still gets
  nothing, and a clipboard you changed during insertion is left alone.
- With dictation history turned off, a failed insert no longer says the text
  was saved to history.
- A dictation that reaches the 10-minute limit is stopped and inserted right
  away. Before, the pill kept saying "Listening" while nothing more was
  recorded.
- Quitting during a dictation finishes it first (insert or copy) instead
  of dropping the words.
- Starting a dictation while a meeting records says "Meeting recording" in
  the pill instead of "Didn't finish".
- Connect calendar now shows the macOS permission prompt. In beta.6 the
  click did nothing: the app's signature lacked the calendar entitlement, so
  macOS refused without asking. The card now also says what happened after
  each click: connected, refused (with a link to System Settings), or that
  macOS showed no prompt.
- Model downloads no longer fail partway on a slower connection. The
  built-in text model and the live preview model were cut off after one
  minute, and speech models after 15 minutes, while the file was still
  arriving. A download that genuinely stalls still stops on its own.
- A failed model download says what happened in plain words (no internet
  connection, not enough disk space and how much is needed, a damaged copy,
  a busy download server) instead of showing the download address, file
  paths and internal error text.
- Setup has a Back button. Before, the only way to change an earlier
  answer (the speech model, the shortcut) was to finish or skip setup and
  reopen it.
- Reopening setup with the speech model already downloaded says "Parakeet
  v3 is on this Mac and ready." instead of "Download complete." next to a
  warning that dictation won't work until a model is downloaded.
- If a quit was held for a dictation and then cancelled (an unsaved meeting
  draft, say), the next quit still finishes a live dictation first. Before,
  only the first quit in a session waited.
- "Record a Meeting…" in the menu bar opens the consent sheet from any
  screen. Before, it only worked if Meetings was already on screen;
  otherwise Plainsong came forward on Meetings and nothing happened.
- The menu bar menu has Open at Login, so the dictation shortcut works
  after a restart without opening Plainsong first. It shows what macOS
  reports, including when System Settings still has to allow it.
- While a dictation is finishing, the menu bar says "Finishing Dictation…"
  instead of offering a Start that would be refused. Recent dictations
  says "None since Plainsong opened" instead of "Nothing dictated yet" when
  History has entries from before.
- Updates: an offline check says Plainsong couldn't reach the update server
  instead of showing a network error code; an install that failed offers
  "Try installing again" for the same version; Check for updates waits
  while an update downloads or installs; and the card no longer shows an
  "Unknown" badge before the first check.
- Deleting a dictation (by hand or by auto-delete) also removes it from the
  menu bar's Recent dictations and from Paste last result. Before, the
  menu kept offering words History said were gone.
- Ask finds passages for the question you just asked. A follow-up question
  used to be searched together with the whole conversation before it (and
  a question about a meeting with that meeting's summary), so the new
  question was often cut off and the passages were about earlier turns.
- Ask on Home: an answer your recordings don't clearly support says so;
  pressing Enter while an answer is on its way no longer starts a second
  one; Clear thread waits for the pending answer; errors no longer start
  with "Error invoking remote method"; and "no match" says "Nothing in your
  recordings matched that question" instead of telling you to record
  meetings.
- Speech model status lines read "Ready on this Mac" and "isn't downloaded
  yet" instead of naming file formats and engines ("transcribe.cpp GGUF
  inference ready"). Process again names auto-delete settings the way the
  menu does ("After 24 hours", not "24h") and points to Capture and insert.
- Dictations removed by auto-delete leave History right away instead of
  staying listed (and failing to open) until something else changed. The
  custom auto-delete hours on the Dictation page can be cleared and
  retyped, and are saved when you leave the field.
- After you delete the dictation shown in the latest-result card, the card
  no longer says "Saved in history" or offers Save and "Use for Paste last
  result" for the deleted entry. The text stays there to copy.
- Plainer wording where internal terms showed: "Needs setup" and
  "Couldn't start" on speech models instead of "Runtime setup required" and
  "Runtime error", "Not enough free memory right now" instead of "memory
  headroom", "Mode in use" on the Dictation page, and search indexing says
  it is paused, waiting for free memory, or will try again, instead of
  showing the loader's or database's own error text.
- Search model settings: picking a different model shows it at once
  instead of snapping back to the old one (and its Download button) for a
  few seconds; a download already running when you open Settings or Ask
  shows its progress and Cancel instead of a greyed-out button; the hint
  under Ask disappears when the download finishes and says why one failed.
  The setting is now called "How Ask finds passages", since the search
  boxes always match words.
- Downloading a speech model from Settings > Models shows its progress on
  the button ("Downloading 37%") instead of "Working…", and the other
  model rows wait for it rather than letting a second download take over
  the first row's busy state.
- Settings > Models lists each downloaded speech model under Disk with its
  size and a Remove button (with a confirm). A model dictation or meetings
  uses says so and has to be swapped out first. Before, there was no way to
  free the space a model you stopped using took.

### Install and permissions
- Updating from beta.5: finish or cancel any dictation before you click
  Install. Beta.5's own quit path does not wait for a dictation in progress,
  so its words can be lost during the update. Beta.7 holds quit until every
  dictation is resolved.
- Opening Plainsong straight from its disk image now offers to move it to
  Applications, where it keeps its permissions after the disk image is
  ejected.
- Permission repair identifies and registers the running app before resetting
  its Accessibility permission. It stops if the app identity or registration
  cannot be verified.
- Fixed: Plainsong could not tell which app copy it was running from, so the
  "running from the disk image" note never appeared.
- Setup moved out of Settings, Storage: Run setup again is under Settings >
  General, Fix dictation setup under Settings > Dictation, and Set up
  meetings under Settings > Meetings.

### Internal

- Added a launch-only loopback update feed for signed packaged QA, with
  isolated profiles and download interruption and corruption checks.

## [0.9.0-beta.5] - 2026-09-24

Dictation that feels like Typeless and Wispr Flow, Voice Edit, a new
onboarding, and the fixes from a full review before merge. Version
`0.9.0-beta.5`, macOS build `900305`, signed, notarized and stapled for Apple
Silicon.

### Feel: matching Typeless and Wispr Flow
- The dictation pill has four sizes and can dock upright to the left or
  right screen edge; drop it near an edge to dock it there.
- Mute other audio while dictating (off by default): music and videos go
  quiet while the mic is live and come back after.
- The menu-bar item shows a dot and a running clock while dictating or
  recording a meeting, and its menu can cancel a dictation, stop or start
  a meeting, and paste or copy recent results.
- Onboarding has a live microphone check with a level meter, a microphone
  picker and named errors; a clear hold-to-talk or press-to-toggle choice;
  and a Ready step that shows your hotkey and what is set up.
- Fixed: mid-sentence fitting no longer lowercases names; undo removes the
  fitted text; a Voice Edit that gets nothing back from the model changes
  nothing instead of pasting the instruction.
- Review fixes before merge:
  - Filler removal keeps real doubles ("told you you were", "on on
    Monday", "Will will") and "no one", and leaves "erm" repairs to the
    repair pass. AI cleanup may now only remove words, never add them.
  - Mid-sentence fitting keeps "Will" capitalized, adds no spaces in
    Chinese or Japanese, looks past a space or comma after the caret, and
    treats a closing quote or emoji as a sentence end.
  - Notes bullets no longer split "I think, maybe, we should go" or
    "Dr. Smith". Quiet room noise with no words is no longer boosted.
  - A sidecar crash, a failed unmute or a force quit can no longer leave
    the Mac muted; the start sound plays before the mute and the done
    sound after it. The menu bar stops saying "Recording" once a meeting
    is being finished, and its menu no longer closes while you dictate.
  - Tap to lock is off for a lone Fn/Globe key, where a language-switch
    tap looked the same; unlocking no longer flashes an error.
  - Onboarding's Ready step can always finish, retries download the model
    you chose, and the mic check measures the mic it names.
- Every push to a work branch builds an unsigned test app on GitHub
  (Actions, Test build).
- Dictation sounds (on by default): a tick when the mic goes live, a pop
  when the words land, a low tone on failure.
- Hold to talk, tap to lock: a quick tap on the hold key keeps listening
  until the next press.
- Dictating into the middle of a sentence adds the space, keeps lowercase
  and drops a stray full stop (Match surrounding text, on by default).
- Words, speaking pace, time saved and a day streak on Home and above
  dictation history; history rows show what you said and where it went.
- The dictation pill says "Still working" when a stage runs long.
- No theme flash or setup splash at launch, views fade in instead of
  blanking and keep their scroll, a compact Settings bar, an onboarding
  wizard whose buttons never scroll away, and less re-rendering while
  recording. See `docs/typeless-wispr-comparison-2026-09.md`.

### Voice Edit and quiet speech
- New style, Voice Edit: select text, dictate an instruction ("make this
  friendlier", "turn this into bullets") and the selection is rewritten in
  place. With nothing selected it drafts what you ask for ("Help me write").
  It needs an AI model (Ollama or a cloud provider) and is installed from
  Dictation, recommended styles.
- Dictation no longer runs a noise gate that clipped quiet consonants;
  quiet recordings are instead brought to a steady level before
  transcription, with a soft limiter so loud ones do not clip.

### Dictation cleanup and HUD
- New, on by default: "Remove filler words" drops um/uh, stuttered words
  ("the the") and like-for-like corrections ("Tuesday, no wait, Wednesday"
  becomes "Wednesday") on this Mac. Ambiguous speech is left as said.
- AI formatting can now make those same edits and write spoken numbers as
  digits; it still cannot change, drop or reorder your words.
- The dictation HUD opens as a compact pill with one honest word per state
  and a live voice trace. A refused or empty delivery no longer looks like
  success, and errors name their cause.
- Notes mode no longer turns every comma into a bullet; app detection no
  longer mistakes 1Password for a notes app.

### Dictation finishing and accuracy
- After you stop speaking, the dictation HUD now shows Finishing, Transcribing
  and (when an AI pass runs) Polishing, with a bar that fills toward an
  estimate learned from this Mac's recent dictations. It slows near the end
  and only fills when the text lands, so it can run late but never claims the
  text is ready early. Reduced motion steps it instead of animating it.
- `bun run eval:asr-wer` scores ASR routes by word error rate against
  human-read references (`docs/evals/asr-wer/prompts.json`). Earlier WER
  figures in this repo were measured against another model's output.
- New bring-your-own-key dictation route: xAI Grok speech-to-text, with your
  dictionary sent as key terms. Not offered for meetings until xAI's request
  limits are confirmed.
- Experimental, off by default: a Nemotron 3 Diarization backend behind the
  `diarization-nemotron` Cargo feature, for scoring against the current
  speaker separation. See `docs/typeless-parity-and-model-refresh-2026-09.md`.
- The Rust sidecar builds and runs its tests on Linux again.

### Dictation fidelity
- Keep resumed numbered lists intact in Notes mode and reject AI cleanup that
  renumbers, drops, adds, or reorders dictated words. Negation and intentional
  "like" survive automatic formatting; explicit rewrite commands stay separate.
- Admit short dictionary hints after an oversized candidate instead of discarding
  every later term. No built-in global "off" to "auth" replacement is added.
- Resolve unambiguous punctuated single-word "er/err/erm" repairs when local smart
  formatting is enabled. Ambiguous repairs remain visible.
- Preserve repeated short answers in raw and final dictation instead of deduping
  them as presumed hallucinations. Keep paragraph breaks, acronyms such as ER,
  and meaningful interjections in the local fallback.
- Recognition errors and uncaptured audio are not repaired by these text-stage
  checks. See [dictation fidelity](docs/dictation-fidelity.md) for scope and QA.

### Security and release builds
- External links, deep links and the renderer protocol reject credentials and
  non-standard ports and accept a single trailing dot on a hostname (#152,
  #161, #170).
- Release builds strip the sidecar with Apple's `strip`: rustc's own stripper
  wrote binaries that macOS 27's dyld refuses to load.

## [0.9.0-beta.4] - 2026-09-05

Beta 4 combines the audited beta 3 source work with the final private-beta
hardening pass. The source version and numeric macOS build version are
`0.9.0-beta.4` and `900304`. Release qualification still depends on the exact
signed candidate being notarized, stapled, installed, and exercised on Apple
Silicon. See `LAUNCH.md` for that boundary.

### Documented
- Plainsong's own speaker separation could not report a turn shorter than five
  seconds: it discarded any turn under that length as noise. On a five-minute
  synthetic conversation with three-second turns that cost 59% of frames and
  left 121 of 300 seconds unattributed. First measured in
  `artifacts/qa/diarization-segmentation-2026-09-02.md`; the floor has since
  been corrected, see Fixed below, and KNOWN-LIMITATIONS describes what is
  true now rather than this.

### Added
- A verified local Ollama catalog for GPT-OSS 20B, DeepSeek R1 Distill,
  Ministral 3 8B, Llama 3 8B, Mistral 7B v0.2, Llama 3.2 3B, and Phi-2 3B.
  Pulls are allowlisted and manifest-pinned, preserve arbitrary models already
  installed by the user, support cancellation, and keep Meta license acceptance
  explicit.
- NVIDIA Parakeet TDT 0.6B v2 as a separate English-only local model. Its
  revision, byte lengths, hashes, blank token, and ONNX decoder/joiner shapes
  are pinned. V2 remains experimental and dictation-only until the full bundle
  has a real-audio Plainsong receipt. V3 remains the recommended meeting and
  multilingual route.
- Deepgram Nova 2 as a BYOK cloud transcription option beside Nova 3 and Nova
  Medical.
- Typed launch milestones and a LaunchServices cold-start receipt. Timing and
  trust are separate gates; release qualification requires Developer ID
  signing, arm64, notarization, stapling, and Gatekeeper acceptance.
- Mistral Voxtral as a cloud transcription route (BYOK). Voxtral Mini
  Transcribe 2 at $0.003/min — the cheapest route in Plainsong that returns
  speaker labels, and cheaper and more accurate than Deepgram Nova-3 on
  Artificial Analysis's own board (3.59% against 5.18%, fetched 2026-09-03).
  13 languages, segment timestamps, and up to 100 of your dictionary terms
  sent as context bias. Mistral's API refuses a language and timestamps on the
  same request, so meetings detect the language and dictation sends the one
  you chose; the route copy says so. Settings › API Keys now offers a Mistral
  slot, which the app has accepted in the keychain for some time with no way
  to enter it. Evidence and the comparison that chose this route over running
  Voxtral locally: `artifacts/qa/model-selection-2026-09-03.md`.
- A second, fully offline route for Cohere Transcribe: the same 03-2026 model
  Plainsong already calls over Cohere's API, downloaded as int4 ONNX (2.0 GiB)
  and run on this machine with no key and no upload. Experimental and never a
  default. It is more accurate than the shipped Parakeet default on the repo's
  own long fixture and about five times slower for a short utterance (0.67 s
  against 0.13 s for 5.3 s of speech on a quiet M4 Pro), it has no Metal
  path, it cannot detect a language so it transcribes as English until you
  choose one of its 14, and its segment times are estimated from sentence
  lengths rather than measured — which is why it is offered for dictation and
  not for meetings. Evidence:
  `artifacts/qa/cohere-local-receipt-2026-09-02.md`.
- Plainsong can remember a speaker's voice, on this Mac only, so the same
  person is recognized in later meetings. Off by default (Settings › General ›
  Meetings › Remembered voices). With it on, naming a speaker offers to
  remember that voice, and a later meeting shows a chip in the speaker header
  — "Looks like Dana, 91%" — with Confirm and Not them; confirming applies the
  name through the usual rename path and folds that meeting into the stored
  average. What is kept is a numeric voice signature, not audio: it cannot be
  played back, it is excluded from exports and from the `plainsong` command
  and its MCP server, it never leaves the machine, and it is included in a
  local backup like the rest of the database. A signature is written only for
  a speaker you name, one Plainsong offers to name and you confirm, or one it
  names through the optional automatic-match setting. Unnamed clusters stay in
  memory until you quit. Turning the feature off stops new collection but does
  not delete existing remembered voices. Settings lists every remembered voice
  with per-voice delete and Delete all, both audit-logged. An optional
  second switch applies a name without asking when the match clears a stricter
  threshold; the transcript marks such a name "auto" until it is confirmed,
  and a name you typed is never overwritten. Matching never crosses
  speaker-separation models, and refuses when two remembered voices are too
  close to tell apart. Thresholds are per model and calibrated against
  synthetic fixtures at a zero-false-accept operating point —
  `artifacts/qa/voiceprint-recalibration-2026-09-03.md`, which re-derives all
  four on the corrected CAM++ embeddings and supersedes
  `artifacts/qa/voiceprint-calibration-2026-09-02.md`.
- The dictation live preview can be drawn by a real streaming recognizer
  instead of by re-transcribing. Until now the popup's live text was a batch
  re-decode of everything you had said so far, run again every few hundred
  milliseconds, so the words landed a whole decode behind you. With the new
  live preview engine installed — a 716 MB download on the Models screen,
  experimental, off unless you fetch it — the recognizer keeps what it has
  already heard, and the popup shows the words it has settled on apart from
  the tail it may still change. **What Plainsong types is unchanged**: the
  inserted text is still the finished transcription from your dictation
  engine, made after you stop. Without the download, or in a language the
  engine's own model file does not declare, the previous preview runs exactly
  as before. Settings gains "What draws the live preview" (whichever is
  available / streaming / re-transcribe) under the existing Live preview
  control.
- Apple Speech runs macOS 26's SpeechAnalyzer where it can. On a Mac with
  the language already installed, "Apple Speech (on-device, no download)"
  now transcribes through Apple's purpose-built long-form engine instead of
  the older recognizer: it returns per-segment timestamps, so it can serve
  meetings as well as dictation, and it still downloads nothing and still
  never falls back to a server. The Models screen says which of the two
  engines will actually run and why, rather than only that the newer
  framework exists, and offers "Install language" when SpeechAnalyzer is
  present but that language's assets are not — macOS owns that download and
  its size, and Plainsong keeps no copy. Older macOS keeps the recognizer it
  has always used, which stays dictation-only because it reports no
  timestamps. Meetings only move to Apple Speech when you pick it for
  meetings yourself. Measured on this Mac (macOS 27.0, shared and loaded):
  4.4% word error rate on the repo's 44 s speech fixture and 0.0% on the
  5.3 s one, 1.26 s to transcribe 44 seconds of audio, and live results
  finalizing about 114 ms after the last audio arrives. See
  `artifacts/qa/speechanalyzer-receipt-2026-09-02.md`.
- Two cloud speech-to-text providers that return speaker labels, both
  bring-your-own-key and opt-in like the rest. **Deepgram Nova-3**
  sends your personal
  dictionary as keyterms, returns word timestamps and turn-level speakers, and
  opts every request out of Deepgram's model improvement programme.
  **Google Gemini 3.5 Transcribe** returns speakers and word timestamps for meetings and takes
  your dictionary for dictation — its API refuses both on one request, so the
  picker and the audit log say which one a request actually carried. Gemini
  uploads audio to Google's Files API and Plainsong deletes it again after
  each transcription. Google's paid tier does not train on your prompts; its
  free tier does, and the route says so.
- Meetings keep the speakers a cloud provider already found. When a meeting is
  transcribed by a provider that returns speaker labels, Plainsong uses those
  instead of separating the voices again on this Mac — the audio has already
  been sent at that point. The meeting header names which diarizer produced the
  badges ("Speakers by Deepgram" or "Speakers by Plainsong"), renaming works
  the same either way, and a new setting, "Keep the speakers a cloud provider
  sends back", turns it off. Because a provider numbers speakers per request,
  its labels are only used when the whole recording went out in one request;
  otherwise Plainsong's own diarizer runs and the header says so.
- Your dictation dictionary now reaches Apple Speech too. The spellings
  Plainsong already sends to whisper and to the cloud recognizers as a
  vocabulary hint — the replacement forms in your personal dictionary and
  your plain-word snippet triggers, scoped to the app you are dictating into
  — are now sent to Apple's recognizer as well, so a name it keeps splitting
  in two can be corrected before the words are typed rather than after.
  Measured on this Mac, the older `SFSpeechRecognizer` engine acts on them:
  a three-term hint took the repo's 44 s fixture from 5.9% to 3.0% word
  error rate by hearing "Plainsong" instead of "Plain song". macOS 26's
  SpeechAnalyzer accepts the same terms and, on this OS build, does not
  change its answer for them; Plainsong sends them anyway, since nothing
  else in the app has to change if a later macOS starts using them. The
  terms are written to a private file the recognizer helper reads and are
  never passed as command-line arguments, and the audit log records how many
  terms the recognizer was actually given rather than how many were built.
  See `artifacts/qa/speechanalyzer-vocab-2026-09-02.md`.
- Settings → Privacy & Security → Diagnostics can write a support bundle. It
  is a zip you can open and read: app and macOS versions, this Mac's chip and
  memory, your settings reduced to switches and short names, which macOS
  permissions Plainsong has, which model files are on disk and whether each
  still passes its integrity check, the tail of the local audit log, and the
  last few hundred log lines from this session. "Show what is included" lists
  every file and every redaction rule before anything is written, and the
  button opens a save dialog — Plainsong writes where you choose and uploads
  nothing. Audio, transcripts, dictated text, meeting notes, prompts,
  dictionary entries, snippets, credentials and file paths are never in it,
  and if a redaction rule fails to remove a home path or an email address the
  app refuses to write the file at all. Previously only a source checkout
  could produce one.
- Dictation history is searchable, and a saved dictation can be run through
  the recognizer again. The search field over Recent dictations matches both
  what was delivered and (where it was kept) what the recognizer heard,
  marking the matched words in each result. "Process again" in a saved
  dictation's dialog re-runs its kept audio through any style and saves the
  result as a new history entry linked to the original — it never types or
  pastes anything. Keeping the audio is a new off-by-default setting, "Keep
  dictation audio for Process again"; without it, the dialog says so and
  names the setting instead of offering a button it cannot honour. Kept audio
  is deleted with its history entry, and with the vault on it is encrypted
  into the vault like a meeting's audio rather than left in the clear.
- "Import audio…" in the Meetings header transcribes an audio file you
  already have. Plainsong decodes .wav, .mp3, .m4a, .aac, .mp4, .ogg and
  .flac up to 2 GB and 4 hours with macOS' own converter, copies the
  result into its recordings folder, and runs the same transcription,
  diarization and analysis a stopped meeting runs, reporting the same
  progress. The file you picked is only ever read — never moved, changed or
  deleted. Imported meetings are labelled "Imported file" rather than
  Me + Them, name the file they came from, and skip the consent step, which
  has nothing to describe when nobody is being recorded. A file whose length
  macOS will not report is refused rather than decoded, decoding gives up
  rather than hanging on a source that stops answering, and a volume without
  room for the decoded copy is told so before anything is written.
- Multilingual meetings can use whisper.cpp. The `small`, `medium`,
  `large-v3` and `large-v3-turbo` ggml models are now allowed in the meeting
  lane, so a language outside Parakeet v3's 25 European languages has a local
  meeting route that is not the experimental CPU-bound Qwen3 (100 languages,
  runs on the GPU, slower than Parakeet). `tiny`, `base` and every `.en`
  build stay dictation-only, Parakeet stays ranked first in every policy, and
  whisper.cpp never enters the meeting lane on its own: a `base.en` default
  still resolves meetings to Parakeet, and whisper runs a meeting only when
  one of those four models is picked for the meeting lane.
- A local pre-meeting brief. "Prepare" on a calendar cue reads meetings
  already on this Mac that share an attendee or a normalized meeting name with
  the one you are about to join, and writes a short brief — what was last
  agreed, what is still open, what you owe anyone — citing the meetings it
  came from. Related meetings are found and ranked locally; the only thing
  that leaves the Mac is the prompt, down whichever AI lane you already chose
  for meetings. With no analysis provider configured it shows the related
  meetings and their open items instead of an error. Cached per event and
  input, with a "Refresh".
- Meetings started from a calendar cue now record who was invited. The macOS
  calendar helper reports each attendee's name (and the address the calendar
  had for them, when it had one); the meeting header shows them as chips with
  the address on hover, and any meeting can have attendees added or removed by
  hand. Renaming a speaker offers those names. When a meeting has attendees,
  its summary and chat prompts carry one `Attendees: ...` line of NAMES only,
  inside the same fenced non-instruction block the notes use — addresses are
  never sent to an AI provider. Locations and notes are still stripped inside
  the helper exactly as before. See `docs/beta/PRIVACY-AND-CLOUD.md`.
- Saved prompts for the two chat boxes. Type "/" in a meeting's chat or in
  "Ask your meetings" to pick a question you keep asking; "Save as prompt" on
  a message you already sent turns it into one. Six starters ship (decisions,
  open questions, what you committed to, risks and blockers, a follow-up
  draft, a catch-up explanation); they can be edited, reordered and hidden,
  but not deleted, because they would only come back. Manage them from
  Settings → AI or the picker's own footer. They live in your settings file
  on this Mac and choosing one only fills the box.
- A meeting export now says who was there. Markdown, Word, plain text and
  JSON carry the attendee list with names and addresses — an export is your
  own file — while the local `plainsong` CLI and MCP server return attendee
  names only. Prompts are unchanged: still names, never addresses.
- Dictation writes spoken numbers the way they read: "twelve dollars fifty"
  becomes $12.50, "march third at three thirty pm" becomes March 3 at
  3:30 pm, "one hundred twenty three" becomes 123, and a run of spoken
  digits becomes a phone number. It runs locally, after voice commands and
  before phrase expansions, and never rewrites inside a dictionary
  correction, a phrase expansion, or a URL or email address. Anything
  ambiguous is left as you said it — "one of them", "a couple of",
  "two thirty" without a time, "give me a second". On by default for
  Slack & Chat, Writing, Notes and Meeting Follow-up; off for the General
  profile, which keeps your words as spoken. Per-profile switches in
  Dictation › Destinations.
- Plainsong now notices a live call and offers to record it. Every few
  seconds the sidecar checks, locally, which apps are running; when Zoom,
  Microsoft Teams, Webex, FaceTime, Slack, Discord, or a browser window
  titled for Google Meet (Accessibility permission needed) has a second sign
  of a call — its call window, or the microphone open by another app — a
  macOS notification asks "Zoom call started. Record it with Plainsong?" and
  the Meetings header shows the same offer beside the calendar cue. Clicking
  either opens the usual consent sheet with the title prefilled ("Zoom call,
  14:05"); nothing records without that click, and dismissing is per call.
  Off switch and copy in Settings › General › Meetings.
- A meeting recorded alongside a detected call stops on its own when that
  app quits or its call window closes, and any meeting stops after 15
  minutes with nothing audible on every captured source (Settings › General
  › Meetings; 0 turns the silence stop off). Both go through the normal stop
  path, so the audio is saved, hashed and transcribed, and a notification
  says why ("Meeting stopped: Zoom closed").
- Pause and resume a meeting from the recording mini window, the Meetings
  header, or the live meeting card (⌘⇧P). The microphone and system audio
  stay open while paused, but nothing captured while paused reaches
  the file, the live preview, or the silence watchdogs; the clock stands
  still, the saved audio skips the gap, and the transcript timeline marks it
  as "[Paused 2 min 10 s]". Pauses are recorded on the meeting and in the
  audit log.
- macOS notifications for meeting events (started, stopped, stopped on its
  own, transcript ready, notes ready or failed) and for a dictation that was
  refused or could not be delivered while the dictation mini window is
  hidden. One sentence each; clicking one opens the meeting or the dictation
  view. Both classes have a switch in Settings › General › Notifications.
- A local command-line tool, a read-only MCP server, and `plainsong://` deep
  links, all behind one off-by-default switch (Settings > General > Local
  tools). `plainsong list / search / show / transcript / export / dictations
  / stats` read the same SQLCipher database the app uses, opened with
  SQLite's read-only flag from a separate `plainsong-cli` binary packaged
  beside the sidecar; there is no write command. `plainsong mcp` serves six
  read-only tools over stdio to Claude Desktop, Claude Code or Cursor,
  answers both the 2025 `initialize` handshake and the 2026-07-28
  per-request protocol, caps and paginates results, and wraps every
  transcript, note, summary, action item and dictation string in an
  `<untrusted_content>` frame whose close tag cannot be forged from inside.
  `plainsong://record`, `stop`, `mode?key=…`, `meeting/start` (opens the
  consent sheet, never records), `meeting/stop` and `open` are the only
  links; they carry no text, are rate-limited, and are written to the audit
  log by action and outcome. "Install command-line tool" in Settings links
  `/usr/local/bin/plainsong` or, when that directory is not writable, shows
  the one command to paste rather than asking for an administrator
  password. Deep links are registered with macOS, so a web page can trigger
  one exactly as a script can, and macOS does not say which app sent it; the
  switch and the doc say so, and a link that starts dictation shows the
  dictation window with "Recording from a link" on it. The packaged
  `plainsong-cli` is signed with an empty entitlement set, and the packaging
  gate now checks that. See docs/automation.md.
- Exports can now be written as subtitles or as a Word document. "Subtitles
  (SRT)" and "Subtitles (WebVTT)" build cues from the transcript's timed
  segments — lines wrapped at 42 characters over at most two lines, speaker
  aliases as the cue prefix, and sub-half-second segments folded into the
  neighbouring turn so a cue is readable before it goes. "Word document
  (.docx)" writes the Markdown export as a real Office package (headings,
  bullets, numbered lists, bold), and there is a matching "Meeting Notes
  (Word)" export template. The chosen redaction level applies to all of them,
  because every format is redacted as text before the file is encoded; a
  .docx preview shows the Markdown the document is built from and says so.
  Asking for subtitles on a recording that has no transcript says that
  instead of writing an empty file.
- Action-item owners and due dates are now shown as their own chips beside the
  task in the meeting workspace, instead of being left inside the sentence as
  "(Owner: … · Due: …)", and the JSON export carries each item split into
  task, owner, and due date alongside the verbatim line. Plainsong only fills
  an owner it can point at: the model is told to set one solely from a line it
  cites, and an owner that neither the cited lines nor a speaker alias names
  is dropped while the task itself is kept.
- Meetings now play their own audio in the app, in step with the transcript:
  play/pause, a scrubber drawn over the stored waveform, 1×/1.5×/2× speed,
  ← → to skip five seconds, and Space to play or pause with the transcript
  focused. Clicking a transcript line seeks the audio there, the line under
  the playhead carries the gold reading mark, and the transcript follows
  playback unless you scrolled it yourself in the last few seconds. A
  vault-encrypted recording is decrypted frame by frame into an app-owned,
  owner-only temporary file that is deleted when you leave the meeting, when
  the vault locks, and at every sidecar start and stop; the renderer never
  receives a file path, only a single-use token that the privileged
  `plainsong://playback` route resolves per request (with HTTP Range support,
  so seeking does not wait on a full download). "Open audio file", which
  hands the recording to the system player, stays as the secondary action.
- **More than one dictation shortcut.** Settings → Shortcuts now holds a list
  of dictation bindings instead of a single hotkey. A binding can be a key
  chord, an extra mouse button (3–5), or a modifier on its own (Fn, Cmd), and
  it can start dictation in the current profile, start it in one named
  profile for that session only, move to the next profile, or cancel. Each
  binding chooses hold-to-talk or press-to-toggle, or follows the activation
  setting. Mouse buttons and lone modifiers need the native shortcut helper
  and say so in the row when it is not running; key bindings still fall back
  to Electron's press-only registration, where hold degrades to toggle as
  before. Existing settings migrate: the old `toggleDictation` key becomes
  the first binding and is kept written for one release so a downgrade still
  has a hotkey.
- **Translate to English, per profile.** A dictation profile (and the
  built-in profiles as a group) can now deliver English whatever language was
  spoken. Multilingual whisper.cpp models translate inside their own decode
  with nothing else running; every other recognizer transcribes in the spoken
  language and the dictation AI provider translates before formatting and
  insert, inside the same timeout the formatting pass gets. A translation
  that fails or times out inserts the words as spoken and says so rather than
  losing them. The switch is disabled with the reason when the model cannot
  translate (`.en` whisper builds) or when no AI provider can answer. The
  language the recognizer detected, the route, and whether the translation
  actually landed are recorded in the dictation history details.
- Onboarding now asks how meeting notes get written: local Ollama (with live
  detection), bring-your-own-key cloud AI, or transcripts only — instead of
  silently defaulting to an Ollama install that usually isn't there.
- Meeting recovery actions that did not exist before: "Re-check audio" on a
  meeting whose audio state looks wrong, "Re-transcribe" plus an explicit
  acknowledge step on an incomplete transcript before its audio can be
  cleaned up, and a "Retry" action on a meeting whose summary/action items
  failed to generate.
- Mid-meeting warnings for a dead WAV writer and a filling disk: new meetings
  are refused up front on a volume without enough free space, a low-space
  warning fires while there's still time to act, and a critical-space
  threshold stops the meeting cleanly instead of writing a truncated file.
- A dictation session left running unattended now auto-stops after 10
  minutes with a truncation warning instead of growing its capture buffer
  without bound.
- An explicit, off-by-default "Also copy every dictation to the clipboard"
  toggle in Settings, with the plain-language caveat that turning it on
  replaces clipboard contents on every dictation and does not restore them.
- Qwen3-ASR 0.6B (int4 ONNX, ~1.9 GiB) is now selectable as an
  experimental local route for dictation and meetings, the only local
  route here to Chinese, Japanese and Korean (30 languages listed
  upstream). It had shipped downloadable but gated off because it was
  never run on real audio; the first run found the mel layout transposed
  and the chat-template prompt missing, both fixed. Validated on English
  real audio (3.7% WER on the 44 s fixture against a Parakeet/whisper
  cross-checked reference). It is not promoted and not the default: the
  int4 decoders run on the CPU at anywhere from a quarter of real time to
  slower than real time depending on load (11-59 s for 44 s of speech on
  an M4 Pro across quiet and shared-CPU runs; provisional), and the route's
  own copy says so. Audio longer than 60 s is decoded in pause-aligned
  chunks, and a decode that would come back truncated is refused.

- **Dictation cleanup now works out of the box.** Smart Format used to need
  Ollama installed or a cloud key pasted, so on a fresh install it simply
  never ran. A new "Built-in (no setup)" route downloads S1-mini by
  Superwhisper once (473 MiB, verified against a checksum pinned in the app)
  and then runs it inside Plainsong with no server, no account and no
  network. It removes fillers, resolves false starts, punctuates, and writes
  spoken numbers, dates and email addresses in written form — English only.
  It is the default for the dictation lane on new installs; anyone who
  already chose Ollama or a cloud provider keeps that choice. Models shows
  its size and a Delete action.
  It is deliberately not offered for meeting notes: it is a text normalizer,
  not an assistant, and its own model card says it will not follow general
  instructions. Custom modes and dictation commands fall back to
  Plainsong's built-in text transforms while this route is selected, and
  the picker says so.
- **Apple's on-device model is selectable for dictation cleanup on macOS 26
  and newer.** Nothing to download: it uses the model Apple Intelligence
  already ships, through a small Plainsong helper with no network client and
  no entitlements. Availability is probed at launch and the Models screen
  says which of "this Mac can't", "Apple Intelligence is off" and "it is
  still downloading" applies, rather than only "not available". Also
  dictation-only — its 4,096-token window is shared between the prompt and
  the answer.

### Changed
- **Every control in Settings now says what it does, in one sentence, and no
  word means two things.** A first-time reader reported being "either kinda
  confused or not being shown what something does or things having multiple
  meanings". Thirty-one controls had a label and nothing under it — "While
  dictating", "Method", "Meeting audio", every retention picker — or a
  description that named a mechanism rather than a consequence. Each now
  carries one plain sentence, wired to its control with `aria-describedby` so
  a screen reader hears it and `src/__tests__/settings-view-simple.test.tsx`
  can prove it is there: the description is a required prop on the settings
  row primitives, so a control cannot ship without one. Seven overloaded words
  were retired for a single settled term — a "custom mode" is a **profile**
  everywhere now, an "analysis provider" or "cloud provider" is a **service**,
  a "route" is a **speech engine**, "Local tools" is **command line and MCP
  access**, and a bare "model" always carries its job ("speech model", "AI
  model"). The map is committed in `src/lib/settings-vocabulary.ts` and
  `src/__tests__/settings-vocabulary.test.ts` fails if a word is reused for a
  second concept or a retired phrase comes back — including in the sidecar's
  user-facing strings. The full control-by-control inventory, with the settings
  key and what the code does with it, is
  `docs/settings-inventory-2026-09-03.md`.
- **The cloud-AI consent switch has one home.** Two switches wrote
  `privacy.remoteProcessingEnabled`, one on Privacy & Security and one on AI &
  Keys, each with a different description; a reader could not tell whether that
  was one consent or two. The switch lives on Privacy & Security, where it now
  says the whole consequence, and AI & Keys reports its state and sends you
  there.
- **The meetings ordering control moved to the meetings list it reorders.** It
  was called "Meeting quality policy" and stood on the Transcription tab's
  diagnostics card, two tabs from the meetings engine list, where it read like
  a second engine picker. It is now "Which meeting engine to offer first",
  directly above that list on Models, and says plainly that it only reorders.
- Auto-delete for dictations now says what it actually removes — the dictation's
  text in History as well as its audio, because
  `enforce_dictation_retention_policy` deletes the whole recording row — and
  says that the same control also stands in Dictation.
- **The installed application is 86 MB smaller** — 384 MB down to 297 MB on an
  unsigned `electron:pack` build — without removing anything the app can do.
  Two things were shipping that nothing could reach. Chromium's user-interface
  translations for 54 languages (46 MB) went out with a product written only in
  English, so the file picker and text-field context menu could appear in
  Polish inside a window whose every label was English; only the English locale
  ships now. And `app.asar` carried a second copy of every package the renderer
  imports — React, Radix, Base UI, 19 MB of Lucide icons — even though Vite
  compiles all of it into `dist/` before packaging; the archive is now 4.1 MB
  instead of 44.9 MB. Starting the app takes the same time it did; idle memory
  could not be measured honestly on the machine this was done on, so no claim
  is made about it either way. Receipt, with the per-directory before/after and
  the load caveats the timings carry:
  `artifacts/qa/shell-size-receipt-2026-09-02.md`.
- **Dates, times and sort order follow your Mac's language again, on purpose
  rather than by accident.** Dropping those 54 translations also moved the
  browser engine's default formatting locale to US English — a German Mac would
  have started seeing `3/4/2026, 9:30:00 AM` where it used to see
  `4.3.2026, 09:30:00`, in meeting timestamps, the Dashboard's day grouping and
  exported meeting text alike. Plainsong now reads your Mac's Language & Region
  setting directly and formats with it everywhere, which also fixes sort order:
  a Swedish list puts ö after z again. Nothing about this is optional or
  configurable, and a build fails if any screen formats without it.
- The download's disk image is compressed with lzfse instead of zlib: 3 MB
  smaller and quicker to mount and drag out of, since lzfse decompresses
  faster than zlib as well as packing tighter. Every Mac Plainsong supports
  has been able to mount this format since macOS 10.11.
- Searching dictation history no longer writes an audit-log row. It is a read
  that changes nothing, and the search field re-runs on a debounce and again
  whenever the recordings list changes, so a minute of typing buried the rows
  that record an actual change. "Process again", deletion and retention still
  write theirs.
- **The macOS sidecar now ships Candle's Metal backend** (`candle-metal`),
  so the Distil-Whisper and Whisper large-v3-turbo providers run on the GPU
  instead of CPU F32. Measured on an M4 Pro with a combined
  `candle-metal,ort-coreml` dev binary on a loaded shared machine (two usable
  processes): distil-large-v3.5 went from 32.8 s to 0.96 s p50 for a 5.3 s
  utterance; the as-shipped binary itself was not re-measured (a keychain
  prompt blocked it) and a quiet-machine re-run is still owed, so treat the
  figures as provisional. `scripts/sidecar-cargo-features.mjs` is now
  the one list of macOS-only sidecar features, shared by the release build,
  `lint:rust` / `test:rust` / `benchmark:latency`, CI, and the third-party
  notices. The `ort-coreml` CoreML execution provider was measured as well
  and deliberately left out: it regressed Moonshine (24 s first-load
  compile, slower steady state). Receipt:
  `artifacts/qa/acceleration-receipt-2026-09-01.md`.
- The personal dictionary now reaches the recognizer, not only the text
  afterwards. Each dictation builds a vocabulary hint from the dictionary
  entries and plain-word snippet triggers that apply to the app in front
  (same app/category scoping as the replacement pass; newest first; deduped;
  capped at 60 terms / 600 characters; nothing sent when nothing applies) and
  hands it to the provider with the audio: whisper.cpp as the initial prompt,
  OpenAI and Groq as the `prompt` field (both as one framed sentence,
  `Vocabulary: term, term.` — a bare comma list measurably hurt `base.en` on
  the repo fixtures), ElevenLabs Scribe as `keyterms`.
  Snippet expansions and misheard spoken forms are never sent; the prompt
  is capped at an estimated 200 tokens under whisper's window, withheld on
  near-silent or sub-half-second audio, and an output that only echoes the
  hint on quiet or sub-second audio is decoded again without the prompt
  rather than typed as-is. Cohere's
  OpenAI-compatible endpoint documents `prompt` as unsupported, and Parakeet,
  Moonshine, Candle, Qwen3 and Apple Speech have no equivalent, so those
  routes are unchanged. Note for ElevenLabs users: ElevenLabs bills a 20%
  surcharge on any request that carries keyterms, so a non-empty dictionary
  now costs 20% more per Scribe dictation. `benchmark-latency` gained
  `--vocabulary` so the effect can be measured on the fixtures.
- **Parakeet TDT 0.6B v3 is now the default and recommended dictation
  model** (640 MB), because this repo's own benchmark shows whisper.cpp
  `base.en` mis-transcribing words it hasn't seen before — including
  "Plainsong" itself. Whisper `base.en` (142 MB) remains available as the
  smaller-download alternative in first-run setup, and installs that already
  had `base.en` configured keep it and keep getting its background
  auto-download; nothing forces a re-download. The meeting lane's default is
  unchanged.
- **Meeting capture no longer depends on having an AI route configured.**
  Recording, transcript, and playback are judged on capture alone; a missing
  or unconfigured AI provider (e.g. Ollama not installed) now only degrades
  the notes/summary messaging, quietly, instead of disabling "New meeting,"
  the consent dialog, and the dashboard quick action the way it did when
  capture and AI-notes readiness were the same check.
- **Dictation profile tiles no longer silently turn on clipboard copying.**
  Every built-in mode and recommended app style previously set
  `copyToClipboard: true` on selection, which permanently overwrote whatever
  the user had copied on every subsequent dictation. Clipboard copying is
  off by default now and is only ever changed by the explicit toggle above.
- **The dictation language picker reflects what the selected model can
  actually transcribe**, instead of a fixed 7-option dropdown (auto-detect
  plus 6 languages). A multilingual Whisper model now offers its full
  published set (99 languages, 100 with `large-v3`'s Cantonese support);
  Parakeet TDT v3 offers its 25 supported European languages; an
  English-only model states that in a sentence instead of showing a picker.
  Saving a language selection is validated against the selected model's real
  coverage rather than a fixed 12-language allowlist that used to accept
  languages an English-only model couldn't handle and reject languages a
  multilingual model could.
- Recording encryption now streams in fixed 1 MiB frames instead of holding
  a whole track (and its ciphertext copy) in memory, and checks free disk
  space first — if there isn't enough, it defers encryption and keeps the
  recording intact rather than failing the meeting stop.
- Learned dictionary corrections (names, jargon, product names taught via
  the personal dictionary) now apply to meeting transcripts, summaries,
  action items, and auto-generated titles, not only to live dictation.
- Custom dictation mode prompts are now honored when built on the Messages,
  Email, or Meeting Follow-up presets, not only on the default preset.
- Systemwide text insertion at the end of a dictation now runs off the async
  runtime, removing an up-to-one-second stall it previously caused elsewhere
  in the app.
- Disk-space thresholds for an in-progress meeting are now sized to how
  many audio tracks that meeting actually writes (microphone-only vs.
  microphone-plus-system-audio) instead of one fixed byte budget that
  refused or warned mic-only meetings too early.
- Model currency: the Gemini analysis default is now `gemini-3.7-flash`; the
  OpenAI analysis default is `gpt-5.6-luna`; the DeepSeek default is
  `deepseek-v4-flash`; the Ollama default is `qwen3.5:4b` (matching the
  Settings empty-state hint, which also now suggests `ollama pull
  qwen3.5:4b`); the OpenAI cloud dictation default is `gpt-transcribe`
  (meeting-lane OpenAI transcription stays pinned to `whisper-1`, the only
  OpenAI cloud model that returns the segment timestamps meetings need); and
  the ElevenLabs default is `scribe_v2` (`scribe_v2_realtime` was
  websocket-only and could never work through this app's upload path).
  Context-window budgeting now recognizes GPT-5.x and Gemini-3.x models'
  real ~1M-token windows instead of clamping them to a stale estimate.
- The stored meeting-lane default now names the route the meeting lane
  actually runs: `parakeet` / `parakeet-tdt-0.6b-v3`. It was stored as
  whisper.cpp `base.en`, but whisper.cpp has never been a meeting-supported
  provider, so that slot was never read and every fresh install already
  transcribed meetings with Parakeet. A settings file still carrying the old
  `whisper`/`base.en` meeting pair is rewritten to Parakeet on load; shared
  dictation/meeting selection is untouched. No transcription behavior
  changes; the settings file stops claiming a route that never ran.
- The unused `toggleDictationAlternates` shortcut key is gone from the
  settings schema (it was only ever written as an empty list). Old settings
  files that still carry it load cleanly and are rewritten without it.

### Fixed
- Sidecar helper execution now uses absolute macOS utility paths and a
  restricted environment. Temporary transcription audio is created with
  owner-only permissions and removed by scoped cleanup guards.
- Dictation cancellation is scoped to the active session and no longer risks
  a tracker-to-audio lock inversion during replacement starts or force-stop.
- Meeting capture admission now reserves the exact encrypted vault staging
  size from the cipher format instead of duplicating its constants.
- Local model pulls reject truncated streams, bound buffered output, cover the
  final catalog request with cancellation, and prevent stale requests from
  overwriting a newer installed-model state.
- First-run setup never appeared for anyone who had run an earlier Plainsong
  build, and Plainsong now decides whether to show it from whether the app
  actually works rather than from a flag. The flag was
  `nautilus_onboarding_complete` in the renderer's localStorage, which lives in
  the Electron user-data directory that every development build shares with the
  packaged app: install the signed DMG onto a Mac that had ever opened
  Plainsong and it read "already onboarded" off months of old runs, skipped the
  wizard in silence, and left the reader to find and grant every macOS
  permission themselves. Setup state is now a durable, inspectable record in
  `settings.json` (`onboarding`: when setup finished, on which version, and
  which grants were visible at the time), written only by the sidecar. But the
  record does not decide either: on every launch Plainsong checks whether
  dictation can actually run — microphone permission, a dictation model on
  disk, and Accessibility when the configured insertion mode needs it — and
  offers setup when it cannot, so a permission revoked in September gets help
  rather than a stranded app. A profile still carrying the old flag is believed
  only where the app is demonstrably working, and the record is written for it
  then. "Skip setup for now" is now recorded as a deferral against exactly what
  was missing, so it stays quiet about that and speaks up again when something
  else breaks; Settings › General › Setup › "Show setup again" reopens it at
  any time. The same fix covers the write-only
  `nautilus_meeting_onboarding_complete` flag. Evidence, captured against the
  packaged app on a fresh data directory and on one carrying the legacy flag:
  `artifacts/qa/onboarding-first-run-2026-09-03.md`.
- The first-run permissions step now explains each macOS grant instead of
  listing four switch names. All six Plainsong asks for are there — Microphone,
  Accessibility (plus the keyboard fallback granted from the same list),
  Screen & System Audio, Speech Recognition, Calendar and Notifications — and
  each row says in one sentence what Plainsong does with it, in another what
  still works without it, shows whether it is on right now, and offers a button
  to that exact System Settings pane. The state re-checks when the window comes
  back, so a switch flipped in System Settings updates here without a relaunch.
  Optional grants are marked and never drawn as faults, and Notifications says
  plainly that Plainsong cannot read that answer — macOS decides it the first
  time a notification is shown and does not report it back — rather than
  guessing at "not granted".
- Speaker separation can now report a turn as short as three seconds, where it
  used to need five. The old floor deleted most of an ordinary conversation:
  on a five-minute recording with three-second turns it got 59% of frames wrong
  and left 121 of 300 seconds with no speaker; the same recording is now 24%
  wrong with nothing unattributed. Averaged over 24 synthetic fixtures (turn
  lengths from 2 to 8 seconds, two and three speakers, with and without pauses)
  and both speaker models, frame error falls from 38% to 17%, unattributed
  speech from 86 seconds in 300 to 3.5, and the right number of speakers is
  found in 45 of 48 runs instead of 33. The floor is not removed, because a
  turn no two windows agree on is noise — without it a two-person meeting comes
  back with sixteen speakers. Turns shorter than three seconds are still left
  without a speaker rather than given the wrong one. Evidence:
  `artifacts/qa/diarization-turn-floor-2026-09-03.md`.
- Quitting Plainsong no longer schedules a sidecar it is about to throw away.
  When the whole process group is signalled — a macOS logout or restart, or a
  QA harness stopping the app — the sidecar can die before Electron's own quit
  path has marked itself as shutting down, and the app read that as a fault and
  logged `[sidecar] restarting in 1000ms (attempt 1/5)` on the way out. The
  replacement was always cancelled a moment later, so nothing was left running,
  but the line reads like a crash that never happened and sent one review after
  a ghost. A sidecar killed by SIGTERM, SIGINT or SIGHUP that Plainsong did not
  send is now treated as the app going away; SIGKILL, a non-zero exit and a
  recycle Plainsong initiated itself still get their replacement.
- Remembered voices now store what Settings says they store. A per-meeting
  voice signature is written only for a speaker who is given a name, by you or
  by "Apply a confident match without asking", instead of for every speaker in
  the room. Other speakers' numbers are held in memory while Plainsong is open
  and never written down, so an unnamed voice leaves nothing behind. Turning
  the feature off stops new collection but does not delete existing remembered
  voices; use Forget or Delete all to remove those.
- Renaming a speaker works again on meetings recorded before "Remember voices"
  was turned on. The rename editor offered to remember a voice Plainsong had
  no signature for, defaulted that offer to on, and the save was then refused
  outright — so an ordinary rename failed. The offer now appears only where
  there is a signature, and asking to remember one that does not exist falls
  back to a plain rename.
- Typing a speaker's name over one Plainsong applied by itself now clears the
  "auto" marker and unlinks the remembered voice it replaced, instead of
  leaving the transcript claiming a name you just corrected came from a voice
  match.
- Dismissing a suggestion with "Not them" is remembered for speakers you have
  not named. It previously did nothing at all for them, so the same wrong
  suggestion came back on every visit.
- "Delete all" under Remembered voices now clears the suggestion chips on the
  meeting you have open, instead of leaving them offering names for voices
  that no longer exist until you navigate away and back.
- "Not them" is refused while "Remember voices" is off, like every other write
  the feature makes. It wrote to the voiceprint columns with the switch off.
- The streaming live preview no longer shows a word twice. When the recognizer
  reported a shorter settled prefix than the popup was already showing —
  ordinary flicker, and deliberately ignored — the tail that came with it was
  pasted on unchanged, so "ship the" followed by "ship" + " the release" was
  drawn as "ship the the release". The tail is now re-cut at the boundary the
  popup kept.
- The streaming live preview now hears the last half-second of what you said.
  It fed the recognizer only whole chunks and never closed the stream, so up
  to 560 ms of speech reached nothing and the last words stayed uncommitted.
  It now feeds the remainder and finalizes once before the recognizer is put
  down. What gets typed is unchanged either way: that is still the finished
  transcription made after you stop.
- A live preview that stops answering can no longer leave a second copy of its
  model loaded. The stop path gave up after two seconds and *detached* the
  task rather than cancelling it, so the next dictation could open a second
  ~1 GB engine beside the first. The task is now aborted, and only one preview
  engine may be resident at a time — a dictation that cannot get the slot goes
  without a streaming preview instead.
- The Models screen no longer accuses an interrupted download of failing its
  checksum. Any live-preview engine file that was on disk and not ready got
  "did not match its pinned checksum"; a short file now says the download did
  not finish, and a whole one says Plainsong could not verify it.
- CAM++ speaker embeddings were being computed by a corrupted graph, and are
  now correct. The ONNX Runtime the sidecar links rewrote CAM++'s 52 no-op
  padding nodes into its averaging layers in a way that changed how the last,
  partial averaging window is divided — wrong at almost every input length,
  including the two-second window Plainsong actually uses. The error there was
  small enough to look like nothing (the affected embeddings are 0.97–0.99
  similar to the correct ones), so speaker separation still worked; at other
  window lengths the same defect destroys the embedding entirely. CAM++ now
  runs with that rewrite turned off and matches the runtime the model was
  published against exactly, at every length tested, for about 5% more time per
  embedding on that one model. The other three speaker models were never
  affected and are unchanged. Speaker profiles you already saved with CAM++
  still match — checked against every fixture rather than assumed, in
  `artifacts/qa/voiceprint-recalibration-2026-09-03.md`. The voice-matching
  thresholds were re-derived for all four speaker models on the corrected
  embeddings and none of them moved, so nothing about when Plainsong offers or
  applies a remembered name has changed. Measured in
  `artifacts/qa/campplus-divergence-2026-09-02.md` and
  `artifacts/qa/voiceprint-recalibration-2026-09-03.md`.
- The Speech Recognition permission row says what granting it actually
  permits. macOS named that permission when speech recognition meant sending
  audio to Apple; Plainsong runs both Apple engines with server recognition
  off, so the row now says it records your consent to on-device processing
  rather than only that it is "required for transcription".
- Every other place Plainsong asks for Speech Recognition now says the same
  thing. The setup line the Models screen shows when the permission is
  undecided or denied, the Speech recognition tile in Settings, and the
  first-run permission step all now say that macOS transcribes on this Mac and
  that the permission is Plainsong's record of your consent to that, not
  permission to use a server. Only the one row said it before, so the reader
  who met the request anywhere else still met the old meaning. The permission
  gate itself is unchanged and deliberately so: on macOS 26 or newer,
  SpeechAnalyzer will transcribe with the permission still undecided, and
  Plainsong refuses anyway — in the app and in the helper process that does the
  recognizing — because that grant is the only consent record this route has.
  `docs/beta/KNOWN-LIMITATIONS.md` says so too.
- "Installing language…" has a Cancel beside it, and stops on its own if
  macOS goes quiet. The Apple language install waited on the OS with no
  deadline and no way out: an install that never finished held the button,
  the progress line and a background helper process until Plainsong was
  quit. It now stops after twenty minutes, or after three minutes with no
  progress reported, and Cancel ends it immediately — and reads as "Language
  install stopped", not as a failure. Live Apple dictation gets the same
  treatment: a helper that stops responding is ended and says so instead of
  hanging.
- A meeting transcribed with Apple Speech can no longer be saved without
  timestamps. The meeting route decided that SpeechAnalyzer would run and
  then let the transcription decide again a moment later; if the language
  assets or their reservation changed in between, the older recognizer ran
  and returned text with no timed segments, and the meeting was saved with a
  transcript and no timeline, silently. The engine is now carried down from
  the decision that cleared the meeting, and a result without timestamps is
  refused with a message naming which engine ran instead of being written to
  the meeting.
- Apple Speech is offered for meetings the first time you look, instead of
  after some other screen happens to refresh. Whether the route was
  meeting-capable was answered "no" until something had probed, so a Mac
  that could serve meetings was told it needed macOS 26 — which it had.
- Plainsong builds again on a Mac whose Xcode predates macOS 26. The Apple
  Speech helper referenced the SpeechAnalyzer API unconditionally, so an
  older SDK failed to compile it and the whole app stopped building. The
  build now checks the SDK and, when it is too old, compiles the helper
  without that section: the app then runs the older recognizer and says so,
  exactly as it does on macOS 13-15.
- The route picker says what a cloud speech route costs and whose language
  claim it is showing. The per-minute price only appeared in the model name
  the sidecar sends, not in the line you read while choosing; and Deepgram and
  Gemini had no language description at all, so the picker fell back to "the
  selected model's languages". They now name the upstream claim -- Deepgram's
  multilingual code-switching, Google's 85+ languages -- and mark it as
  upstream's, without inventing a language list Plainsong has never tested.
- Deepgram now transcribes the language you chose. Plainsong sent no language
  at all, and Deepgram's default is English, so a French meeting came back as
  English nonsense while the route advertised itself as multilingual. With the
  transcription language set to English it asks for Deepgram's English model;
  on anything else, including auto, it asks Nova-3 to code-switch. Deepgram
  prices those differently ($0.0043/min against $0.0052/min) and the picker
  now says so. Nova-3 Medical is English-only and is always asked for English.
- A whole-meeting request now carries the options the caller built for it.
  They were discarded on the from-disk path, which is the one a whole meeting
  takes, so the language could not reach it and neither could keyterms.
- The whole-meeting Deepgram limit says what it is. Plainsong claimed a
  "Deepgram four-hour ceiling"; Deepgram documents no duration limit at all,
  only a 2 GB request size and a ten-minute processing timeout. Four hours of
  a meeting recorded at 48 kHz is 1.38 GB, past Plainsong's own 1 GiB request
  cap, so the stated figure was unreachable anyway. The ceiling is now two
  hours, described as Plainsong's own, with the arithmetic behind it in the
  code and the docs.
- Two speakers in a Gemini meeting are no longer merged into one. The
  provider's speaker labels were converted with arithmetic that mapped both
  "speaker 0" and "speaker 1" onto Plainsong's first speaker, so any response
  numbered from zero silently attributed two people to one badge. Labels are
  now assigned in the order they first appear, which cannot merge two of them
  and does not depend on where the provider starts counting.
- Audio uploaded to Google for a Gemini transcription is now deleted on every
  path out, and you are told when it cannot be. Two exits skipped the delete
  entirely: an upload that succeeded but answered with something Plainsong
  could not read (the uploaded file's name was never captured, so there was
  nothing to delete with), and a cancelled transcription (the delete ran after
  the work finished, and cancelled work never finishes). In both cases the
  recording stayed in Google's file store for its 48-hour lifetime with no
  sign of it. A failed delete was also only a log line; it is now an audit
  entry and, for a meeting, a note on the finished recording saying the audio
  is still there and for how long.
- A meeting sent to Gemini Transcribe is no longer loaded into memory whole.
  The recording is streamed to Google's Files API in 256 KB reads, the way
  the Deepgram route already did, so peak memory is one buffer instead of the
  length of the meeting -- 172.8 MB for a thirty-minute recording captured at
  48 kHz.
- Turning speaker separation off now also stops the meeting being sent as one
  diarized request. The whole-recording request exists only to get usable
  speaker labels out of a cloud provider, but it was gated on "keep the
  speakers a cloud provider sends back" alone: with speaker separation off,
  the meeting still went out in one diarized request, was charged for the
  speaker analysis, and the labels were discarded on arrival.
- Deepgram and Gemini Transcribe can actually be chosen for meetings. The
  sidecar's list of meeting-capable providers never gained either one, so
  both counted as dictation-only: settings normalization rewrote a Deepgram
  meeting selection back to Parakeet on the next save, and the whole-file
  request and provider speaker labels those routes exist for could never run.
  Both are meeting providers now, and the list is pinned against the picker's
  own in both directions.
- Deepgram and Gemini Transcribe are treated as the cloud routes they are.
  The sidecar's one privacy classification -- the list that decides whether
  audio leaves this Mac -- still named only the four cloud providers that
  shipped before them, so both new routes counted as local: they ran without
  the remote-processing gate (which also means without its cancellation), the
  "remote processing is off" refusal did nothing for them, a dictation
  preference set to local-only would still upload to Deepgram, and a meeting
  set to prefer local routes admitted them. Both are now classified as remote
  everywhere, and the classification is pinned against the picker's own list
  in both directions so a future provider cannot be added on one side alone.
- Settings -> API keys now offers the transcription services, not only the
  language-model ones. Every cloud speech route's setup text said "Add a key
  in Settings -> API Keys" and the picker there had no entry for ElevenLabs,
  Groq or Cohere, so there was no way to add one: the packaged app strips API
  keys out of the sidecar's environment, which left the keychain as the only
  route and the keychain unreachable. Deepgram joins them; Google Gemini was
  already listed.
- The diarization model chosen in Settings is now the one the automatic
  post-meeting speaker pass uses. It previously always ran ECAPA-TDNN no
  matter what the picker said; only the explicit "identify speakers" action
  honoured the setting.
- Choosing a speaker model you have not downloaded no longer costs you speaker
  labels. "Is this model ready" was answered by checking ECAPA-TDNN whatever
  model was asked about, so picking CAM++ (or ResNet34, or ERes2NetV2) without
  downloading it passed the check and then failed inside the run, silently, on
  every meeting. Readiness now checks the model you picked; if it is missing,
  the meeting is diarized with the downloaded default and says so — "Speaker
  labels used ECAPA-TDNN 512 because CAM++ is not downloaded." With nothing
  downloaded at all, no speaker labels are claimed.
- The MODEL WEIGHTS section of THIRD-PARTY-NOTICES.txt now also accounts for
  the pyannote community-1 bundle the experimental diarization backend fetches.
  No shipped build enables that backend, but its pin lives in the sidecar
  source, and the notices record what the mirror actually declares: nothing.
  Upstream is CC-BY-4.0 and gated; that is stated as upstream's terms, not as
  the mirror's, and the artifact is counted among those awaiting a human
  answer.
- Moonshine Tiny can transcribe. It shares no decoder geometry with Moonshine
  Base — six layers of 36-wide attention heads against base's eight of 52 —
  but the key/value cache was built to base's shape for both, so selecting
  Tiny failed on the first decode step with "Got invalid dimensions for input:
  past_key_values.0.decoder.key". The cache is now sized from the decoder's
  own ONNX input shape, with a per-model table as the fallback.
- THIRD-PARTY-NOTICES.txt now has a MODEL WEIGHTS section naming every model
  Plainsong can download — repository, pinned revision, files and license —
  including the terms that differ from the code's: Parakeet's CC-BY-4.0
  attribution and S1-mini's naming clause. The section is generated from a
  manifest and covered by the release license gate, and it records honestly
  the one artifact whose upstream declares no license.
- Speaker models now appear in the list of downloaded models, and can be
  deleted. The four speaker embedders and any experimental pyannote bundle were
  downloaded into the models directory and then never enumerated, so they were
  invisible in the Models screen and there was no path to delete them. Deleting
  a multi-file model (a speaker bundle, Qwen3-ASR, the built-in cleanup model)
  now removes the whole directory instead of failing; the managed models
  directory itself is refused.
- The built-in cleanup model's 473 MiB now appears in the sidecar's list of
  downloaded models, where it was missing entirely. The Models screen's
  "Speech models on this Mac" total still counts only speech models, since
  that is what it says.
- "Keep the model warm: off" now actually releases the built-in cleanup
  model. It used to skip only the warm-up — the first dictation loaded the
  model anyway and it stayed in memory for the rest of the session — so the
  switch saved nothing after your first capture. With it off, the model is
  unloaded a minute after the last dictation, and switching the dictation
  lane to Ollama or a cloud provider releases it immediately. The Models
  screen states what it holds while loaded.
- The Models screen now says which processor the built-in cleanup model runs
  on, and Plainsong no longer starts a new install on that route where it
  would be too slow. On a Mac that falls back to the CPU a 200-word dictation
  takes 11 to 13 seconds against a six-second limit, so the row says so and
  the dictation lane starts on Ollama instead; choosing the built-in model
  there is still yours to make.
- The Apple on-device model row says "Still downloading" while Apple
  Intelligence is fetching its model, instead of "Not available" — a wait,
  not a verdict about this Mac.
- A dictation cleanup that runs past its time limit now stops within a
  token instead of running to the end of its budget. The built-in model
  (S1-mini by Superwhisper) is held behind one lock, so an abandoned cleanup
  used to leave every later dictation of the session waiting on it with the
  GPU still busy; the first slow cleanup no longer breaks the rest.
- The built-in cleanup model can no longer put its own markup into your
  document. A reasoning block or a stray chat-turn marker in the model's
  output is removed, and a result that is nothing but reasoning falls back
  to the text the local pipeline already produced.
- Chat-turn markers in a transcript — reachable through a dictionary
  replacement you wrote yourself — are rewritten as plain text before the
  built-in model sees them, so a dictation cannot open a second turn and
  address the model as its instructions.
- A question that starts with a path can be asked again. Any leading "/"
  opened the saved-prompt picker, and both chat boxes refuse to send while it
  is open, so "/Users/me/notes.txt is failing to import" could not be sent at
  all. The picker now closes as soon as nothing matches what you typed, and
  its footer says Esc closes it.
- A pre-meeting brief's citations are numbered references you can click,
  each naming the meeting it came from, instead of the raw "L1"/"L4" evidence
  IDs the model wrote.
- A saved-prompt change that fails to write now says so in the Manage prompts
  dialog. Settings reported every such change as saved without waiting to
  find out.
- Attendee names arriving from a calendar invite are stripped of bidi
  overrides and control characters before they are shown, exported or put in
  a prompt.
- "Prepare" on a calendar cue no longer reads the whole meeting library to
  look at the newest few hundred.
- Numbers as digits no longer reads an ordinary sentence as a date. "I may
  second that motion", "we may first go" and "I march second in the parade"
  keep their words; a month name that is also an ordinary word now needs a
  year, a date word in front of it, an explicit "the", a clock time after
  the day, or the head of a phrase before a day converts.
- Numbers as digits no longer drops punctuation that sits inside a phrase it
  rewrites: "ten per (cent", "the first of (May" and "twelve dollars and
  fifty (cents" keep their parenthesis.
- A one- or two-letter dictionary correction no longer splits a number it
  merely appears inside — "twenty five servers" came out "20 five servers"
  when a correction replaced text with "v".
- A phrase expansion whose trigger contains a spoken number now still fires
  with Numbers as digits on; "two factor auth" was being rewritten to
  "2 factor auth" before the expansion could match.
- Numbers as digits no longer runs over the result of a voice command, so
  "replace two with three" can only change what it was asked to change and
  leaves the rest of the previous insertion alone.
- Numbers no longer come out half-written. "ten to one odds", "point five"
  and a spoken digit run of a length with no phone shape stay as words, and
  a run containing a spoken "oh" is written whole — "room two oh one"
  becomes "room 201" rather than "room 2 oh one". A time preposition also
  stays in scope across a list, so "at three fifteen, three thirty and three
  forty five" is three times.
- Large numbers are written with thousands separators the way they would be
  typed: 75,000 for cardinals from ten thousand up, $1,200 for currency from
  one thousand up. Years never get one.
- "twenty-one" now converts like "twenty-first" already did, with either the
  ASCII hyphen or the non-breaking hyphen some decoders emit.
- The AI formatting pass is now told to keep numerals, currency, times and
  dates exactly as written, so it cannot spell out what Numbers as digits
  just wrote.
- The model manager now lists the GGUF weights under
  `models/transcribe_cpp`, and deleting one removes the file and its
  integrity receipt. They were downloadable but invisible, so up to 1.42 GiB
  could sit on disk with nothing in the app able to show or reclaim it.
- A meeting only stops itself for a call ending when it is the call whose
  offer was actually accepted. A recording started any other way, or started
  from an offer that was waved away, is no longer ended because some
  unrelated conferencing app quit.
- Call detection no longer announces "Google Meet call started" for a
  browser tab that merely has the word "Meet" in its title. It now matches
  Google's own title shapes and, for the browser route, also requires the
  microphone to be open by another process.
- A browser is only asked for its window titles when the microphone is
  already open elsewhere or when it is where the current call was found;
  reading them every few seconds switched Chromium into full accessibility
  mode for good. Each window read now carries its own quarter-second
  timeout, so an unresponsive browser costs a poll a fraction of a second
  rather than a minute.
- A meeting going quiet is now warned about at half the silence fuse ("No
  audio for 7 minutes; Plainsong stops this meeting in 8 unless sound
  resumes") instead of only in the sentence that announces the stop.
- Pauses are written to the meeting as they happen rather than only at stop,
  so a crash mid-meeting keeps the markers of where the gaps are.
- Stopping a meeting while it is paused no longer appends the audio the
  mixer was holding back from during the pause, and time spent paused no
  longer counts toward the "captured seconds" a degraded meeting reports.
- The "Zoom call started" notification no longer fires while Plainsong is
  the frontmost app, where the Meetings header already shows the same offer;
  and a shown notification is kept alive until it is clicked or dismissed,
  so its click still opens the consent sheet minutes later.
- A meeting recorded alongside a detected call, and one started from a
  calendar event, now both carry that call's or event's conferencing service
  on the recording.
- Onboarding's line about call detection now names Slack and Discord, which
  detection has always matched.
- **The vault's database encryption step did not encrypt the database.**
  Turning the vault on generated a key, stored it durably in the macOS
  Keychain, reported "database encrypted", and left `plainsong.db` readable
  by anything that could open the file: the step used `PRAGMA rekey`, which
  SQLCipher documents as a no-op on a connection that was never keyed, and it
  returns success either way. Encrypted meeting audio and Keychain storage
  were not affected. The migration is real now — `sqlcipher_export` into a
  fresh keyed database beside the original, the schema version carried across
  by hand (the export does not carry it), fsync, a check that the new file
  opens with the key and does *not* open without it, then an atomic rename
  over the original; any failure before that rename removes the staging file
  and leaves the plaintext original intact and open. Every install that
  turned the vault on is in the "key stored, database plaintext" state, so
  the app detects it at launch and runs the migration then, holding the same
  vault-migration exclusion the Settings path holds, writing an audit event,
  and telling you in the app that it happened. A migration that cannot finish
  no longer stops the app from launching: it keeps working on the plaintext
  database and reports the database as not encrypted, which is the truth. The
  `plainsong` CLI now probes rather than trusting the Keychain, so it opens
  either kind of database and its `stats` reports the file's real state.
  Note the one thing an atomic rename cannot do: it unlinks the old plaintext
  pages rather than overwriting them, so they stay recoverable on the volume
  until reused. See docs/beta/PRIVACY-AND-CLOUD.md.
- The `plainsong` command read its Local tools switch through a path that
  honours `PLAINSONG_CONFIG_DIR`, so anything that could set that variable
  could point the gate at a settings file it wrote itself while the database
  path and its Keychain key stayed real. The gate now reads only the file the
  app writes.
- A meeting note, transcript or dictation containing a multi-byte character
  immediately before the text `untrusted_content` crashed the MCP server
  mid-response (a byte-offset slice landing inside the character). The frame
  neutraliser also missed `</ untrusted_content>` — whitespace inside the tag
  punctuation — which a lenient reader would still take as the frame ending.
- The `plainsong` CLI's `stats` read and parsed every transcript in the
  database to count how many recordings had one; it is a single query now.
- The read-only database open sets its busy timeout before the first statement
  that touches the file rather than after, so a reader started while the app
  is mid-write waits instead of failing.
- `get_meeting` over MCP capped only the notes field, so a long summary, a
  wall of action items, or a provider's error message pasted into the meeting
  could each blow past the 60k result budget on their own. Every field is
  capped now, with one `truncated` flag and the real action-item count. The
  provider error text and the meeting template id are also wrapped in
  `<untrusted_content>` frames like the rest of the meeting's text.
- The MCP server now enforces the 2026-07-28 revision's per-request rule that
  a client declaring that version also sends its capabilities (`-32602`
  otherwise), and answers `server/discover` in the modern shape even when the
  request carries no `_meta` at all, which is how a client that does not yet
  know a version has to ask.
- An over-long MCP request line was refused and then drained through the
  unbounded reader, which handed back exactly the allocation the size cap
  exists to refuse. It is drained through the bounded reader now.
- "Install command-line tool" treated any symlink at `/usr/local/bin/plainsong`
  as one of Plainsong's own and replaced it; a link pointing at anything but a
  `plainsong-cli` binary is now left alone and reported as occupied. The
  install also no longer unlinks before it symlinks — it writes the link under
  a temporary name and renames it into place, so a failure can no longer leave
  the machine with no `plainsong` command.
- Opening an encrypted (SQLCipher) database failed every time with "Execute
  returned results": the key check ran a `SELECT` through rusqlite's
  `execute`, which refuses any statement that returns rows. No install had a
  vault key yet, so nothing caught it until the read-only CLI open was tested
  against a keyed file. The open and rekey paths now verify the key with a
  query. Found while adding the local tools; regression-tested in
  `db::tests::keyed_open_round_trip`.
- Opening the same meeting's audio repeatedly no longer decrypts it again
  every time: each open used to write another full-length plaintext copy that
  stayed on disk until the vault locked (twenty opens of a two-hour meeting
  left roughly fourteen gigabytes behind). Players for one meeting now share
  the one decrypted copy, playback decrypts only the track it actually plays
  instead of all three of a dual-track meeting, and a fourth meeting opened
  for playback at once is refused with a message that says to close one.
  Reloading the window, a renderer crash, a preparation that timed out, and
  "Reset app state" all release the tokens they leave behind, so the
  decrypted audio goes with them.
- A subtitle cue for a very short turn no longer runs over the top of the
  next cue: it is still held long enough to read, but never past the moment
  the next speaker starts.
- The Word export no longer italicises identifiers: `file_name_here` keeps
  its underscores, because `_` now marks emphasis only at a word boundary.
- An action item whose owner the meeting called by their first name is no
  longer dropped when the speaker alias spells the name out in full ("Priya"
  against "Priya Raman"). Transcript words must match exactly: capitalization
  alone no longer lets a fabricated owner such as "Mark" match "Marketing".
- Following the audio no longer re-renders the whole Meetings view about four
  times a second, and the up and down arrow keys inside the transcript no
  longer move the reading position while a control in it has focus.
- "Open audio file" and the stored waveform could not open a recording
  encrypted by the streaming vault writer: the runtime decrypt path still
  ran the pre-streaming whole-file decoder on every file, which fails the
  integrity check on a PSVAULT1 payload. It now streams PSVAULT1 frames into
  the temporary file and uses the whole-file decoder only for legacy
  payloads, which is also what keeps a long meeting out of memory.
- Dictation bindings refuse the chords macOS owns (Cmd+Q, Cmd+W, Cmd+Tab,
  Cmd+Space, Cmd+H, Cmd+M), and a modifier on its own can only be Fn — a lone
  Cmd would have started dictation from an ordinary pause mid-chord. Both the
  sidecar and the Settings screen say so in the same words.
- A shortcut written with the macOS symbols kept its modifiers. The sidecar
  was deleting them when it normalized a trigger, so a symbol chord read as
  its bare key: it could fail validation as "ordinary typing", and two
  different chords could look like the same trigger.
- A binding whose activation behavior was missing or unrecognised is now read
  as "follows the setting above" instead of being dropped, matching what the
  sidecar already did — the two sides could otherwise register different
  hotkeys from the same file. Only F1 through F24 count as a function key.
- The first click of an extra mouse button on a binding's recorder now
  registers. It was discarded because the click had not focused the field
  yet, so binding a mouse button took two clicks.
- The "next profile" notice reaches a dictation overlay that had to be
  created to show it, instead of arriving before that window could listen.
- The dictation HUD's "next profile" notice is rust and neutral instead of
  gilded. Picking a profile is a mode selector, and gilding it competed with
  the live recording moment gold is reserved for.
- "Next profile" now walks the profiles in the order their tiles are shown,
  so the ready-made Coding and Quiet profiles land where you see them rather
  than behind whatever you built yourself.
- A binding saved as hold-to-talk on a machine where the native shortcut
  helper is not running no longer reads as "Follows the setting above". The
  hold option is shown, disabled, with the reason, and the row says the
  binding presses to start and presses again to stop until the helper is
  available.
- Editing a dictation binding while recording no longer strands the
  recording. Each edit saves immediately, and the native shortcut helper takes
  its whole binding table on launch, so the save killed and respawned it —
  swallowing the key release of a hold in progress and leaving the session to
  run until the 10-minute watchdog. A new table is now held back while a
  session or a held key is in flight and applied the moment things go idle,
  and a helper that is replaced anyway hands over the release it owes.
- "Add binding" no longer creates a row that disappears. The new row was
  saved immediately with no keys recorded, and the sidecar drops a binding
  with no trigger, so it survived on screen only until the next reload. The
  row is now held unsaved until the recorder captures a trigger, and written
  the moment it does.
- A dictation binding on the same keys as Open window (or either recovery
  shortcut) now says so in Settings. Dictation bindings are registered first
  and take the keys, so the other shortcut silently stopped working with only
  a line in the console; the conflict check walked the four legacy shortcut
  fields and could not see the binding table at all.
- Two dictation bindings on the same trigger no longer fail the whole
  settings save. The sidecar rejected the entire payload — losing every
  unrelated edit saved with it — where the app's own Settings screen only
  warned in the row. The later of two identical triggers is now dropped on
  save, which is all that could ever have happened anyway, and the row says
  so.
- The wait in front of an insert is now capped once, not once per pass. A
  dictation that both translates to English and then formats used to take a
  full formatting timeout for each, so the real worst case before a word
  appeared was twice the stated budget (12 s on the local split). Both passes
  now share one budget; whatever the first spends is taken off the second.
- Translate to English no longer runs a hidden AI pass on an English-only
  whisper model. Turning the switch on under a multilingual model and then
  switching to a `.en` build left the setting stored as on while the switch
  showed off and disabled, so every English dictation paid for a second model
  call before insertion. The stored flag (built-in profiles and each saved
  profile) is now cleared on save, and the runtime route refuses the case
  independently.
- A mic failure mid-meeting in a "me and them" (microphone plus system
  audio) recording is now detected and noted on the meeting instead of being
  silently padded with silence and presented as a complete recording; a
  replugged microphone can recover without ending the meeting.
- A meeting whose Stop step failed for an unrelated reason after its audio
  was already safely written no longer has that audio condemned — it stays
  usable, and the app can self-repair such meetings on next launch.
- Stopping a meeting can no longer hang indefinitely behind a background
  storage sweep; capture now ends within about 10 seconds regardless.
- Storage-retention cleanup no longer deletes the source audio of a meeting
  whose transcript came out incomplete until the user explicitly
  acknowledges the loss (or it's successfully re-transcribed).
- A mid-meeting warning banner no longer erases the live transcript preview,
  the elapsed timer, or the lost-audio counter already on screen.
- Retired the non-functional "macOS MLX sidecar (advanced)" dictation
  engine: its download step only ever wrote a stub marker file, so selecting
  it always failed transcription. It no longer appears in Settings, and
  installs that had it selected are moved off it automatically.
- A panic in one background worker (a WAV writer, a transcription task, an
  audio callback) no longer takes down the whole local transcription
  process; that one component fails and the rest of the app keeps running.
- Downloaded model integrity receipts are now HMAC-protected with a
  keychain-held key rather than a plain hash, and an accidentally-empty
  pinned digest can no longer silently disable verification of a downloaded
  model file.
- A manual "Retry" on meeting analysis can no longer run alongside an
  automatic analysis pass for the same meeting, and the capture-admission
  check introduced in the prior wave is now actually enforced rather than
  decorative.
- Sidecar-loss and meeting-start failures now show one plain-language
  message and one action instead of a raw process-exit log line or generic
  advice glued onto an unrelated error (for example: "Plainsong does not
  have microphone access, so there is nothing to record" with an "Open
  Microphone settings" action, distinct from a system-audio or disk-full
  failure). A capture source that hard-fails is now described as failed,
  not as having "gone silent," which previously read as a muting problem.

### Removed
- The "Compatibility & Runtime Tuning" panel in Settings › Transcription ›
  Downloads & Diagnostics: Mode (auto/manual), Fallback policy, "Allow MLX
  acceleration routes", "Windows Foundry Local", and the manual engine
  priority list. None of them could change anything on a shipped build.
  `effective_provider_selection` discards `optimization` and `mlx_enabled`
  outright (the MLX route was deleted), `fallback_policy` is normalized on load
  and read by no decision, and `select_requested_engine` only ever returns a
  Windows engine — behind `cfg(target_os = "windows")`, in a product whose own
  KNOWN-LIMITATIONS puts Windows outside the beta. The settings keys still load
  from existing files and no default changed; only the controls that could not
  do anything were removed. `Repair local cache`, the benchmark, and the
  per-engine diagnostics cards stay.
- The never-reachable "post the consent notice into the meeting chat for
  you" automation for Zoom and Google Meet. Its keystroke senders sat behind
  a gate that was hard-wired to off because nothing could prove the meeting
  app's chat field had focus, so no build ever sent a notice. The start
  sheet, the recording popup, and the beta docs now say plainly that
  Plainsong does not post the notice; the notice text and its Copy button
  stay. Automation can only come back with a positive focus-verification
  design and on-device QA.
- The ML punctuation/casing model (`punct_cap_seg_en`, ~210 MB) and the
  `text-recasepunct` build feature. Its restore function had no caller, and
  every shipped speech route already emits punctuated, cased text (see
  docs/model-inventory-upgrades.md item 9 for the per-route table), so the
  download existed to fix a problem no route has.

### Security
- The build dependency graph is clean again. `@xmldom/xmldom` is pinned to
  0.8.15 and `fast-uri` to 3.1.7, clearing one moderate XML-injection advisory
  and four high-severity `fast-uri` advisories (host confusion, two SSRF paths,
  percent-encoded scheme normalization). Both are build-time packages —
  electron-builder's plist writer and Ajv's URI resolver — and neither is in
  the shipped `app.asar`, but `bun run gate:release:dependencies` fails on any
  advisory and a release does not go out over a failing security gate.
- The window title a call was detected through no longer leaves the sidecar.
  It was broadcast to every app window on `meeting-call-detected`, and for
  Google Meet that title is the meeting's own name; only whether a window
  was involved travels now. `docs/beta/PRIVACY-AND-CLOUD.md` says exactly
  what detection reads and what it keeps.
- Dictation now refuses to deliver into password boxes and other secure
  inputs. Before the direct Accessibility write, before the clipboard +
  Cmd+V fallback, and before the Cmd+C used to read a selection, the sidecar
  checks the focused control (`AXSecureTextField` role/subrole), letting
  macOS's system-wide secure-event-input flag decide only when the control
  cannot be inspected; when the check says "secure", nothing is inserted,
  nothing is staged on the clipboard (clipboard-only mode included), the
  words stay in dictation history, and the popup reports the distinct
  `secure_field` outcome in plain language with the Copy action still
  available. The paste fallback re-probes immediately before it touches the
  clipboard, so focus moving between the first check and the paste cannot
  slip a password box in. Previously this was left to whatever the target
  app did with a synthetic paste.
- `shell.openExternal` and in-app link navigation now check a fixed host
  allowlist before opening anything in the user's browser; a link to any
  other host is refused and logged, not opened.
- The dictation and recording overlays can no longer be resized past a fixed
  cap or shown while the user has that overlay turned off; native folder
  dialogs (export, backup, cloud backup) now require a real click or key
  press in the main window; the main window itself rejects unbounded resize
  or move requests; and every `ipcMain` handler now requires a trusted
  top-level frame as its sender.
- The renderer bundle now serves its Content-Security-Policy (including
  `frame-ancestors 'none'`), `X-Content-Type-Options`, and `Referrer-Policy`
  as real headers on every asset the app serves, not only as a `<meta>` tag
  on `index.html`.
- Auto-update now verifies the running app's code signature and Apple
  Developer team before handing off to an installed update, and refuses
  with a manual-download message if either check fails. It previously only
  displayed the signature and rejected exactly the literal string
  `Signature=adhoc`, so any other signature — including one from an
  unrelated Developer ID — passed through unchecked.

### Release infrastructure
- `CFBundleVersion` is now a real integer build number
  (`encodeBundleBuildVersion`, e.g. `900302` for `0.9.0-beta.2`) instead of
  the literal semantic-version string, which macOS has no ordering for.
  `CFBundleShortVersionString` still carries the full semantic version.
- The release DMG now lays out the app icon and an `/Applications` shortcut
  in a sized window instead of Finder's default, unstyled placement.
- macOS entitlements are now split per binary instead of every Electron
  helper process copying the main app's entitlements: the GPU, Renderer, and
  Plugin helpers are narrowed to JIT/inherit only; the generic helper that
  hosts Chromium's audio service keeps audio and nothing else; the sidecar
  and shortcut helper carry no entitlements at all; and
  `com.apple.security.cs.disable-library-validation` has been removed from
  the main app's own entitlements (flagged for packaged-QA verification — if
  a packaged build fails to launch because of this, the fix is to sign the
  offending library, not restore the entitlement).
- The public update feed is now resolved per channel: `/beta/` and
  `/stable/` are separate manifest directories, and the running app
  re-resolves its feed URL from the active channel at check time instead of
  trusting a single URL baked in at build time. A future stable release
  requires publishing `/stable/latest-mac.yml` before stable installs can
  check for updates at all.
- `scripts/build-dmg.mjs` (the local, ad-hoc DMG builder — not the release
  path) now prints an unmissable runtime warning that its output is not a
  release artifact and does not notarize, staple, or apply the release DMG
  layout. The `0.9.0-beta.2` DMG shipped unnotarized because this script was
  used instead of `bun run release:mac`; the warning now prints before and
  after every local build.
- `bun run electron:pack` runs again. The packaged-native-helper gate is an
  `afterPack` hook, and electron-builder emits `afterPack` before it signs
  anything, so the gate was asserting entitlements on binaries that cargo had
  only linker-signed — `plainsong-cli` failed on "no readable entitlement
  property list" and took the whole pack down with it. Signature assertions
  are now skipped per binary when nothing has deliberately signed it, and the
  standalone `bun run gate:packaged:macos:native` stays strict against the
  signed `release/` bundle, where an unsigned helper is now a named failure
  rather than a confusing one.

## [0.9.0-beta.2] - 2026-08-23 (integration candidate)

This private candidate reconciles the full dual-pillar beta with current
application, Rust, and workflow dependency updates. It repairs exact-candidate
QA receipt wiring, separates measured latency from clean-checkout source gates,
closes release-workflow verification gaps, and fixes validated Dictation and
Meetings lifecycle defects before a new package is qualified.

### Repaired
- QA receipt wiring: aggregators and producers now agree on `release/qa` paths.
- Latency gate: self-sufficient source gate separated from measured receipt.
- Release workflow: license and cold-start gates added; Windows publish-on-tag
  removed.
- Meeting lifecycle: stop failures now surface to the user instead of causing
  unhandled rejections; renderer and main-process lifecycle events reconciled.
- Capture admission: privileged storage operations guarded.
- Electron 43 module resolution: process-scoped imports (`electron/main`,
  `electron/renderer`, `electron/common`) resolved for both runtime and tests.
- `nanoid@3.3.18` security fix applied via package.json override.
- Dependency updates from all three Dependabot branches reconciled.

### Verified locally
- 868 Vitest tests, Rust library and binary tests, IPC contract, dead-code,
  TypeScript, renderer build, Electron build, Rust fmt and Clippy.
- Local package: native helpers, licenses, third-party notices, Electron fuses,
  Developer ID signatures, hardened runtime, secure timestamps, arm64, zip
  extraction, size gate (374 MB), cold-start gate (2428 ms).

No `0.9.0-beta.2` artifact has been notarized, stapled, or distributed. Signing,
notarization, Gatekeeper, clean-install, real-device, and updater claims require
fresh evidence from the exact final revision.

## [0.9.0-beta.1] - 2026-08-08 (historical candidate)

The free, open-source relaunch. The previously commercial app (NautilusBot /
Nautilus) was rebuilt as **Plainsong** — MIT licensed, no trial, no tiers,
no telemetry. This limited beta targets macOS on Apple Silicon (arm64).

Dictation and Meetings are both supported release pillars. The beta adds
explicit runtime readiness, bounded recovery, local-first remote-processing
revocation, guarded privileged storage operations, rollback-resistant beta
updates, and exact-candidate QA receipts. The first invite-limited group accepts
the formal real-device Dictation matrix, remaining Meeting lifecycle rows, and
a repeat three-hour capture soak as documented beta risks. They remain required
before public launch. Distribution still requires explicit approval, and
automatic updates remain gated on the exact-candidate updater journey and
publication of the beta update feed. Its historical receipts do not establish
those states for later candidates.

### Added
- **Hold-to-talk dictation**: true press-and-hold via a native macOS
  CGEventTap helper, with automatic fallback to toggle if the helper is
  unavailable.
- **Hands-free dictation**: voice-activity auto start/stop, with an optional
  Silero VAD (ONNX) model download for higher accuracy than the built-in
  energy-threshold gate.
- **Destination-app-aware AI formatting**: dictation cleanup adapts to the app
  being dictated into (email, messaging, AI chat, code editor, notes), with
  per-app overrides.
- **Voice/palette editing of selected text**: Cmd+K commands (shorten, expand,
  proofread, tone rewrite, translate, and more) that replace the selection in
  place.
- **Live streaming partials**: words appear in the overlay as you speak
  (UI-only; never changes the inserted text).
- **Menu-bar tray** with Open/Quit and a minimize-to-tray setting; multi-monitor
  and notch-aware placement for the dictation/recording overlays.
- **Shortcut-conflict detection** with an inline warning in Settings.
- Dictionary/snippet **category scoping**, a "recently learned" list, and a
  capitalization-only quick action.
- Real dictation latency benchmark (`bun run benchmark:latency`) measured on a
  real spoken-speech fixture (`scripts/fixtures/real-speech-44s.wav`).

### Changed
- **Renamed** end-to-end to Plainsong: bundle id `com.plainsong.app`, sidecar
  binary `plainsong-sidecar`, data directory, and all brand text (pre-launch,
  so no data migration).
- Renderer restyled to the manuscript brand (see `STYLE.md`); themes collapsed
  to two.
- Default local route is whisper.cpp (Metal) `base.en`; hot path
  unblocked (concurrent JSON-RPC dispatch, model pre-warm, in-process
  frontmost-app lookup).

### Removed
- All commercial licensing, trial, nag, and entitlement code.
- Telemetry/analytics: none ship; keys live in the OS keychain; dictation audio
  is never persisted (see `../PRIVACY.md`).

## [Pre-relaunch] - 2026-03-02

Work recorded before the rename to Plainsong; names below reflect the app as it
was then.

### Added
- Added benchmark launch gate verifier (`scripts/verify-benchmark-gates.mjs`) for CP-13/CP-14/CP-15 thresholds.
- Added benchmark gate artifact schema (`docs/ci/schemas/benchmark-gate-result.schema.json`).
- Added owner/evidence placeholders across all packaged QA matrix rows.

### Changed
- Updated release cold-start gate process matcher to target the then-current packaged binary `nautilus-bot` (now `plainsong-sidecar`).
- Updated competitor parity command docs (the project has since standardized on bun).
- Updated release/prelaunch readiness docs with current gate status and blockers.
- Improved artifact validator support for `date-time` formats and regex `pattern`.
- Stabilized the recordings view cross-meeting recall test so it waits for the recall button before clicking ([PR #9](https://github.com/JonathanRReed/Plainsong/pull/9)).

### Security
- Updated lockfile dependencies to remediate Rollup path traversal advisory.
