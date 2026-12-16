"""Local-only functional checks. No real contact details or live service."""
import http.client
import importlib.util
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
from http.server import ThreadingHTTPServer
from concurrent.futures import ThreadPoolExecutor

entry = Path(__file__).resolve().parents[1] / "deploy/filashift-api.py"
spec = importlib.util.spec_from_file_location("inbox", entry)
api = importlib.util.module_from_spec(spec)
spec.loader.exec_module(api)
env = "FILASHIFT_BUSINESS_DIR"
origin = "https://filashift.com"
request = {"name": "Sample Team", "service": "migration", "language": "en",
           "email": "fiction@example.org", "message": "Move a classroom library.", "requestId": "a"*32}

with tempfile.TemporaryDirectory() as tmp, ThreadingHTTPServer(("127.0.0.1", 0), api.H) as server:
    api.REPORT_DIR = tmp + "/reports"
    folder = Path(tmp) / "business"
    folder.mkdir(mode=0o700)
    if "--browser" in sys.argv:
        os.environ[env] = str(folder)
        print(json.dumps({"port": server.server_port, "folder": str(folder)}), flush=True)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        sys.stdin.readline()
        server.shutdown()
        sys.exit()
    threading.Thread(target=server.serve_forever, daemon=True).start()

    def post(data, route="/api/business-inquiry", source=origin, mime="application/json"):
        conn = http.client.HTTPConnection(*server.server_address, timeout=5)
        conn.request("POST", route, json.dumps(data).encode(), {"Origin": source, "Content-Type": mime})
        res = conn.getresponse()
        body = json.loads(res.read())
        conn.close()
        return res.status, body

    os.environ.pop(env, None)
    assert post(request)[0] == 503
    os.environ[env] = api.REPORT_DIR
    Path(api.REPORT_DIR).mkdir()
    assert post(request)[0] == 503
    os.environ[env] = str(folder)
    assert post(request, source="https://example.org")[0] == 403
    assert post(request, mime="multipart/form-data")[0] == 403
    assert post(dict(request, message="a"*17000))[0] == 413
    for invalid in ({"email":"bad"}, {"name":" "}, {"message":""}, {"projects":"1.2"},
                    {"projects":"0"}, {"attachment":"sample.3mf"}, {"website":"bot"},
                    {"service":"other"}, {"language":"other"}, {"slicer":"x"*121}, {"requestId":""}):
        assert post({**request, **invalid})[0] == 400
    assert not list(folder.iterdir())
    with ThreadPoolExecutor(2) as pool:
        receipts = list(pool.map(post, [request, request]))
    assert receipts[0] == receipts[1] == (200, {"ok": True, "id":"BIZ-"+"A"*16})
    assert post(dict(request, message="different"))[0] == 409
    assert post(dict(request, requestId="b"*32, service="testing"))[0] == 200
    assert post(dict(request, requestId="c"*32))[0] == 200
    assert post(dict(request, requestId="d"*32))[0] == 429
    assert len(list(folder.iterdir())) == 3 and not list(Path(api.REPORT_DIR).iterdir())
    assert post({"message":"Support test"}, "/api/report")[0] == 200
    assert len(list(Path(api.REPORT_DIR).iterdir())) == 1
    for record in folder.glob("*.json"):
        item = json.loads(record.read_text())
        assert set(item) == {"id", "status", "received", "inquiry"}
        assert set(item["inquiry"]) == set(request)-{"requestId"}
        assert not record.stat().st_mode & 0o077
    server.shutdown()
print("PASS private business queue: availability, validation, concurrent retry, limits, report separation")
