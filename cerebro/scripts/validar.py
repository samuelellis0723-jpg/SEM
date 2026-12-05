"""Valida la bóveda del cerebro de SEM desde cualquier carpeta. Requiere Python 3 y PyYAML."""
from pathlib import Path
from urllib.parse import urlsplit
import os
import re
import yaml

_RESERVED = set(";/?:@&=+$,#")
_VALID_AREAS = {
    "vision",
    "biomecanica",
    "asistente-ia",
    "cliente",
    "entrenador",
    "empresa",
    "diseno-arquitectura",
}
_VALID_TYPES = {"guide", "concept", "pattern", "moc"}


def decode_enlace(value):
    """Decodifica como Obsidian (decodeURI): deja intactos los caracteres reservados."""
    out = bytearray()
    i = 0
    while i < len(value):
        if value[i] == "%" and i + 2 < len(value):
            try:
                code = int(value[i + 1 : i + 3], 16)
            except ValueError:
                out += value[i].encode()
                i += 1
                continue
            if chr(code) in _RESERVED:
                out += value[i : i + 3].encode()
            else:
                out.append(code)
            i += 3
        else:
            out += value[i].encode("utf-8")
            i += 1
    return out.decode("utf-8", "replace")


root = Path(__file__).resolve().parents[1]
files = set()
for dirpath, dirnames, filenames in os.walk(root):
    rel_dir = Path(dirpath).relative_to(root)
    if rel_dir == Path("."):
        dirnames[:] = [d for d in dirnames if d not in {".git", "codigo"}]
    else:
        dirnames[:] = [d for d in dirnames if d != ".git"]
    for filename in filenames:
        files.add((Path(dirpath) / filename).relative_to(root).as_posix())
errors = []
notes = links = images = 0

for name in sorted(files):
    if not name.endswith(".md"):
        continue
    path = root / name
    body = path.read_text(encoding="utf-8")
    if name == "CLAUDE.md":
        if body.splitlines() != ["@AGENTS.md"]:
            errors.append(f"{name}: referencia incorrecta")
        continue
    if not name.startswith("raw/"):
        notes += 1
        try:
            assert body.startswith("---\n")
            _, header, body = body.split("---\n", 2)
            meta = yaml.safe_load(header)
            assert {"title", "area", "type", "tags", "status", "source"} <= meta.keys()
            assert meta["area"] in _VALID_AREAS, f"area inválida: {meta.get('area')}"
            assert meta["type"] in _VALID_TYPES, f"type inválido: {meta.get('type')}"
            assert meta["status"] == "active" and isinstance(meta["tags"], list)
            assert meta["source"] in files, f"source no existe: {meta.get('source')}"
            assert all(s in files for s in meta.get("sources", [])), "sources inválidos"
        except (ValueError, AttributeError, TypeError, AssertionError, yaml.YAMLError) as exc:
            errors.append(f"{name}: cabecera YAML inválida ({exc})")
    fence = ""
    for line in body.splitlines():
        marker = re.match(r"^\s*(`{3,}|~{3,})", line)
        if marker:
            if not fence:
                fence = marker[1]
            elif marker[1].startswith(fence) and line.strip() == marker[1]:
                fence = ""
            continue
        if fence:
            continue
        line = re.sub(r"(`+).*?\1", "", line)
        for image, target in re.findall(r"(?<!\\)(!?)\[[^\]]*\]\(([^)]*)\)", line):
            url = urlsplit(target)
            if url.scheme or url.netloc or not url.path:
                continue
            links += 1
            images += bool(image)
            resolved = (path.parent / decode_enlace(url.path)).resolve()
            if not resolved.is_relative_to(root) or resolved.relative_to(root).as_posix() not in files:
                errors.append(f"{name}: {target}")

expected = {
    n for n in files if re.match(r"^0[1-7]-[^/]+/(?!README\.md$)[^/]+\.md$", n)
}
catalog = (root / "Index.md").read_text(encoding="utf-8")
entries = re.findall(r"^- \[.*?\]\(([^)]+)\) — \S.*$", catalog, re.M)
if len(entries) != len(expected) or set(entries) != expected:
    missing = expected - set(entries)
    extra = set(entries) - expected
    errors.append(f"Index.md: cobertura incorrecta (faltan={missing}, sobran={extra})")

print(f"Notas e índices con YAML: {notes}. Notas en catálogo: {len(entries)}.")
print(f"Enlaces relativos: {links}. Imágenes: {images}. Fallos: {len(errors)}.")
for error in errors:
    print(error)
raise SystemExit(bool(errors))
