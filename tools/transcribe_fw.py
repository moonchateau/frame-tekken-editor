"""
faster-whisper transcription with word timestamps.

Called by `fe transcribe` (src/commands/transcribe.js). Can also be run directly:
  python tools/transcribe_fw.py --audio work/audio16k.wav --out transcript/raw_fw.json --model medium --language id

Writes JSON: { engine, model, language, duration, segments:[{start,end,text,words:[{w,start,end,p}]}] }
Progress lines go to stderr as: PROGRESS <seconds_done> <total_seconds>
"""
import argparse
import json
import os
import sys
import time


def load_audio(path):
    """Load 16 kHz mono PCM WAV (made by `fe transcribe`) as float32 numpy array.

    Avoids PyAV, whose versions are often out of sync with faster-whisper. Other formats fall back to
    faster-whisper's own decoder.
    """
    if not path.lower().endswith(".wav"):
        return path
    import wave

    import numpy as np

    with wave.open(path, "rb") as w:
        if w.getframerate() != 16000 or w.getnchannels() != 1 or w.getsampwidth() != 2:
            return path
        data = w.readframes(w.getnframes())
    return np.frombuffer(data, dtype=np.int16).astype(np.float32) / 32768.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--audio", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--model", default="medium")
    ap.add_argument("--language", default="id")
    ap.add_argument("--compute-type", default="int8")
    ap.add_argument("--device", default="auto")
    ap.add_argument("--beam-size", type=int, default=5)
    ap.add_argument("--threads", type=int, default=0)
    ap.add_argument("--vad", action="store_true")
    ap.add_argument("--prompt", default="")
    a = ap.parse_args()

    from faster_whisper import WhisperModel  # imported late so --help works without it

    t0 = time.time()
    model = WhisperModel(a.model, device=a.device, compute_type=a.compute_type, cpu_threads=a.threads or 0)
    print(f"MODEL_LOADED {time.time() - t0:.1f}s", file=sys.stderr, flush=True)

    lang = None if a.language in ("", "auto") else a.language
    segments, info = model.transcribe(
        load_audio(a.audio),
        language=lang,
        beam_size=a.beam_size,
        word_timestamps=True,
        vad_filter=a.vad,
        vad_parameters={"min_silence_duration_ms": 500} if a.vad else None,
        initial_prompt=a.prompt or None,
        condition_on_previous_text=True,
    )
    total = float(info.duration or 0)
    out = []
    last_report = -999.0
    for seg in segments:
        words = [
            {"w": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3), "p": round(w.probability, 3)}
            for w in (seg.words or [])
            if w.word.strip()
        ]
        out.append({"start": round(seg.start, 3), "end": round(seg.end, 3), "text": seg.text.strip(), "words": words})
        if seg.end - last_report >= max(10.0, total / 50.0):
            last_report = seg.end
            print(f"PROGRESS {seg.end:.1f} {total:.1f}", file=sys.stderr, flush=True)

    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(
            {
                "engine": "faster-whisper",
                "model": a.model,
                "language": info.language,
                "duration": total,
                "elapsed": round(time.time() - t0, 1),
                "segments": out,
            },
            f,
            ensure_ascii=False,
            indent=1,
        )
    print(f"DONE {len(out)} segments in {time.time() - t0:.1f}s", file=sys.stderr, flush=True)


if __name__ == "__main__":
    main()
