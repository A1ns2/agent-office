"""Tailors clothes. A piece of clothing starts as the skin below it, gets smooth, gets room and folds, and is cut to size."""

import numpy as np
from scipy.spatial import cKDTree

from body import INDEX, clouds, compact, cut, normals, refine, relax, rim_edges, step, triangles


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Tailor:
    def __init__(self, base, points, joints):
        self.base, self.points, self.joints = base, points, joints
        body = base.groups == "body"
        self.faces, self.face_uv = base.faces[body], base.face_uv[body]
        self.weights = base.weights
        self.sides = normals(points, self.faces)
        self.arm = self.weights[:, [i for b, i in INDEX.items() if b.split(".")[0] in ("upperarm", "forearm", "twist", "hand") or b.startswith("finger")]].sum(1)
        self.along = self._along()
        used = np.unique(self.faces)
        self.skin = cKDTree(points[used])
        self.used = used
        # Clothes hang over the body: they do not follow every small shape of it
        hold = np.clip(self.weights[:, [INDEX["head"], INDEX["neck"]]].sum(1) + self.weights[:, [i for b, i in INDEX.items() if b.startswith(("hand", "finger", "foot"))]].sum(1), 0, 1)
        place, way = self.neck()
        hold = np.maximum(hold, step(-0.06, -0.015, (points - place) @ way))
        small, faces = compact(self.faces)
        self.form = points.copy()
        self.form[small] = relax(points[small], faces, 44, 0.5, hold[small])
        # The chest gets extra smooth, like under real cloth
        flat = np.full(len(points), 1.0)
        for u in (0.325, 0.436):
            corner = np.hypot(base.uv[self.face_uv][:, :, 0] - u, base.uv[self.face_uv][:, :, 1] - 0.698)
            np.minimum.at(flat, self.faces.ravel(), 1 - step(0.055, 0.03, corner).ravel())
        self.form[small] = relax(self.form[small], faces, 260, 0.5, flat[small])
        self.form_sides = normals(self.form, self.faces)
        self.hang = cKDTree(self.form[used])
        # How many metres one unit of the MakeHuman picture is
        a, b = points[self.faces[:, 0]] - points[self.faces[:, 1]], base.uv[self.face_uv[:, 0]] - base.uv[self.face_uv[:, 1]]
        self.metre = np.median(np.linalg.norm(a, axis=1) / np.maximum(np.linalg.norm(b, axis=1), 1e-6))

    def _along(self):
        """0 at the shoulder, 1 at the elbow, 2 at the wrist."""
        out = np.zeros(len(self.points))
        for s, sign in (("L", 1), ("R", -1)):
            a, b, c = (self.joints[f"{n}.{s}"] for n in ("upperarm", "forearm", "hand"))
            mine = self.points[:, 0] * sign > 0
            t0 = ((self.points - a) @ (b - a)) / ((b - a) @ (b - a))
            t1 = ((self.points - b) @ (c - b)) / ((c - b) @ (c - b))
            t = np.where(t1 > 0, 1 + t1, np.minimum(t0, 1))
            out[mine] = t[mine]
        return np.where(self.arm > 0.3, out, -0.2)

    def outside(self, p, room):
        """Pushes places out of the body, to at least room metres above the skin."""
        far, near = self.hang.query(p, k=5)
        w = 1 / (far + 1e-4) ** 2
        w /= w.sum(1, keepdims=True)
        near = self.used[near]
        q, n = (self.form[near] * w[..., None]).sum(1), unit((self.form_sides[near] * w[..., None]).sum(1))
        high = ((p - q) * n).sum(1)
        return p + n * np.maximum(0, room - high)[:, None], n

    def bind(self, p):
        far, near = self.skin.query(p, k=6)
        w = 1 / (far + 2e-3)
        return (self.weights[self.used[near]] * (w / w.sum(1, keepdims=True))[..., None]).sum(1)

    def piece(self, choose, room, fields, rounds=10, levels=1, folds=None, edge=0.004, uv_scale=1.0, inflate=0.0):
        """choose: which skin. room(p, along, arm): metres between skin and cloth. fields(p, along, arm): where the cloth is kept."""
        mine = choose[self.faces].all(1)
        used, faces = compact(self.faces[mine])
        uv_used, uv_faces = compact(self.face_uv[mine])
        p, arm, along = self.points[used], self.arm[used], self.along[used]
        calm = relax(self.form[used], faces, rounds)
        side = normals(calm, faces)
        out = calm + side * room(p, along, arm)[:, None]
        out, _ = self.outside(out, np.maximum(0.003, room(p, along, arm) * 0.6))
        out = relax(out, faces, 3)
        out, _ = self.outside(out, np.maximum(0.003, room(p, along, arm) * 0.55))
        data = np.concatenate([out, along[:, None], arm[:, None], self.weights[used], p], 1)
        uv = self.base.uv[uv_used] * self.metre * uv_scale
        for _ in range(levels):
            matrix, new = refine(faces, len(data))
            data = matrix @ data
            matrix, uv_new = refine(uv_faces, len(uv), soft=False)
            uv, faces, uv_faces = matrix @ uv, new, uv_new
        side = normals(data[:, :3], faces)
        if folds:
            data[:, :3] += side * folds(data[:, :3], data[:, 3], data[:, 4])[:, None]
            side = normals(data[:, :3], faces)
        # From here on every point has one place in the picture
        keys = faces.astype(np.int64) * (len(uv) + 1) + uv_faces
        unique, back = np.unique(keys, return_inverse=True)
        at, pick = unique // (len(uv) + 1), unique % (len(uv) + 1)
        data = np.concatenate([data[at], side[at], uv[pick]], 1)
        tri = triangles(back.reshape(faces.shape))
        n = len(INDEX)
        for field in fields:
            tri, data = cut(tri, field(data[:, :3], data[:, 3], data[:, 4]), data)
        mesh = {"p": data[:, :3], "w": data[:, 5 : 5 + n], "n": unit(data[:, 8 + n : 11 + n]), "uv": data[:, 11 + n : 13 + n], "f": tri, "along": data[:, 3], "arm": data[:, 4]}
        return hem(mesh, edge) if edge else mesh

    def strip(self, grid, room=0.0, uv=1.0, turn=False):
        """A sheet from a grid of places (rows, columns, 3)."""
        rows, columns = grid.shape[:2]
        p = grid.reshape(-1, 3)
        if room:
            p, _ = self.outside(p, room)
        i = np.arange((rows - 1) * columns).reshape(rows - 1, columns)[:, :-1].ravel()
        faces = np.stack([i, i + 1, i + columns + 1, i + columns], 1)
        if turn:
            faces = faces[:, ::-1]
        g = p.reshape(grid.shape)
        down = np.concatenate([np.zeros((1, columns)), np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=2), 0)])
        across = np.concatenate([np.zeros((rows, 1)), np.cumsum(np.linalg.norm(np.diff(g, axis=1), axis=2), 1)], 1).mean(0, keepdims=True).repeat(rows, 0)
        across = across - across[:, columns // 2 : columns // 2 + 1]
        return {"p": p, "n": normals(p, faces), "uv": np.stack([across, down], -1).reshape(-1, 2) * uv, "f": triangles(faces), "w": self.bind(p)}

    def neck(self, tilt=0.5, low=0.0):
        """The plane where a collar starts: a place and a direction."""
        n = unit(np.array([0, 1, tilt]))
        return self.joints["neck"] + np.array([0, 0.004 - low, 0.0]), n

    def around(self, place, n, high):
        """How far the neck is from its middle, for every angle, at a height above the plane."""
        c = place + n * high
        near = self.points[self.used]
        d = (near - c) @ n
        ring = near[(np.abs(d) < 0.009) & (np.linalg.norm(near - c, axis=1) < 0.092)]
        right, front = np.array([1, 0, 0]), unit(np.cross(np.array([1, 0, 0]), n))
        front = front if front[2] > 0 else -front
        q = ring - c
        a, r = np.arctan2(q @ right, q @ front), np.hypot(q @ right, q @ front)
        order = np.argsort(a)
        a, r = a[order], r[order]
        a, r = np.concatenate([a - 2 * np.pi, a, a + 2 * np.pi]), np.concatenate([r, r, r])
        bins = np.linspace(-np.pi, np.pi, 73)
        value = np.array([np.exp(-(((a - b) / 0.13) ** 2)) @ r / np.exp(-(((a - b) / 0.13) ** 2)).sum() for b in bins])
        return lambda x: np.interp(x, bins, value), lambda x, radius: c + np.sin(x)[..., None] * radius[..., None] * right + np.cos(x)[..., None] * radius[..., None] * front


def hem(mesh, thick):
    """Gives cloth a thickness at its borders."""
    pairs = rim_edges(mesh["f"])
    if not len(pairs):
        return mesh
    ids = np.unique(pairs)
    count, place = len(mesh["p"]), {v: k for k, v in enumerate(ids)}
    k = len(ids)
    out = {}
    for name in ("p", "w", "uv", "n", "along", "arm"):
        if name in mesh:
            out[name] = np.concatenate([mesh[name], mesh[name][ids], mesh[name][ids], mesh[name][ids]])
    out["p"][count + k : count + 2 * k] -= mesh["n"][ids] * thick
    out["p"][count + 2 * k :] -= mesh["n"][ids] * thick
    a, b = np.array([place[x] for x in pairs[:, 0]]), np.array([place[x] for x in pairs[:, 1]])
    faces = np.concatenate([np.stack([b, a, a + k], 1), np.stack([b, a + k, b + k], 1)]) + count
    turned = np.cross(out["p"][faces[:, 1]] - out["p"][faces[:, 0]], out["p"][faces[:, 2]] - out["p"][faces[:, 0]])
    side = np.zeros_like(out["p"])
    for c in range(3):
        np.add.at(side, faces[:, c], turned)
    fresh = unit(side)
    out["n"][count:] = np.where(np.linalg.norm(side[count:], axis=1, keepdims=True) > 0, fresh[count:], out["n"][count:])
    out["f"] = np.concatenate([mesh["f"], faces])
    return out


def creases(p, along, arm, much=1.0):
    """Folds: around the elbow, at the waist and under the arm."""
    on = step(0.4, 0.8, arm)
    bend = np.exp(-(((along - 1.02) / 0.3) ** 2)) + 0.45 * np.exp(-(((along - 0.2) / 0.22) ** 2)) + 0.4 * np.exp(-(((along - 1.75) / 0.25) ** 2))
    side = np.sign(p[:, 0])
    ring = np.sin(along * 34 + clouds(p * 13, 2, 7) * 3.2 + side)
    sleeve = on * bend * (np.abs(ring) ** 0.7 * np.sign(ring)) * 0.0042
    wide = clouds(np.stack([p[:, 0] * 5 + p[:, 1] * 3 * side, p[:, 1] * 15 - np.abs(p[:, 0]) * 14, p[:, 2] * 5], 1), 3, 12)
    trunk = (1 - on) * wide * 0.0055
    return (sleeve + trunk) * much


def rod(points, radius, sides=8, closed=False):
    """A round bar along a line. radius: a number, or one per point (or two: wide and high)."""
    points = np.asarray(points, float)
    n = len(points)
    along = unit(np.gradient(points, axis=0) if not closed else np.roll(points, -1, 0) - np.roll(points, 1, 0))
    up = np.array([0.0, 0.0, 1.0]) if abs(along[:, 2]).mean() < 0.8 else np.array([0.0, 1.0, 0.0])
    e1 = unit(np.cross(along, up))
    e2 = np.cross(along, e1)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    r = np.broadcast_to(np.asarray(radius, float).reshape(-1, 1) if np.ndim(radius) else radius, (n, 1))
    p = points[:, None] + (e1[:, None] * np.cos(a)[None, :, None] + e2[:, None] * np.sin(a)[None, :, None]) * r[..., None]
    i, j = np.meshgrid(np.arange(n if closed else n - 1), np.arange(sides), indexing="ij")
    i, j, i2, j2 = i.ravel(), j.ravel(), (i.ravel() + 1) % n, (j.ravel() + 1) % sides
    faces = np.stack([i * sides + j, i * sides + j2, i2 * sides + j2, i2 * sides + j], 1)
    p = p.reshape(-1, 3)
    side = unit((p.reshape(n, sides, 3) - points[:, None]).reshape(-1, 3))
    tri = triangles(faces)
    if (np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]]) * side[tri[:, 0]]).sum() < 0:
        tri = tri[:, ::-1]
    return {"p": p, "n": side, "uv": np.zeros((len(p), 2)), "f": tri}


def ball(place, size, detail=10):
    u, v = np.meshgrid(np.linspace(0, 2 * np.pi, detail * 2 + 1), np.linspace(0, np.pi, detail + 1))
    n = np.stack([np.sin(v) * np.sin(u), np.cos(v), np.sin(v) * np.cos(u)], -1).reshape(-1, 3)
    size = np.broadcast_to(np.asarray(size, float), 3)
    w = detail * 2 + 1
    i = np.arange(detail * w).reshape(detail, w)[:, :-1].ravel()
    return {"p": n * size + place, "n": unit(n / size), "uv": np.zeros((len(n), 2)), "f": triangles(np.stack([i, i + w, i + w + 1, i + 1], 1))}


def disc(place, n, radius, thick, detail=18):
    """A button."""
    n = unit(np.asarray(n, float))
    e1 = unit(np.cross(n, [0.1, 1, 0.2]))
    e2 = np.cross(n, e1)
    a = np.linspace(0, 2 * np.pi, detail, endpoint=False)
    ring = np.cos(a)[:, None] * e1 + np.sin(a)[:, None] * e2
    rows = [(0, 0.55, n), (0.7, 0.6, n), (0.82, 1.0, n), (1.0, 0.8, None), (1.0, 0, None)]
    p, side = [], []
    for r, high, way in rows:
        p.append(place + ring * r * radius + n * high * thick)
        side.append(np.broadcast_to(n, ring.shape) if way is not None else unit(ring + n * 0.4))
    p, side = np.concatenate(p), np.concatenate(side)
    i, j = np.meshgrid(np.arange(len(rows) - 1), np.arange(detail), indexing="ij")
    i, j, j2 = i.ravel(), j.ravel(), (j.ravel() + 1) % detail
    tri = triangles(np.stack([i * detail + j, (i + 1) * detail + j, (i + 1) * detail + j2, i * detail + j2], 1))
    if (np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]]) @ n).sum() < 0:
        tri = tri[:, ::-1]
    return {"p": p, "n": side, "uv": np.zeros((len(p), 2)), "f": tri}


def join(meshes):
    out, count = {}, 0
    names = set.intersection(*(set(m) for m in meshes)) - {"f"}
    for name in names:
        out[name] = np.concatenate([m[name] for m in meshes])
    faces = []
    for m in meshes:
        faces.append(m["f"] + count)
        count += len(m["p"])
    out["f"] = np.concatenate(faces)
    return out
