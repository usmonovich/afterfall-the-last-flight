"""Run the WebGL integration page, or with `cpu` the software renderer page with WebGL switched
off, until its checks finish."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Event, Thread
from subprocess import Popen
from tempfile import TemporaryDirectory
import sys

CPU = "cpu" in sys.argv[1:]
PAGE, PASS = ("cpu.html", "CPU_PASS") if CPU else ("webgl.html", "WEBGL_PASS")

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
    flags = ["--disable-3d-apis", "--disable-gpu"] if CPU else ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    chrome = Popen(["google-chrome", "--headless", "--disable-dev-shm-usage", *flags,
                    "--user-data-dir="+profile, "--window-size=800,600",
                    "http://127.0.0.1:%d/tests/%s" % (httpd.server_port, PAGE)])
    try:
        if not finished.wait(240 if CPU else 95):
            sys.exit("The rendering page never sent a result")
        print(verdict)
        if verdict != PASS:
            sys.exit("Renderer verification failed")
    finally:
        chrome.terminate()
        chrome.wait(timeout=15)
        httpd.shutdown()
