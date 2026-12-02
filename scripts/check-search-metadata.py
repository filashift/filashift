"""Validate the static HTML crawlers receive (head tags and img alt text). --before DIR prints a localized length comparison."""
import argparse
import json
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET


class Head(HTMLParser):
    def __init__(self):
        super().__init__()
        self.fields = defaultdict(list)
        self.in_head = self.in_title = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "img" and not (attrs.get("alt") or "").strip():
            self.fields["img-no-alt"].append(attrs.get("src", "?"))
        if tag == "head":
            self.in_head = True
        if not self.in_head:
            return
        if tag == "title":
            self.in_title = True
            self.fields["title"].append("")
        if tag == "meta":
            key = attrs.get("name", "")
            prop = attrs.get("property", "")
            if key == "description" or key.startswith("twitter:"):
                self.fields[key].append(attrs.get("content", ""))
            if prop.startswith("og:"):
                self.fields[prop].append(attrs.get("content", ""))

    def handle_data(self, data):
        if self.in_title:
            self.fields["title"][-1] += data

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False
        if tag == "title":
            self.in_title = False


def pages(root):
    locs = ET.parse(root / "sitemap.xml").findall("{*}url/{*}loc")
    result = {}
    for loc in locs:
        route = urlsplit(loc.text).path
        if route in result:
            raise SystemExit(f"Duplicate sitemap path: {route}")
        parser = Head()
        parser.feed((root / route.strip("/") / "index.html").read_text(encoding="utf-8"))
        result[route] = parser.fields
    if not result:
        raise SystemExit("Empty sitemap")
    return result


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--root", type=Path, default=Path("dist/public"))
    args.add_argument("--before", type=Path)
    opts = args.parse_args()
    current = pages(opts.root)
    before = pages(opts.before) if opts.before else {}
    if before and before.keys() != current.keys():
        raise SystemExit("Baseline and candidate sitemaps differ")
    seen = {"title": {}, "description": {}}
    count = len(json.loads((opts.root / "profiles/index.json").read_text()))
    errors = []
    for route, fields in current.items():
        def one(key):
            values = fields[key]
            if len(values) != 1 or not values[0].strip():
                errors.append(f"{route}: expected exactly one nonempty {key}, found {values!r}")
            return values[0] if values else ""

        title, desc, image = one("title"), one("description"), one("og:image")
        home = route in ("/", "/es/", "/de/", "/fr/")
        if home and str(count) not in desc.split():
            errors.append(f"{route}: description missing catalog count {count}")
        if len(title) > 60 or not (title.startswith("FilaShift: ") if home else title.endswith(" | FilaShift")):
            errors.append(f"{route}: invalid title ({len(title)}): {title}")
        if not 120 <= len(desc) <= 155:
            errors.append(f"{route}: description length {len(desc)}")
        for key, value in (("title", title), ("description", desc)):
            normalized = " ".join(value.casefold().split())
            if normalized in seen[key]:
                errors.append(f"{route}: duplicate {key} with {seen[key][normalized]}")
            seen[key][normalized] = route
            for prefix in ("og", "twitter"):
                if one(f"{prefix}:{key}") != value:
                    errors.append(f"{route}: {prefix}:{key} mismatch")
        for src in fields["img-no-alt"]:
            errors.append(f"{route}: <img> without alt text: {src}")
        if one("twitter:image") != image or not image.startswith("https://"):
            errors.append(f"{route}: missing or mismatched preview image")
    if errors:
        raise SystemExit("\n".join(errors))
    if before:
        print("| Sitemap path | Language | Title: old → new | Description: old → new |")
        print("|---|---|---:|---:|")
        for route, fields in current.items():
            prefix = route.split("/")[1]
            lang = prefix if prefix in ("es", "de", "fr") else "en"
            lengths = [f"{len(before[route][k][0])} → {len(fields[k][0])}" for k in seen]
            print(f"| `{route}` | {lang} | {' | '.join(lengths)} |")
    else:
        print(f"PASS: {len(current)} sitemap pages, unique titles/descriptions, lengths and social tags.")


if __name__ == "__main__":
    main()
