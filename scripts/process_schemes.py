#!/usr/bin/env python3
"""
Read raw_schemes.csv, clean rows, write cleaned_schemes.json (speech-friendly JSON).
Usage:
  python3 scripts/process_schemes.py [--input PATH] [--output PATH]
Defaults: input raw_schemes.csv in cwd, output backend/cleaned_schemes.json
"""

from __future__ import annotations

import argparse
import csv
import html
import json
import re
from pathlib import Path


def strip_html(text: str) -> str:
    if not text:
        return ""
    t = html.unescape(text)
    t = re.sub(r"<[^>]+>", " ", t)
    return t


def clean_text(text: str) -> str:
    if not text:
        return ""
    t = strip_html(text)
    t = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", t)
    t = re.sub(r"[\s\xa0\u200b\ufeff]+", " ", t).strip()
    return t


def dedupe_sentences(sentences: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for s in sentences:
        key = re.sub(r"\s+", " ", s.lower().strip())
        if len(key) < 8:
            continue
        if key in seen:
            continue
        seen.add(key)
        out.append(s.strip())
    return out


def split_sentences(text: str) -> list[str]:
    text = clean_text(text)
    if not text:
        return []
    parts = re.split(r"(?<=[.!?])\s+", text)
    return [p.strip() for p in parts if p.strip()]


def short_scheme_name(raw: str) -> str:
    s = clean_text(raw)
    m = re.match(r'^"([^"]+)"', s)
    if m:
        return m.group(1).strip()
    low = s.lower()
    if " under " in low:
        return s.split(" under ")[0].strip().strip('"').strip()
    return s[:140] + ("…" if len(s) > 140 else "")


def paragraph_summary(text: str, max_sentences: int = 3, max_chars: int = 520) -> str:
    sents = dedupe_sentences(split_sentences(text))
    out: list[str] = []
    n = 0
    for s in sents:
        if n >= max_sentences:
            break
        if len(" ".join(out + [s])) > max_chars and out:
            break
        out.append(s)
        n += 1
    return " ".join(out) if out else clean_text(text)[:max_chars]


def line_summary(text: str, max_sentences: int = 2, max_chars: int = 320) -> str:
    return paragraph_summary(text, max_sentences=max_sentences, max_chars=max_chars)


def eligibility_to_list(text: str) -> list[str]:
    t = clean_text(text)
    if not t:
        return []
    # Split on sentence boundaries; eligibility often uses "The applicant..."
    chunks = re.split(r"(?<=[.!?])\s+", t)
    chunks = [c.strip() for c in chunks if len(c.strip()) > 15]
    chunks = dedupe_sentences(chunks)
    return chunks[:12]


def application_to_steps(text: str) -> list[str]:
    t = clean_text(text)
    if not t:
        return []
    # "Step 1: ... Step 2: ..."
    parts = re.split(r"(?=Step\s*\d+\s*:)", t, flags=re.IGNORECASE)
    steps: list[str] = []
    for p in parts:
        p = p.strip()
        if not p:
            continue
        p = re.sub(r"^Step\s*\d+\s*:\s*", "", p, flags=re.IGNORECASE).strip()
        if len(p) < 10:
            continue
        # trim very long single steps for speech
        if len(p) > 400:
            p = paragraph_summary(p, max_sentences=2, max_chars=380)
        steps.append(p)
    if len(steps) <= 1 and t:
        # fallback: sentence split
        sents = dedupe_sentences(split_sentences(t))
        return [s[:400] for s in sents[:8]]
    return steps[:10]


def documents_to_list(text: str) -> list[str]:
    t = clean_text(text)
    if not t:
        return []
    # Often period-separated titles
    raw = re.split(r"\.\s+", t)
    docs: list[str] = []
    for chunk in raw:
        c = chunk.strip().strip(".")
        if len(c) < 5:
            continue
        if len(c) > 180:
            c = c[:177] + "…"
        docs.append(c)
    docs = dedupe_sentences(docs)
    return docs[:15]


def parse_tags(tags: str) -> list[str]:
    t = clean_text(tags)
    if not t:
        return []
    parts = re.split(r"[,;]", t)
    return [clean_text(p) for p in parts if clean_text(p)][:20]


def primary_category(scheme_category: str) -> str:
    t = clean_text(scheme_category)
    if not t:
        return "General"
    first = t.split(",")[0].strip()
    return first[:80] if first else "General"


def normalize_level(level: str) -> str:
    l = clean_text(level)
    if not l:
        return "Central"
    if re.search(r"state|ut|union territory", l, re.I):
        return "State"
    if re.search(r"central|national", l, re.I):
        return "Central"
    return l[:40]


def row_to_record(row: dict, idx: int) -> dict | None:
    slug = clean_text(row.get("slug") or "")
    name_raw = row.get("scheme_name") or ""
    short = short_scheme_name(name_raw)
    if not short:
        return None

    scheme_id = slug if slug else re.sub(r"\W+", "-", short.lower()).strip("-")[:60] or f"scheme-{idx}"

    details = row.get("details") or ""
    benefits = row.get("benefits") or ""
    eligibility = row.get("eligibility") or ""
    application = row.get("application") or ""
    documents = row.get("documents") or ""
    level = row.get("level") or ""
    scheme_cat = row.get("schemeCategory") or row.get("scheme_category") or ""
    tags_raw = row.get("tags") or ""

    tags = parse_tags(tags_raw)
    cat = primary_category(scheme_cat)

    return {
        "id": scheme_id,
        "scheme_name": short,
        "description": paragraph_summary(details, 3, 520),
        "benefits": line_summary(benefits, 2, 320),
        "eligibility": eligibility_to_list(eligibility),
        "application_process": application_to_steps(application),
        "documents": documents_to_list(documents),
        "category": cat,
        "level": normalize_level(level),
        "tags": tags[:15],
    }


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    default_out = root / "backend" / "cleaned_schemes.json"

    ap = argparse.ArgumentParser(description="Clean schemes CSV to JSON")
    ap.add_argument(
        "--input",
        "-i",
        type=Path,
        default=root / "raw_schemes.csv",
        help="Path to raw CSV",
    )
    ap.add_argument(
        "--output",
        "-o",
        type=Path,
        default=default_out,
        help="Output JSON path",
    )
    args = ap.parse_args()

    if not args.input.is_file():
        raise SystemExit(f"Input file not found: {args.input}")

    args.output.parent.mkdir(parents=True, exist_ok=True)

    records: list[dict] = []
    seen_ids: set[str] = set()

    with open(args.input, newline="", encoding="utf-8", errors="replace") as f:
        reader = csv.DictReader(f)
        for i, row in enumerate(reader):
            rec = row_to_record(row, i)
            if not rec:
                continue
            uid = rec["id"]
            if uid in seen_ids:
                uid = f"{uid}-{i}"
                rec["id"] = uid
            seen_ids.add(uid)
            records.append(rec)

    with open(args.output, "w", encoding="utf-8") as out:
        json.dump(records, out, ensure_ascii=False, indent=2)

    print(f"Wrote {len(records)} schemes to {args.output}")


if __name__ == "__main__":
    main()
