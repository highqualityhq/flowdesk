# FlowDesk

Local-first push-to-talk dictation for macOS and Windows — a Wispr Flow–style app with **zero cloud**: whisper.cpp for speech-to-text, Ollama for AI text cleanup, SQLite for storage.

**Hold a hotkey → speak → release → polished text is pasted into whatever app you're using.**

## How it works

1. A low-level global keyboard hook detects when you hold the push-to-talk key (default: **Right Option/Alt**; Esc cancels).
2. Microphone audio is captured at 16 kHz mono (with a pre-roll ring buffer so the first word is never clipped).
3. On release, audio is transcribed by a local `whisper-server` (whisper.cpp, Metal-accelerated).
4. The transcript runs through your **pre-replacements**, then a local LLM via Ollama removes filler words, fixes punctuation and applies your per-app writing style — with a hard latency deadline; if the LLM is too slow, the punctuated whisper transcript is used directly.
5. **Snippets** (say a trigger phrase to insert saved text), **dictionary** (protected spellings) and **post-replacements** are applied.
6. The result is pasted into the focused app (clipboard swap + ⌘V, clipboard restored).

Everything is stored in a local SQLite database. The only network access ever is the one-time model download.

## Requirements

- **whisper-server** from [whisper.cpp](https://github.com/ggml-org/whisper.cpp) — auto-detected from `resources/bin/<platform>-<arch>/`, your PATH, or set the path in Settings.
- A whisper model — downloadable from the in-app setup checklist (`base.en`, ~142 MB).
- **[Ollama](https://ollama.com)** running locally with a small instruct model (default `qwen2.5:3b-instruct`) — optional; without it you still get punctuated raw transcripts.

## Development

```bash
npm install
npm run dev
```

### macOS permissions (one-time)

- **Microphone** — prompted on first dictation, or grant via the in-app checklist.
- **Accessibility** — required for the global hotkey and for pasting. System Settings → Privacy & Security → Accessibility → enable your terminal (during dev) or FlowDesk.app (packaged build).
- **Automation → System Events** — prompted on first paste.

## Packaging

```bash
npm run dist:mac   # dmg + zip
npm run dist:win   # nsis installer
```

Place per-platform `whisper-server` binaries in `resources/bin/<platform>-<arch>/` before packaging (e.g. `resources/bin/darwin-arm64/whisper-server`).

## Features

- Global push-to-talk with live HUD (status + waveform)
- Real-time local transcription (whisper.cpp) and LLM cleanup (Ollama) — no cloud, no subscription, no tokens
- Personal dictionary with transcriber biasing
- Custom replacements (plain or regex, pre/post cleanup)
- Voice-triggered snippet library with `{{date}}`, `{{time}}`, `{{clipboard}}`
- Per-app writing styles (tone, cleanup level, paste vs. type injection)
- Dictation history with latency breakdown, search and retention controls
- System tray control, settings UI, SQLite storage
