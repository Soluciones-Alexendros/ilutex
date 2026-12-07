#!/usr/bin/env python3
"""Puerta de calidad de la mesa (espejo ligero de VisualManual check).

Comprueba:
  - hashes SHA-256 de VisualManual vendorizado
  - cero hex/rgb/oklch/px/font-family en il-*.css salvo lista blanca
  - textos prohibidos en cadenas españolas de i18n.ts
  - catálogos es/en con las mismas claves

Salida 0 = ok. Uso: python3 scripts/check-ui.py
"""

from __future__ import annotations

import hashlib
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VENDOR = os.path.join(ROOT, "apps", "desktop", "src", "vendor", "visualmanual")
HASHES = os.path.join(VENDOR, "HASHES.sha256")
I18N = os.path.join(ROOT, "apps", "desktop", "src", "i18n.ts")
IL_CSS = [
    os.path.join(ROOT, "apps", "desktop", "src", "il-tokens.css"),
    os.path.join(ROOT, "apps", "desktop", "src", "il-components.css"),
    os.path.join(ROOT, "apps", "desktop", "src", "v2", "il-tokens-v2.css"),
    os.path.join(ROOT, "apps", "desktop", "src", "v2", "il-components-v2.css"),
]

# Literales permitidos en hojas il-* (ADR 18).
ALLOWED_LITERAL_PATTERNS = [
    re.compile(r"--il-stage-bg:\s*oklch\("),
    re.compile(r"outline:\s*var\("),
    re.compile(r"border:\s*var\(--ds-focus-width\)"),
    re.compile(r"border:\s*2px solid CanvasText"),  # forced-colors
    re.compile(r"box-shadow:\s*inset 0 0 var\("),
    re.compile(r"box-shadow:\s*0 0 0 var\("),
    re.compile(r"inset:\s*28%"),
    re.compile(r"clip:\s*rect\(0,\s*0,\s*0,\s*0\)"),
    re.compile(r"width:\s*1px"),
    re.compile(r"height:\s*1px"),
    re.compile(r"margin:\s*-1px"),
    re.compile(r"font:\s*var\("),
    re.compile(r"border-inline-end:\s*var\("),
    re.compile(r"border-block-end:\s*var\("),
    re.compile(r"@media\s*\(\s*(?:min|max)-width:\s*\d+px\s*\)"),
]

HEX = re.compile(r"#[0-9a-fA-F]{3,8}\b")
RGB = re.compile(r"\brgba?\(")
OKLCH = re.compile(r"\boklch\(")
PX = re.compile(r"\b\d+px\b")
FONT_FAMILY = re.compile(r"font-family\s*:")

FORBIDDEN_ES = re.compile(r"\b(on|light|Backend)\b")

LOCALE_BLOCK = re.compile(
    r"^  (?P<locale>[a-z]{2}): \{\n(?P<body>.*?)\n  \}",
    re.M | re.S,
)
ENTRY = re.compile(
    r'^    (?P<key>[A-Za-z0-9_]+): "(?P<value>(?:\\.|[^"\\])*)"',
    re.M,
)


def fail(msg: str) -> None:
    print(f"check-ui: FAIL: {msg}", file=sys.stderr)
    sys.exit(1)


def check_hashes() -> None:
    if not os.path.isfile(HASHES):
        fail(f"falta {HASHES}")
    version = os.path.join(VENDOR, "VERSION")
    if not os.path.isfile(version):
        fail("falta VERSION de VisualManual")
    ver = open(version, encoding="utf-8").read().strip()
    if ver != "2.0.0":
        fail(f"VERSION esperada 2.0.0, hay {ver!r}")
    for line in open(HASHES, encoding="utf-8"):
        line = line.strip()
        if not line:
            continue
        digest, rel = line.split(None, 1)
        path = os.path.join(VENDOR, rel)
        if not os.path.isfile(path):
            fail(f"vendorizado ausente: {rel}")
        h = hashlib.sha256()
        with open(path, "rb") as fh:
            for chunk in iter(lambda: fh.read(65536), b""):
                h.update(chunk)
        if h.hexdigest() != digest:
            fail(f"hash distinto para {rel}")


def line_allowed(line: str) -> bool:
    stripped = line.strip()
    if not stripped or stripped.startswith("/*") or stripped.startswith("*"):
        return True
    return any(p.search(line) for p in ALLOWED_LITERAL_PATTERNS)


def check_il_css() -> None:
    for path in IL_CSS:
        if not os.path.isfile(path):
            fail(f"falta {path}")
        for i, line in enumerate(open(path, encoding="utf-8"), 1):
            if line_allowed(line):
                # Aún así, hex nunca está permitido salvo que sea comentario.
                if HEX.search(line) and not line.strip().startswith("/*"):
                    fail(f"{os.path.basename(path)}:{i}: hex prohibido: {line.strip()}")
                continue
            for name, pat in (
                ("hex", HEX),
                ("rgb", RGB),
                ("oklch", OKLCH),
                ("px", PX),
                ("font-family", FONT_FAMILY),
            ):
                if pat.search(line):
                    fail(
                        f"{os.path.basename(path)}:{i}: literal {name} fuera de lista: {line.strip()}"
                    )


def parse_messages() -> dict[str, dict[str, str]]:
    text = open(I18N, encoding="utf-8").read()
    out: dict[str, dict[str, str]] = {}
    for m in LOCALE_BLOCK.finditer(text):
        locale = m.group("locale")
        body = m.group("body")
        entries = {e.group("key"): e.group("value") for e in ENTRY.finditer(body)}
        out[locale] = entries
    if "en" not in out or "es" not in out:
        fail("i18n.ts debe definir bloques en y es")
    return out


def check_i18n_parity_and_forbidden() -> None:
    msgs = parse_messages()
    en_keys = set(msgs["en"])
    es_keys = set(msgs["es"])
    if en_keys != es_keys:
        only_en = sorted(en_keys - es_keys)
        only_es = sorted(es_keys - en_keys)
        fail(f"claves distintas en/es: solo_en={only_en} solo_es={only_es}")
    for key, value in msgs["es"].items():
        # Permitir códigos técnicos en acciones (p. ej. usermod), no etiquetas UI.
        if key.startswith("Err_") or key.startswith("Diag_"):
            continue
        if FORBIDDEN_ES.search(value):
            fail(f"texto prohibido en es[{key}]: {value}")


def main() -> None:
    check_hashes()
    check_il_css()
    check_i18n_parity_and_forbidden()
    print("check-ui: ok")


if __name__ == "__main__":
    main()
