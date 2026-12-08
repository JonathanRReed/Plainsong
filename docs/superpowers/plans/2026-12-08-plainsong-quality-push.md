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
