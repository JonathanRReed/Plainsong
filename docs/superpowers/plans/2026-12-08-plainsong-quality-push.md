# Plainsong quality push

Started 2026-12-08 against `main` at `21063cc9`. Goal: measurably better, with no
regressions. Nothing is committed or pushed without Jonathan's say-so.

Rules for every fix: reproduce with a failing test first where the repo can test
it, make the smallest change, record before and after. A finding marked "read"
came from reading code and is not confirmed until its test fails.

## Baseline

| Check | Before | After |
| --- | --- | --- |
| Typecheck, renderer build, Electron compile | pass |pass |
| IPC contract, dead-code gate | pass |pass |
| JS lint (needs Bun canary) | pass |pass |
| Vitest, loaded machine | 4,115 pass, 95 fail, 1,388 s. Not trusted; CI passes this commit | |
| Vitest, quiet machine | 4,217 of 4,217 pass, 179 s |4,269 of 4,269 pass (52 new). Run time differs with machine load, so no speed claim |
| Rust fmt | pass |pass |
| Rust clippy, local toolchain | 17 errors (CI passes this commit) |17, unchanged |
| Rust tests | 3,624 pass, 1 local-only fail, 65 ignored |3,659 pass (35 new), same 1 local-only fail, 65 ignored |
| Dependency advisories | 30 (1 critical, 25 high, 4 moderate); CI red |0. Packaged-app half of the gate still needs CI |
| Text under 14px (class uses) | 190 | |
| Contrast failures, light text / non-text | 6 / 11 | |
| Contrast failures, dark text / non-text | 9 / 5 | |
| Hard-coded colours | 17 | |
| Dialog close target | about 16px | |
| Renderer bundles (App / recordings / dictation, gzip) | 141 / 83 / 67 kB | |

Idle hands-free wakeups: 200 to 50 a second (scheduled).

Integrated on branch `quality/2026-12-08`, uncommitted, in
`~/.t3/worktrees/Plainsong/quality-2026-12-08`. Waves 1 and 2 are fixed and tested;
nothing has been exercised in a built app.

## Wave 1: loses or changes the user's words or data

| ID | Problem | Status |
| --- | --- | --- |
| F1 | Cleanup turns "do not, er, send" into "do send" | read |
| F2 | Formatter splits "Do not however send" into "Do not. However send" | read |
| M1 | Partly failed re-transcription overwrites a good transcript | read |
| M2 | Incomplete-transcript banner re-transcribes with no confirmation | read |
| M3 | Failed retry says the meeting has no transcript | read |
| M4 | Export redacts ordinary numbers as phone numbers | read |
| S1 | Disk fault during vault setup can delete the only database key | inferred |
| S2 | Reset leaves recovery audio and migration snapshots | read |
| S4 | Retention can orphan audio after a failed unlink | read |
| P1 | X during transcription discards words and the recovery copy | read |
| F3 | Overlapping pastes can lose the user's clipboard | inferred |
| F5 | "replace no with yes" also changes "nobody" | read |
| F7 | Phrase replacement drops the space added at the caret | read |
| F10 | Formatting edits literal snippet text | read |

## Wave 2: blocks or strands a user

| ID | Problem | Status |
| --- | --- | --- |
| O1 | Setup saves an Option shortcut that never registers | read |
| O2 | Slow model download locks the setup window | read |
| O3 | First run never requests Accessibility | read |
| O6 | One rejected shortcut blocks every later settings save | read |
| O4 | Download in progress shows as a missing model | read |
| O5 | "Fix dictation setup" downloads and fails silently | read |
| O8 | Repairing one permission restarts first-run setup | read |
| F4 | Rejected Accessibility write suppresses native paste | read |
| M6 | Quit interrupts queued transcription without warning | read |
| M7 | Meeting cannot start while an audio file converts | read |
| CI | Release gate fails on 30 build-tool advisories (not shipped) | confirmed by audit |

## Wave 3: the approved pill and theme

Spec: `docs/superpowers/specs/2026-12-08-plainsong-pill-recovery-bole-design.md`.
Order: outcome contract in the sidecar, session-scoped pill commands, hold and
release, discard with undo, listening feedback, then Bole.

## Wave 4: polish and honesty

F6 (undo phrase with a full stop), F8 (English punctuation words in French), F9
(clock formatting overrides dictionary), M5 (queued meeting says transcribing),
O7 (bad API key looks fine), O9 (unregistered shortcut is silent), O10 (raw
download errors), S5 (backup labels), S6 (24-hour recovery limit while running),
S7 (link-started recording notice), S8 (stale encryption copy), visual audit
items (focus rings, off switches, destructive contrast, dialog close and height,
editor focus, invalid `hsl()` shadows, pill text size), speed receipt for
stop-to-insertion, crash checkpoint while recording (needs a privacy decision),
dependency PRs #248 and #247 as separate measured tasks.

## Watchers and lifecycle (fix with wave 2)

| ID | Problem | Status |
| --- | --- | --- |
| W1 | A failed dictation leaves hands-free switched off | read |
| W2 | Hands-free dies or hears the wrong mic after device change or sleep | read, wake behaviour inferred |
| W3 | Cancelling a quit can leave the engine dead until relaunch | read |
| W4 | Five quick engine crashes leave no way to retry | read |
| W5 | Hold-to-talk stays degraded after granting permissions in setup | read |
| W6 | Hands-free monitor wakes 200 times a second while idle | read |
| W7 | A handed-off monitor thread can outlive its session | inferred |
| W8 | Voice-started dictation ignores the selected profile | read |

W1 and W2 may explain why hands-free did not activate in the beta.5 tests.

## Open questions for Jonathan

- Local commits on a branch, no push?
- Fix the light-theme focus ring even though Vellum was to stay unchanged?
- Write recovery audio during recording, which also affects history-off users?

## Not measurable as "75% better"

Transcription accuracy, tests that already pass, and speed with no end-to-end
receipt. Each gets its own number or none.

## Fix wave 1 (in separate worktrees, patches collected in scratch)

text-fidelity (Opus), data-safety (Opus), meetings (Sonnet), onboarding (Sonnet),
watchers (GPT 6.2 Sol), bole-visuals (Sonnet). The pill spec (wave 3) follows once
these are integrated, because it shares files with them.

## Review rounds (waves 1 and 2)

| Reviewer | Round 1 | Round 2 |
| --- | --- | --- |
| Claude Opus 5.5 | 6/10 | 8/10 |
| GPT 6.2 Sol | 3/10 | 5/10 |
| Gemini | out of quota, not run | |

Both rounds' findings are fixed. Round 2 fixes have not been re-reviewed; include
them in the pill review. After round 2 fixes: Rust 3,663 pass with the one
local-only failure.

Left knowingly: hands-free reopen still opens the mic under the audio lock; a
panicking transcription task can still hold a quit; a phone number shaped like
"12 000 000" is not redacted.

## Wave 3

Merged into the integration branch: outcome actions and history label decided by
the sidecar, session-scoped Paste here and Copy, hold and release, "Listening for
<app>", the silent-microphone warning, and a bin icon on discard controls.

NOT built: discard with undo. The stop path writes recovery audio, history and
kept audio before insertion, and no harness can run it with fake capture and
insertion, so the safety guarantees could not be tested. It needs that harness
first. Also open: side-docked pill status text is still 11px, and the widened
bottom pill grows to the right instead of staying centred.

After the pill: Vitest 4,288 of 4,288, Rust 3,668 pass with the one local-only
failure, clippy 17 (unchanged), 0 advisories. Round 3 review running.

## Round 3 (pill and round 2 fixes) and final state

Opus 8/10, GPT 5/10. Fixed: no "Paste here" once words are on the clipboard, the
amount redaction exemption removed (years only), partial-retry coverage by whole
intervals, the over-tolerant clipboard check reverted, target name kept through
live text, hold taken under a resting pointer, "Discard dictation" label.
These round 3 fixes have not been re-reviewed.

Left: "Paste here" shares paste-last's target capture, so switching apps in the
milliseconds after the click could pull the old app forward (inferred). A paste
refused before anything is sent still uses up the pill's one try.

Final checks: Vitest 4,290 of 4,290; Rust 3,668 pass, 1 local-only fail;
clippy 17 (unchanged); typecheck, lint, build, IPC contract, dead code pass;
0 advisories.

Not done: discard with undo (needs a stop-path test harness), S7 link-started
recording notice, stop-to-insertion speed receipt, small text outside the pill,
dependency PRs #248 and #247, crash-save while recording (privacy decision).
Nothing has run in a built app.

## Wave 2 (after Jonathan's go-ahead on 2026-12-08)

Jonathan approved commits, a push, a merge to `main` and publishing at Claude's
judgment, then went away. The work is on `quality/2026-12-08`, PR #252.

Lanes merged (each in its own worktree, failing test first):

| Lane | What it fixed |
| --- | --- |
| Readability | No text under 12px (81 uses before), all measured contrast failures cleared in both themes, stray colours moved to tokens, reduced motion |
| Feel | Lists stay on screen during a refresh, Home says when it could not load, error toasts closeable and collapsed |
| Lifecycle 1 | A panicking transcription clears its busy state, quit prompt after 5 minutes with no status, link-started dictation shows the pill and a notice |
| Lifecycle 2 | Hung audio service detected and offered Retry, update staging retried, consent queued through a cold start, one window on a second launch |
| Honest status | Cloud picker says saved dictionary words are sent, beta channel shown as it is, download progress per model |
| Destructive actions | Confirm with a count before shortening auto-delete, confirms on profile, snippet and aside deletes, unsaved-edit guards, export overwrite guard |
| Pill polish | Larger pill so text and buttons fit, centred widening, a refused paste gives its try back, Paste here names no app |
| Backup and restore | Progress-aware restore deadline, rollback on cancel, cleanup of interrupted backups |
| Discard with undo | Stop-path harness (26 scenarios), `discard_dictation` and `undo_discarded_dictation`, 30 second absolute limit on held audio |
| Screenshot defects | Command palette clickable, one Inbox, Setup reachable, dropdown truncation, plain API key wording |
| Follow-ups | Translate to English kept when a profile loads, a cancelled request cannot strand a stop, abandoned imports end as retryable errors |
| Pill finishing | "Copied, press Command-V", no paste hint after an unconfirmed paste, card actions, 30 second cap on a resting-pointer hold |

Real-app check: a CDP driver (`scratchpad/qa/drive.ts`) launches the development
build with isolated data and screenshots every view and pill state in both
themes. It found 13 defects no test saw; all but copy nits are fixed.

Review rounds:

| Reviewer | Round 4 | Round 5 | Round 6 |
| --- | --- | --- | --- |
| Claude Opus 5.5 | 8/10 | 8/10 | 9/10 |
| GPT 6.2 Sol | 5/10 | 5/10 | 6/10 |

Every round 4 finding is fixed. Round 5 findings fixed: the Undo checkpoint
race, undo under a cancelled request, the session lock held over the checkpoint
write, restart during a live capture, a busy service marked hung, discarded
audio held by hover, cards closing under the pointer, a call's consent request
replaced, Home hiding refresh failures, light-theme changes with no measured
reason.

Round 6 was a narrow pass over the round 5 fixes. GPT held the merge on two
items left open until then; both are fixed since (`ddae45de`): a dictation
started from a link waits for a cold pill to load before the microphone opens,
and a chosen export file is reserved with create-new so a late-arriving file is
never replaced.

Final checks at `617effde`: Vitest 4,475 of 4,475; Rust 3,728 pass with the
one local-only failure; clippy 17 locally (unchanged, clean in CI); 0
advisories; all 6 non-shipped feature combinations compile. CI passed,
including "Package and verify (macOS)" on the branch, and the unsigned test
build succeeded.

Round 7 (GPT only, the last three fixes): 6/10, hold. Fixed since: exports
onto a chosen name are published with a hard link, which never replaces, and a
second record link or a stop link during a link start's short wait no longer
starts twice or is ignored. Not done, and the reason GPT still holds: the
microphone start after a link waits for the pill to load and for the notice to
be sent, not for proof that the notice was painted, and it still starts if the
pill fails to load within 2 seconds. `main` starts with no notice at all. A
paint acknowledgement that cancels the start on timeout could break link
dictation in ways only a real Mac would show, so it is left for a build that
can be tried by hand.

Left open knowingly:

- A call's consent request that arrives during a cold start wins over a later
  navigation (for example to Settings), which is dropped.
- Switching a held result card between full and compact restarts its
  countdown; a pointer that does not move again does not hold it.
- The confirmation before "Restart Anyway" does not notice if the capture it
  asked about ended and another began before the click.
- Hands-free reopen and its 2 second device check still run under the audio
  lock. Core Audio can change the device format during the open, so a safe fix
  needs capture ownership reworked.
- The paste-last shortcut and tray paste can still bring the old app forward.
- Crash-save of audio while recording, and an opt-out for sending dictionary
  words to cloud speech services: both are Jonathan's privacy decisions.
- Vellum keeps the system checkbox colour; `--brand-warm-text` would pass
  contrast if a gold one is wanted.
- Dependabot PRs #244 to #251 are untouched.

Not verified: real pasting into other apps, real microphones, permissions, the
updater, and anything in a signed packaged build on real hardware. The release
gate in `LAUNCH.md` needs those receipts and Jonathan's recorded decisions, so
no beta was tagged or published.
