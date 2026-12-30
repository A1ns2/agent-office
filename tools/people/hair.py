"""Grows hair. Every hair starts at a real place on the skin and is combed step by step, without going through the head."""

import numpy as np
from scipy.spatial import cKDTree

from body import noise, step
from skin import MIDDLE, beard_zone, brow, head_zones


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Barber:
    """points, faces: the skin of the head and the neck, and the clothes around it, as triangles."""

    def __init__(self, points, sides, seed):
        self.points, self.sides, self.tree = points, sides, cKDTree(points)
        self.random = np.random.default_rng(seed)

    def height(self, p):
        far, near = self.tree.query(p, k=4)
        w = 1 / (far + 1e-4) ** 2
        w /= w.sum(1, keepdims=True)
        q, n = (self.points[near] * w[..., None]).sum(1), unit((self.sides[near] * w[..., None]).sum(1))
        return ((p - q) * n).sum(1), n

    def roots(self, points, faces, chance, count):
        """Random places on triangles. chance: one number per point."""
        a, b, c = points[faces[:, 0]], points[faces[:, 1]], points[faces[:, 2]]
        area = np.linalg.norm(np.cross(b - a, c - a), axis=1) * chance[faces].mean(1)
        pick = self.random.choice(len(faces), count, p=area / area.sum())
        u, v = self.random.random((2, count))
        over = u + v > 1
        u[over], v[over] = 1 - u[over], 1 - v[over]
        f = faces[pick]
        share = np.stack([1 - u - v, u, v], 1)
        return f, share, (points[f] * share[..., None]).sum(1)

    def grow(self, start, length, way, lift, steps=8, stiff=0.55, clumps=0, tight=0.0, outward=0.6, first=None, stick=None):
        """way(p, n, t, start): where a hair wants to go. lift(t, start): how far it stays from the skin."""
        n = len(start)
        height, side = self.height(start)
        p, line = start.copy(), [start.copy()]
        go = unit(way(p, side, 0.0, start) + side * outward) if first is None else first
        for k in range(1, steps):
            t = k / (steps - 1)
            want = way(p, side, t, start)
            flat = want - side * (want * side).sum(1, keepdims=True) * np.clip(1 - height / 0.03, 0, 1)[:, None]
            go = unit(go * stiff + unit(flat) * (1 - stiff))
            p = p + go * (length / (steps - 1))[:, None]
            height, side = self.height(p)
            low = lift(t, start)
            p = p + side * np.maximum(0, low - height)[:, None]
            if stick is not None:  # and it does not fly away either
                p = p - side * (np.clip(height - low * 1.35 - 0.0015, 0, 0.02) * stick(t, p, height))[:, None]
            height, side = self.height(p)
            line.append(p.copy())
        line = np.stack(line, 1)
        if clumps:
            # Hairs that start close together end close together
            heads = self.random.choice(n, clumps, replace=False)
            _, mine = cKDTree(start[heads]).query(start)
            mine = heads[mine]
            t = np.linspace(0, 1, steps)[None, :, None]
            offset = (start - start[mine])[:, None]
            line = line + ((line[mine] + offset * (1 - t * 0.75)) - line) * (tight * t**1.2)
        return line


def curl(line, radius, turns, random, clumps_of=None):
    """Winds hairs around their own line."""
    n, steps = line.shape[:2]
    t = np.linspace(0, 1, steps)[None]
    along = unit(np.gradient(line, axis=1))
    e1 = unit(np.cross(along, np.array([0.13, 1, 0.21])))
    e2 = np.cross(along, e1)
    phase = random if clumps_of is None else clumps_of
    a = phase[:, None] * 6.283 + t * turns[:, None] * 6.283
    r = radius[:, None] * np.minimum(1, t * 2.5)
    return line + (e1 * np.cos(a)[..., None] + e2 * np.sin(a)[..., None]) * r[..., None]
