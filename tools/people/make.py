"""Makes the people of the office: bodies, skin, hair and clothes.

    git clone --depth 1 https://github.com/makehumancommunity/makehuman.git
    pip install numpy scipy pillow
    python tools/people/make.py makehuman/makehuman/data

The bodies start as the MakeHuman body, which is CC0 (public domain). Everything else is made here.
The result is office/static/people/<name>.bin and two pictures per person.
"""

import gzip
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

import clothes as cl
import hair as hr
import skin as sk
from body import INDEX, KEEP, PARENTS, Base, clouds, compact, noise, normals, refine, step, triangles
from clothes import Tailor, ball, creases, disc, join, rod, unit

OUT = Path(__file__).resolve().parents[2] / "office/static/people"
MIDDLE = sk.MIDDLE
MOVES = ["blink", "smile", "open", "up", "round", "squint"]

PEOPLE = {
    "phishing": dict(
        name="Marlow", body=dict(sex=1, age=0.36, muscle=-0.1, weight=0.12, tall=0, people={"caucasian": 1.0}),
        face={"nose/nose-scale-vert-incr": 0.25, "nose/nose-hump-incr": 0.3, "chin/chin-width-incr": 0.2, "head/head-rectangular": 0.35, "nose/nose-scale-horiz-incr": 0.15},
        skin="#d9a386", lips="#b0685c", hair="#5a3018", stubble=0.28, style="parting", outfit="vest", moustache=True, glasses="round", watch=True, warm=1.15, front=0.074),
    "logs": dict(
        name="Ines", body=dict(sex=0, age=0.1, muscle=0, weight=-0.12, tall=0, people={"caucasian": 0.55, "african": 0.2, "asian": 0.25}),
        face={"head/head-oval": 0.5, "eyes/r-eye-scale-incr": 0.35, "eyes/l-eye-scale-incr": 0.35, "mouth/mouth-upperlip-volume-incr": 0.3, "mouth/mouth-lowerlip-volume-incr": 0.35, "nose/nose-scale-horiz-decr": 0.3, "nose/nose-width2-decr": 0.3},
        skin="#b27a58", lips="#a03c3a", hair="#1d120d", style="bun", outfit="cardigan", lashes=True, shadow="#8a5140", earrings=True, warm=0.9, front=0.062),
    "code": dict(
        name="Bo", body=dict(sex=1, age=0.0, muscle=-0.35, weight=-0.3, tall=0, people={"caucasian": 1.0}),
        face={"head/head-oval": 0.3, "eyes/r-eye-scale-incr": 0.3, "eyes/l-eye-scale-incr": 0.3, "nose/nose-scale-vert-decr": 0.2, "nose/nose-point-up": 0.25, "ears/l-ear-wing-incr": 0.3, "ears/r-ear-wing-incr": 0.3},
        skin="#e3b195", lips="#bf7268", hair="#a8763c", stubble=0.1, style="curls", outfit="jumper", freckles=True, warm=1.5, headphones=True, front=0.06),
    "study": dict(
        name="Odette", body=dict(sex=0, age=0.52, muscle=-0.1, weight=0.05, tall=0, people={"african": 0.72, "caucasian": 0.28}),
        face={"head/head-oval": 0.3, "eyes/r-eye-scale-incr": 0.25, "eyes/l-eye-scale-incr": 0.25, "cheek/l-cheek-bones-incr": 0.4, "cheek/r-cheek-bones-incr": 0.4},
        skin="#8a5a42", lips="#8a2a34", hair="#b9b2aa", brow_hair="#5e5550", style="bob", outfit="blouse", lashes=True, shadow="#6a3f42", glasses="cat", pearls=True, warm=0.8, front=0.062, cover=0.75),
    "research": dict(
        name="Tariq", body=dict(sex=1, age=0.2, muscle=0.25, weight=0.05, tall=0, people={"caucasian": 0.62, "african": 0.14, "asian": 0.24}),
        face={"head/head-rectangular": 0.25, "nose/nose-hump-incr": 0.4, "nose/nose-scale-vert-incr": 0.2, "chin/chin-width-incr": 0.35, "eyebrows/eyebrows-trans-down": 0.2},
        skin="#bd8763", lips="#96574a", hair="#17110f", stubble=0.85, style="back", outfit="jacket", beard=True, moustache=True, watch=True, warm=0.9, front=0.07),
    "data": dict(
        name="Mei", body=dict(sex=0, age=0.14, muscle=-0.1, weight=-0.15, tall=0, people={"asian": 0.92, "caucasian": 0.08}),
        face={"head/head-oval": 0.35, "head/head-round": 0.15, "cheek/l-cheek-bones-incr": 0.2, "cheek/r-cheek-bones-incr": 0.2, "nose/nose-scale-vert-decr": 0.15},
        skin="#dcb08e", lips="#b0504e", hair="#14100f", style="bob", outfit="cardigan", lashes=True, shadow="#a06a58", glasses="round", watch=True, warm=0.9, front=0.06),
    "contract": dict(
        name="Viktor", body=dict(sex=1, age=0.62, muscle=0.0, weight=0.22, tall=0, people={"caucasian": 1.0}),
        face={"head/head-square": 0.3, "chin/chin-width-incr": 0.3, "nose/nose-scale-horiz-incr": 0.25, "nose/nose-scale-vert-incr": 0.15, "ears/l-ear-scale-incr": 0.2, "ears/r-ear-scale-incr": 0.2},
        skin="#d3a088", lips="#a8685c", hair="#a9a49c", brow_hair="#77726a", stubble=0.15, style="back", outfit="jacket", moustache=True, glasses="round", watch=True, warm=1.2, front=0.082),
    "setup": dict(
        name="Nia", body=dict(sex=0, age=0.2, muscle=0.1, weight=0.0, tall=0, people={"african": 1.0}),
        face={"head/head-oval": 0.4, "eyes/r-eye-scale-incr": 0.2, "eyes/l-eye-scale-incr": 0.2, "cheek/l-cheek-bones-incr": 0.3, "cheek/r-cheek-bones-incr": 0.3},
        skin="#6b4230", lips="#7a2c34", hair="#100c0b", style="bun", outfit="blouse", lashes=True, shadow="#4a2a26", earrings=True, warm=0.7, front=0.06),
    "jobs": dict(
        name="Luca", body=dict(sex=1, age=0.12, muscle=0.05, weight=-0.05, tall=0, people={"caucasian": 0.9, "african": 0.1}),
        face={"head/head-rectangular": 0.2, "nose/nose-hump-incr": 0.2, "eyebrows/eyebrows-trans-down": 0.15, "chin/chin-width-incr": 0.15},
        skin="#cf9a78", lips="#a8645a", hair="#2a1a12", stubble=0.6, style="curls", outfit="vest", watch=True, warm=1.0, front=0.064),
}


class Person:
    def __init__(self, base, slug):
        self.base, self.look, self.slug = base, PEOPLE[slug], slug
        look = self.look
        look.update(sex=look["body"]["sex"], age=look["body"]["age"])
        face = {k: v for k, v in look["face"].items() if (base.data / f"targets/{k}.target").exists()}
        for k in look["face"]:
            if k not in face:
                print("  no such shape:", k)
        self.points = base.build(**look["body"], features=face)
        self.joints = base.joints(self.points)
        self.tailor = Tailor(base, self.points, self.joints)
        self.random = np.random.default_rng(len(slug) * 7 + 3)
        self.meshes, self.strands, self.landmarks = [], [], {}
        kind = max(look["body"]["people"], key=look["body"]["people"].get)
        unit_ = lambda n: base.target(f"expression/units/{kind}/{n}") * 0.1
        both = lambda n: unit_(n.replace("*", "left")) + unit_(n.replace("*", "right"))
        self.moves = np.stack([both("eye-*-closure"), unit_("mouth-corner-puller") + unit_("mouth-elevation") * 0.12, unit_("mouth-open"), both("eyebrows-*-up"), unit_("mouth-protusion"), both("eye-*-slit")], 1)  # points, moves, 3
        self.marks()

    # --- Places on the face ---

    def at(self, u, s):
        """The point of the skin at a place in the MakeHuman picture; s: how far from the line through the nose."""
        if not hasattr(self, "_corner"):
            f = self.tailor.face_uv.ravel()
            self._corner = self.base.uv[f], self.tailor.faces.ravel()
        uv, vertex = self._corner
        return self.points[vertex[np.argmin(np.hypot(uv[:, 0] - u, uv[:, 1] - (MIDDLE - s)))]]

    def marks(self):
        p, base = self.points, self.base
        self.eyes = {}
        for s in "lr":
            q = p[np.unique(base.faces[base.groups == f"helper-{s}-eye"])]
            self.eyes[s.upper()] = (q.max(0) + q.min(0)) / 2, float(np.ptp(q[:, 1]) / 2)
        middle = (self.eyes["L"][0] + self.eyes["R"][0]) / 2
        head = p[np.unique(self.tailor.faces[self.base.weights[self.tailor.faces][:, :, INDEX["head"]].min(1) > 0.9])]
        # The middle of the skull, seen from above, is a little behind the ears' front
        back, front = head[:, 2].min(), middle[2]
        centre = np.array([0, middle[1] + 0.02, (back + front) / 2 + 0.012])
        def ears(u, v):
            return np.exp(-((((u - 0.845) / 0.022) ** 2 + ((np.abs(v - MIDDLE) - 0.1415) / 0.027) ** 2) ** 2))
        self.face = dict(middle=centre, level=middle[1], cheek=self.at(0.866, 0.055), nose=self.at(0.868, 0), chin=self.at(0.94, 0), ear_mask=ears, front=middle)
        self.crown = head[:, 1].max()

    def scalp(self, p, u, v):
        turn, up = sk.head_zones(p, self.face)
        line = sk.hairline(turn, self.look["front"], self.look["front"] - 0.016)
        wild = noise(p * 95, 5) * 0.0035
        return step(-0.004, 0.006, up - line + wild) * (1 - self.face["ear_mask"](u, v)) * step(0.62, 0.66, u)

    # --- Skin ---

    def add_skin(self):
        t, base, look = self.tailor, self.base, self.look
        n = len(INDEX)
        uv = base.uv[t.face_uv]
        middle = uv.mean(1)
        in_head = (middle[:, 0] > sk.HEAD[0]) & (middle[:, 0] < sk.HEAD[2]) & (middle[:, 1] > sk.HEAD[1]) & (middle[:, 1] < sk.HEAD[3])
        in_head &= base.weights[t.faces][:, :, [INDEX["head"], INDEX["neck"]]].sum(2).max(1) > 0.05
        in_head &= t.arm[t.faces].max(1) < 0.05
        in_hand = (middle[:, 0] > sk.HANDS[0]) & (middle[:, 0] < sk.HANDS[2]) & (middle[:, 1] < sk.HANDS[3])
        head_weight = base.weights[:, INDEX["head"]]
        inner = ~in_head & ~in_hand & (head_weight[t.faces].min(1) > 0.5) & (middle[:, 1] < 0.93)
        place, way = t.neck()
        neck = (self.points[:, 1][t.faces].max(1) > self.joints["neck"][1] - 0.045) & (((self.points - place) @ way)[t.faces].max(1) > (-0.03 if look["outfit"] == "blouse" else -0.02))
        throat = ~in_head & ~in_hand & ~inner & neck & (t.arm[t.faces].max(1) < 0.2) & (np.abs(self.points[t.faces][:, :, 0]).max(1) < 0.1)
        arms = ~in_head & ~in_hand & (t.along[t.faces].max(1) > (1.25 if look["outfit"] == "vest" else 1.85)) & (t.arm[t.faces].min(1) > 0.5)
        moves = self.moves.reshape(len(self.points), -1)
        self.head = {}
        for name, choose, rounds in (("head", in_head, 1), ("hands", in_hand, 1), ("arms", throat | arms, 0), ("mouth", inner, 0)):
            used, faces = compact(t.faces[choose])
            uv_used, uv_faces = compact(t.face_uv[choose])
            data, uvs = np.concatenate([self.points[used], base.weights[used], moves[used]], 1), base.uv[uv_used]
            for _ in range(rounds):
                m, new = refine(faces, len(data))
                data = m @ data
                m, uv_new = refine(uv_faces, len(uvs), soft=False)
                uvs, faces, uv_faces = m @ uvs, new, uv_new
            side = normals(data[:, :3], faces)
            if name in ("arms", "mouth"):  # follow the smooth normals of the whole body, so there is no seam
                side = t.sides[used] if rounds == 0 else side
            keys = faces.astype(np.int64) * (len(uvs) + 1) + uv_faces
            unique, back = np.unique(keys, return_inverse=True)
            a, b = unique // (len(uvs) + 1), unique % (len(uvs) + 1)
            tri = triangles(back.reshape(faces.shape))
            mesh = {"p": data[a, :3], "n": side[a], "w": data[a, 3 : 3 + n], "m": data[a, 3 + n :].reshape(len(a), len(MOVES), 3), "uv": uvs[b], "f": tri}
            if name == "head":
                self.head = dict(mesh)
            if name in ("head", "hands"):
                self.picture(name, mesh)
                box = sk.HEAD if name == "head" else sk.HANDS
                mesh["uv"] = (mesh["uv"] - [box[0], box[1]]) / [box[2] - box[0], box[3] - box[1]]
            else:
                color = np.broadcast_to(sk.linear(look["skin"]), (len(a), 3)).copy()
                if name == "mouth":
                    front = mesh["p"][:, 1] < self.face["level"] - 0.03
                    color[front] = sk.linear("#6a2624")
                    color[~front] *= [0.8, 0.5, 0.45]
                else:
                    color *= 1 + clouds(mesh["p"] * 42, 4, 3)[:, None] * 0.055
                mesh["c"] = color
            if name in ("arms", "hands"):
                del mesh["m"]
            self.add(name, "skin" if name == "arms" else name, mesh)
        # Teeth and tongue
        for name, group in (("teeth", ("helper-upper-teeth", "helper-lower-teeth")), ("tongue", ("helper-tongue",))):
            used, faces = compact(base.faces[np.isin(base.groups, group)])
            data = np.concatenate([self.points[used], moves[used]], 1)
            m, faces = refine(faces, len(data))
            data = m @ data
            w = np.zeros((len(data), n))
            w[:, INDEX["head"]] = 1
            self.add(name, name, {"p": data[:, :3], "n": normals(data[:, :3], faces), "w": w, "m": data[:, 3:].reshape(len(data), len(MOVES), 3), "uv": np.zeros((len(data), 2)), "f": triangles(faces)})

    def picture(self, name, mesh):
        box, size = (sk.HEAD, (1024, 1984)) if name == "head" else (sk.HANDS, (1024, 512))
        local = (mesh["uv"] - [box[0], box[1]]) / [box[2] - box[0], box[3] - box[1]]
        values, _ = sk.spread(local[mesh["f"]], np.concatenate([mesh["p"], mesh["n"], mesh["uv"]], 1)[mesh["f"]], size)
        p, n, uv = values[..., :3].astype(float), values[..., 3:6].astype(float), values[..., 6:8].astype(float)
        color, height = sk.paint(name, self.look, uv, p, n, self.face, None, self.scalp)
        OUT.mkdir(parents=True, exist_ok=True)
        Image.fromarray((sk.screen(color) * 255 + 0.5).astype(np.uint8)).save(OUT / f"{self.slug}-{name}.jpg", quality=88)
        Image.fromarray((sk.relief(height, p) * 255 + 0.5).astype(np.uint8)).save(OUT / f"{self.slug}-{name}-relief.jpg", quality=84)

    def add(self, name, material, mesh):
        self.meshes.append((name, material, mesh))

    def solid(self, name, material, mesh, bone=None):
        """Something that does not bend: glasses, buttons."""
        if bone:
            w = np.zeros((len(mesh["p"]), len(INDEX)))
            w[:, INDEX[bone]] = 1
            mesh["w"] = w
        else:
            mesh["w"] = np.broadcast_to(self.tailor.bind(mesh["p"].mean(0)[None]), (len(mesh["p"]), len(INDEX))).copy()
        self.add(name, material, mesh)

    # --- Hair ---

    def add_hair(self):
        look, head = self.look, self.head
        p, f, uv = head["p"], head["f"], head["uv"]
        # Hair must stay outside the head, the neck and the shoulders
        t = self.tailor
        low = t.used[self.points[t.used][:, 1] > self.joints["neck"][1] - 0.16]
        low = low[(t.arm[low] < 0.3) & (self.base.weights[low, INDEX["head"]] < 0.5)]
        self.barber = hr.Barber(np.concatenate([p, self.points[low] + t.sides[low] * 0.016]), np.concatenate([head["n"], t.sides[low]]), 5)
        chance = self.scalp(p, uv[:, 0], uv[:, 1])
        turn, up = sk.head_zones(p, self.face)
        # More and finer roots at the hairline, so it does not look like a comb
        chance = chance * (1 + 1.6 * np.exp(-(((up - sk.hairline(turn, look["front"], look["front"] - 0.016) - 0.004) / 0.006) ** 2)))
        getattr(self, f"style_{look['style']}")(p, f, chance)
        self.face_hair()

    def keep(self, kind, lines, wide, moves=None, color=None):
        self.strands.append(dict(kind=kind, lines=lines, wide=wide, moves=moves, color=color or self.look["hair"]))

    def sides_dir(self, p, back=0.45):
        return np.broadcast_to(np.array([0, -1.0, -back]), p.shape)

    def style_parting(self, p, f, chance, part=0.034, count=6800):
        b, c = self.barber, self.face["middle"]
        _, _, s = b.roots(p, f, chance, count)
        high = (s[:, 1] - self.face["level"]) / (self.crown - self.face["level"])
        turn, _ = sk.head_zones(s, self.face)
        top = step(0.52, 0.78, high)
        length = (0.016 + 0.052 * top + 0.014 * step(120, 60, turn) * step(0.3, 0.5, high)) * (0.8 + 0.4 * b.random.random(count))
        sign = np.where(s[:, 0] > part, 1.0, -1.0)
        front = step(40, 8, turn) * top
        def way(q, n, t, start):
            g = np.stack([sign * (0.9 * top + 0.05), -0.35 - 0.6 * (1 - top), -0.55 - 0.35 * front], 1)
            return g + noise(start * 60, 3)[:, None] * np.array([0.12, 0.05, 0.1])
        lift = lambda t, start: 0.0018 + top * (0.0075 + front * 0.011 * np.sin(np.minimum(1, t * 1.3) * np.pi)) * (0.5 + 0.5 * noise(start * 700, 9)) * np.sin(min(1, t * 1.6) * np.pi / 2) + (1 - top) * 0.002
        self.keep("hair", b.grow(s, length, way, lift, 8, 0.5, 420, 0.4, 0.7, None, lambda t, q, h: 0.85), 0.0015)

    def style_back(self, p, f, chance, count=7200):
        b = self.barber
        _, _, s = b.roots(p, f, chance, count)
        high = (s[:, 1] - self.face["level"]) / (self.crown - self.face["level"])
        top = step(0.45, 0.72, high)
        length = (0.012 + 0.058 * top) * (0.8 + 0.4 * b.random.random(count))
        def way(q, n, t, start):
            return np.stack([np.clip(q[:, 0] / 0.045, -1, 1) * (0.1 + 0.2 * (1 - top)) + noise(start * 50, 4) * 0.12, -0.1 - (1 - top) * 0.8, -1.0 * np.ones(count) + (1 - top) * 0.45], 1)
        lift = lambda t, start: 0.0015 + top * 0.0095 * np.sin(min(1, t * 1.5) * np.pi / 2) * (0.55 + 0.45 * noise(start * 600, 9))
        self.keep("hair", b.grow(s, length, way, lift, 8, 0.55, 460, 0.4, 0.8, None, lambda t, q, h: 0.8), 0.0015)

    def style_bun(self, p, f, chance, count=7000):
        b, c = self.barber, self.face["middle"]
        knot = np.array([0, self.face["level"] + 0.088, p[:, 2].min() + 0.012])
        _, _, s = b.roots(p, f, chance, count)
        far = np.linalg.norm(knot - s, axis=1)
        def way(q, n, t, start):
            return unit(knot - q) + n * 0.05
        # Follow the head until the knot
        lines, q = [s], s
        steps = 11
        for k in range(1, steps):
            to = knot - q
            left = np.linalg.norm(to, axis=1)
            height, n = b.height(q)
            d = unit(to)
            flat = unit(d - n * (d * n).sum(1, keepdims=True) * step(0.012, 0.04, left)[:, None])
            q = q + flat * np.minimum(left, far * 1.24 / (steps - 1))[:, None]
            height, n = b.height(q)
            low = 0.0022 + 0.0045 * np.sin(k / steps * np.pi) * (0.5 + 0.5 * noise(s * 500, 8))
            q = q + n * (np.maximum(0, low - height) * step(0.004, 0.02, left))[:, None]
            lines.append(q.copy())
        self.keep("hair", np.stack(lines, 1), 0.0014)
        # The bun: locks wound around each other
        coil = []
        middle = knot + np.array([0, 0.018, -0.026])
        r = b.random
        for lock in range(12):
            a0, tilt, size = lock * 0.698, r.uniform(-0.5, 0.5), (0.031, 0.024, 0.014)[lock % 3]
            for _ in range(210):
                t = np.linspace(0, 1, 11)
                a = a0 + t * 4.3
                inner = r.normal(0, 0.0052, 3)
                ring = np.stack([np.cos(a) * size, np.sin(a) * size, np.sin(a * 1.5 + lock) * 0.008 + (0.5 - t) * 0.01 - (0.004, 0.012, 0.018)[lock % 3]], 1)
                shell = unit(ring) * 0.012 * np.sin(t * np.pi)[:, None]
                twist = np.stack([np.cos(t * 9 + inner[0] * 900), np.sin(t * 9 + inner[0] * 900), 0 * t], 1) * abs(inner[1]) * 0.8
                coil.append(middle + ring + shell * (0.6 + 0.4 * r.random()) + twist + inner * 0.7)
        self.keep("hair", np.array(coil), 0.0018)
        # A few short hairs that got away, at the temples and in the neck
        turn, up = sk.head_zones(p, self.face)
        edge = np.exp(-(((up - sk.hairline(turn, self.look["front"], self.look["front"] - 0.016) - 0.002) / 0.004) ** 2)) * (chance > 0.02) * step(28, 60, turn)
        _, _, s = b.roots(p, f, edge + 1e-9, 170)
        self.keep("hair", hr.curl(b.grow(s, 0.022 + 0.04 * r.random(170) ** 2, lambda q, n, t, st: np.stack([np.sign(q[:, 0]) * 0.15, -1.0 * np.ones(len(q)), -0.25 * np.ones(len(q))], 1), lambda t, st: 0.002 + 0.006 * t, 7, 0.6), np.full(170, 0.0016), np.full(170, 1.2), r.random(170)), 0.0008)

    def style_curls(self, p, f, chance, count=9000):
        b = self.barber
        _, _, s = b.roots(p, f, chance, count)
        r = b.random
        high = (s[:, 1] - self.face["level"]) / (self.crown - self.face["level"])
        top = step(0.35, 0.75, high)
        # Hairs stand together in locks, and every lock is a spring
        from scipy.spatial import cKDTree
        heads = r.choice(count, 460, replace=False)
        _, lock = cKDTree(s[heads]).query(s)
        own = r.random((460, 6))
        length = (0.024 + 0.05 * top) * (0.75 + 0.5 * own[lock, 0]) * (0.9 + 0.2 * r.random(count))
        lean = (own[lock, 1:4] - 0.5) * 1.15
        def way(q, n, t, start):
            return n * (0.75 - t * 0.6) + lean + np.stack([np.sign(q[:, 0]) * 0.1, -0.35 - t * 0.9 * np.ones(count), 0.18 * np.ones(count)], 1)
        line = b.grow(s, length, way, lambda t, st: 0.002 + 0.012 * top * min(1, t * 2), 15, 0.62, 0, 0, 1.2, None, lambda t, q, h: 0.25 * np.ones(len(q)))
        middle = line[heads][lock]
        t = np.linspace(0, 1, 15)[None, :, None]
        line = line * (1 - 0.78 * t**0.6) + (middle + (s - s[heads][lock])[:, None] * 0.7) * 0.78 * t**0.6
        line = hr.curl(line, 0.0066 + 0.0045 * own[lock, 4], 1.3 + 1.0 * own[lock, 5], None, own[lock, 0] + r.normal(0, 0.035, count))
        self.keep("hair", line, 0.0017)

    def style_bob(self, p, f, chance, part=0.03, count=7600):
        b = self.barber
        _, _, s = b.roots(p, f, chance, count)
        r = b.random
        chin = self.at(0.94, 0)[1] - 0.012
        sign = np.where(s[:, 0] > part + noise(s * 40, 2) * 0.004, 1.0, -1.0)
        turn, _ = sk.head_zones(s, self.face)
        length = (s[:, 1] - chin) * 1.02 + 0.075 * step(0.35, 0.95, (s[:, 1] - self.face["level"]) / (self.crown - self.face["level"])) + 0.012 * r.random(count)
        length = np.maximum(length, 0.03)
        def way(q, n, t, start):
            down = step(self.crown - 0.01, self.crown - 0.075, q[:, 1])
            face = step(60, 20, sk.head_zones(q, self.face)[0])
            low = step(0.8, 1.0, t)
            g = np.stack([sign * (1.0 - 0.95 * down) + sign * face * 0.8 - np.sign(q[:, 0]) * low * 0.55, -0.12 - down * 1.1, -0.35 * (1 - down) - 0.35 * face + 0.02 * np.ones(count)], 1)
            return g + noise(start * 45, 6)[:, None] * np.array([0.05, 0, 0.09])
        lift = lambda t, start: 0.0025 + 0.013 * np.sin(min(1, t * 1.7) * np.pi / 2) * (0.6 + 0.4 * noise(start * 420, 4)) + 0.007 * step(0.45, 0.8, t)
        line = b.grow(s, length, way, lift, 16, 0.5, 340, 0.38, 0.6, None, lambda t, q, h: 0.95 * step(chin - 0.0, chin + 0.03, q[:, 1]))
        wave = np.linspace(0, 1, 16)[None, :, None]
        line = line + np.stack([np.sin(wave[..., 0] * 7 + noise(s * 22, 8)[:, None] * 3) * 0.0028, 0 * wave[..., 0].repeat(count, 0), np.cos(wave[..., 0] * 6 + noise(s * 25, 9)[:, None] * 3) * 0.0028], -1) * wave
        self.keep("hair", line, 0.0015)

    def face_hair(self):
        look, head, b = self.look, self.head, self.barber
        p, f, uv = head["p"], head["f"], head["uv"]
        u, v = uv[:, 0], uv[:, 1]
        color = look.get("brow_hair", look["hair"])
        def grow(chance, count, length, way, lift=0.0006, steps=4, wide=0.0006, stiff=0.4, outward=0.5, own=None):
            corners, share, s = b.roots(p, f, chance + 1e-9, count)
            moves = (head["m"][corners] * share[..., None, None]).sum(1)
            lines = b.grow(s, length(s) if callable(length) else length, way, lambda t, st: lift * (0.3 + t), steps, stiff, 0, 0, outward)
            self.keep("face", lines, wide, moves, own or color)
        r = b.random
        # Eyebrows: the hairs stand up near the nose, and lie down further out
        much, t = sk.brow(u, v, look.get("brow_high", 0))
        def brow_way(q, n, t_, start):
            out = np.clip((np.abs(start[:, 0]) - 0.012) / 0.04, 0, 1)
            return np.stack([np.sign(start[:, 0]) * (0.35 + out), 0.95 - 1.35 * out, -0.1 - out * 0.6], 1)
        n = 430 if look["sex"] > 0.5 else 300
        grow(much, n, (0.0066 if look["sex"] > 0.5 else 0.0052) * (0.75 + 0.5 * r.random(n)), brow_way, 0.0005, 4, 0.0005)
        # Lashes on the edges of the lids
        self.lashes()
        zone = sk.beard_zone(p, u, v, self.face, None)
        s_ = np.abs(v - MIDDLE)
        lip = (u < 0.9005) & (u > 0.884) & (s_ < 0.03)
        if look.get("beard"):
            cheek = zone * ~lip * (0.25 + 0.75 * step(0.0, 0.02, zone * 0 + np.abs(uv[:, 0] - 0.905)))
            grow(cheek, 9000, 0.0088 * (0.5 + 0.8 * r.random(9000)), lambda q, n, t, st: np.stack([np.sign(q[:, 0]) * 0.1, -1.0 * np.ones(len(q)), 0.12 * np.ones(len(q))], 1) + noise(st * 300, 3)[:, None] * 0.25, 0.0018, 5, 0.0006, 0.5, 0.9, look["hair"])
        if look.get("moustache"):
            top = np.interp(s_, [0, 0.012, 0.024], [0.8868, 0.8895, 0.899])
            zone = step(-0.0008, 0.001, u - top) * step(0.0275, 0.022, s_) * step(0.9005 + s_ * 0.33, 0.8985 + s_ * 0.33, u)
            n = 1900 if not look.get("beard") else 1300
            grow(zone, n, (0.0118 if not look.get("beard") else 0.0068) * (0.75 + 0.5 * r.random(n)), lambda q, n_, t, st: np.stack([np.sign(q[:, 0]) * (0.35 + np.abs(q[:, 0]) * 38), -0.85 * np.ones(len(q)) + 0.1 * t, 0.15 * np.ones(len(q))], 1), 0.002, 5, 0.0007, 0.5, 0.8, look["hair"])

    def lashes(self):
        t, uv = self.tailor, self.base.uv
        corner_uv, vertex = uv[t.face_uv.ravel()], t.faces.ravel()
        inside = (corner_uv[:, 0] > 0.6)
        rim = np.intersect1d(vertex[inside], vertex[~inside])
        lines, moves = [], []
        r = self.barber.random
        for s, (centre, radius) in self.eyes.items():
            ring = rim[np.linalg.norm(self.points[rim] - centre, axis=1) < radius * 1.6]
            q = self.points[ring] - centre
            for upper in (True, False):
                a = np.arctan2(q[:, 1] - (-0.0006), q[:, 0])
                mine = (q[:, 1] > 0.0) if upper else (q[:, 1] <= 0.0)
                order = np.argsort(q[mine][:, 0])
                pts, idx = self.points[ring][mine][order], ring[mine][order]
                if len(pts) < 4:
                    continue
                n = (110 if self.look.get("lashes") else 80) if upper else 45
                x = np.sort(r.random(n)) * (len(pts) - 1)
                lo, k = np.minimum(x.astype(int), len(pts) - 2), (x - np.minimum(x.astype(int), len(pts) - 2))[:, None]
                start = pts[lo] * (1 - k) + pts[lo + 1] * k
                move = self.moves[idx[lo]] * (1 - k[..., None]) + self.moves[idx[lo + 1]] * k[..., None]
                along = (start[:, 0] - centre[0]) / radius
                size = ((0.0098 if self.look.get("lashes") else 0.0068) if upper else 0.0042) * (0.75 + 0.4 * r.random(n))
                side = np.stack([along * 0.55 + r.normal(0, 0.08, n), np.full(n, -0.12 if upper else -0.35), np.ones(n)], 1)
                side = unit(side)
                bend = np.array([0, 0.62 if upper else -0.2, 0])
                tt = np.linspace(0, 1, 5)[None, :, None]
                lines.append(start[:, None] + side[:, None] * size[:, None, None] * tt + bend * (size[:, None, None] * 0.62 * tt**2))
                moves.append(move)
        self.keep("face", np.concatenate(lines), 0.00042 if self.look.get("lashes") else 0.00034, np.concatenate(moves), "#120c0a")

    # --- Clothes ---

    def dress(self):
        look, t, j = self.look, self.tailor, self.joints
        n = len(INDEX)
        weights = self.base.weights
        w = lambda *names: weights[:, [INDEX[b] for b in names]].sum(1)
        legs, trunk = w("thigh.L", "thigh.R", "shin.L", "shin.R"), w("hips", "spine", "chest", "clavicle.L", "clavicle.R") + t.arm
        foot = w("foot.L", "foot.R")
        head = weights[:, INDEX["head"]]
        hips, neck, ankle = j["hips"][1], j["neck"][1], j["foot.L"][1]
        tall = neck - hips
        hand = weights[:, [i for b, i in INDEX.items() if b.startswith(("hand", "finger"))]].sum(1)

        # Trousers and shoes
        choose = (self.points[:, 1] < hips + 0.1) & (t.arm < 0.2) & (foot < 0.75)
        knee = j["shin.L"][1]
        room = lambda p, a, arm: 0.007 + 0.013 * step(hips - 0.02, knee, p[:, 1]) + 0.01 * step(knee, ankle + 0.05, p[:, 1])
        def leg_folds(p, a, arm):
            x = np.stack([p[:, 0] * 7, p[:, 1] * 20 + p[:, 2] * 7, p[:, 2] * 6], 1)
            near = 0.35 + np.exp(-(((p[:, 1] - knee) / 0.1) ** 2)) + np.exp(-(((p[:, 1] - hips + 0.06) / 0.08) ** 2)) + np.exp(-(((p[:, 1] - ankle - 0.05) / 0.06) ** 2))
            return clouds(x, 3, 4) * near * 0.0065
        self.add("trousers", "trousers", t.piece(choose, room, [lambda p, a, arm: hips + 0.06 - p[:, 1], lambda p, a, arm: p[:, 1] - ankle - 0.012], 14, 1, leg_folds, 0.004))
        choose = (foot > 0.02) & (self.points[:, 1] < ankle + 0.09)
        shoe = t.piece(choose, lambda p, a, arm: np.full(len(p), 0.006), [lambda p, a, arm: ankle + 0.022 - p[:, 1] + 0.1 * np.clip(p[:, 2] - j["foot.L"][2] - 0.02, 0, 0.03)], 22, 1, None, 0.004)
        low = step(0.02, 0.012, shoe["p"][:, 1])
        middle = shoe["p"][:, [0, 2]]
        for s in (1, -1):
            mine = shoe["p"][:, 0] * s > 0
            c = shoe["p"][mine][:, [0, 2]].mean(0)
            d = middle[mine] - c
            shoe["p"][np.ix_(mine, [0, 2])] += unit(d) * (0.005 * step(0.024, 0.02, shoe["p"][mine][:, 1]))[:, None]
        shoe["p"][:, 1] = np.maximum(shoe["p"][:, 1], 0.0)
        shoe["n"] = unit(normals(shoe["p"], shoe["f"]) + 1e-9)
        shoe["c"] = np.where((shoe["p"][:, 1] < 0.0185)[:, None], np.array([[0.3, 0.26, 0.24]]), 1.0)
        self.add("shoes", "shoes", shoe)

        # Tops
        outfit = look["outfit"]
        place, way = t.neck()
        over = lambda more=0.0: (lambda p, a, arm: -((p - place) @ way) + more)
        torso = (self.points[:, 1] > hips - 0.12) & (legs < 0.93) & (head < 0.6) & (hand < 0.9)
        torso &= (self.points[:, 1] > hips - 0.05) | (t.arm > 0.3)
        body_top = torso & ((trunk > 0.02) | (weights[:, INDEX["neck"]] > 0.02))
        front = lambda p: step(-0.012, 0.012, p[:, 2] - j["chest"][2] - 0.02)
        def opening(button, top_width, power=1.0, low_width=0.0):
            return lambda y: low_width + (top_width - low_width) * np.clip((y - button) / (neck - 0.02 - button), 0, 1.25) ** power
        hem_at = lambda y: (lambda p, a, arm: np.where(arm > 0.5, 1.0, p[:, 1] - y))
        sleeve = lambda end: (lambda p, a, arm: end - a)
        female = look["sex"] < 0.5

        if outfit == "vest":
            shirt = t.piece(body_top, lambda p, a, arm: 0.006 + 0.013 * arm * step(-0.1, 0.5, a), [over(), sleeve(1.36), hem_at(hips + 0.3 * tall)], 8, 1, lambda p, a, arm: creases(p, a, arm, 1.15), 0.003)
            self.add("shirt", "shirt", shirt)
            for s in "LR":  # The sleeves are rolled up
                a, b = j[f"forearm.{s}"], j[f"hand.{s}"]
                self.roll(a, b, 0.29, s)
            v = opening(hips + 0.5 * tall, 0.062)
            fields = [over(-0.004), lambda p, a, arm: 0.42 - arm, hem_at(hips - 0.015), lambda p, a, arm: np.where(front(p) > 0.5, np.abs(p[:, 0]) - v(p[:, 1]), 1.0)]
            self.top = t.piece(body_top, lambda p, a, arm: np.full(len(p), 0.0145), fields, 14, 1, lambda p, a, arm: creases(p, a, arm, 0.55), 0.005)
            self.add("vest", "top", self.top)
            self.buttons([hips + tall * k for k in (0.44, 0.33, 0.22, 0.11)], 0.0, 0.0058, "horn")
            self.collar(0.031, 0.045, "shirt")
            self.bow_tie()
        elif outfit == "jacket":
            shirt = t.piece(body_top & (t.arm < 0.35), lambda p, a, arm: np.full(len(p), 0.005), [over(), lambda p, a, arm: 0.12 - np.abs(p[:, 0]), lambda p, a, arm: front(p) - 0.3, hem_at(hips + 0.2 * tall)], 12, 1, None, 0)
            self.add("shirt", "shirt", shirt)
            self.cuffs("shirt", 1.9, 2.03)
            v = opening(hips + 0.34 * tall, 0.066)
            fields = [over(-0.004), sleeve(1.93), hem_at(hips - 0.03), lambda p, a, arm: np.where((front(p) > 0.5) & (arm < 0.5), np.abs(p[:, 0]) - v(p[:, 1]), 1.0)]
            self.top = t.piece(body_top, lambda p, a, arm: 0.0165 + 0.009 * arm + 0.007 * step(0.1, 0.0, np.abs(a)) * arm, fields, 16, 1, lambda p, a, arm: creases(p, a, arm, 0.8), 0.006)
            self.add("jacket", "top", self.top)
            self.lapels(v, hips + 0.34 * tall, neck - 0.085, 0.066, 0.052)
            self.buttons([hips + tall * k for k in (0.31, 0.15)], 0.004, 0.0088, "horn")
            self.collar(0.033, 0.046, "shirt")
            self.tie()
            self.pocket()
        elif outfit == "cardigan":
            shirt = t.piece(body_top & (t.arm < 0.35), lambda p, a, arm: np.full(len(p), 0.005), [over(), lambda p, a, arm: 0.135 - np.abs(p[:, 0]), lambda p, a, arm: front(p) - 0.3, hem_at(hips - 0.02)], 9, 1, lambda p, a, arm: creases(p, a, arm, 0.7), 0)
            self.add("blouse", "shirt", shirt)
            v = opening(hips + 0.1 * tall, 0.075, 0.8, 0.03)
            fields = [over(-0.006), sleeve(1.95), hem_at(hips - 0.03), lambda p, a, arm: np.where((front(p) > 0.5) & (arm < 0.5), np.abs(p[:, 0]) - v(p[:, 1]), 1.0)]
            self.top = t.piece(body_top, lambda p, a, arm: 0.013 + 0.006 * arm, fields, 10, 1, lambda p, a, arm: creases(p, a, arm, 1.0), 0.005)
            self.add("cardigan", "top", self.top)
            self.collar(0.02, 0.04, "shirt")
            self.neck_bow()
        elif outfit == "jumper":
            fields = [over(-0.006), sleeve(1.95), hem_at(hips - 0.03)]
            self.top = t.piece(body_top, lambda p, a, arm: 0.0145 + 0.008 * arm, fields, 13, 1, lambda p, a, arm: creases(p, a, arm, 1.25), 0.006)
            self.add("jumper", "top", self.top)
            self.collar(0.03, 0.043, "shirt")
            self.band(-0.004, 0.011, "top")
        else:
            fields = [over(0.02), sleeve(1.96), hem_at(hips - 0.03)]
            self.top = t.piece(body_top, lambda p, a, arm: 0.0095 + 0.011 * arm * step(0.0, 1.2, a), fields, 11, 1, lambda p, a, arm: creases(p, a, arm, 1.1), 0.004)
            self.add("blouse", "top", self.top)
            self.band(-0.012, 0.0125, "top", 0.036)
            self.buttons([neck - 0.075 - 0.052 * k for k in range(5)], 0.0, 0.0052, "pearl")
        self.extras()

    def ring(self, high, more, steps=49, start=0.0):
        """Places around the neck. start: the opening at the front, in radians."""
        place, way = self.tailor.neck()
        r, put = self.tailor.around(place, way, high)
        a = np.linspace(start, 2 * np.pi - start, steps)
        return a, lambda extra: put(a, r(np.arctan2(np.sin(a), np.cos(a))) + more + extra)

    def collar(self, stand, leaf, material):
        rows = []
        place, way = self.tailor.neck()
        for high, more in ((-0.012, 0.007), (0.004, 0.005), (stand * 0.6, 0.0045), (stand, 0.005)):
            a, put = self.ring(high, more, 65, 0.025)
            rows.append(put(0))
        near = np.minimum(a, 2 * np.pi - a)
        point = np.exp(-((near / 0.5) ** 2))
        top = rows[-1]
        away = unit((rows[0] - place) - ((rows[0] - place) @ way)[:, None] * way)
        rows.append(top + way * 0.0025 + away * 0.0035)
        for k in (0.2, 0.45, 0.7, 0.88, 1.0):
            size = leaf + 0.026 * point
            drop = top - way * (size * k)[:, None] + away * (0.0075 + 0.012 * k + point * 0.02 * k)[:, None]
            # The points of the collar go to the side
            drop[:, 0] += np.sign(np.sin(a)) * point * 0.024 * k
            drop = self.tailor.outside(drop, 0.012)[0]
            for _ in range(5):
                drop[1:-1] = drop[1:-1] * 0.4 + (drop[:-2] + drop[2:]) * 0.3
            rows.append(drop)
        mesh = self.tailor.strip(np.array(rows), 0, 1)
        w = np.zeros_like(mesh["w"])
        w[:, INDEX["chest"]], w[:, INDEX["neck"]] = 0.62, 0.38
        mesh["w"] = w
        self.add("collar", material, mesh)

    def band(self, low, thick, material, tall=0.016):
        """The knitted edge of a neckline."""
        rows = []
        for k in np.linspace(0, 1, 7):
            _, put = self.ring(low + tall * k - 0.006, 0.0045 + thick * np.sin(k * np.pi) ** 0.6, 65)
            rows.append(put(0))
        mesh = self.tailor.strip(np.array(rows))
        w = np.zeros_like(mesh["w"])
        w[:, INDEX["chest"]], w[:, INDEX["neck"]] = 0.7, 0.3
        mesh["w"] = w
        self.add("band", material, mesh)

    def roll(self, a, b, at, s):
        """A rolled-up sleeve."""
        t = self.tailor
        d = unit(b - a)
        e1 = unit(np.cross(d, [0, 0, 1.0]))
        e2 = np.cross(d, e1)
        rows = []
        near = self.points[t.used]
        for k, (along, more) in enumerate([(-0.012, 0.016), (-0.006, 0.0215), (0.008, 0.0225), (0.022, 0.021), (0.027, 0.0165), (0.024, 0.011), (0.004, 0.009)]):
            c = a + (b - a) * at + d * along
            ring = near[(np.abs((near - c) @ d) < 0.012) & (np.linalg.norm(near - c, axis=1) < 0.09)] - c
            ang, r = np.arctan2(ring @ e2, ring @ e1), np.hypot(ring @ e2, ring @ e1)
            x = np.linspace(0, 2 * np.pi, 41)
            size = np.array([(np.exp(-((np.angle(np.exp(1j * (ang - q))) / 0.35) ** 2)) @ r) / np.exp(-((np.angle(np.exp(1j * (ang - q))) / 0.35) ** 2)).sum() for q in x])
            size = size + more + 0.0015 * np.sin(x * 3 + k)
            rows.append(c + np.cos(x)[:, None] * size[:, None] * e1 + np.sin(x)[:, None] * size[:, None] * e2)
        grid = np.array(rows)
        mesh = t.strip(grid)
        middle = a + (b - a) * at
        if ((mesh["p"] - middle) * mesh["n"]).sum() < 0:
            mesh = t.strip(grid, turn=True)
        self.add("roll", "shirt", mesh)

    def cuffs(self, material, start, end):
        t = self.tailor
        choose = t.along > 1.7
        self.add("cuffs", material, t.piece(choose & (t.arm > 0.5), lambda p, a, arm: np.full(len(p), 0.008), [lambda p, a, arm: end - a, lambda p, a, arm: a - start], 6, 1, None, 0.003))

    def on_top(self, x, y, more=0.0):
        """The front of the clothes at x, y."""
        p, n = self.top["p"], self.top["n"]
        ok = (n[:, 2] > 0.2) & (self.top["arm"] < 0.4)
        k = np.where(ok)[0][np.argmin((p[ok][:, 0] - x) ** 2 + (p[ok][:, 1] - y) ** 2)]
        return np.array([x, y, p[k, 2]]) + n[k] * more, n[k]

    def buttons(self, heights, x, radius, material):
        for y in heights:
            place, n = self.on_top(x, y, 0.0005)
            self.solid("button", material, disc(place, n, radius, 0.0026))

    def lapels(self, v, low, notch, wide, collar_wide):
        top = self.top
        def width(y):
            t = np.clip((y - low) / (notch - low), 0, 1)
            lapel = wide * t**0.72
            return np.where(y < notch, lapel, np.where(y < notch + 0.006, 0.02, collar_wide - 0.35 * (y - notch)))
        front = (top["n"][:, 2] > -0.1) & (top["arm"] < 0.45)
        data = np.concatenate([top["p"], top["n"], top["uv"], top["w"]], 1)
        n = len(INDEX)
        for s in (1, -1):
            x = top["p"][:, 0] * s
            field = np.minimum(np.minimum(x - v(top["p"][:, 1]) + 0.004, v(top["p"][:, 1]) + width(top["p"][:, 1]) - x), top["p"][:, 1] - low)
            field = np.where(front, field, -1.0)
            from body import cut
            matrix_faces = top["f"][field[top["f"]].max(1) > 0]
            f, d = cut(matrix_faces, field, data)
            inner = np.abs(d[:, 0]) - v(d[:, 1])
            d[:, :3] += d[:, 3:6] * (0.0062 + 0.006 * np.sin(np.clip(inner / 0.06, 0, 1) * np.pi / 2))[:, None]
            mesh = {"p": d[:, :3], "n": unit(d[:, 3:6]), "uv": d[:, [7, 6]], "w": d[:, 8:], "f": f}
            self.add("lapel", "lapel", cl.hem(mesh, 0.0045))

    def tie(self):
        j, t = self.joints, self.tailor
        place, way = t.neck()
        _, put = self.ring(0.004, 0.012, 65)
        knot = put(0)[0]
        low = j["hips"][1] + 0.345 * (j["neck"][1] - j["hips"][1])
        rows = []
        for k in np.linspace(0, 1, 16):
            y = knot[1] - 0.018 + (low - knot[1] + 0.018) * k
            half = 0.0125 + 0.026 * k**0.8
            x = np.linspace(-1, 1, 9)
            row = np.stack([x * half, np.full(9, y), np.full(9, knot[2] + 0.02)], 1)
            _, idx = t.skin.query(row + np.array([0, 0, 0.03]))
            row[:, 2] = np.interp(k, [0, 0.12], [knot[2] - 0.002, 0]) if k < 0 else row[:, 2]
            row, _ = t.outside(np.stack([row[:, 0], row[:, 1], self.points[t.used][:, 2][idx]], 1), 0.0105)
            row[:, 2] = row[:, 2].max() - 0.004 * x**2 - 0.0008
            row[:, 0] = x * half
            rows.append(row)
        rows = np.array(rows)
        rows[:, :, 2] = np.maximum(rows[:, :, 2], knot[2] - 0.004 - 0.2 * (knot[1] - rows[:, :, 1]))
        mesh = t.strip(rows, turn=True)
        if mesh["n"][:, 2].mean() < 0:
            mesh = t.strip(rows)
        self.add("tie", "accent", mesh)
        shape = ball(np.zeros(3), 1.0, 12)
        q = shape["p"]
        q = np.sign(q) * np.abs(q) ** 0.75
        q = np.stack([q[:, 0] * (0.0135 + 0.0045 * q[:, 1]), q[:, 1] * 0.0165, q[:, 2] * 0.0095], 1)
        shape["p"], shape["n"] = q + knot + np.array([0, -0.006, 0.004]), normals(q, shape["f"])
        self.solid("knot", "accent", shape)

    def bow_tie(self):
        _, put = self.ring(0.006, 0.014, 65)
        knot = put(0)[0]
        for s in (1, -1):
            x = np.linspace(0, 1, 13)
            rows = []
            for y in np.linspace(-1, 1, 9):
                high = 0.005 + 0.0155 * np.sin(np.minimum(1, x * 1.12) * np.pi * 0.62) ** 1.2
                puff = 0.0085 * np.sin(x * np.pi) * (1 - y**2) + 0.002 * np.sin(y * 7 + x * 3) * (1 - x)
                rows.append(np.stack([s * (0.004 + x * 0.041), knot[1] + y * high - 0.003 * x, knot[2] + 0.004 + puff - 0.018 * x**1.5], 1))
            for turn in (False, True):
                mesh = self.tailor.strip(np.array(rows), turn=turn)
                if turn:
                    mesh["p"] = mesh["p"] - np.array([0, 0, 0.004])
                self.solid("bow", "accent", mesh)
        shape = ball(knot + np.array([0, 0, 0.007]), (0.0078, 0.0092, 0.0066))
        self.solid("bow", "accent", shape)

    def neck_bow(self):
        _, put = self.ring(-0.004, 0.012, 65)
        knot = put(0)[0]
        for s in (1, -1):
            x = np.linspace(0, 1, 15)
            rows = []
            for y in np.linspace(-1, 1, 7):
                loop = np.sin(x * np.pi)
                rows.append(np.stack([s * (0.003 + 0.04 * x), knot[1] + y * (0.004 + 0.0125 * loop) + 0.004 * loop - 0.018 * x**2, knot[2] + 0.004 + 0.009 * loop * (1 - 0.5 * y**2) - 0.012 * x], 1))
            self.solid("bow", "accent", self.tailor.strip(np.array(rows)))
            rows = []
            for k in np.linspace(0, 1, 12):
                half = 0.004 + 0.011 * k**0.7
                q = np.linspace(-1, 1, 5)
                row = np.stack([s * (0.004 + 0.02 * k) + q * half, np.full(5, knot[1] - 0.004 - 0.13 * k), np.full(5, knot[2] + 0.004)], 1)
                row, _ = self.tailor.outside(np.stack([row[:, 0], row[:, 1], row[:, 2]], 1), 0.013)
                z = self.front_z(s * (0.004 + 0.02 * k), knot[1] - 0.004 - 0.13 * k)
                row[:, 2] = np.minimum(np.interp(k, [0, 0.35], [knot[2] + 0.004, z + 0.013]), knot[2] + 0.01) + 0.002 * np.sin(q * 3 + k * 5) if k < 0.35 else z + 0.012 + 0.002 * np.sin(q * 3 + k * 5)
                rows.append(row)
            self.add("bow", "accent", self.tailor.strip(np.array(rows)))
        self.solid("bow", "accent", ball(knot + np.array([0, 0, 0.006]), (0.007, 0.008, 0.006)))

    def front_z(self, x, y):
        t = self.tailor
        q = self.points[t.used]
        ok = t.sides[t.used][:, 2] > 0.1
        k = np.argmin((q[ok][:, 0] - x) ** 2 + (q[ok][:, 1] - y) ** 2)
        return q[ok][k, 2]

    def pocket(self):
        j = self.joints
        y = j["neck"][1] - 0.165
        for i, (x, turn, high) in enumerate([(0.088, 0.25, 0.026), (0.1, -0.05, 0.034), (0.112, -0.3, 0.024)]):
            place, n = self.on_top(x, y, 0.0012 + i * 0.0006)
            e1 = unit(np.cross([0, 1, 0], n))
            up = np.cross(n, e1)
            rows = np.array([[place + e1 * (a * (1 - h * 0.9) * 0.013 + np.sin(turn) * h * high) + up * (h * high - 0.006) for a in (-1, 0, 1)] for h in (0, 0.5, 1)])
            self.solid("square", "accent", self.tailor.strip(rows))
        a, n = self.on_top(0.076, y - 0.004, 0.002)
        b, _ = self.on_top(0.126, y - 0.001, 0.002)
        self.solid("pocket", "top", rod(np.linspace(a, b, 6), 0.0045, 8))

    # --- Glasses and jewels ---

    def extras(self):
        look, j = self.look, self.joints
        eye, r = self.eyes["L"]
        q = self.head["p"]
        side = max(q[(np.abs(q[:, 1] - self.face["level"] - 0.004) < 0.008) & (q[:, 2] > self.face["middle"][2] + 0.028)][:, 0])
        if look.get("glasses"):
            cat = look["glasses"] == "cat"
            z = self.at(0.846, 0.004)[2] + 0.0075
            for s in (1, -1):
                c = np.array([s * (eye[0] + 0.0012), eye[1] - 0.0035, 0])
                a = np.linspace(0, 2 * np.pi, 48, endpoint=False)
                wide, high = (0.0262, 0.0198) if cat else (0.0232, 0.0225)
                wing = np.clip(np.cos(a) * 1.4 - 0.2, 0, 1) * np.clip(np.sin(a) * 1.3, 0, 1) if cat else 0 * a
                x, y = np.cos(a) * wide + wing * 0.007, np.sin(a) * high + wing * 0.0075
                bend = lambda q: z - 6.5 * np.maximum(0, np.abs(q) - 0.012) ** 2 - 0.1 * np.maximum(0, np.abs(q) - 0.02)
                line = np.stack([c[0] + s * x, c[1] + y, bend(c[0] + s * x) + 0.0], 1)
                self.solid("glasses", "frame", rod(line, (0.0016 if not cat else 0.0021) * (1 + 0.5 * wing), 10, True), "head")
                rows = np.array([[np.array([c[0] + s * x[i] * k, c[1] + y[i] * k, bend(c[0] + s * x[i] * k) + 0.0012 * (1 - k**2)]) for i in list(range(48)) + [0]] for k in (0.001, 0.35, 0.7, 0.97)])
                lens = self.tailor.strip(rows)
                if lens["n"][:, 2].mean() < 0:
                    lens = self.tailor.strip(rows, turn=True)
                self.solid("lens", "lens", lens, "head")
                hinge = np.array([c[0] + s * (wide + (0.0065 if cat else 0.001)), c[1] + (0.011 if cat else 0.005), bend(c[0] + s * (wide + 0.004)) + 0.0005])
                ear = np.array([s * (side + 0.003), eye[1] + 0.004, self.face["middle"][2] + 0.008])
                arm = np.array([hinge, hinge * [0, 1, 0] + [s * (side + 0.0035), 0.0005, hinge[2] - 0.014], (hinge + ear) / 2 * [0, 1, 1] + [s * (side + 0.004), 0, 0], ear, ear + [-s * 0.002, -0.014, -0.012], ear + [-s * 0.004, -0.03, -0.018]])
                fine = np.linspace(0, len(arm) - 1, 28)
                from scipy.interpolate import PchipInterpolator
                self.solid("glasses", "frame", rod(PchipInterpolator(np.arange(len(arm)), arm)(fine), 0.0014 if not cat else 0.0018, 8), "head")
                pad = np.array([s * 0.0085, eye[1] - 0.0085, z - 0.0065])
                self.solid("pad", "lens", ball(pad, (0.0018, 0.0042, 0.0026), 6), "head")
            x = np.linspace(-1, 1, 11) * (eye[0] + 0.0012 - (0.0252 if cat else 0.0225))
            self.solid("glasses", "frame", rod(np.stack([x, eye[1] + 0.0025 + 0.0022 * (1 - (x / x.max()) ** 2), np.full(11, z + 0.0008)], 1), 0.0015, 8), "head")
        lobes = [self.at(0.862, 0.1415), self.at(0.862, -0.1415)]
        p, uv = self.head["p"], self.head["uv"]
        for s in (1, -1):
            near = (self.face["ear_mask"](uv[:, 0], uv[:, 1]) > 0.35) & (p[:, 0] * s > 0)
            q = p[near]
            lobe = q[np.argmin(q[:, 1])] + np.array([s * 0.0015, 0.004, 0.002])
            if look.get("earrings"):
                a = np.linspace(0, 2 * np.pi, 30, endpoint=False)
                self.solid("earring", "gold", rod(np.stack([np.full(30, lobe[0] + s * 0.001) + s * 0.002 * np.cos(a), lobe[1] - 0.0085 + 0.0095 * np.cos(a), lobe[2] + 0.0095 * np.sin(a)], 1), 0.0009, 8, True), "head")
            if look.get("pearls"):
                self.solid("pearl", "pearl", ball(lobe + np.array([s * 0.003, 0, 0]), 0.0043, 10), "head")
        if look.get("pearls"):
            a, put = self.ring(-0.022, 0.0165, 47)
            ring = put(0)
            drop = np.maximum(0, np.cos(a)) ** 1.5
            ring[:, 1] -= drop * 0.02
            ring, _ = self.tailor.outside(ring, 0.0165)
            balls = [ball(q, 0.0042, 7) for q in ring[:-1]]
            mesh = join(balls)
            w = np.zeros((len(mesh["p"]), len(INDEX)))
            w[:, INDEX["chest"]] = 1
            mesh["w"] = w
            self.add("pearls", "pearl", mesh)
        if look.get("watch"):
            a, b = j["forearm.L"], j["hand.L"]
            d = unit(b - a)
            c = b - d * 0.022
            t = self.tailor
            near = self.points[t.used]
            ring = near[(np.abs((near - c) @ d) < 0.01) & (np.linalg.norm(near - c, axis=1) < 0.06)] - c
            palm = self.palm("L")
            e1 = unit(-palm - d * (-palm @ d))
            e2 = np.cross(d, e1)
            ang, rad = np.arctan2(ring @ e2, ring @ e1), np.hypot(ring @ e2, ring @ e1)
            x = np.linspace(0, 2 * np.pi, 41)
            size = np.array([rad[np.argsort(np.abs(np.angle(np.exp(1j * (ang - q)))))[:6]].mean() for q in x]) + 0.0022
            size[-1] = size[0]
            size = (np.roll(size[:-1], 1) + size[:-1] * 2 + np.roll(size[:-1], -1)) / 4
            size = np.append(size, size[0])
            rows = np.array([c + d * h + np.cos(x)[:, None] * (size + m)[:, None] * e1 + np.sin(x)[:, None] * (size + m)[:, None] * e2 for h, m in ((-0.0085, -0.001), (-0.0085, 0.0014), (0.0085, 0.0014), (0.0085, -0.001))])
            strap = t.strip(rows)
            if ((strap["p"] - c) * strap["n"]).sum() < 0:
                strap = t.strip(rows, turn=True)
            self.solid("strap", "strap", strap, "twist.L")
            top = c + e1 * (size[0] + 0.0008)
            self.solid("watch", "gold", disc(top, e1, 0.0168, 0.0062, 30), "twist.L")
            self.solid("dial", "dial", disc(top + e1 * 0.0058, e1, 0.0134, 0.0006, 30), "twist.L")
            for angle, long in ((0.9, 0.0075), (-0.6, 0.0105)):
                way = np.cos(angle) * d + np.sin(angle) * e2
                self.solid("hand", "dark", rod(np.array([top + e1 * 0.0068, top + e1 * 0.0068 + way * long / 2, top + e1 * 0.0068 + way * long]), 0.0005, 5), "twist.L")
        if look.get("headphones"):
            self.headphones(side)

    def headphones(self, side):
        """Around the neck, so his curls stay free."""
        place, way = self.tailor.neck()
        a = np.linspace(0.62, 2 * np.pi - 0.62, 40)
        r, put = self.tailor.around(place, way, 0.0)
        ring = put(a, r(np.arctan2(np.sin(a), np.cos(a))) + 0.045)
        ring, _ = self.tailor.outside(ring + way * 0.004, 0.034)
        mesh = rod(ring, 0.0072, 12)
        w = np.zeros((len(mesh["p"]), len(INDEX)))
        w[:, INDEX["chest"]] = 1
        mesh["w"] = w
        self.add("headphones", "leather", mesh)
        for k, s in ((0, 1), (-1, -1)):
            c = ring[k] + np.array([s * 0.004, -0.022, 0.012])
            c, _ = self.tailor.outside(c[None], 0.04)
            n = unit(np.array([-s * 0.45, 0.25, 0.85]))
            self.solid("cup", "horn", disc(c[0] - n * 0.012, n, 0.036, 0.018, 32), "chest")
            self.solid("cup", "gold", disc(c[0] + n * 0.0055, n, 0.0245, 0.0022, 32), "chest")
            e1 = unit(np.cross(n, [0, 1, 0]))
            e2 = np.cross(n, e1)
            x = np.linspace(0, 2 * np.pi, 32, endpoint=False)
            self.solid("cup", "leather", rod(c[0] - n * 0.015 + (np.cos(x)[:, None] * e1 + np.sin(x)[:, None] * e2) * 0.029, 0.0095, 10, True), "chest")

    def palm(self, s):
        """The direction the inside of a hand looks to."""
        j = self.joints
        a, b, c = j[f"hand.{s}"], j[f"finger2-1.{s}"], j[f"finger5-1.{s}"]
        n = unit(np.cross(b - a, c - a)) * (1 if s == "L" else -1)
        # The thumb bends to the palm
        thumb = j[f"finger1-3.{s}"] - (a + b + c) / 3
        return n if n @ thumb > 0 else -n

    # --- Saving ---

    def save(self):
        blob, parts = bytearray(), []
        lowest, highest = np.array([-1.0, -0.1, -0.6]), np.array([1.0, 1.95, 0.8])
        def put(array):
            while len(blob) % 4:
                blob.append(0)
            at = len(blob)
            blob.extend(array.tobytes())
            return at
        def places(p):
            return np.round((p - lowest) / (highest - lowest) * 65535).clip(0, 65535).astype(np.uint16)
        tables = {}
        for name, material, m in self.meshes:
            tables.setdefault(material, []).append(m)
        for material, meshes in tables.items():
            for m in meshes:
                m.setdefault("c", None)
            colored = any(m["c"] is not None for m in meshes)
            moving = any("m" in m for m in meshes)
            for m in meshes:
                m.pop("along", None), m.pop("arm", None)
                if m["c"] is None:
                    m.pop("c")
                if colored and "c" not in m:
                    m["c"] = np.ones((len(m["p"]), 3))
                if moving and "m" not in m:
                    m["m"] = np.zeros((len(m["p"]), len(MOVES), 3))
            m = join(meshes)
            order = np.argsort(-m["w"], 1)[:, :4]
            w = np.take_along_axis(m["w"], order, 1)
            w = w / w.sum(1, keepdims=True)
            q = np.floor(w * 255).astype(int)
            q[:, 0] += 255 - q.sum(1)
            faces = m["f"]
            entry = dict(material=material, points=len(m["p"]), corners=faces.size, p=put(places(m["p"])), n=put(np.round(unit(m["n"]) * 127).astype(np.int8)), uv=put(m["uv"].astype(np.float32)),
                         joints=put(order.astype(np.uint8)), weights=put(q.astype(np.uint8)), f=put(faces.astype(np.uint16 if len(m["p"]) < 65536 else np.uint32).ravel()), wide=len(m["p"]) >= 65536)
            if colored:
                entry["c"] = put((sk.screen(m["c"]) * 255 + 0.5).astype(np.uint8))
            if moving:
                entry["m"] = put(np.round(m["m"].transpose(1, 0, 2) / 0.06 * 32767).clip(-32767, 32767).astype(np.int16))
            parts.append(entry)
        hairs = []
        for s in self.strands:
            n, steps = s["lines"].shape[:2]
            entry = dict(kind=s["kind"], count=n, steps=steps, wide=s["wide"], color=s["color"], p=put(places(s["lines"])))
            if s["moves"] is not None:
                entry["m"] = put(np.round(s["moves"].transpose(1, 0, 2) / 0.06 * 32767).clip(-32767, 32767).astype(np.int16))
            hairs.append(entry)
        rest = {b: [round(float(x), 5) for x in v] for b, v in self.joints.items()}
        for s in "LR":
            for f in range(1, 6):
                rest[f"tip{f}.{s}"] = [round(float(x), 5) for x in self.base.tail(self.points, f"finger{f}-3.{s}")]
        head = dict(low=lowest.tolist(), high=highest.tolist(), bones=[[b, PARENTS[b]] for b in KEEP], joints=rest, moves=MOVES, reach=0.06,
                    palms={s: [round(float(x), 4) for x in self.palm(s)] for s in "LR"}, eyes={s: [*[round(float(x), 5) for x in c], round(r, 5)] for s, (c, r) in self.eyes.items()},
                    skull=[round(float(x), 5) for x in self.face["middle"]], top=round(float(self.crown), 4), parts=parts, hairs=hairs)
        text = json.dumps(head).encode()
        text += b" " * (-len(text) % 4)
        data = len(text).to_bytes(4, "little") + text + bytes(blob)
        (OUT / f"{self.slug}.bin").write_bytes(gzip.compress(data, 9, mtime=0))
        print(f"  {sum(p['corners'] for p in parts) // 3:,} triangles, {sum(h['count'] for h in hairs):,} hairs, {(OUT / f'{self.slug}.bin').stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    base = Base(sys.argv[1])
    for slug in sys.argv[2:] or PEOPLE:
        print(PEOPLE[slug]["name"])
        person = Person(base, slug)
        person.add_skin()
        person.add_hair()
        person.dress()
        person.save()
