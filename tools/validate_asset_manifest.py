#!/usr/bin/env python3
"""Validate generated WebP files against the public image manifest."""

from __future__ import annotations

import json
import hashlib
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
IMAGE_ROOT = ROOT / "apps" / "client" / "public" / "img"
# les attitudes n'arrivent qu'une fois la bataille dressée, un cavalier qu'avec son héros
BATAILLE = {"attitude", "cavalier"}
# la page d'accueil, ce que le jeu ne demande plus, et les tableaux des grandes occasions, chacun à son heure
HORS_PARTIE = {"accueil", "combat", "terrain", "tableau"}


def main() -> None:
    manifest = json.loads((IMAGE_ROOT / "manifeste.json").read_text(encoding="utf-8"))
    entries = manifest["entrees"]
    errors: list[str] = []
    poids = {"bataille": 0, "premier": 0, "autres": 0}

    keys = [entry["clef"] for entry in entries]
    if len(keys) != len(set(keys)):
        errors.append("duplicate manifest keys")

    for entry in entries:
        path = IMAGE_ROOT / entry["fichier"]
        if not path.is_file():
            errors.append(f"missing: {entry['fichier']}")
            continue
        size = path.stat().st_size
        sorte = entry["categorie"]
        part = "bataille" if sorte in BATAILLE else "autres" if sorte in HORS_PARTIE else "premier"
        poids[part] += size
        if part == "bataille":
            poids[part] += (path.parent / "relief" / path.name).stat().st_size
        if size != entry.get("octets"):
            errors.append(f"byte count: {entry['fichier']} ({size} != {entry.get('octets')})")
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        if digest != entry.get("sha256"):
            errors.append(f"sha256: {entry['fichier']} ({digest} != {entry.get('sha256')})")
        with Image.open(path) as image:
            expected = (entry["largeur"], entry["hauteur"])
            if image.format != "WEBP":
                errors.append(f"format: {entry['fichier']} ({image.format})")
            if image.size != expected:
                errors.append(f"dimensions: {entry['fichier']} ({image.size} != {expected})")
            if image.mode not in {"RGB", "RGBA"}:
                errors.append(f"mode: {entry['fichier']} ({image.mode})")
            if entry["categorie"] == "prop":
                if image.mode != "RGBA":
                    errors.append(f"alpha mode: {entry['fichier']} ({image.mode})")
                elif image.getchannel("A").getextrema()[0] >= 255:
                    errors.append(f"opaque alpha: {entry['fichier']}")

    budgets = {
        "premier chargement": (poids["premier"], manifest["budgetPremierOctets"]),
        "images de bataille": (poids["bataille"], manifest["budgetBatailleOctets"]),
        "tout le reste": (poids["premier"] + poids["autres"], manifest["budgetOctets"]),
    }
    for nom, (octets, budget) in budgets.items():
        if octets > budget:
            errors.append(f"budget exceeded ({nom}): {octets} > {budget}")

    report = {
        "entries": len(entries),
        "uniqueKeys": len(set(keys)),
        "repeatable": sum(bool(entry.get("repetable")) for entry in entries),
        "budgets": {nom: {"bytes": o, "budget": b} for nom, (o, b) in budgets.items()},
        "errors": errors,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
