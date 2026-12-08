# Plainsong: pill recovery and the Bole dark theme

Status: draft. The direction and the Bole palette are approved. The test seams
under Testing Decisions still need confirmation.

The two parts ship separately: Part 1 (pill) first, then Part 2 (colour).

## Problem Statement

I dictate into other apps, so when something goes wrong I am not looking at
Plainsong.

- If the words do not land, the small pill offers only "Details".
- The X on the pill throws a dictation away while it is transcribing, and only
  hides the pill once it has finished. A wrong click loses my words for good.
- I cannot tell where my words will go, or that the microphone hears nothing,
  until after I have stopped talking.
- The full popup can say "Kept in history" when I have history set to delete
  immediately.

Separately, the dark theme is hard on my eyes and its colour feels flat.

## Solution

The pill finishes the job where I am. It names the destination, warns me when it
hears nothing, offers to paste or copy when the words did not land, waits while I
am pointing at it, and lets me take back a discard.

The dark theme becomes Bole: a warm black, gold that shifts hue from shadow to
highlight, and vermilion kept for things that went wrong.

## User Stories

Part 1, the pill:

1. As a dictating user, I want a "Paste here" button when my words did not land, so that I can click into the right field and finish without opening Plainsong.
2. As a dictating user, I want a "Copy" button on the same pill, so that I can put the words somewhere myself.
3. As a dictating user, I want the failure pill to name my paste-last shortcut, so that I can recover after the pill is gone.
4. As a user in a password field, I want no "Paste here" button, so that dictation never ends up in a secure input.
5. As a user whose paste could not be confirmed, I want to be offered Copy but not Paste, so that I do not insert the same words twice.
6. As a user pointing at the pill, I want it to stay open, so that it does not vanish as I reach for a button.
7. As a user who discards a dictation, I want a few seconds to undo it, so that a wrong click or a stray Escape does not cost me the words.
8. As a user, I want discarding to be labelled differently from hiding, so that I know which one destroys my words.
9. As a dictating user, I want the pill to say which app it is listening for, so that I notice a wrong target before I finish talking.
10. As a user with a muted or wrong microphone, I want the pill to say it cannot hear me and name the microphone, so that I do not speak a whole paragraph into nothing.
11. As a user who deletes history immediately, I want the pill never to claim it kept my words, so that I can trust what it says.
12. As a user of the narrow edge-docked pill, I want the same actions, so that my pill position does not take recovery away.

Part 2, colour:

13. As a long-session user, I want a dark theme that is properly dark and still easy to read, so that my eyes do not tire.
14. As a colour-blind user, I want every state to have words as well as colour, so that I never have to tell gold from vermilion to know what happened.
15. As a light-theme user, I want Vellum unchanged, so that this work does not move my interface.

## Implementation Decisions

### Which actions each outcome gets

| What happened | Pill says | Actions |
| --- | --- | --- |
| Inserted | Inserted into the app | none |
| Insert failed, words exist | Not inserted | Paste here, Copy |
| Left on the clipboard instead | Copied | none: press ⌘V |
| Paste sent but not confirmed | Check the app | Copy |
| Secure field refusal | Not inserted, secure field | Copy |
| No speech, or no words at all | No speech | none |

- "Paste here" reuses the existing paste-last-result behaviour, which targets
  whatever app is in front when clicked. The secure-field check already runs at
  click time, so hiding the button is a courtesy and not the safety guard.
- Paste, Copy and Undo carry the dictation's session (or expected text), and the
  sidecar refuses a mismatch. Without this an older pill pastes newer words.
- It works from the in-memory recent result, so it also works with history off.
- The pill stays a non-activating panel. No pill button may open or focus a
  Plainsong window mid-dictation. The pill never takes keyboard focus, so it is
  pointer only; keyboard users recover with the paste-last shortcut.
- Pill text is at least 12px and pill buttons are at least 32px tall as rendered.
  The small pill size scales everything by 0.85, so it needs its own values.
- The edge-docked pill widens while it has actions to show.
- The paste-last shortcut shown is the user's own binding, and is omitted when
  unbound.

Outcomes not in the table: "clipboard kept" gets Paste here and Copy. Replaced
reads as success. Copied, previewed, ready, undone and cancelled keep today's
behaviour. An unknown outcome gets Copy only. "Left on the clipboard" offers
no Paste here, because a slow app may still take the paste already sent.

The sidecar decides each outcome's actions, hold time and whether history was
saved, and sends them with the finished event. Today at least five places
interpret the outcome string separately.

### Holding the result

The pointer over a finished pill pauses its auto-close. Leaving starts a fresh
countdown. The sidecar can hold a result but has no release, and its close timer
fires once, so release must start a new timer. Electron also closes the pill on
its own timer after an error and ignores the hold. Only the sidecar should close
the pill.

### Discard with undo

Applies to the pill's discard control, Escape and the tray cancel. Quit and
internal cleanup keep the existing immediate cancel, so discard and undo are new
commands.

- The microphone closes immediately and nothing is delivered.
- The pill shows "Discarded" with Undo for 5 seconds.
- Discard withholds delivery. It does not abort. Held audio or text stays in
  memory only and is never written to the crash-recovery file, or a crash would
  bring discarded words back at the next launch.
- A cancelled session is remembered so it cannot be recorded again. Undo has to
  clear that before it can deliver.
- Undo inserts only if the original field still passes the focus check that
  normal delivery uses; otherwise it shows "Not inserted" with Paste here, and
  does not touch the clipboard.
- When the 5 seconds end, a new dictation starts, or the app quits, what was held
  is dropped. Cancel remains a final outcome, only delayed.

### Listening feedback

- "Listening for <app>" when the target is known, "Listening" when it is not.
  The target already arrives with the recording event.
- If no input has registered about 3 seconds into a capture, the pill reads
  "Can't hear you" with the microphone's name, and clears as soon as sound
  arrives. Judge the raw level, before smoothing; a failed level read is not
  silence. The state event needs to start carrying the microphone's name. It has
  no button, because opening a window would move focus and break the insertion.
  The threshold needs tuning on real hardware.

### History label

"Kept in history" appears only when a history entry was actually saved. The
sidecar already sends where the words were kept; the pill ignores it today.

### Bole dark theme

Values come from the approved prototype, as OKLCH.

```text
black      ground 11.5% .011 50    leaf 16.5% .015 55
           lift   21.5% .019 60    edge 28.5% .025 65
ink        body   88.5% .030 85    secondary 78.5% .035 78
gold       g1 44% .075 52   g2 63% .118 68   g3 80% .135 80
           g4 89% .105 90   g5 96% .048 98
on gold    19% .035 55
vermilion  wash 23.5% .072 32   mark 64.5% .195 31   text 79% .118 42
```

- Ground, leaf, lift and edge replace the app's background, card, raised or muted
  surface, and border roles. Sidebar, popover, accent and input roles are derived
  from the same four steps.
- g3 is the accent and primary colour, g2 the quiet ambient gold.
- Add a separate error-text colour, mirroring the existing gold-text role, applied
  through the text-colour theme variable so existing call sites do not change.
  Hard-coded colours in the waveform, voice glow and window background must
  move to tokens.
  The mark vermilion is for glyphs and fills only, never for words.
- The sharp-break gold-leaf gradient is for glyphs such as the versal. Buttons use
  a smooth g4 to g3 gradient so labels stay readable.
- One metallic mark per view. Plain counts and headings are ink.
- Depth comes from the lightness steps and a faint top edge, not extra hairlines.
- The gold-and-rust rule in the style guide stands. Update its values only.
- Light theme (Vellum) does not change.

Measured on the prototype (APCA lightness contrast, worst surface): body 81,
secondary 62, gold text 65, error text 62, mark vermilion 37. Gold against
vermilion stays distinct in simulated deuteranopia and protanopia.

## Testing Decisions

Tests assert what a user can see or what leaves the app, not component state.

Proposed seams, to be confirmed:

1. **Pill, in the existing popup tests.** Send dictation state events, then assert
   the label, which buttons exist and which command each one calls. Covers the
   outcome table, the target name, the history label and the silence warning.
2. **Sidecar commands.** Discard then undo, discard then expiry, discard then a
   new dictation, and hold then release. Assert what is delivered and what is
   left on disk. This is where words can be lost, so a pill test is not enough.
3. **Theme tokens (new).** One small check that reads the dark tokens and fails if
   a text pairing drops below its floor: body 75, secondary and error text 60.

Manual checks in the built app, which tests cannot cover:

- Clicking a pill button leaves the target app in front and its field focused.
- Paste here works in a native app, a browser field and a terminal.
- The pill's edges and glow read well over a white window.
- A long reading session on the new dark theme.

## Out of Scope

- Merging Home and Dictation into one page, and moving setup tabs to Settings.
- "Always spell it this way" and showing correction counts.
- A "Change mic" control on the pill.
- Meetings.
- New corner radii or card layouts from the page mockup.
- Windows.

## Further Notes

The problems above were found by reading the source. None has been reproduced in
a running app, so confirm each one first when implementation starts.
