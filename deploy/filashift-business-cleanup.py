#!/usr/bin/env python3
"""FilaShift business-inquiry retention: delete original inquiries six calendar
months after receipt (deploy/business-inquiries.md).

For each record in FILASHIFT_BUSINESS_DIR (default /var/lib/filashift/business):
  - read the stored UTC "received" timestamp (never file mtime or status),
  - add six calendar months, preserving time of day and clamping the day to
    the last valid day of the destination month,
  - delete the record at the first run at or after expiry, never earlier.

Records with a missing or invalid timestamp are kept and counted for private
manual review. Support reports, invoices and accounting records are not in
this directory and are never touched: the script refuses to operate on the
report directory or any directory nested with it. Output is counts only -
no names, references or inquiry content are ever printed.
"""
import calendar
import json
import os
import re
import sys
import time
from pathlib import Path

BUSINESS_DIR = os.environ.get("FILASHIFT_BUSINESS_DIR", "/var/lib/filashift/business")
REPORT_DIR = os.environ.get("FILASHIFT_REPORT_DIR", "/var/lib/filashift/reports")
MONTHS = 6
NAME_RE = re.compile(r"^[0-9a-f]{32}\.json$")


def parse_utc(text):
    return calendar.timegm(time.strptime(text, "%Y-%m-%dT%H:%M:%SZ"))


def expiry(received):
    """Six calendar months after `received` (UTC), time of day kept, day clamped."""
    y, m = divmod(received.tm_mon - 1 + MONTHS, 12)
    y += received.tm_year
    m += 1
    day = min(received.tm_mday, calendar.monthrange(y, m)[1])
    return calendar.timegm((y, m, day, received.tm_hour, received.tm_min,
                            received.tm_sec, 0, 0, 0))


def main(argv):
    now = parse_utc(argv[2]) if len(argv) > 2 and argv[1] == "--now" else time.time()
    folder = Path(BUSINESS_DIR).resolve()
    reports = Path(REPORT_DIR).resolve()
    if folder == reports or folder in reports.parents or reports in folder.parents:
        print("business cleanup: misconfigured directory; refusing", file=sys.stderr)
        return 1
    if not folder.is_dir():
        return 0  # intake not provisioned yet: nothing to do
    removed = kept = flagged = ignored = 0
    for entry in sorted(folder.iterdir()):
        if not NAME_RE.match(entry.name):
            ignored += 1  # not a business record (no temp files should remain)
            continue
        try:
            with entry.open() as f:
                record = json.load(f)
            received = parse_utc(record["received"])
        except (OSError, ValueError, KeyError, TypeError):
            flagged += 1  # missing/invalid timestamp: keep for private manual review
            continue
        if now >= expiry(time.gmtime(received)):
            entry.unlink()
            removed += 1
        else:
            kept += 1
    print(f"business cleanup: {removed} removed, {kept} kept, "
          f"{flagged} flagged, {ignored} ignored")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
