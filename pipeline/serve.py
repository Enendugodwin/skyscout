#!/usr/bin/env python3
"""Serve the built SkyScout app against a locally built dataset (full corpus).

    python pipeline/serve.py --data ../derived/full-data.json --port 8765

Opens the built web app from web/dist and exposes the dataset at /data.json.
Nothing is uploaded anywhere; everything stays on localhost.
"""
from __future__ import annotations

import argparse
import http.server
import socketserver
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class Handler(http.server.SimpleHTTPRequestHandler):
    data_path: Path = ROOT.parent / "derived" / "full-data.json"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "web" / "dist"), **kwargs)

    def do_GET(self):  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/data.json":
            f = Path(self.data_path)
            if not f.exists():
                self.send_error(404, "Dataset not built. Run pipeline/build_data.py first.")
                return
            size = f.stat().st_size
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(size))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            with open(f, "rb") as fh:
                while True:
                    chunk = fh.read(1 << 20)
                    if not chunk:
                        break
                    try:
                        self.wfile.write(chunk)
                    except (BrokenPipeError, ConnectionResetError):
                        break
            return
        if parsed.path in ("/", "/index.html"):
            self.path = "/index.html"
        super().do_GET()

    def log_message(self, fmt, *args):  # quieter logs
        if "GET" in (args[0] if args else ""):
            return
        super().log_message(fmt, *args)


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=str(ROOT.parent / "derived" / "full-data.json"))
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--host", default="127.0.0.1")
    args = ap.parse_args()
    Handler.data_path = Path(args.data).resolve()
    if not Handler.data_path.exists():
        print(f"warning: dataset {Handler.data_path} does not exist yet")
    with Server((args.host, args.port), Handler) as httpd:
        print(f"SkyScout (local full data) -> http://{args.host}:{args.port}/?data=/data.json")
        print(f"dataset: {Handler.data_path}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
