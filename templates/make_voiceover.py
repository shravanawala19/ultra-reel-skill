import asyncio
import json
import os
import subprocess
import edge_tts

VOICE = os.environ.get("VO_VOICE", "en-US-AndrewNeural")
RATE = os.environ.get("VO_RATE", "+10%")
DURATION = float(os.environ.get("DURATION", "29.0"))
BG_AUDIO = os.environ.get("BG_AUDIO", "audio.wav")

# Replace with your 7-beat script: (tag, start_sec, max_dur_sec, text)
DEFAULT_LINES = [
    ("b1", 0.08, 1.85, "Google Maps said forty-two minutes."),
    ("b2", 2.08, 3.75, "My friend took eleven. Same destination, thirty-one minutes saved."),
    ("b3", 6.10, 3.75, "Next week? You're back at that junction, and you forget the turn."),
    ("b4", 10.15, 5.65, "RouteMap remembers. Hit record once, trace your shortcut, and drop a pin at the blue gate."),
    ("b5", 16.15, 4.70, "Even in airplane mode with zero signal, offline voice cues guide every turn."),
    ("b6", 21.15, 3.70, "Share the route with friends and track each other live on the map."),
    ("b7", 25.15, 3.45, "Record it once. Never lose it. Comment route to try it."),
]


def load_lines():
    script_json = os.environ.get("VO_SCRIPT_JSON")
    if script_json and os.path.exists(script_json):
        with open(script_json, "r", encoding="utf-8") as f:
            data = json.load(f)
        return [(x["id"], float(x["start"]), float(x["max_dur"]), x["text"]) for x in data]
    return DEFAULT_LINES


def get_duration(path: str) -> float:
    out = subprocess.check_output(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            path,
        ],
        text=True,
    ).strip()
    return float(out)


async def synth_all(lines):
    os.makedirs("vo_clips", exist_ok=True)
    for tag, start, max_dur, text in lines:
        mp3_path = os.path.join("vo_clips", f"{tag}.mp3")
        comm = edge_tts.Communicate(text, VOICE, rate=RATE)
        await comm.save(mp3_path)
        dur = get_duration(mp3_path)
        print(f"{tag} @ {start:.2f}s | dur={dur:.2f}s (max {max_dur:.2f}s) | {text}")


def build_mix(lines):
    inputs = []
    filter_parts = []
    labels = []

    for idx, (tag, start, max_dur, _) in enumerate(lines):
        mp3_path = os.path.join("vo_clips", f"{tag}.mp3")
        dur = get_duration(mp3_path)
        inputs.extend(["-i", mp3_path])

        chain = f"[{idx}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo"
        if dur > max_dur:
            tempo = min(1.35, dur / max_dur)
            chain += f",atempo={tempo:.4f}"
        delay_ms = int(round(start * 1000))
        chain += f",adelay={delay_ms}|{delay_ms}[v{idx}]"
        filter_parts.append(chain)
        labels.append(f"[v{idx}]")

    # Broadcast polish: 90Hz highpass + 3:1 compression + exact duration pad/trim
    amix = (
        f"{''.join(labels)}amix=inputs={len(lines)}:duration=longest:dropout_transition=0:normalize=0,"
        f"highpass=f=90,acompressor=threshold=-18dB:ratio=3:attack=5:release=60,"
        f"volume=1.35,apad=whole_dur={DURATION},atrim=0:{DURATION}[vo]"
    )
    filter_parts.append(amix)

    subprocess.run(
        [
            "ffmpeg", "-y",
            *inputs,
            "-filter_complex", ";".join(filter_parts),
            "-map", "[vo]",
            "-c:a", "pcm_s16le",
            "voiceover.wav",
        ],
        check=True,
    )

    # Sidechain-duck background music + SFX under voiceover
    subprocess.run(
        [
            "ffmpeg", "-y",
            "-i", BG_AUDIO,
            "-i", "voiceover.wav",
            "-filter_complex",
            "[1:a]asplit=2[vo_sc][vo_mix];"
            "[0:a]volume=0.58[bg];"
            "[bg][vo_sc]sidechaincompress=threshold=0.03:ratio=5:attack=15:release=220[bg_ducked];"
            "[bg_ducked][vo_mix]amix=inputs=2:duration=first:normalize=0,"
            "alimiter=limit=0.95[out]",
            "-map", "[out]",
            "-c:a", "pcm_s16le",
            "audio_with_vo.wav",
        ],
        check=True,
    )
    print("Built voiceover.wav and sidechain-ducked audio_with_vo.wav")


if __name__ == "__main__":
    lines = load_lines()
    asyncio.run(synth_all(lines))
    build_mix(lines)
