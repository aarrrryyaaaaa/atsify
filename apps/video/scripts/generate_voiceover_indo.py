"""Generate LOUD, FIRM, ENERGETIC YOUNG INDONESIAN MALE voiceovers using the local
F5-TTS-INDO-FINETUNE-V2 model seeded with a clean 5-second zero-music studio reference.

Outputs:
  - apps/video/public/vo/vo-01-hook.mp3 .. vo-05-close.mp3 (48kHz stereo -14 LUFS)
  - apps/video/src/vo-manifest.json (frame-accurate scene timings @ 30fps)
  - apps/video/storyboard.json (storyboard source of truth)
"""
import json
import math
import os
import re
import shutil
import subprocess

os.environ.setdefault("HF_HOME", r"D:\AI-Local\hf-cache")
os.environ.setdefault("TEMP", r"D:\AI-Local\tmp")
os.environ.setdefault("TMP", r"D:\AI-Local\tmp")

import soundfile as sf
from f5_tts.api import F5TTS

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
VIDEO_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
VO_OUT_DIR = os.path.join(VIDEO_DIR, "public", "vo")
MANIFEST_PATH = os.path.join(VIDEO_DIR, "src", "vo-manifest.json")
STORYBOARD_PATH = os.path.join(VIDEO_DIR, "storyboard.json")

CKPT_FILE = r"D:\AI-Local\F5-TTS\models\F5-TTS-INDO-FINETUNE-V2\f5_tts_indo_v2.pt"
VOCAB_FILE = r"D:\AI-Local\F5-TTS\models\F5-TTS-INDO-FINETUNE-V2\vocab.txt"
VOCODER_DIR = r"D:\AI-Local\hf-cache\hub\models--charactr--vocos-mel-24khz\snapshots\0feb3fdd929bcd6649e0e7c5a688cf7dd012ef21"
TMP_DIR = r"D:\AI-Local\tmp\atsify_vo_v3"
REF_SEED_MP3 = os.path.join(TMP_DIR, "ref_seed.mp3")
REF_CLEAN = os.path.join(TMP_DIR, "ref_muda_lantang.wav")

# Single crisp ~5.0s sentence with NO mid-sentence >0.2s gap so F5-TTS preprocess never splits or truncates it
REF_TEXT_PRIMARY = (
    "Urusan tanda tangan dokumen penting sekarang jauh lebih cepat, rapi, "
    "dan aman langsung di perangkat kita sendiri."
)
REF_FALLBACK = r"D:\AI-Local\F5-TTS\models\F5-TTS-INDO-FINETUNE-V2\ref_prabowo.mp3"
REF_TEXT_FALLBACK = "Selamat pagi, salam sejahtera bagi kita sekalian."

FFMPEG_EXE = (
    shutil.which("ffmpeg")
    or r"C:\Users\KRAVEN\AppData\Local\Microsoft\WinGet\Links\ffmpeg.exe"
)

FPS = 30

SCENES = [
    {
        "id": "hook",
        "act": "hook",
        "file": "vo-01-hook.mp3",
        "text": (
            "Masih berani kirim dokumen rahasia ke situs luar cuma buat tanda tangan? "
            "Jangan ambil risiko bocor! Sekarang ada Atsifai, jauh lebih aman."
        ),
        "subtitle": (
            "Masih kirim kontrak penting ke situs luar? "
            "Jangan ambil risiko! Pakai Atsify, jauh lebih aman."
        ),
        "padAfterSec": 0.45,
        "minDurSec": 4.8,
        "seed": 20261221,
        "speed": 0.96,
    },
    {
        "id": "import-doc",
        "act": "showcase",
        "file": "vo-02-import-doc.mp3",
        "text": (
            "Begitu masuk aplikasi, langsung masukkan berkas kontrak kerja, "
            "dokumen kantor, atau gambar apa saja. Seluruh halamannya langsung tampil jernih dan siap tanda tangan."
        ),
        "subtitle": (
            "Masukkan file kontrak, DOCX/XLSX, atau gambar — "
            "seluruh halaman langsung tampil jernih."
        ),
        "padAfterSec": 0.45,
        "minDurSec": 5.5,
        "seed": 20261232,
        "speed": 0.92,
    },
    {
        "id": "detect-ttd",
        "act": "showcase",
        "file": "vo-03-detect-ttd.mp3",
        "text": (
            "Punya tanda tangan di foto kertas atau berkas scan? Masukkan saja! "
            "Sistem pintar Atsifai langsung mendeteksi tanda tangan kamu dan menghapus latar kertasnya sampai bersih."
        ),
        "subtitle": (
            "Import tanda tangan dari foto atau PDF — "
            "otomatis terdeteksi & latar kertas langsung bersih!"
        ),
        "padAfterSec": 0.45,
        "minDurSec": 6.0,
        "seed": 20261223,
        "speed": 0.96,
    },
    {
        "id": "sign-convert",
        "act": "climax",
        "file": "vo-04-sign-convert.mp3",
        "text": (
            "Geser tanda tangan ke posisi yang pas, atur ukurannya, lalu cek pratinjau hasil sebelum simpan. "
            "Mau ubah berbagai format file juga beres dalam hitungan detik saja."
        ),
        "subtitle": (
            "Geser & atur ukuran TTD, cek pratinjau SHA-256, "
            "plus konversi aneka format berkas secepat kilat."
        ),
        "padAfterSec": 0.45,
        "minDurSec": 5.8,
        "seed": 20261244,
        "speed": 0.91,
    },
    {
        "id": "close",
        "act": "close",
        "file": "vo-05-close.mp3",
        "text": (
            "Semuanya diproses seratus persen lokal di perangkat kamu sendiri tanpa database server. "
            "Yuk pakai Atsifai sekarang di Windows, Android, dan Web."
        ),
        "subtitle": (
            "100% lokal tanpa database server. "
            "Tersedia di Windows, Android, & Web PWA!"
        ),
        "padAfterSec": 0.75,
        "minDurSec": 5.0,
        "seed": 20261255,
        "speed": 0.92,
    },
]


def run_ffmpeg(args: list[str]) -> str:
    res = subprocess.run([FFMPEG_EXE, "-y", *args], capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg failed ({res.returncode}):\n{res.stderr}")
    return res.stderr


def probe_mp3_duration(path: str) -> float:
    proc = subprocess.run([FFMPEG_EXE, "-i", path], capture_output=True, text=True)
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", proc.stderr)
    if not m:
        raise RuntimeError(f"Could not parse duration from ffmpeg for {path}:\n{proc.stderr}")
    hrs, mins, secs = int(m.group(1)), int(m.group(2)), float(m.group(3))
    return hrs * 3600 + mins * 60 + secs


def build_clean_reference_seed() -> tuple[str, str]:
    python_sys = shutil.which("python") or r"C:\Users\KRAVEN\AppData\Local\Programs\Python\Python312\python.exe"
    script = (
        "import asyncio, edge_tts; "
        f"asyncio.run(edge_tts.Communicate({REF_TEXT_PRIMARY!r}, 'id-ID-ArdiNeural', rate='+8%', pitch='-2Hz').save({REF_SEED_MP3!r}))"
    )
    res = subprocess.run([python_sys, "-c", script], capture_output=True, text=True)
    if res.returncode == 0 and os.path.exists(REF_SEED_MP3) and os.path.getsize(REF_SEED_MP3) > 4000:
        # Compress any mid-sentence gaps slightly & trim edges + add 120ms tail silence
        run_ffmpeg([
            "-loglevel", "error",
            "-i", REF_SEED_MP3,
            "-ac", "1", "-ar", "24000",
            "-af", "highpass=f=85,equalizer=f=180:t=q:w=1.1:g=1.8,equalizer=f=3200:t=q:w=1.2:g=2.4,loudnorm=I=-15:TP=-1.5:LRA=8,apad=pad_dur=0.15",
            REF_CLEAN,
        ])
        dur = probe_mp3_duration(REF_CLEAN)
        print(f"1. Clean studio seed built via id-ID-ArdiNeural ({dur:.2f}s) -> {REF_CLEAN}")
        return REF_CLEAN, REF_TEXT_PRIMARY

    print("1. Offline fallback: shaping local clean male reference ->", REF_CLEAN)
    run_ffmpeg([
        "-loglevel", "error",
        "-i", REF_FALLBACK,
        "-ac", "1", "-ar", "24000",
        "-af", "asetrate=24000*1.135,aresample=24000,atempo=0.96,highpass=f=85,equalizer=f=3000:t=q:w=1.2:g=2.5,loudnorm=I=-15:TP=-1.5:LRA=8",
        REF_CLEAN,
    ])
    return REF_CLEAN, REF_TEXT_FALLBACK


def main() -> None:
    os.makedirs(VO_OUT_DIR, exist_ok=True)
    os.makedirs(TMP_DIR, exist_ok=True)

    ref_audio, ref_text = build_clean_reference_seed()

    print("2. Loading local F5-TTS-INDO-FINETUNE-V2 model...")
    try:
        tts = F5TTS(
            model="F5TTS_v1_Base",
            ckpt_file=CKPT_FILE,
            vocab_file=VOCAB_FILE,
            vocoder_local_path=VOCODER_DIR,
            device=None,
        )
        device_used = tts.device
    except Exception as exc:
        print(f"GPU load fallback -> CPU due to: {exc}")
        tts = F5TTS(
            model="F5TTS_v1_Base",
            ckpt_file=CKPT_FILE,
            vocab_file=VOCAB_FILE,
            vocoder_local_path=VOCODER_DIR,
            device="cpu",
        )
        device_used = "cpu"
    print(f"   Model ready on {device_used} (sr={tts.target_sample_rate})")

    manifest_scenes = []
    storyboard_scenes = []
    cursor_frame = 0

    for idx, sc in enumerate(SCENES):
        raw_wav = os.path.join(TMP_DIR, f"{sc['id']}_raw.wav")
        mp3_out = os.path.join(VO_OUT_DIR, sc["file"])
        print(f"3.{idx + 1} Synthesizing {sc['id']}...")

        wav, sr, _spec = tts.infer(
            ref_file=ref_audio,
            ref_text=ref_text,
            gen_text=sc["text"],
            target_rms=0.14,
            cross_fade_duration=0.14,
            nfe_step=48 if device_used == "cuda" else 28,
            cfg_strength=2.2,
            sway_sampling_coef=-1.0,
            speed=sc.get("speed", 0.96),
            remove_silence=False,
            seed=sc["seed"],
            show_info=lambda *_a, **_k: None,
        )
        sf.write(raw_wav, wav, sr)

        # Broadcast mastering: warm chest presence, clarity boost, crisp dynamics, -14 LUFS + end padding
        run_ffmpeg([
            "-loglevel", "error",
            "-i", raw_wav,
            "-ac", "2", "-ar", "48000",
            "-af",
            "highpass=f=85,"
            "equalizer=f=180:t=q:w=1.1:g=2.0,"
            "equalizer=f=3400:t=q:w=1.2:g=3.2,"
            "acompressor=threshold=-16dB:ratio=3.0:attack=8:release=110:makeup=3dB,"
            "loudnorm=I=-14:TP=-1.0:LRA=7,"
            "afade=t=in:st=0:d=0.03,"
            "apad=pad_dur=0.22",
            "-c:a", "libmp3lame", "-b:a", "192k",
            mp3_out,
        ])

        audio_dur = probe_mp3_duration(mp3_out)
        scene_dur = max(sc["minDurSec"], audio_dur + sc["padAfterSec"])
        dur_frames = int(math.ceil(scene_dur * FPS))
        audio_frames = int(math.ceil(audio_dur * FPS))

        manifest_scenes.append({
            "id": sc["id"],
            "act": sc["act"],
            "file": f"vo/{sc['file']}",
            "subtitle": sc["subtitle"],
            "audioDurationSec": round(audio_dur, 3),
            "audioDurationFrames": audio_frames,
            "startFrame": cursor_frame,
            "durationInFrames": dur_frames,
        })

        storyboard_scenes.append({
            "id": sc["id"],
            "act": sc["act"],
            "startSec": round(cursor_frame / FPS, 2),
            "durationSec": round(dur_frames / FPS, 2),
            "voiceover": sc["text"],
            "subtitle": sc["subtitle"],
        })

        print(f"   -> audio={audio_dur:.2f}s | scene={dur_frames}f ({dur_frames / FPS:.2f}s)")
        cursor_frame += dur_frames

    manifest = {
        "fps": FPS,
        "totalFrames": cursor_frame,
        "totalDurationSec": round(cursor_frame / FPS, 2),
        "voiceModel": "F5-TTS-INDO-FINETUNE-V2 (Young Indonesian Male Studio Projected)",
        "scenes": manifest_scenes,
    }
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    storyboard = {
        "meta": {
            "title": "Atsify — E-Sign & File Converter 100% Lokal Tanpa Database",
            "durationSec": round(cursor_frame / FPS, 2),
            "fps": FPS,
            "width": 1920,
            "height": 1080,
            "narrativeStructure": "problem-solution",
            "fonts": {
                "display": {"family": "Space Grotesk", "weights": ["700"]},
                "body": {"family": "Plus Jakarta Sans", "weights": ["400", "600", "700"]},
            },
            "colors": {
                "background": "#FBF7F0",
                "surface": "#FFFFFF",
                "primary": "#3D2117",
                "muted": "#7A5342",
                "accent": "#D94F2A",
                "highlight": "#E6833A",
            },
        },
        "voice": {
            "enabled": True,
            "engine": "F5-TTS-INDO-FINETUNE-V2",
            "language": "id-ID",
            "gender": "male",
            "age": "young adult",
            "tone": ["loud", "firm", "energetic", "conversational", "non-stiff"],
            "pace": "moderate-punchy",
        },
        "scenes": storyboard_scenes,
    }
    with open(STORYBOARD_PATH, "w", encoding="utf-8") as f:
        json.dump(storyboard, f, indent=2, ensure_ascii=False)

    print(f"DONE! Total frames={cursor_frame} ({cursor_frame / FPS:.2f}s). Wrote {MANIFEST_PATH}")


if __name__ == "__main__":
    main()
