"""Render one local story with Windows SAPI, Chromium and ffmpeg."""
import argparse
from bisect import bisect_right
from datetime import date
import json
import math
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
import wave
from xml.sax.saxutils import escape

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
TOOLS = Path(__file__).resolve().parent


def licensed_file(name):
    path = (ROOT / name).resolve()
    relative = path.relative_to(ROOT).as_posix()
    for line in (ROOT / "LICENSES.md").read_text(encoding="utf-8-sig").splitlines():
        fields = [cell.strip() for cell in line.strip("| ").split("|")]
        if len(fields) == 5 and fields[0] == relative:
            _, title, source, license_id, measured = fields
            date.fromisoformat(measured)
            if title and source and license_id in {"CC0-1.0", "CC-BY-4.0", "Public Domain"} and path.is_file():
                return path
    raise ValueError(f"Нет файла или свободной лицензии для {name}")


def prepare(story):
    words, owners = [], []
    if not story["title"].strip() or not isinstance(story["voice"], str):
        raise ValueError("Нужны title и voice")
    for index, beat in enumerate(story["beats"]):
        text = beat["text"].strip()
        if not text or len(re.split(r"(?<=[.!?…])\s+", text)) > 3:
            raise ValueError("Бит должен содержать 1–3 фразы")
        frame = beat["frame"]
        required = {"number": ("value", "caption"), "post": ("author", "body"),
                    "image": ("src",), "video": ("src",)}[frame["type"]]
        if any(not str(frame[key]).strip() for key in required):
            raise ValueError("Пустое поле кадра")
        if "src" in required:
            frame["url"] = licensed_file(frame["src"]).as_uri()
        if frame.get("start", 0) < 0:
            raise ValueError("Отрицательное начало видео")
        tokens = text.split()
        words.extend(tokens)
        owners.extend([index] * len(tokens))
    if not words:
        raise ValueError("История пуста")
    return words, owners


def narrate(tmp, voice, words):
    body = " ".join(f'<mark name="w{i}"/>{escape(word)}' for i, word in enumerate(words))
    xml = '<speak version="1.0" xml:lang="ru-RU" xmlns="http://www.w3.org/2001/10/synthesis">' + body + '</speak>'
    request = tmp / "request.json"
    request.write_text(json.dumps({"voice": voice, "xml": xml}), encoding="utf-8")
    audio = tmp / "voice.wav"
    marks = tmp / "marks.txt"
    subprocess.run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
                    TOOLS / "voice.ps1", request, audio, marks], check=True)
    with wave.open(str(audio)) as wav:
        duration = wav.getnframes() / wav.getframerate()
    entries = [line.split() for line in marks.read_text(encoding="utf-8-sig").splitlines()]
    if [m for m, _ in entries] != [f"w{i}" for i in range(len(words))]:
        raise ValueError("Голос не вернул метки каждого слова")
    return audio, duration, [int(ms) / 1000 for _, ms in entries]


def render(identifier):
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", identifier):
        raise ValueError("Используйте латиницу, цифры и дефис")
    source = ROOT / "content/reels/stories" / (identifier + ".json")
    story = json.loads(source.read_text(encoding="utf-8-sig"))
    words, owners = prepare(story)
    music = licensed_file(story["music"]) if story.get("music") else None
    output = ROOT / "out/reels"
    output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output) as temp:
        tmp = Path(temp)
        audio, duration, times = narrate(tmp, story["voice"], words)
        frames = math.ceil(duration * 30)
        if not 0 < frames <= 1800:
            raise ValueError(f"Длина дорожки {duration:.2f} с, допустимо до 60 с")
        cmd = [os.getenv("FFMPEG", "ffmpeg"), "-loglevel", "error", "-f", "image2pipe",
               "-framerate", "30", "-vcodec", "mjpeg", "-i", "-", "-i", str(audio)]
        if music:
            cmd += ["-stream_loop", "-1", "-i", str(music), "-filter_complex",
                    "[2:a]volume=0.12[m];[1:a][m]amix=duration=first:normalize=0[a]", "-map", "[a]"]
        else:
            cmd += ["-map", "1:a"]
        movie = tmp / "story.mp4"
        cmd += ["-map", "0:v", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
                "-movflags", "+faststart", str(movie)]
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH"),
                                         args=["--allow-file-access-from-files"])
            page = browser.new_page(viewport={"width": 1080, "height": 1920})
            page.goto((TOOLS / "frame.html").as_uri())
            with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
                active = None
                try:
                    for tick in range(frames):
                        now = tick / 30
                        word = bisect_right(times, now) - 1
                        index = owners[max(0, word)]
                        frame = story["beats"][index]["frame"]
                        if index != active:
                            active = index
                            start = times[owners.index(index)] if index else 0
                            end = times[owners.index(index + 1)] if index < owners[-1] else duration
                            page.evaluate("setup", {"frame": frame, "title": story["title"] if index == 0 else ""})
                        page.evaluate("paint", {"word": words[word] if word >= 0 else "",
                                      "time": now-start, "fraction": (now-start)/max(end-start, 1/30),
                                      "start": frame.get("start", 0)})
                        encoder.stdin.write(page.screenshot(type="jpeg", quality=90))
                finally:
                    encoder.stdin.close()
                if encoder.wait():
                    raise RuntimeError("Ошибка кодирования ffmpeg")
        target = output / (identifier + ".mp4")
        movie.replace(target)
        print(target, frames, "frames")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("id")
    render(parser.parse_args().id)
