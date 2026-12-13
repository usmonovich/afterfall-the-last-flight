"""Tiny numpy rasteriser for looking at generated models without a browser."""
import numpy as np
from PIL import Image

def look(eye, target):
    f = np.asarray(target, float) - eye; f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r)
    u = np.cross(r, f)
    return np.array([r, u, -f])

def render(meshes, eye, target, size=(600, 900), fov=30, light=(-.4, .8, -.5), bg=(.62, .66, .7)):
    """meshes: list of (positions Nx3, triangles Mx3, colors Nx3 or (uv Nx2, texture HxWx3)).
    Returns an RGB uint8 image."""
    W, H = size
    eye = np.asarray(eye, float)
    R = look(eye, target)
    f = 1 / np.tan(np.radians(fov) / 2) * H / 2
    img = np.ones((H, W, 3), np.float32) * bg
    zb = np.full((H, W), np.inf, np.float32)
    L = np.asarray(light, float); L /= np.linalg.norm(L)
    for P, T, shade in meshes:
        C = (P - eye) @ R.T
        z = -C[:, 2]
        sx = W / 2 + C[:, 0] / np.maximum(z, 1e-3) * f
        sy = H / 2 - C[:, 1] / np.maximum(z, 1e-3) * f
        tri = P[T]
        n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        view = eye - tri.mean(1)
        n *= np.sign((n * view).sum(1))[:, None]
        lit = .35 + .75 * np.clip(n @ L, 0, 1)
        for k in range(len(T)):
            i = T[k]
            if (z[i] <= .05).any():
                continue
            xs, ys = sx[i], sy[i]
            x0, x1 = int(max(np.floor(xs.min()), 0)), int(min(np.ceil(xs.max()), W - 1))
            y0, y1 = int(max(np.floor(ys.min()), 0)), int(min(np.ceil(ys.max()), H - 1))
            if x0 > x1 or y0 > y1:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
            den = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
            if abs(den) < 1e-9:
                continue
            a = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / den
            b = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / den
            c = 1 - a - b
            m = (a >= 0) & (b >= 0) & (c >= 0)
            if not m.any():
                continue
            iz = a / z[i[0]] + b / z[i[1]] + c / z[i[2]]
            depth = 1 / iz
            sub = zb[y0:y1 + 1, x0:x1 + 1]
            m &= depth < sub
            if not m.any():
                continue
            sub[m] = depth[m]
            if isinstance(shade, tuple):
                uv, tex = shade
                wa, wb, wc = a / z[i[0]] * depth, b / z[i[1]] * depth, c / z[i[2]] * depth
                u = wa * uv[i[0], 0] + wb * uv[i[1], 0] + wc * uv[i[2], 0]
                v = wa * uv[i[0], 1] + wb * uv[i[1], 1] + wc * uv[i[2], 1]
                th, tw = tex.shape[:2]
                col = tex[np.clip(((1 - v[m]) * th).astype(int), 0, th - 1), np.clip((u[m] * tw).astype(int), 0, tw - 1), :3]
            else:
                col = shade[i].mean(0)
            img[y0:y1 + 1, x0:x1 + 1][m] = col * lit[k]
    return Image.fromarray((np.clip(img, 0, 1) ** (1 / 1.6) * 255).astype(np.uint8))
