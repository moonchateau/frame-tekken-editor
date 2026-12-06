# Environment

Run `node bin/fe.js doctor` on any machine: it detects tools and writes `config/toolchain.json` (machine-specific,
git-ignored). The pipeline reads that file to choose the encoder and the transcription engine.

## Detected on the authoring PC (2026-12-05)

| Tool | Status | Used for |
|---|---|---|
| Windows 11 Home (10.0.26200), Intel Core i5-1335U (10 cores / 12 threads), 15.7 GB RAM | — | |
| **Node.js v26.13.1** (npm 11.20, pnpm and yarn also present) | ✅ | The whole toolkit (`bin/fe.js`) |
| **ffmpeg / ffprobe 9.1** full build (gyan.dev, WinGet) | ✅ | Probing, frame grabs, audio extraction, final compositing/encoding |
| ffmpeg `whisper` filter (whisper.cpp built in) | ✅ available | Alternative transcription engine (needs a multilingual ggml model: `fe models --ggml small`) |
| ffmpeg encoders: libx264, libx265, **h264_qsv (tested OK)**, h264_mf, libsvtav1 | ✅ | `auto` encoder → **qsv** (Intel Quick Sync) on this PC; `--encoder x264` for max quality |
| h264_nvenc / h264_amf | ❌ (no NVIDIA/AMD GPU) | |
| GPU: Intel UHD Graphics (integrated) | — | QSV hardware encoding |
| **Python 3.14.7** + pip 26.2 | ✅ | Runs `tools/transcribe_fw.py` |
| **faster-whisper 1.2.1** + ctranslate2 4.9 (CPU) | ✅ | **Default transcription engine** (`medium` multilingual, `language=id`, int8, word timestamps). Downloaded: `medium` (1.5 GB) and `small.en` (464 MB, English-only, unused now) in `.cache/huggingface` |
| numpy, pillow, onnxruntime, kokoro-onnx | ✅ | (numpy used by transcription) |
| openai-whisper, torch, OpenCV, PySceneDetect | ❌ | Not needed |
| git 2.47 | ✅ | Version control (repo not initialized yet) |
| ImageMagick | ❌ (`convert` on PATH is the Windows disk tool, not ImageMagick) | Not needed (canvas renders cards) |
| Fonts | ✅ System: Bahnschrift, Segoe UI, Impact, Consolas, Calibri… Bundled (OFL) in `assets/fonts/`: Inter, DM Sans (Canva Sans look-alike; both used by the default `frame-tekken` style), Oswald, Bebas Neue, Rajdhani, Bangers, Teko, Anton, Comic Neue, Orbitron, Barlow, Barlow Condensed | Card typography |
| Disk | **C: only ~3 GB free**, D: ~59 GB free | Model caches go to `d:\frame-editor\.cache` (HF_HOME is set automatically) |

Measured speed on this PC (43 s clip): transcription with `medium` (Indonesian) ≈ 0.8x realtime (54 s for 43 s of
audio; `small` multilingual is faster but garbles English Tekken terms in Indonesian speech); 1080p render ≈ 2.5x
realtime with QSV; 720p preview ≈ 3.7x realtime. Expect a 30-minute 1080p60 video to take roughly 35–40 minutes to
transcribe and 10–20 minutes to render with QSV (slower with `--encoder x264 --preset slow`).

## Known issue fixed in the toolkit

faster-whisper 1.2.1 + the installed PyAV version fail with `open() got an unexpected keyword argument
'metadata_errors'`. `tools/transcribe_fw.py` avoids PyAV by loading the 16 kHz WAV (made by ffmpeg) with numpy.

## Setting up another machine

1. Install **Node.js ≥ 20** and **ffmpeg** (with ffprobe) on PATH. On Windows: `winget install Gyan.FFmpeg`.
2. `npm install` in the project folder (installs `@napi-rs/canvas`, `ajv`, `commander`; prebuilt binaries, no compiler).
3. Transcription, pick one:
   - `pip install faster-whisper` (recommended), then `node bin/fe.js models --fw medium` to pre-download, or
   - an ffmpeg build with `--enable-whisper` (8.0+) and `node bin/fe.js models --ggml small`, or
   - import an existing subtitle file: `node bin/fe.js import-transcript <slug> file.srt`.
4. `node bin/fe.js doctor`, then `npm test` (smoke test, ~1 minute).

Environment variables (optional): `FE_PROJECTS_DIR` (projects folder elsewhere), `FE_CACHE_DIR`, `FE_FFMPEG`,
`FE_FFPROBE`, `HF_HOME`, `FE_DEBUG=1` (stack traces). Machine overrides of `config/defaults.json` go in
`config/local.json`.
