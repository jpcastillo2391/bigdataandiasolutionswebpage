"""Genera el sitio estático (español en dist/, inglés en dist/en/).

Uso:  pip install jinja2 && python build.py
      python build.py --serve [puerto]   # genera y sirve dist/ con URLs sin .html (como GitHub Pages)
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import math
import shutil
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, StrictUndefined

ROOT = Path(__file__).parent
DIST = ROOT / "dist"
# Dirección pública del sitio, con / final. Al pasar a un dominio propio se cambia solo aquí.
SITE_URL = "https://jpcastillo2391.github.io/bigdataandiasolutionswebpage/"
PAGES = ("index", "servicios", "pronosticos", "ia-generativa", "arquitectura", "proyectos", "casos", "nosotros", "contacto")
# Páginas que cambiaron de nombre: (destino, {ancla vieja: destino}). Conservan vivos los enlaces ya compartidos.
MOVED = {"ia": ("pronosticos", {}), "demo": ("pronosticos", {"#asistente": "ia-generativa#asistente"})}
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


def page_url(page: str, base: str = "") -> str:
    """URL limpia, sin .html: GitHub Pages sirve `nosotros.html` en `/nosotros`. Inicio apunta a la carpeta."""
    if page == "index":
        return base or "./"
    return f"{base}{page}"


class CleanURLHandler(SimpleHTTPRequestHandler):
    """Servidor local que, igual que GitHub Pages, resuelve `/pagina` a `pagina.html`."""

    def translate_path(self, path: str) -> str:
        fs = Path(super().translate_path(path))
        if not fs.exists() and fs.with_suffix(".html").is_file():
            return str(fs.with_suffix(".html"))
        return str(fs)


def serve(port: int = 8000) -> None:
    handler = partial(CleanURLHandler, directory=str(DIST))
    print(f"Sirviendo {DIST} en http://localhost:{port}")
    ThreadingHTTPServer(("", port), handler).serve_forever()


def asset_versions() -> dict[str, str]:
    """Hash corto por archivo: navegadores y redes sociales descargan la versión nueva tras cada cambio."""
    return {f.name: hashlib.sha256(f.read_bytes()).hexdigest()[:10]
            for f in (ROOT / "static").iterdir() if f.suffix in {".css", ".js", ".jpg"}}


def build() -> None:
    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(ROOT / "static", DIST)
    env = Environment(loader=FileSystemLoader(ROOT / "templates"), autoescape=True, undefined=StrictUndefined,
                      trim_blocks=True, lstrip_blocks=True)
    env.filters["url"] = page_url
    shared = {"waves": waves_svg(), "year": dt.date.today().year, "v": asset_versions(), "site": SITE_URL}
    for lang, sub in LANGS.items():
        content = json.loads((ROOT / "content" / f"{lang}.json").read_text(encoding="utf-8"))
        out_dir = DIST / sub
        out_dir.mkdir(parents=True, exist_ok=True)
        root = "../" if sub else ""
        alt = "../" if sub else "en/"
        for page in PAGES:
            html = env.get_template(f"{page}.html").render(c=content, page=page, root=root, alt=alt, **shared)
            (out_dir / f"{page}.html").write_text(html, encoding="utf-8")
        for page, (to, anchors) in MOVED.items():
            html = env.get_template("movida.html").render(c=content, to=to, anchors=anchors, root=root, **shared)
            (out_dir / f"{page}.html").write_text(html, encoding="utf-8")
    print(f"OK -> {DIST}")


if __name__ == "__main__":
    build()
    if "--serve" in sys.argv:
        args = sys.argv[sys.argv.index("--serve") + 1:]
        serve(int(args[0]) if args else 8000)
