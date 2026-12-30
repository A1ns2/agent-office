"""Reads the MakeHuman body (CC0) and gives it an age, a build and a face.

Everything here works in metres: x to the left hand of the person, y up, z to the front.
"""

import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy import sparse

# The joints of the game, and the joints of MakeHuman that end up in them
KEEP = ["hips", "spine", "chest", "neck", "head"]
PARENTS = {"hips": None, "spine": "hips", "chest": "spine", "neck": "chest", "head": "neck"}
FROM = {"hips": "root", "spine": "spine04", "chest": "spine02", "neck": "neck01", "head": "head"}
for s in "LR":
    for name, parent, source in [("clavicle", "chest", "clavicle"), ("upperarm", "clavicle", "upperarm01"), ("forearm", "upperarm", "lowerarm01"), ("twist", "forearm", "lowerarm02"), ("hand", "twist", "wrist"),
                                 ("thigh", "hips", "upperleg01"), ("shin", "thigh", "lowerleg01"), ("foot", "shin", "foot")]:
        KEEP.append(f"{name}.{s}")
        PARENTS[f"{name}.{s}"] = parent if parent in ("chest", "hips") else f"{parent}.{s}"
        FROM[f"{name}.{s}"] = f"{source}.{s}"
    for f in range(1, 6):
        for k in range(1, 4):
            KEEP.append(f"finger{f}-{k}.{s}")
            PARENTS[f"finger{f}-{k}.{s}"] = f"hand.{s}" if k == 1 else f"finger{f}-{k - 1}.{s}"
            FROM[f"finger{f}-{k}.{s}"] = f"finger{f}-{k}.{s}"
INDEX = {b: i for i, b in enumerate(KEEP)}


class Base:
    def __init__(self, folder):
        self.data = Path(folder)
        points, uv, faces, face_uv, groups, group = [], [], [], [], [], ""
        for line in (self.data / "3dobjs/base.obj").read_text().splitlines():
            part = line.split()
            if not part:
                continue
            if part[0] == "v":
                points.append([float(v) for v in part[1:4]])
            elif part[0] == "vt":
                uv.append([float(v) for v in part[1:3]])
            elif part[0] == "g":
                group = part[1]
            elif part[0] == "f":
                corners = [c.split("/") for c in part[1:]]
                if len(corners) == 3:
                    corners.append(corners[2])
                faces.append([int(c[0]) - 1 for c in corners])
                face_uv.append([int(c[1]) - 1 for c in corners])
                groups.append(group)
        self.points, self.uv = np.array(points), np.array(uv)
        self.faces, self.face_uv, self.groups = np.array(faces), np.array(face_uv), np.array(groups)
        self.rig = json.loads((self.data / "rigs/default.mhskel").read_text())
        self.weights = self._weights()

    def _weights(self):
        bones, source = self.rig["bones"], {v: k for k, v in FROM.items()}
        def home(bone):
            while bone not in source:
                parent = bones[bone]["parent"]
                if parent is None:
                    return "hips"
                bone = parent
            return source[bone]
        table = np.zeros((len(self.points), len(KEEP)))
        for bone, pairs in json.loads((self.data / "rigs/default_weights.mhw").read_text())["weights"].items():
            for vertex, weight in pairs:
                table[int(vertex), INDEX[home(bone)]] += weight
        total = table.sum(1, keepdims=True)
        table[total[:, 0] == 0, INDEX["head"]] = 1  # eyes, teeth and other helpers
        return table / np.maximum(table.sum(1, keepdims=True), 1e-9)

    @lru_cache(maxsize=None)
    def target(self, name):
        moves = np.zeros_like(self.points)
        for line in (self.data / f"targets/{name}.target").read_text().splitlines():
            if line and line[0] != "#":
                i, x, y, z = line.split()
                moves[int(i)] = float(x), float(y), float(z)
        return moves

    def build(self, sex, age, muscle, weight, tall, people, features):
        """sex: 0 woman, 1 man. age: 0 is 25 and 1 is 90 years. muscle, weight, tall: -1 to 1. people: shares per part of the world."""
        points = self.points.copy()
        ages = {"young": 1 - age, "old": age}
        sexes = {"female": 1 - sex, "male": sex}
        def scale(v, name):
            return {f"min{name}": max(0, -v), f"average{name}": 1 - abs(v), f"max{name}": max(0, v)}
        for a, wa in ages.items():
            for s, ws in sexes.items():
                if wa * ws == 0:
                    continue
                for region, share in people.items():
                    points += self.target(f"macrodetails/{region}-{s}-{a}") * wa * ws * share
                for m, wm in scale(muscle, "muscle").items():
                    for w, ww in scale(weight, "weight").items():
                        k = wa * ws * wm * ww
                        if k == 0:
                            continue
                        points += self.target(f"macrodetails/universal-{s}-{a}-{m}-{w}") * k
                        if tall:
                            points += self.target(f"macrodetails/height/{s}-{a}-{m}-{w}-{'max' if tall > 0 else 'min'}height") * k * abs(tall)
                        points += self.target(f"macrodetails/proportions/{s}-{a}-{m}-{w}-idealproportions") * k * 0.6
        for name, much in features.items():
            points += self.target(name) * much
        body = points[np.unique(self.faces[self.groups == "body"])]
        low = body[:, 1].min()
        points[:, 1] -= low
        return points * 0.1

    def joints(self, points):
        return {bone: points[self.rig["joints"][f"{source}____head"]].mean(0) for bone, source in FROM.items()}

    def tail(self, points, bone):
        return points[self.rig["joints"][f"{bone}____tail"]].mean(0)


# --- Meshes ------------------------------------------------------------------------------------------


def normals(points, faces):
    """Smooth directions. faces can have three or four corners."""
    a, b, c = points[faces[:, 0]], points[faces[:, 1]], points[faces[:, 2]]
    out = np.cross(b - a, c - a)
    if faces.shape[1] == 4:
        d = points[faces[:, 3]]
        out = np.cross(c - a, d - b)
    result = np.zeros_like(points)
    for k in range(faces.shape[1]):
        np.add.at(result, faces[:, k], out)
    return result / np.maximum(np.linalg.norm(result, axis=1, keepdims=True), 1e-12)


def compact(faces):
    """Only the points that are used. Returns the old numbers and the new faces."""
    used, back = np.unique(faces, return_inverse=True)
    return used, back.reshape(faces.shape)


def edges_of(faces):
    n = faces.shape[1]
    pairs = np.concatenate([np.stack([faces[:, k], faces[:, (k + 1) % n]], 1) for k in range(n)])
    pairs = pairs[pairs[:, 0] != pairs[:, 1]]
    return np.unique(np.sort(pairs, 1), axis=0, return_counts=True)


def refine(faces, count, soft=True):
    """One round of Catmull-Clark. Returns a matrix (new points from old ones) and the new faces."""
    f = len(faces)
    corner_a = np.concatenate([faces[:, k] for k in range(4)])
    corner_b = np.concatenate([faces[:, (k + 1) % 4] for k in range(4)])
    keys = np.minimum(corner_a, corner_b) * (count + 1) + np.maximum(corner_a, corner_b)
    unique, which, uses = np.unique(keys, return_inverse=True, return_counts=True)
    ea, eb, e = unique // (count + 1), unique % (count + 1), len(unique)
    face = sparse.csr_matrix((np.full(4 * f, 0.25), (np.tile(np.arange(f), 4), corner_a)), (f, count))
    mids = sparse.csr_matrix((np.full(2 * e, 0.5), (np.tile(np.arange(e), 2), np.concatenate([ea, eb]))), (e, count))
    flat = ea == eb
    if soft:
        near = sparse.csr_matrix((np.ones(4 * f), (which, np.tile(np.arange(f), 4))), (e, f))
        inner = (uses == 2) & ~flat
        pick = sparse.diags(inner.astype(float))
        edge = pick @ (mids * 0.5 + near @ face * 0.25) + sparse.diags((~inner).astype(float)) @ mids
        valence = np.bincount(corner_a, minlength=count).astype(float)
        around = sparse.csr_matrix((np.ones(2 * e), (np.concatenate([ea, eb]), np.tile(np.arange(e), 2))), (count, e))
        faces_at = sparse.csr_matrix((np.ones(4 * f), (corner_a, np.tile(np.arange(f), 4))), (count, f))
        n = np.maximum(valence, 1)
        rim_edge = (uses == 1) & ~flat
        rim = np.zeros(count, bool)
        rim[ea[rim_edge]] = rim[eb[rim_edge]] = True
        smooth = sparse.diags(1 / n**2) @ faces_at @ face + sparse.diags(2 / n**2) @ around @ mids + sparse.diags((n - 3) / n)
        rims = sparse.diags(rim_edge.astype(float))
        border = around @ rims @ mids * 0.25 + sparse.identity(count) * 0.5
        keep = sparse.diags((~rim & (valence > 2)).astype(float)) @ smooth + sparse.diags((rim | (valence <= 2)).astype(float)) @ border
        # Points on a rim with more than two rim edges stay where they are
        share = np.asarray(keep.sum(1)).ravel()
        bad = np.abs(share - 1) > 1e-6
        keep = sparse.diags((~bad).astype(float)) @ keep + sparse.diags(bad.astype(float))
    else:
        edge, keep = mids, sparse.identity(count, format="csr")
    matrix = sparse.vstack([keep, edge, face]).tocsr()
    side = which.reshape(4, f)
    quads = np.concatenate([np.stack([faces[:, k], count + side[k], count + e + np.arange(f), count + side[(k + 3) % 4]], 1) for k in range(4)])
    return matrix, quads


def relax(points, faces, rounds, amount=0.5, hold=None):
    """Smooths away small details."""
    pairs, _ = edges_of(faces)
    n = len(points)
    near = sparse.csr_matrix((np.ones(2 * len(pairs)), (np.concatenate([pairs[:, 0], pairs[:, 1]]), np.concatenate([pairs[:, 1], pairs[:, 0]]))), (n, n))
    near = sparse.diags(1 / np.maximum(np.asarray(near.sum(1)).ravel(), 1)) @ near
    amount = amount if hold is None else amount * (1 - hold)[:, None]
    for _ in range(rounds):
        points = points + (near @ points - points) * amount
    return points


def triangles(faces):
    if faces.shape[1] == 3:
        return faces
    both = np.concatenate([faces[:, [0, 1, 2]], faces[:, [0, 2, 3]]])
    return both[(both[:, 0] != both[:, 1]) & (both[:, 1] != both[:, 2]) & (both[:, 0] != both[:, 2])]


def cut(faces, field, data):
    """Keeps the part of a triangle mesh where field > 0, with a clean edge. data: one row per point."""
    inside = field > 0
    count = inside[faces].sum(1)
    full = faces[count == 3]
    new_points, new_faces, made = [], [], {}
    base = len(field)
    def between(a, b):
        key = (min(a, b), max(a, b))
        if key not in made:
            t = field[a] / (field[a] - field[b])
            made[key] = base + len(new_points)
            new_points.append(data[a] * (1 - t) + data[b] * t)
        return made[key]
    for face in faces[(count == 1) | (count == 2)]:
        k = 0
        lone = count_one = inside[face].sum() == 1
        while inside[face[k]] != lone:
            k += 1
        a, b, c = face[k], face[(k + 1) % 3], face[(k + 2) % 3]
        ab, ac = between(a, b), between(a, c)
        if lone:
            new_faces.append([a, ab, ac])
        else:
            new_faces += [[ab, b, c], [ab, c, ac]]
    data = np.concatenate([data, np.array(new_points)]) if new_points else data
    faces = np.concatenate([full, np.array(new_faces, int)]) if new_faces else full
    used, faces = compact(faces)
    return faces, data[used]


def rim_edges(faces):
    """The edges at the border, in the direction of their triangle."""
    pairs = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    keys, back = set(map(tuple, pairs)), []
    for a, b in pairs:
        if (b, a) not in keys:
            back.append((a, b))
    return np.array(back, int).reshape(-1, 2)


# --- Noise -------------------------------------------------------------------------------------------


def noise(p, seed=0):
    """Soft random numbers from -1 to 1 for places in space."""
    p = np.asarray(p, float) + seed * 17.31
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    def dot(dx, dy, dz):
        n = (i[..., 0] + dx) * 374761393 + (i[..., 1] + dy) * 668265263 + (i[..., 2] + dz) * 2147483647
        n = (n ^ (n >> 13)) * 1274126177
        return ((n ^ (n >> 16)) & 0xFFFFF) / 0xFFFFF
    x, y, z = f[..., 0], f[..., 1], f[..., 2]
    low = (dot(0, 0, 0) * (1 - x) + dot(1, 0, 0) * x) * (1 - y) + (dot(0, 1, 0) * (1 - x) + dot(1, 1, 0) * x) * y
    high = (dot(0, 0, 1) * (1 - x) + dot(1, 0, 1) * x) * (1 - y) + (dot(0, 1, 1) * (1 - x) + dot(1, 1, 1) * x) * y
    return (low * (1 - z) + high * z) * 2 - 1


def clouds(p, rounds=4, seed=0):
    return sum(noise(np.asarray(p) * 2**k, seed + k) * 0.5**k for k in range(rounds))


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
