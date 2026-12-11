# Plainsong

Dictate into other apps and record meetings without a bot joining the call. Plainsong transcribes on your Mac by default and turns recordings into searchable notes.

[Website](https://plainsong.jonathanrreed.com) · [Releases](https://github.com/JonathanRReed/Plainsong/releases) · [Privacy](PRIVACY.md)

![Dictation workspace](docs/images/plainsong-dictation.png)

The app is free and MIT-licensed, with no trial, paid tiers, or required account. Optional cloud transcription and AI cleanup use your own provider keys, stored in the OS keychain. ChatGPT sign-in is a separate, text-only preview that has not yet been qualified with a real account in the installed app. Cloud requests go to the selected provider, not through a Plainsong server. Local transcription remains the default.

## Download

The current release is `0.9.0-beta.8`, published December 9, 2026. It was
published without the hands-on qualification beta.7 had; what was and was not
checked is in [LAUNCH.md](LAUNCH.md). The recorded-audio measurements in
[beta.7 evidence](nautilus-bot/docs/evals/beta7-evidence.md) describe beta.7
and were not repeated for beta.8.

`0.9.0-beta.8` requires macOS 13+ on Apple Silicon. Windows and Linux are planned, not supported release targets.

Download [Plainsong-0.9.0-beta.8-arm64.dmg](https://github.com/JonathanRReed/Plainsong/releases/download/v0.9.0-beta.8/Plainsong-0.9.0-beta.8-arm64.dmg), then verify it:

```bash
shasum -a 256 Plainsong-0.9.0-beta.8-arm64.dmg
```

Expected SHA-256:

```text
0735f0bae10aca99ff70f4a7338c83618275d1e2177ceb179d4b5958695eb1b5
```

The file is 148,048,916 bytes, Developer ID signed, notarized, and stapled. Drag `Plainsong.app` into `/Applications` and open it there. No macOS security bypass is required.

Grant Microphone access for recording and Accessibility access for text insertion. The ONNX Parakeet TDT 0.6B v3 download is about 670 MB. Whisper `base.en` is about 148 MB. New beta.7 installs on Apple Silicon use a separate Parakeet build for dictation and meetings: on macOS 14 or later its Neural Engine files, about 735 MB (567 MB when the transcription language is English); on earlier versions a 739 MB file.

### Known limits

Read transcripts before relying on them and keep your own backups. In the beta.5 maker tests, toggle and hold-to-talk passed but hands-free did not activate, and no meeting longer than 45 seconds was soak-tested. The beta.7 measurements use recorded audio. They do not cover live capture or insertion. Beta.8 had no three-hour meeting soak, no measured insertion into other apps and no measured update from an installed beta.7.

As of the September 5, 2026 release, the real-hardware dictation matrix, long meeting tests, and updater journey remain unfinished. There is no 1.0 or Homebrew cask yet.

The app's update target is `https://updates.plainsong.jonathanrreed.com/beta/`, backed by [infra/updates-worker](infra/updates-worker/). Its configuration is not proof of a qualified end-to-end update path. [Homebrew plan](nautilus-bot/docs/homebrew.md).

## Use it

Press the global hotkey to dictate. Activation options are toggle, hold-to-talk through a native listener, and hands-free (see Known limits). Dictation tools include snippets, a personal dictionary, modes, and editing commands.

On macOS 14.7+, Me + Them records the microphone and all audio playing on this Mac, including other apps and notification sounds. It works with headphones. Review transcripts, summaries, and action items, or search across meetings. AI analysis can use local Ollama or an explicitly configured cloud provider.

![Meetings workspace](docs/images/plainsong-meetings.png)

## Build from source

The app lives in `nautilus-bot/`. Install Bun, stable Rust, CMake, and Xcode Command Line Tools with `xcrun` and `swiftc`. The command-line tools installer is `xcode-select --install`.

```bash
cd nautilus-bot
bun install
bun run sidecar:build:release
bun run dev
```

`./setup.sh` in that directory checks prerequisites and runs the setup. Ollama is optional for local AI cleanup.

## Verify and contribute

From `nautilus-bot/`:

```bash
bun run lint
bun run test
bun run test:rust
```

Lint includes type checking, Cargo formatting, and Clippy. Renderer and Electron tests use Vitest through `bun run test`, not `bun test`.

[Contributing](CONTRIBUTING.md) · [Security reporting](SECURITY.md) · [Privacy](PRIVACY.md)

## License

[MIT](LICENSE) © 2026 Jonathan Reed
