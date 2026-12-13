"""Render texture cards from full-detail Poly Haven scans (bake/) in headless Chrome.

tools/fetch-assets.py writes bake/models.json and bake/cards.json. This script serves the
repository, opens tools/bake.html, receives each rendered card as PNG at twice the final
size, downsamples it with premultiplied alpha, bleeds colour into transparent pixels so
mipmaps stay clean, and writes dist/art/NAME.webp."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Event, Thread
from subprocess import Popen
from tempfile import TemporaryDirectory
import base64, io, sys, urllib.parse
import numpy as np
from PIL import Image, ImageFilter

finished = Event()
verdict = ""

def bleed(rgba):
    a = rgba[..., 3:4] / 255.0
    col = rgba[..., :3].astype(np.float64)
    out = col.copy()
    known = a[..., 0] > .02
    acc = col * a; wgt = a.copy()
    for step in range(48):
        if known.all():
            break
        acc = sum(np.roll(np.roll(acc, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1))
        wgt = sum(np.roll(np.roll(wgt, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1))
        fill = (~known) & (wgt[..., 0] > 1e-6)
        out[fill] = acc[fill] / wgt[fill]
        known = known | fill
        acc = np.where(known[..., None], out * np.maximum(a, .02), 0)
        wgt = np.where(known[..., None], np.maximum(a, .02), 0)
    if not known.all():
        out[~known] = col[known].mean(0) if known.any() else 0
    return np.concatenate([np.clip(out, 0, 255), rgba[..., 3:4]], -1).astype(np.uint8)

def save(name, png, w, h):
    img = np.asarray(Image.open(io.BytesIO(png)).convert("RGBA")).astype(np.float64)
    a = img[..., 3:4] / 255
    pre = np.concatenate([img[..., :3] * a, a * 255], -1)
    H, W = pre.shape[:2]
    pre = pre.reshape(h, H // h, w, W // w, 4).mean((1, 3))
    a = pre[..., 3:4] / 255
    rgb = np.where(a > 1e-4, pre[..., :3] / np.maximum(a, 1e-4), 0)
    out = bleed(np.concatenate([rgb, pre[..., 3:4]], -1).astype(np.uint8))
    Image.fromarray(out).save("dist/art/%s.webp" % name, "WEBP", quality=88, method=6)
    Image.fromarray(out).save("bake/%s-card.png" % name)
    cover = (out[..., 3] > 127).mean()
    print("CARD %s %dx%d coverage %.2f mean %s" % (name, w, h, cover, out[out[..., 3] > 127][:, :3].mean(0).round(1)), flush=True)

class Fixture(SimpleHTTPRequestHandler):
    def do_POST(self):
        global verdict
        size = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(size).decode()
        path = urllib.parse.urlparse(self.path)
        q = dict(urllib.parse.parse_qsl(path.query))
        if path.path == "/card":
            try:
                save(q["name"], base64.b64decode(body.split(",", 1)[1]), int(q["w"]), int(q["h"]))
            except Exception as e:
                print("CARD-ERROR", q, e, flush=True)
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

with TemporaryDirectory() as profile, ThreadingHTTPServer(("127.0.0.1", 0), Fixture) as httpd:
    Thread(target=httpd.serve_forever, daemon=True).start()
    url = "http://127.0.0.1:%d/tools/bake.html" % httpd.server_port
    chrome = Popen(["google-chrome", "--headless", "--disable-dev-shm-usage",
                    "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                    "--js-flags=--max-old-space-size=6000",
                    "--user-data-dir=" + profile, "--window-size=800,600", url])
    try:
        if not finished.wait(2400):
            sys.exit("The bake page never finished")
        print(verdict)
        if not verdict.startswith("DONE"):
            sys.exit(1)
    finally:
        chrome.terminate()
        chrome.wait(timeout=15)
        httpd.shutdown()
