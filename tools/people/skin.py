"""Paints skin: color, pores, wrinkles, lips, stubble. Every dot of the picture knows its place on the head."""

import numpy as np
from scipy import ndimage

from body import clouds, noise, step

HEAD = (0.638, 0.146, 0.998, 0.826)  # the part of the MakeHuman picture that holds the head: left, bottom, right, top
HANDS = (0.355, 0.0, 0.775, 0.21)
MIDDLE = 0.4838  # the line through the nose


def linear(color):
    c = np.array([int(color[i : i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def screen(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def spread(corners_uv, corners, size):
    """Fills a picture with the values at the corners of triangles. corners_uv: t, 3, 2 from 0 to 1. corners: t, 3, k."""
    w, h = size
    out, known = np.zeros((h, w, corners.shape[2]), np.float32), np.zeros((h, w), bool)
    q = corners_uv * [w, -h] + [0, h] - 0.5
    for (a, b, c), values in zip(q, corners):
        x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0)
        x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1, [w, h])
        if x0 >= x1 or y0 >= y1:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9:
            continue
        v = ((gx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (gy - a[1])) / d
        t = ((b[0] - a[0]) * (gy - a[1]) - (gx - a[0]) * (b[1] - a[1])) / d
        ok = (v >= -0.02) & (t >= -0.02) & (v + t <= 1.02)
        out[gy[ok], gx[ok]] = (values[0] + v[ok][:, None] * (values[1] - values[0]) + t[ok][:, None] * (values[2] - values[0]))
        known[gy[ok], gx[ok]] = True
    near = ndimage.distance_transform_edt(~known, return_distances=False, return_indices=True)
    return out[near[0], near[1]], known


def lips(u, v):
    t = np.abs(v - MIDDLE) / 0.0196
    bow = 0.0016 * np.exp(-((v - MIDDLE) / 0.0022) ** 2)
    upper = 0.9082 - 0.0117 * np.clip(1 - t**1.9, 0, 1) + bow
    lower = 0.9088 + 0.0118 * np.clip(1 - t**2.1, 0, 1)
    return step(-0.0008, 0.0009, u - upper) * step(-0.0010, 0.0011, lower - u) * step(1.04, 0.96, t)


def brow(u, v, high=0.0):
    """How much of an eyebrow grows here."""
    s = np.abs(v - MIDDLE)
    t = np.clip((s - 0.0135) / 0.041, 0, 1)
    line = 0.8243 - 0.0042 * np.sin(np.minimum(t * 1.35, 1.35) * np.pi / 1.55) + 0.0035 * np.maximum(0, t - 0.65) - high
    wide = 0.0022 * (1 - t) ** 0.5 + 0.00055
    return step(0, 0.004, s - 0.0125) * step(0.0565, 0.052, s) * np.exp(-((np.abs(u - line) / wide) ** 3)), t


def head_zones(p, eye):
    """turn: 0 is the front, 180 degrees the back. up: metres above the eyes."""
    turn = np.degrees(np.abs(np.arctan2(p[..., 0], p[..., 2] - eye["middle"][2])))
    return turn, p[..., 1] - eye["level"]


def hairline(turn, front=0.066, temple=0.05, side=None):
    return np.interp(turn, [0, 25, 42, 55, 72, 84, 96, 112, 135, 180], [front, front + 0.002, front - 0.003, temple, 0.022, -0.006, -0.004, -0.03, -0.064, -0.076])


def beard_zone(p, u, v, eye, mouth):
    """Along the jaw, the chin and above the lip."""
    turn, up = head_zones(p, eye)
    top = np.interp(turn, [0, 14, 24, 38, 55, 75, 90], [-0.049, -0.05, -0.062, -0.066, -0.052, -0.026, -0.012])
    low = np.interp(turn, [0, 30, 60, 90], [-0.138, -0.134, -0.122, -0.1])
    much = step(-0.004, 0.005, top - up) * step(-0.006, 0.006, up - low) * step(96, 88, turn)
    s = np.abs(v - MIDDLE)
    clean = step(1.28, 1.1, np.hypot((u - 0.9085) / 0.0135, s / 0.0205))
    soul = np.exp(-(((s) / 0.006) ** 2)) * (u > 0.918)
    return much * (1 - clean * (1 - soul * 0.6)) * (1 - 0.65 * step(0.0045, 0.0, s) * (u < 0.899))


def paint(kind, look, uv, p, n, eye, mouth, scalp):
    """Returns color (linear) and height (metres). uv in the big MakeHuman picture."""
    u, v = uv[..., 0], uv[..., 1]
    base = linear(look["skin"])
    dark = 1 - base.mean()
    rose, brown = np.array([0.95, 0.5, 0.46]), np.array([0.82, 0.68, 0.55])
    cloud = clouds(p * 42, 4, 3)
    color = base * (1 + cloud[..., None] * 0.055)
    blotch = clouds(p * 110, 3, 9)
    color = color * (1 + np.clip(blotch, -1, 1)[..., None] * np.array([0.018, 0.045, 0.045]))
    fine = noise(p * 900, 5) * 0.6 + noise(p * 1700, 6) * 0.4
    color = color * (1 + fine[..., None] * 0.035)
    height = clouds(p * 520, 2, 21) * 0.000045 + np.abs(noise(p * 780, 22)) * 0.00007
    # Tiny lines that cross each other
    height -= (np.abs(np.sin((p[..., 0] + p[..., 1] * 0.7) * 2600 + clouds(p * 200, 2, 4) * 4)) ** 12 + np.abs(np.sin((p[..., 0] * 0.7 - p[..., 1]) * 2500 + clouds(p * 210, 2, 5) * 4)) ** 12) * 0.00002
    if kind == "hands":
        flush = np.clip(clouds(p * 60, 3, 13), 0, 1)
        color = color * (1 - flush[..., None] * 0.35 * (1 - np.array([0.98, 0.72, 0.7])))
        height += -np.clip(clouds(p * np.array([160, 160, 160]), 3, 31), 0, 1) * 0.00012
        return color, height
    turn, up = head_zones(p, eye)
    s = np.abs(v - MIDDLE)
    def spot(place, size):
        d = np.stack([np.abs(p[..., 0]) - abs(place[0]), p[..., 1] - place[1], p[..., 2] - place[2]], -1)
        return np.exp(-(d**2).sum(-1) / size**2)
    warm = look.get("warm", 1.0)
    red = 0.62 * spot(eye["cheek"], 0.024) + 0.75 * spot(eye["nose"], 0.013) + 0.35 * spot(eye["chin"], 0.017) + 0.5 * eye["ear_mask"](u, v)
    red = np.clip(red * warm * (0.8 + 0.5 * blotch), 0, 1)[..., None]
    color = color * (1 - red * 0.62 * (1 - rose) * (1.15 - dark * 0.5))
    # Around the eyes the skin is thin
    ring = np.exp(-(((u - 0.8385) / 0.0125) ** 2 + ((s - 0.0355) / 0.019) ** 2))
    under = np.exp(-(((u - 0.8515) / 0.0055) ** 2 + ((s - 0.032) / 0.013) ** 2))
    color = color * (1 - (0.3 * ring + 0.3 * under)[..., None] * (1 - np.array([0.78, 0.6, 0.62])))
    lid = np.exp(-(((u - 0.8325) / 0.0045) ** 2 + ((s - 0.0355) / 0.013) ** 2))
    if look.get("shadow"):
        color = color * (1 - lid[..., None] * 0.55) + linear(look["shadow"]) * lid[..., None] * 0.55
    line = np.exp(-(((np.hypot((u - 0.8385) / 0.0052, (s - 0.0352) / 0.0112) - 1) / 0.14) ** 2))
    color = color * (1 - line[..., None] * (0.55 if look.get("lashes") else 0.2))
    # Wrinkles: more with the years
    years = look["age"]
    brow_lines = np.exp(-(((up - 0.043) / 0.013) ** 2)) * step(38, 22, turn)
    wave = np.sin(up * 760 + clouds(p * 34, 2, 41) * 3.4 + turn * 0.02)
    height -= brow_lines * np.clip(wave - 0.45, 0, 1) * 0.0011 * years
    feet = np.exp(-(((u - 0.8385) / 0.012) ** 2)) * step(0.05, 0.056, s) * step(0.08, 0.064, s)
    height -= feet * np.clip(np.sin((u - 0.8385) * 2600 / (1 + (s - 0.05) * 30) + clouds(p * 90, 2, 43)) - 0.5, 0, 1) * 0.0012 * years
    height -= under * np.clip(np.sin((u * 1500 + s * 500) + clouds(p * 60, 2, 44) * 2) - 0.4, 0, 1) * 0.0006 * years
    # Pores on the nose and the cheeks
    pores = np.clip(1 - np.abs(noise(p * 1150, 51)) * 3.4, 0, 1) * np.clip(spot(eye["nose"], 0.03) + spot(eye["cheek"], 0.03), 0, 1)
    height -= pores * 0.00006
    if look.get("freckles"):
        dots = np.clip((noise(p * 260, 61) - 0.3) * 4, 0, 1) * np.clip(spot(eye["cheek"], 0.036) + spot(eye["nose"], 0.034), 0, 1) + np.clip((noise(p * 210, 62) - 0.52) * 4, 0, 1) * 0.35
        color = color * (1 - np.clip(dots, 0, 1)[..., None] * 0.5 * (1 - np.array([0.75, 0.52, 0.36])))
    # The beard, also when it was shaved this morning
    if look["sex"] > 0.5:
        zone = beard_zone(p, u, v, eye, mouth)
        hairs = np.clip((noise(p * 1300, 71) - 0.05) * 3, 0, 1)
        much = look.get("stubble", 0.3)
        color = color * (1 - zone[..., None] * much * (0.35 + 0.65 * hairs[..., None]) * (1 - linear(look["hair"]) * 0.6 - 0.16))
    lip = lips(u, v)
    tone = linear(look["lips"])
    grooves = np.clip(np.sin((v - MIDDLE) * 3600 + clouds(p * 120, 2, 81) * 2.5), 0, 1)
    shine = tone * (0.92 + 0.16 * clouds(p * 260, 2, 82)[..., None]) * (1 - grooves[..., None] * 0.14)
    gap = np.exp(-(((u - 0.9087) / 0.0011) ** 2)) * step(1.05, 0.95, s / 0.0196)
    color = color * (1 - lip[..., None]) + shine * lip[..., None]
    color = color * (1 - gap[..., None] * 0.55)
    height -= grooves * lip * 0.00016
    # Inside the nose
    hole = np.exp(-(((u - 0.8775) / 0.0026) ** 2 + ((s - 0.0075) / 0.0036) ** 2))
    color = color * (1 - 0.75 * hole[..., None])
    # Brows and the skin under the hair
    hair = linear(look["hair"])
    much, _ = brow(u, v, look.get("brow_high", 0))
    color = color * (1 - much[..., None] * 0.45) + hair * 0.5 * much[..., None] * 0.45
    roots = scalp(p, u, v)[..., None] * look.get("cover", 0.85)
    color = color * (1 - roots) + (hair * 0.45 + base * 0.06) * roots
    return color, height


def relief(height, p):
    """Turns heights into a normal picture. p: the place of every dot, to know how big a dot is."""
    dx, dy = np.gradient(p, axis=1), np.gradient(p, axis=0)
    wide, tall = np.maximum(np.linalg.norm(dx, axis=-1), 2e-5), np.maximum(np.linalg.norm(dy, axis=-1), 2e-5)
    gx, gy = np.gradient(height, axis=1) / wide, np.gradient(height, axis=0) / tall
    n = np.stack([-np.clip(gx, -0.8, 0.8), np.clip(gy, -0.8, 0.8), np.ones_like(gx)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5
