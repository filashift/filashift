#!/usr/bin/env python3
"""FilaShift report inbox: a tiny stdlib HTTP service behind Caddy (/api/*).

POST /api/report  JSON {message, link?, email?, details?, page?, website?}  -> {"ok": true, "id": ...}
POST /api/report  JSON {kind: "printer-request", brand, model, slicer?, message?, page?, website?}
                  (a request to add a printer; no email, link or details are accepted for this kind)
GET  /api/health  -> {"ok": true}
POST /api/business-inquiry -> separate opt-in queue; see deploy/business-inquiries.md

Reports are written one JSON file each to REPORT_DIR. Project files are never accepted:
the body is capped at 16 KB and only the fields above are kept.
"""
import json
import os
import re
import secrets
import sqlite3
import sys
import time
import tempfile
from pathlib import Path
from threading import Lock
from contextlib import closing
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = os.environ.get("FILASHIFT_API_HOST", "127.0.0.1")
PORT = int(os.environ.get("FILASHIFT_API_PORT", "8787"))
REPORT_DIR = os.environ.get("FILASHIFT_REPORT_DIR", "/var/lib/filashift/reports")
VIEW_DB = os.environ.get("FILASHIFT_VIEW_DB", "/var/lib/filashift/pageviews.sqlite3")
MAX_BODY = 16 * 1024
PER_IP = (5, 3600)  # 5 reports per IP per hour
GLOBAL = (200, 86400)  # 200 reports per day in total
LIMITS = {"message": 4000, "link": 500, "email": 200, "details": 6000, "page": 200}
# "Request a printer": only these fields are kept (no email, link or conversion details)
REQUEST_LIMITS = {"brand": 80, "model": 120, "slicer": 80, "message": 1000, "page": 200}
EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,}$")

hits = defaultdict(deque)
all_hits = deque()
business_hits = defaultdict(deque)
business_total = deque()
business_lock = Lock()
BUSINESS_LIMITS = {"name": 100, "email": 200, "service": 12, "message": 2000,
                   "organization": 140, "projects": 7, "printers": 250, "slicer": 120, "language": 2}


def allowed(ip, hits=hits, all_hits=all_hits, hourly=PER_IP[0]):
    now = time.time()
    q = hits[ip]
    while q and q[0] < now - PER_IP[1]:
        q.popleft()
    while all_hits and all_hits[0] < now - GLOBAL[1]:
        all_hits.popleft()
    if len(q) >= hourly or len(all_hits) >= GLOBAL[0]:
        return False
    q.append(now)
    all_hits.append(now)
    return True


def save_inquiry(data, ip):
    # Ops must provision and monitor this directory before enabling intake.
    location = os.environ.get("FILASHIFT_BUSINESS_DIR")
    if not location:
        return 503, {"ok": False}
    folder = Path(location).resolve()
    reports = Path(REPORT_DIR).resolve()
    if (not folder.is_dir() or folder == reports or reports in folder.parents or folder in reports.parents):
        return 503, {"ok": False}
    invalid = (400, {"ok": False})
    if not isinstance(data, dict) or data.get("website") or set(data) - BUSINESS_LIMITS.keys() - {"requestId", "website"}:
        return invalid
    key = data.get("requestId")
    if not isinstance(key, str) or not re.fullmatch("[0-9a-f]{32}", key):
        return invalid
    rec = {}
    for field, limit in BUSINESS_LIMITS.items():
        value = data.get(field, "")
        if not isinstance(value, str) or len(value) > limit:
            return invalid
        if field != "message" and any(c in value for c in "\r\n\x00"):
            return invalid
        if value.strip():
            rec[field] = value.strip()
    if (not rec.get("name") or not EMAIL_RE.fullmatch(rec.get("email", "")) or
            not rec.get("message") or rec.get("service") not in ("migration", "testing") or
            rec.get("language") not in ("en", "es", "de", "fr") or
            ("projects" in rec and not re.fullmatch("[1-9][0-9]{0,6}", rec["projects"]))):
        return invalid
    rid = "BIZ-" + key[:16].upper()
    target = folder / (key + ".json")
    with business_lock:
        if target.exists():
            with target.open() as existing:
                if json.load(existing)["inquiry"] != rec:
                    return 409, {"ok": False}
        else:
            if not allowed(ip, business_hits, business_total, hourly=3):
                return 429, {"ok": False}
            record = {"id": rid, "status": "new", "received": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "inquiry": rec}
            with tempfile.NamedTemporaryFile(mode="w", dir=folder, prefix=".pending-") as temp:
                json.dump(record, temp, indent=1)
                temp.flush()
                os.fsync(temp.fileno())
                os.link(temp.name, target)
        directory = os.open(folder, os.O_RDONLY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    return 200, {"ok": True, "id": rid}


class H(BaseHTTPRequestHandler):
    server_version = "filashift-api"
    sys_version = ""

    def log_message(self, fmt, *args):  # no request logging (privacy policy: no access logs)
        pass

    def send(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?")[0] == "/api/health":
            return self.send(200, {"ok": True})
        self.send(404, {"ok": False})

    def do_POST(self):
        if self.path == "/api/page-view":
            if self.headers.get("Origin") != "https://filashift.com":
                return self.send(403, {"ok": False})
            if self.headers.get("Transfer-Encoding") or self.headers.get("Content-Length", "0") != "0":
                return self.send(400, {"ok": False})
            # No request-derived values enter storage; SQLite computes the UTC day.
            try:
                with closing(sqlite3.connect(VIEW_DB, timeout=3)) as db, db:
                    db.execute("CREATE TABLE IF NOT EXISTS daily_views(day TEXT PRIMARY KEY, views INTEGER NOT NULL) WITHOUT ROWID")
                    db.execute("INSERT INTO daily_views VALUES(date('now'),1) ON CONFLICT(day) DO UPDATE SET views=views+1")
            except sqlite3.Error:
                return self.send(503, {"ok": False})
            self.send_response(204)
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return
        business = self.path == "/api/business-inquiry"
        if business and (self.headers.get("Origin") != "https://filashift.com" or
                         self.headers.get_content_type() != "application/json"):
            return self.send(403, {"ok": False})
        if not business and self.path.split("?")[0] != "/api/report":
            return self.send(404, {"ok": False})
        if "application/json" not in (self.headers.get("Content-Type") or ""):
            return self.send(415, {"ok": False, "error": "JSON only"})
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = 0
        if n <= 0 or n > MAX_BODY:
            return self.send(413, {"ok": False, "error": "Report too large"})
        try:
            data = json.loads(self.rfile.read(n))
            assert isinstance(data, dict)
        except Exception:
            return self.send(400, {"ok": False, "error": "Bad request"})
        if business:
            try:
                status, response = save_inquiry(data, self.headers.get("X-Forwarded-For") or self.client_address[0])
            except (OSError, ValueError, KeyError, TypeError):
                return self.send(503, {"ok": False})
            return self.send(status, response)
        if data.get("website"):  # honeypot field, hidden from people
            return self.send(200, {"ok": True, "id": "x"})
        kind = data.get("kind", "problem")
        if kind not in ("problem", "printer-request"):
            return self.send(400, {"ok": False, "error": "Bad request"})
        rec = {}
        for k, lim in (REQUEST_LIMITS if kind == "printer-request" else LIMITS).items():
            v = data.get(k)
            if isinstance(v, str) and v.strip():
                rec[k] = v.strip()[:lim]
        if kind == "printer-request":
            if len(rec.get("brand", "")) < 2 or len(rec.get("model", "")) < 1:
                return self.send(400, {"ok": False, "error": "Please enter the printer brand and model"})
            rec = {"kind": kind, **rec}
        elif len(rec.get("message", "")) < 5:
            return self.send(400, {"ok": False, "error": "Please describe the problem"})
        if "email" in rec and not EMAIL_RE.match(rec["email"]):
            return self.send(400, {"ok": False, "error": "That email address does not look right"})
        ip = (self.headers.get("X-Forwarded-For") or self.client_address[0]).split(",")[0].strip()
        if not allowed(ip):
            return self.send(429, {"ok": False, "error": "Too many reports, please try again later"})
        rid = time.strftime("%Y%m%d-%H%M%S", time.gmtime()) + "-" + secrets.token_hex(3)
        rec.update(id=rid, received=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), status="new")
        os.makedirs(REPORT_DIR, exist_ok=True)
        tmp = os.path.join(REPORT_DIR, f".{rid}.tmp")
        with open(tmp, "w") as f:
            json.dump(rec, f, indent=1)
        os.replace(tmp, os.path.join(REPORT_DIR, f"{rid}.json"))
        self.send(200, {"ok": True, "id": rid})


if __name__ == "__main__":
    if sys.argv[1:] == ["--daily-views"]:
        print("date_utc,page_views")
        if os.path.isfile(VIEW_DB):
            with closing(sqlite3.connect(f"file:{VIEW_DB}?mode=ro", uri=True)) as db:
                for day, n in db.execute("SELECT day, views FROM daily_views ORDER BY day"):
                    print(f"{day},{n}")
        sys.exit(0)
    if len(sys.argv) > 1:
        REPORT_DIR = sys.argv[1]
    ThreadingHTTPServer((HOST, PORT), H).serve_forever()
