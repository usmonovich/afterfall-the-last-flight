"""Run the WebGL integration page until its async texture and pixel checks finish."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Event, Thread
from subprocess import Popen
from tempfile import TemporaryDirectory
import sys

finished = Event()
verdict = ""

class Fixture(SimpleHTTPRequestHandler):
    def do_POST(self):
        global verdict
        if self.path != "/report":
            self.send_error(404)
            return
        verdict = self.rfile.read(min(4000, int(self.headers.get("Content-Length", "0")))).decode()
        self.send_response(204)
        self.end_headers()
        finished.set()

    def log_message(self, fmt, *args):
        if "404" in str(args):
            print(fmt % args)

with TemporaryDirectory() as profile, ThreadingHTTPServer(("127.0.0.1", 0), Fixture) as httpd:
    Thread(target=httpd.serve_forever, daemon=True).start()
    chrome = Popen(["google-chrome", "--headless", "--disable-dev-shm-usage",
                    "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                    "--user-data-dir="+profile, "--window-size=800,600",
                    "http://127.0.0.1:%d/tests/webgl.html" % httpd.server_port])
    try:
        if not finished.wait(95):
            sys.exit("The rendering page never sent a result")
        print(verdict)
        if verdict != "WEBGL_PASS":
            sys.exit("WebGL verification failed")
    finally:
        chrome.terminate()
        chrome.wait(timeout=15)
        httpd.shutdown()
