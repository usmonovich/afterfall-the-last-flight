"""Render preview frames in headless Chrome (SwiftShader) and print them to the job log."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Event, Thread
from subprocess import Popen
from tempfile import TemporaryDirectory
import sys, urllib.parse

finished = Event()
verdict = ""

class Fixture(SimpleHTTPRequestHandler):
    def do_POST(self):
        global verdict
        size = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(min(size, 4_000_000)).decode()
        path = urllib.parse.urlparse(self.path)
        if path.path == "/shot":
            print("SHOT-BEGIN " + path.query)
            data = body.split(",", 1)[1]
            for i in range(0, len(data), 4000):
                print("SHOT-DATA " + data[i:i+4000])
            print("SHOT-END " + path.query, flush=True)
        elif path.path == "/log":
            print("PAGE-LOG " + body, flush=True)
        elif path.path == "/report":
            verdict = body
            finished.set()
        self.send_response(204)
        self.end_headers()

    def log_message(self, fmt, *args):
        if "404" in str(args):
            print(fmt % args)

views = sys.argv[1] if len(sys.argv) > 1 else ""
with TemporaryDirectory() as profile, ThreadingHTTPServer(("127.0.0.1", 0), Fixture) as httpd:
    Thread(target=httpd.serve_forever, daemon=True).start()
    url = "http://127.0.0.1:%d/tests/shots.html" % httpd.server_port
    if views:
        url += "?views=" + urllib.parse.quote(views)
    chrome = Popen(["google-chrome", "--headless", "--disable-dev-shm-usage",
                    "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                    "--user-data-dir=" + profile, "--window-size=1280,720", url])
    try:
        if not finished.wait(540):
            sys.exit("The preview page never finished")
        print(verdict)
        if verdict != "DONE":
            sys.exit(1)
    finally:
        chrome.terminate()
        chrome.wait(timeout=15)
        httpd.shutdown()
