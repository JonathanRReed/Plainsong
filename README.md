# Plainsong

Dictate into other apps and record meetings without a bot joining the call. Plainsong transcribes on your Mac by default and turns recordings into searchable notes.

[Website](https://plainsong.jonathanrreed.com) · [Releases](https://github.com/JonathanRReed/Plainsong/releases) · [Privacy](PRIVACY.md)

![Dictation workspace](docs/images/plainsong-dictation.png)

The app is free and MIT-licensed, with no trial, paid tiers, or required account. Optional cloud transcription and AI cleanup use your own provider keys, stored in the OS keychain. ChatGPT sign-in is a separate, text-only preview that has not yet been qualified with a real account in the installed app. Cloud requests go to the selected provider, not through a Plainsong server. Local transcription remains the default.

## Download

[Plainsong 0.9.0 beta 8](https://github.com/JonathanRReed/Plainsong/releases/tag/v0.9.0-beta.8) is the current prerelease. It requires macOS 13 or later on Apple Silicon. Back up important recordings before updating.

Download [Plainsong-0.9.0-beta.8-arm64.dmg](https://github.com/JonathanRReed/Plainsong/releases/download/v0.9.0-beta.8/Plainsong-0.9.0-beta.8-arm64.dmg) and verify the disk image in the download folder.

```bash
shasum -a 256 Plainsong-0.9.0-beta.8-arm64.dmg
```

The SHA-256 should match the one in the release notes.

```text
0735f0bae10aca99ff70f4a7338c83618275d1e2177ceb179d4b5958695eb1b5
```

The signed and notarized disk image is 148,048,916 bytes. Drag `Plainsong.app` into `/Applications` and open it there. Grant Microphone access for recording and Accessibility access for text insertion.

### Known limits

Read transcripts before relying on them. The [beta 8 release notes](https://github.com/JonathanRReed/Plainsong/releases/tag/v0.9.0-beta.8) describe the tests still outstanding, including a three-hour meeting, dictation into other apps, updating an installed beta 7 and memory use on 8 GB Macs. They also list an open SQLite advisory.

The [beta 7 measurements](nautilus-bot/docs/evals/beta7-evidence.md) used recorded audio. They do not measure live capture or text insertion in beta 8. [Beta 7](https://github.com/JonathanRReed/Plainsong/releases/tag/v0.9.0-beta.7) is still available if you need to roll back.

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
