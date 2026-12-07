"""
صور المعاينة (og:image) لقسم Vibe: films.jpg و music.jpg
بيجيب البيانات من الـ Workers، بيرسم SVG، وبيحوّله لـ JPG.

  python scripts/og/build_og.py --out og-out              # SVG + JPG (بدها rsvg-convert)
  python scripts/og/build_og.py --out og-out --svg-only   # SVG بس، للمعاينة بالمتصفح

بيشتغل تلقائياً كل 30 دقيقة من .github/workflows/vibe-og.yml
"""

import argparse
import base64
import json
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from html import escape
from pathlib import Path

SPOTIFY_URL = "https://spotify-now.balaydy069.workers.dev/"
LETTERBOXD_URL = "https://letterboxd-rss.balaydy069.workers.dev/"
UA = {"User-Agent": "abdallahalaydi-og/1.0"}

W, H = 1200, 630
BG = "#080808"
TEXT = "#f2f2f2"
MUTED = "#8e8e8e"
DIM = "#555555"
SANS = "Inter, 'Noto Sans', 'Noto Sans Arabic', 'DejaVu Sans', sans-serif"
MONO = "'JetBrains Mono', 'DejaVu Sans Mono', monospace"

SPOTIFY_LOGO = (
    "M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24"
    "-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 "
    "11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479"
    ".12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36"
    "C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 "
    "15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"
)


# ---------- أدوات ----------

def fetch(url: str, attempts: int = 3) -> bytes:
    """طلب مع إعادة المحاولة، لأن الـ Worker أو Spotify ممكن يتأخروا أحياناً."""
    for attempt in range(1, attempts + 1):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=20) as res:
                return res.read()
        except urllib.error.HTTPError as err:
            detail = err.read()[:200].decode("utf-8", "replace")
            print(f"  ! {url} → HTTP {err.code} (try {attempt}): {detail}", file=sys.stderr)
            if attempt == attempts:
                raise
        except Exception as err:  # noqa: BLE001
            print(f"  ! {url} → {err!r} (try {attempt})", file=sys.stderr)
            if attempt == attempts:
                raise
        time.sleep(3 * attempt)
    raise RuntimeError("unreachable")


def data_uri(url: str) -> str:
    """الصور لازم تنحط جوا الـ SVG نفسه، لأن rsvg ما بيحمّل روابط خارجية."""
    if not url:
        return ""
    try:
        raw = fetch(url)
    except Exception as err:  # noqa: BLE001
        print(f"  ! image failed: {url} ({err})", file=sys.stderr)
        return ""
    mime = "image/png" if raw[:4] == b"\x89PNG" else "image/jpeg"
    return f"data:{mime};base64,{base64.b64encode(raw).decode()}"


def wrap(text: str, size: int, width: int, max_lines: int = 2) -> list[str]:
    """تقسيم تقريبي للأسطر حسب عرض الحرف بخط Inter."""
    per_line = max(4, int(width / (size * 0.54)))
    words, lines, line = text.split(), [], ""
    for word in words:
        candidate = f"{line} {word}".strip()
        if len(candidate) <= per_line:
            line = candidate
            continue
        if line:
            lines.append(line)
        line = word
    if line:
        lines.append(line)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        lines[-1] = lines[-1][: per_line - 1].rstrip() + "…"
    return [l if len(l) <= per_line else l[: per_line - 1] + "…" for l in lines]


def ago(when: datetime | None) -> str:
    if not when:
        return ""
    mins = int((datetime.now(timezone.utc) - when).total_seconds() // 60)
    if mins < 60:
        return "just now" if mins <= 1 else f"{mins}m ago"
    if mins < 60 * 24:
        return f"{mins // 60}h ago"
    return f"{mins // (60 * 24)}d ago"


def stars(rating: str) -> str:
    try:
        n = float(rating)
    except ValueError:
        return ""
    return "★" * int(n) + ("½" if n % 1 else "")


def frame(defs: str, body: str) -> str:
    return f"""<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
     width="{W}" height="{H}" viewBox="0 0 {W} {H}">
  <defs>
    <filter id="blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="70"/></filter>
    <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="18"/>
    </filter>
    <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/>
      <feColorMatrix type="saturate" values="0"/></filter>
    <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="{BG}" stop-opacity="0.35"/>
      <stop offset="0.5" stop-color="{BG}" stop-opacity="0.8"/>
      <stop offset="1" stop-color="{BG}" stop-opacity="0.95"/>
    </linearGradient>
    {defs}
  </defs>
  <rect width="{W}" height="{H}" fill="{BG}"/>
  {body}
  <rect width="{W}" height="{H}" filter="url(#grain)" opacity="0.05"/>
</svg>"""


def backdrop(img: str) -> str:
    if not img:
        return ""
    return (f'<image href="{img}" x="-150" y="-300" width="1500" height="1300" '
            f'preserveAspectRatio="xMidYMid slice" filter="url(#blur)" opacity="0.5"/>'
            f'<rect width="{W}" height="{H}" fill="url(#fade)"/>')


def footer(x: int, path: str) -> str:
    return (f'<text x="{x}" y="574" font-family="{SANS}" font-size="26" font-weight="600" fill="{TEXT}">abdallah.</text>'
            f'<text x="{W - 70}" y="572" text-anchor="end" font-family="{MONO}" font-size="17" fill="{DIM}" '
            f'letter-spacing="1">abdallahalaydi.com/{path}</text>')


# ---------- Music ----------

def build_music() -> str:
    data = json.loads(fetch(SPOTIFY_URL))
    np = data.get("nowPlaying")
    recent = data.get("recent") or []
    top = data.get("top") or []

    live = bool(np and np.get("isPlaying"))
    track = np if live else (recent[0] if recent else np)
    if not track:
        raise RuntimeError("no Spotify track to show")

    if live:
        status, status_color = "NOW PLAYING", "#1db954"
    else:
        played = recent[0].get("playedAt") if recent else None
        when = datetime.fromisoformat(played.replace("Z", "+00:00")) if played else None
        status = f"LAST PLAYED · {ago(when).upper()}".rstrip(" ·")
        status_color = MUTED

    cover = data_uri(track.get("imageLarge") or track.get("image"))

    # الغلاف + الفينيل
    cx, cy, size = 70, 140, 340
    vx, vy, vr = cx + size / 2 + 150, cy + size / 2, 160
    grooves = "".join(
        f'<circle cx="{vx}" cy="{vy}" r="{r}" fill="none" stroke="#1c1c1c" stroke-width="1.2"/>'
        for r in range(64, vr - 2, 4)
    )
    defs = (f'<clipPath id="coverClip"><rect x="{cx}" y="{cy}" width="{size}" height="{size}" rx="16"/></clipPath>'
            f'<clipPath id="labelClip"><circle cx="{vx}" cy="{vy}" r="56"/></clipPath>')

    vinyl = (f'<circle cx="{vx}" cy="{vy + 14}" r="{vr}" fill="#000" opacity="0.6" filter="url(#shadow)"/>'
             f'<circle cx="{vx}" cy="{vy}" r="{vr}" fill="#0d0d0d"/>{grooves}'
             f'<path d="M {vx} {vy - vr} A {vr} {vr} 0 0 1 {vx + vr * 0.87} {vy - vr * 0.5} L {vx} {vy} Z" '
             f'fill="#fff" opacity="0.045"/>'
             + (f'<image href="{cover}" x="{vx - 56}" y="{vy - 56}" width="112" height="112" '
                f'clip-path="url(#labelClip)" preserveAspectRatio="xMidYMid slice"/>' if cover else "")
             + f'<circle cx="{vx}" cy="{vy}" r="5" fill="{BG}"/>')

    art = (f'<rect x="{cx}" y="{cy + 22}" width="{size}" height="{size}" rx="16" fill="#000" opacity="0.7" filter="url(#shadow)"/>'
           + (f'<image href="{cover}" x="{cx}" y="{cy}" width="{size}" height="{size}" clip-path="url(#coverClip)" '
              f'preserveAspectRatio="xMidYMid slice"/>' if cover else
              f'<rect x="{cx}" y="{cy}" width="{size}" height="{size}" rx="16" fill="#151515"/>')
           + f'<rect x="{cx}" y="{cy}" width="{size}" height="{size}" rx="16" fill="none" stroke="#fff" stroke-opacity="0.08"/>')

    # النص
    tx, tw = 590, 540
    y = 175
    parts = [
        f'<g transform="translate({tx} {y - 19}) scale(0.95)"><path d="{SPOTIFY_LOGO}" fill="#1db954"/></g>',
        f'<text x="{tx + 36}" y="{y}" font-family="{MONO}" font-size="17" letter-spacing="3" fill="{status_color}">{escape(status)}</text>',
    ]
    y += 78
    for line in wrap(track.get("title", ""), 52, tw):
        parts.append(f'<text x="{tx}" y="{y}" font-family="{SANS}" font-size="52" font-weight="600" '
                     f'letter-spacing="-1" fill="{TEXT}">{escape(line)}</text>')
        y += 62
    artist = wrap(track.get("artists", ""), 28, tw, 1)
    parts.append(f'<text x="{tx}" y="{y - 6}" font-family="{SANS}" font-size="28" fill="{MUTED}">{escape(artist[0] if artist else "")}</text>')

    # صف صغير: التوب هالشهر
    row = [t for t in top if t.get("id") != track.get("id")][:4]
    if row:
        ry = 410
        parts.append(f'<text x="{tx}" y="{ry}" font-family="{MONO}" font-size="14" letter-spacing="3" fill="{DIM}">TOP THIS MONTH</text>')
        for i, t in enumerate(row):
            img = data_uri(t.get("image"))
            x = tx + i * 84
            defs += f'<clipPath id="t{i}"><rect x="{x}" y="{ry + 18}" width="70" height="70" rx="8"/></clipPath>'
            parts.append(f'<image href="{img}" x="{x}" y="{ry + 18}" width="70" height="70" clip-path="url(#t{i})" '
                         f'preserveAspectRatio="xMidYMid slice"/>' if img else
                         f'<rect x="{x}" y="{ry + 18}" width="70" height="70" rx="8" fill="#151515"/>')

    body = backdrop(cover) + vinyl + art + "".join(parts) + footer(tx, "vibe/music")
    return frame(defs, body)


# ---------- Films ----------

NS = {"letterboxd": "https://letterboxd.com"}


def build_films() -> str:
    root = ET.fromstring(fetch(LETTERBOXD_URL))
    films = []
    for item in root.iter("item"):
        guid = item.findtext("guid") or ""
        if "letterboxd-watch" not in guid and "letterboxd-review" not in guid:
            continue
        poster = re.search(r'<img src="([^"]+)"', item.findtext("description") or "")
        pub = item.findtext("pubDate")
        films.append({
            "title": item.findtext("letterboxd:filmTitle", namespaces=NS) or item.findtext("title") or "",
            "year": item.findtext("letterboxd:filmYear", namespaces=NS) or "",
            "stars": stars(item.findtext("letterboxd:memberRating", namespaces=NS) or ""),
            "liked": (item.findtext("letterboxd:memberLike", namespaces=NS) or "") == "Yes",
            "poster": poster.group(1) if poster else "",
            "when": parsedate_to_datetime(pub) if pub else None,
        })
        if len(films) == 4:
            break
    if not films:
        raise RuntimeError("no Letterboxd films to show")

    latest = films[0]
    posters = [data_uri(f["poster"]) for f in films]

    # يسار: آخر فيلم
    lx = 70
    parts = [
        f'<circle cx="{lx + 8}" cy="104" r="8" fill="#ff8000"/>'
        f'<circle cx="{lx + 28}" cy="104" r="8" fill="#00e054"/>'
        f'<circle cx="{lx + 48}" cy="104" r="8" fill="#40bcf4"/>',
        f'<text x="{lx + 72}" y="110" font-family="{MONO}" font-size="17" letter-spacing="3" fill="{MUTED}">FILM DIARY</text>',
        f'<text x="{lx}" y="214" font-family="{SANS}" font-size="26" fill="{MUTED}">last watched · {escape(ago(latest["when"]))}</text>',
    ]
    y = 284
    for line in wrap(latest["title"], 54, 410):
        parts.append(f'<text x="{lx}" y="{y}" font-family="{SANS}" font-size="54" font-weight="600" '
                     f'letter-spacing="-1" fill="{TEXT}">{escape(line)}</text>')
        y += 62
    meta = escape(latest["year"])
    parts.append(f'<text x="{lx}" y="{y + 2}" font-family="{SANS}" font-size="30">'
                 f'<tspan fill="{DIM}" font-family="{MONO}" font-size="20">{meta}  </tspan>'
                 f'<tspan fill="#00e054">{escape(latest["stars"])}</tspan>'
                 + ('<tspan fill="#ff8000"> ♥</tspan>' if latest["liked"] else "") + '</text>')

    # يمين: صف البوسترات
    pw, ph, gap = 138, 207, 16
    px0 = W - 70 - (pw * 4 + gap * 3)
    py = 172
    defs = ""
    for i, (film, img) in enumerate(zip(films, posters)):
        x = px0 + i * (pw + gap)
        defs += f'<clipPath id="p{i}"><rect x="{x}" y="{py}" width="{pw}" height="{ph}" rx="10"/></clipPath>'
        parts.append(f'<rect x="{x}" y="{py + 16}" width="{pw}" height="{ph}" rx="10" fill="#000" opacity="0.7" filter="url(#shadow)"/>')
        parts.append(f'<image href="{img}" x="{x}" y="{py}" width="{pw}" height="{ph}" clip-path="url(#p{i})" '
                     f'preserveAspectRatio="xMidYMid slice"/>' if img else
                     f'<rect x="{x}" y="{py}" width="{pw}" height="{ph}" rx="10" fill="#151515"/>')
        outline = 'stroke="#00e054" stroke-width="2"' if i == 0 else 'stroke="#fff" stroke-opacity="0.08"'
        parts.append(f'<rect x="{x}" y="{py}" width="{pw}" height="{ph}" rx="10" fill="none" {outline}/>')
        parts.append(f'<text x="{x}" y="{py + ph + 34}" font-family="{SANS}" font-size="19" fill="#00e054">'
                     f'{escape(film["stars"])}' + ('<tspan fill="#ff8000"> ♥</tspan>' if film["liked"] else "") + '</text>')

    body = backdrop(posters[0]) + "".join(parts) + footer(lx, "vibe/films")
    return frame(defs, body)


# ---------- تحويل ----------

def to_jpg(svg_path: Path, jpg_path: Path) -> None:
    from PIL import Image  # pip install pillow

    png_path = svg_path.with_suffix(".png")
    subprocess.run(["rsvg-convert", "-w", str(W), "-h", str(H), str(svg_path), "-o", str(png_path)], check=True)
    Image.open(png_path).convert("RGB").save(jpg_path, "JPEG", quality=88, optimize=True, progressive=True)
    png_path.unlink()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="og-out")
    parser.add_argument("--svg-only", action="store_true")
    args = parser.parse_args()

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    can_convert = not args.svg_only and shutil.which("rsvg-convert")
    if not args.svg_only and not can_convert:
        print("rsvg-convert not found: writing SVG only", file=sys.stderr)

    failed = 0
    log = [f"run at {datetime.now(timezone.utc).isoformat(timespec='seconds')}"]
    for name, build in (("music", build_music), ("films", build_films)):
        try:
            svg = build()
        except Exception as err:  # noqa: BLE001
            import traceback
            trace = traceback.format_exc()
            print(trace, file=sys.stderr)
            print(f"✗ {name}: {err!r} (keeping previous image if any)", file=sys.stderr)
            log.append(f"✗ {name}\n{trace}")
            failed += 1
            continue
        svg_path = out / f"{name}.svg"
        svg_path.write_text(svg, encoding="utf-8")
        if can_convert:
            to_jpg(svg_path, out / f"{name}.jpg")
            svg_path.unlink()
        print(f"✓ {name}")
        log.append(f"✓ {name}")
    (out / "build-log.txt").write_text("\n".join(log) + "\n", encoding="utf-8")
    return 1 if failed == 2 else 0


if __name__ == "__main__":
    sys.exit(main())
