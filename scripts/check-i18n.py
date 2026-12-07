#!/usr/bin/env python3
"""Verifica la coherencia de los catálogos gettext (sin dependencias).

La mesa Tauri no marca cadenas con `_()`. El origen es el diccionario
`MESSAGES` de `apps/desktop/src/i18n.ts`: el valor inglés es el msgid
(ADR 14) y el valor de cada idioma es el msgstr.

Comprueba que cada `po/*.po` cubra exactamente los msgid de
`po/ilutex.pot`, que ninguno quede sin traducir ni marcado `fuzzy`, que no
haya msgid duplicados y que el idioma esté declarado en `i18n.ts`.

Uso:
  python3 scripts/check-i18n.py [--extract] [--write]

`--extract` regenera un `.pot` temporal desde `i18n.ts` y exige que el
`.pot` versionado tenga los mismos msgid. `--write` reescribe `po/` desde
ese diccionario (lo usa `make i18n`).
"""

import datetime
import os
import re
import sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
POT = os.path.join(ROOT, "po", "ilutex.pot")
PO_DIR = os.path.join(ROOT, "po")
I18N_TS = os.path.join(ROOT, "apps", "desktop", "src", "i18n.ts")
DESKTOP_SRC = os.path.join(ROOT, "apps", "desktop", "src")

LOCALE_BLOCK = re.compile(
    r"^  (?P<locale>[a-z]{2}): \{\n(?P<body>.*?)\n  \}",
    re.M | re.S,
)
ENTRY = re.compile(
    r"^    (?P<key>[A-Za-z0-9_]+): \"(?P<value>(?:\\.|[^\"\\])*)\"",
    re.M,
)
DATA_I18N = re.compile(r'data-i18n(?:-label)?="([^"]+)"')
T_CALL = re.compile(r'\bt\(\s*"([^"]+)"')


def unescape(raw):
    return raw.replace('\\"', '"').replace("\\n", "\n").replace("\\\\", "\\")


def escape_po(text):
    return text.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n")


def parse_lines(lines):
    """Devuelve [(msgid, msgstr, flags)] de líneas de un .po/.pot."""
    entries = []
    msgid = None
    msgstr = None
    flags = []
    pending_flags = []

    def flush():
        nonlocal msgid, msgstr, flags
        if msgid is not None and msgid != "":
            entries.append((msgid, msgstr or "", flags))
        msgid = None
        msgstr = None
        flags = []

    for line in lines:
        line = line.rstrip("\n")
        if line.startswith("#,"):
            pending_flags = [f.strip() for f in line[2:].split(",")]
            continue
        if line.startswith("#") or not line.strip():
            if not line.strip():
                flush()
                pending_flags = []
            continue
        if line.startswith("msgid_plural") or line.startswith("msgstr["):
            continue
        if line.startswith("msgid "):
            if msgid is not None:
                flush()
            msgid = unescape(line[6:].strip().strip('"'))
            flags = pending_flags
            pending_flags = []
            msgstr = None
            continue
        if line.startswith("msgstr "):
            msgstr = unescape(line[7:].strip().strip('"'))
            continue
        if line.startswith('"') and msgid is not None:
            value = unescape(line.strip().strip('"'))
            if msgstr is None:
                msgid += value
            else:
                msgstr += value
    flush()
    return entries


def parse(path):
    """Lee un .po/.pot del disco."""
    with open(path, encoding="utf-8") as handle:
        return parse_lines(handle)


def parse_text(text):
    """Misma lectura que parse(), sobre el texto ya generado."""
    return parse_lines(text.splitlines(keepends=True))


def package_version():
    path = os.path.join(ROOT, "crates", "ilutex-cli", "Cargo.toml")
    for line in open(path, encoding="utf-8"):
        match = re.match(r'^version\s*=\s*"([^"]+)"', line)
        if match:
            return match.group(1)
    return "0.0.0"


def load_messages():
    """Devuelve {locale: {key: text}} desde MESSAGES en i18n.ts."""
    src = open(I18N_TS, encoding="utf-8").read()
    catalogs = {}
    for match in LOCALE_BLOCK.finditer(src):
        locale = match.group("locale")
        entries = {}
        for entry in ENTRY.finditer(match.group("body")):
            entries[entry.group("key")] = unescape(entry.group("value"))
        if not entries:
            raise ValueError(f"i18n.ts: bloque {locale} sin cadenas")
        catalogs[locale] = entries
    if "en" not in catalogs:
        raise ValueError("i18n.ts: falta el catálogo en")
    return catalogs


def supported_locales():
    src = open(I18N_TS, encoding="utf-8").read()
    match = re.search(r"SUPPORTED_LOCALES\s*=\s*\{([^}]*)\}", src)
    if not match:
        return set()
    return set(re.findall(r'"([a-zA-Z_]+)"', match.group(1)))


def referenced_keys():
    keys = set()
    for dirpath, _dirnames, filenames in os.walk(DESKTOP_SRC):
        if "vendor" in dirpath.split(os.sep):
            continue
        for name in sorted(filenames):
            if not name.endswith((".ts", ".html")):
                continue
            text = open(os.path.join(dirpath, name), encoding="utf-8").read()
            keys.update(DATA_I18N.findall(text))
            keys.update(T_CALL.findall(text))
    return keys


def catalog_fallos(catalogs):
    """Claves alineadas entre idiomas y usadas por la mesa."""
    fallos = []
    locales = supported_locales()
    missing_locales = sorted(locales - set(catalogs))
    if missing_locales:
        fallos.append(
            "i18n.ts: SUPPORTED_LOCALES sin bloque MESSAGES: "
            + ", ".join(missing_locales)
        )
    extra = sorted(set(catalogs) - locales)
    if extra:
        fallos.append("i18n.ts: bloque MESSAGES fuera de SUPPORTED_LOCALES: " + ", ".join(extra))
    en_keys = set(catalogs.get("en", {}))
    for locale, entries in sorted(catalogs.items()):
        if locale == "en":
            continue
        faltan = sorted(en_keys - set(entries))
        sobran = sorted(set(entries) - en_keys)
        if faltan:
            fallos.append(f"i18n.ts {locale}: faltan claves {faltan}")
        if sobran:
            fallos.append(f"i18n.ts {locale}: sobran claves {sobran}")
    refs = referenced_keys()
    desconocidas = sorted(refs - en_keys)
    if desconocidas:
        fallos.append("mesa: data-i18n/t() sin clave en MESSAGES: " + ", ".join(desconocidas))
    huerfanas = sorted(en_keys - refs)
    if huerfanas:
        fallos.append("i18n.ts: claves sin uso en la mesa: " + ", ".join(huerfanas))
    return fallos


def msgid_rows(catalogs):
    """[(key, msgid inglés)] estables. El msgid es el valor en."""
    rows = []
    seen = {}
    for key, msgid in sorted(catalogs["en"].items()):
        if not msgid.strip():
            raise ValueError(f"i18n.ts: msgid vacío en {key}")
        if msgid in seen:
            raise ValueError(f"i18n.ts: msgid inglés duplicado {msgid!r} ({seen[msgid]}, {key})")
        seen[msgid] = key
        rows.append((key, msgid))
    return rows


def header(version, language=None):
    now = datetime.datetime.now().astimezone().strftime("%Y-%m-%d %H:%M%z")
    lines = [
        "# Spanish translation for ilutex." if language == "es" else "# English translation for ilutex." if language == "en" else "# SOME DESCRIPTIVE TITLE.",
        "# Copyright (C) 2026 ilutex contributors",
        "# This file is distributed under the same license as the ilutex package.",
        "msgid \"\"",
        "msgstr \"\"",
        f"\"Project-Id-Version: ilutex {version}\\n\"",
        "\"Report-Msgid-Bugs-To: https://github.com/Soluciones-Alexendros/ilutex/issues\\n\"",
        f"\"POT-Creation-Date: {now}\\n\"",
        f"\"PO-Revision-Date: {now}\\n\"",
        "\"Last-Translator: Alexendros <operaciones@alexendros.dev>\\n\"",
        f"\"Language-Team: {'Spanish' if language == 'es' else 'English' if language == 'en' else 'LANGUAGE <LL@li.org>'}\\n\"",
        f"\"Language: {language or ''}\\n\"",
        "\"MIME-Version: 1.0\\n\"",
        "\"Content-Type: text/plain; charset=UTF-8\\n\"",
        "\"Content-Transfer-Encoding: 8bit\\n\"",
    ]
    if language == "es":
        lines.append("\"Plural-Forms: nplurals=2; plural=(n != 1);\\n\"")
    return "\n".join(lines) + "\n"


def render_pot(catalogs, version):
    chunks = [header(version).rstrip("\n"), ""]
    for key, msgid in msgid_rows(catalogs):
        chunks.append(f"#: apps/desktop/src/i18n.ts ({key})")
        chunks.append(f'msgid "{escape_po(msgid)}"')
        chunks.append('msgstr ""')
        chunks.append("")
    return "\n".join(chunks)


def render_po(catalogs, version, language):
    chunks = [header(version, language).rstrip("\n"), ""]
    texts = catalogs[language]
    for key, msgid in msgid_rows(catalogs):
        chunks.append(f"#: apps/desktop/src/i18n.ts ({key})")
        chunks.append(f'msgid "{escape_po(msgid)}"')
        chunks.append(f'msgstr "{escape_po(texts[key])}"')
        chunks.append("")
    return "\n".join(chunks)


def write_catalogs(catalogs):
    version = package_version()
    os.makedirs(PO_DIR, exist_ok=True)
    with open(POT, "w", encoding="utf-8") as handle:
        handle.write(render_pot(catalogs, version))
    for language in sorted(catalogs):
        path = os.path.join(PO_DIR, f"{language}.po")
        with open(path, "w", encoding="utf-8") as handle:
            handle.write(render_po(catalogs, version, language))
        print(f"  escrito: {os.path.relpath(path, ROOT)}")
    print(f"  escrito: {os.path.relpath(POT, ROOT)}")


def main(argv):
    try:
        catalogs = load_messages()
    except (OSError, ValueError) as exc:
        print(f"check-i18n: {exc}", file=sys.stderr)
        return 1

    fallos = catalog_fallos(catalogs)
    if "--write" in argv:
        if fallos:
            for fallo in fallos:
                print(f"  FALLO: {fallo}", file=sys.stderr)
            return 1
        write_catalogs(catalogs)
        return 0

    pot_entries = parse(POT)
    pot_ids = [mid for mid, _msgstr, _flags in pot_entries]
    locales = supported_locales()

    if "--extract" in argv:
        fresh = render_pot(catalogs, package_version())
        fresh_ids = [mid for mid, _m, _f in parse_text(fresh)]
        faltan = sorted(set(fresh_ids) - set(pot_ids))
        sobran = sorted(set(pot_ids) - set(fresh_ids))
        if faltan or sobran:
            fallos.append(
                "po/ilutex.pot no está sincronizado con apps/desktop/src/i18n.ts "
                f"(faltan {len(faltan)}: {faltan[:3]}; "
                f"sobran {len(sobran)}: {sobran[:3]}); ejecuta `make i18n`"
            )
        pot_ids = fresh_ids

    duplicados = sorted(mid for mid, count in Counter(pot_ids).items() if count > 1)
    if duplicados:
        fallos.append(f"{os.path.relpath(POT, ROOT)}: msgid duplicados {duplicados}")

    if not locales:
        fallos.append("apps/desktop/src/i18n.ts: no se pudo leer SUPPORTED_LOCALES")

    po_files = sorted(name for name in os.listdir(PO_DIR) if name.endswith(".po"))
    if not po_files:
        fallos.append("po/: no hay catálogos .po")
    for name in po_files:
        lang = name[:-3]
        if lang not in locales:
            fallos.append(f"po/{name}: idioma '{lang}' fuera de SUPPORTED_LOCALES")
        entries = parse(os.path.join(PO_DIR, name))
        ids = [mid for mid, _m, _f in entries]
        faltan = sorted(set(pot_ids) - set(ids))
        sobran = sorted(set(ids) - set(pot_ids))
        if faltan:
            fallos.append(f"po/{name}: faltan {len(faltan)} msgid del .pot: {faltan[:3]}")
        if sobran:
            fallos.append(f"po/{name}: sobran {len(sobran)} msgid: {sobran[:3]}")
        vacios = sorted(mid for mid, msgstr, _f in entries if not msgstr.strip())
        if vacios:
            fallos.append(f"po/{name}: sin traducir {len(vacios)}: {vacios[:3]}")
        difusos = sorted(mid for mid, _m, flags in entries if "fuzzy" in flags)
        if difusos:
            fallos.append(f"po/{name}: fuzzy {len(difusos)}: {difusos[:3]}")
        print(f"  ok: po/{name} ({len(ids)} msgid, idioma {lang})")
        for bad in (i for i in ids if i.count("{") != i.count("}")):
            fallos.append(f"po/{name}: llaves descompensadas en {bad!r}")

    print(f"  ok: {os.path.relpath(POT, ROOT)} ({len(pot_ids)} msgid)")
    if fallos:
        for fallo in fallos:
            print(f"  FALLO: {fallo}", file=sys.stderr)
        return 1
    print(f"check-i18n: OK ({len(pot_ids)} msgid x {len(po_files)} idiomas)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
