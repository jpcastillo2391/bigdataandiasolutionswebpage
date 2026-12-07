"""Genera el sitio estático (español en dist/, inglés en dist/en/).

Uso:  pip install jinja2 && python build.py
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import math
import shutil
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, StrictUndefined

ROOT = Path(__file__).parent
DIST = ROOT / "dist"
PAGES = ("index", "servicios", "ia", "casos", "demo", "nosotros", "contacto")
LANGS = {"es": "", "en": "en/"}  # idioma -> subcarpeta


def waves_svg() -> str:
    """Ondas neón para el banner inferior; periodo 1200 para que el desplazamiento de -50% sea continuo."""
    colors = ("#ff2e4d", "#e0338f", "#b13bff", "#5a63ff", "#2f7bff")
    out = []
    for i, col in enumerate(colors):
        amp, base, ph = 26 + i * 7, 70 + i * 40, i * 0.9
        pts = [(x, base + amp * math.sin(2 * math.pi * x / 1200 + ph)) for x in range(0, 2401, 40)]
        d = "M" + " L".join(f"{x},{y:.1f}" for x, y in pts)
        out.append(f'<path d="{d}" fill="none" stroke="{col}" stroke-width="1.6" opacity=".55"/>')
        out += [f'<circle cx="{x}" cy="{y:.1f}" r="2.6" fill="#fff" opacity=".8"/>' for x, y in pts[i % 3::9]]
    return "".join(out)


def asset_versions() -> dict[str, str]:
    """Hash corto por archivo CSS/JS: el navegador descarga la versión nueva tras cada cambio."""
    return {f.name: hashlib.sha256(f.read_bytes()).hexdigest()[:10]
            for f in (ROOT / "static").iterdir() if f.suffix in {".css", ".js"}}


def build() -> None:
    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(ROOT / "static", DIST)
    env = Environment(loader=FileSystemLoader(ROOT / "templates"), autoescape=True, undefined=StrictUndefined,
                      trim_blocks=True, lstrip_blocks=True)
    shared = {"waves": waves_svg(), "year": dt.date.today().year, "v": asset_versions()}
    for lang, sub in LANGS.items():
        content = json.loads((ROOT / "content" / f"{lang}.json").read_text(encoding="utf-8"))
        out_dir = DIST / sub
        out_dir.mkdir(parents=True, exist_ok=True)
        root = "../" if sub else ""
        alt = "../" if sub else "en/"
        for page in PAGES:
            html = env.get_template(f"{page}.html").render(c=content, page=page, root=root, alt=alt, **shared)
            (out_dir / f"{page}.html").write_text(html, encoding="utf-8")
    print(f"OK -> {DIST}")


if __name__ == "__main__":
    build()
