// Follows light through the office, once. Called by bake.mjs.
//
//   cc -O3 -march=native -ffast-math -fopenmp bake.c -lm -o bake && ./bake scene.bin out.bin 160 320
//
// Every dot of the light map, and every point in the air, sends rays in all directions. A ray that hits
// something goes on from there, up to four times. At every stop it looks at a few lamps and at the sun.

#include <float.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct { float x, y, z; } V;
static inline V v(float x, float y, float z) { return (V){x, y, z}; }
static inline V add(V a, V b) { return v(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V sub(V a, V b) { return v(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V mul(V a, float s) { return v(a.x * s, a.y * s, a.z * s); }
static inline V times(V a, V b) { return v(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline V norm(V a) { return mul(a, 1.f / sqrtf(dot(a, a) + 1e-20f)); }

typedef struct { V a, e1, e2, n, color; float glow; } Tri;
typedef struct { V low, high; int left, count; } Node; // count > 0: triangles from left
typedef struct { V middle, along, side, color, face; float w, d; } Lamp;
typedef struct { V start, along, up, n; float lng, high; int x, y, w, h; } Region;

static Tri *tris; static Node *nodes; static int nodeCount, triCount;
static Lamp *lamps; static int lampCount;
static V sunWay, sunColor;
static int people = 1; // do people stop light? Not for the light in the air, because they stand in it themselves

typedef struct { uint32_t s; } Rng;
static inline float rnd(Rng *r) { r->s ^= r->s << 13; r->s ^= r->s >> 17; r->s ^= r->s << 5; return (r->s >> 8) * (1.f / 16777216.f); }
static uint32_t mixbits(uint32_t a) { a ^= a >> 16; a *= 0x7feb352d; a ^= a >> 15; a *= 0x846ca68b; a ^= a >> 16; return a ? a : 1; }

// --- Tree of boxes ---
static float axisOf(V p, int k) { return k == 0 ? p.x : k == 1 ? p.y : p.z; }
static V middleOf(const Tri *t) { return add(t->a, mul(add(t->e1, t->e2), 1.f / 3)); }
static void grow(V *low, V *high, V p) { low->x = fminf(low->x, p.x); low->y = fminf(low->y, p.y); low->z = fminf(low->z, p.z); high->x = fmaxf(high->x, p.x); high->y = fmaxf(high->y, p.y); high->z = fmaxf(high->z, p.z); }
static float areaOf(V low, V high) { V d = sub(high, low); return d.x < 0 ? 0 : d.x * d.y + d.y * d.z + d.z * d.x; }

static void split(int index, int from, int count) {
  Node *node = &nodes[index];
  V low = v(1e9, 1e9, 1e9), high = v(-1e9, -1e9, -1e9), cl = low, ch = high;
  for (int i = from; i < from + count; i++) {
    grow(&low, &high, tris[i].a); grow(&low, &high, add(tris[i].a, tris[i].e1)); grow(&low, &high, add(tris[i].a, tris[i].e2));
    grow(&cl, &ch, middleOf(&tris[i]));
  }
  node->low = low; node->high = high; node->left = from; node->count = count;
  if (count <= 3) return;
  float best = areaOf(low, high) * count; int bestAxis = -1, bestBin = 0;
  for (int k = 0; k < 3; k++) {
    float a = axisOf(cl, k), size = axisOf(ch, k) - a;
    if (size < 1e-5f) continue;
    V bl[16], bh[16]; int n[16] = {0};
    for (int i = 0; i < 16; i++) { bl[i] = v(1e9, 1e9, 1e9); bh[i] = v(-1e9, -1e9, -1e9); }
    for (int i = from; i < from + count; i++) {
      int b = (int)((axisOf(middleOf(&tris[i]), k) - a) / size * 15.99f);
      n[b]++; grow(&bl[b], &bh[b], tris[i].a); grow(&bl[b], &bh[b], add(tris[i].a, tris[i].e1)); grow(&bl[b], &bh[b], add(tris[i].a, tris[i].e2));
    }
    float right[16]; int rn[16]; V l = v(1e9, 1e9, 1e9), h = v(-1e9, -1e9, -1e9); int c = 0;
    for (int i = 15; i > 0; i--) { if (n[i]) { grow(&l, &h, bl[i]); grow(&l, &h, bh[i]); } c += n[i]; right[i] = areaOf(l, h) * c; rn[i] = c; }
    l = v(1e9, 1e9, 1e9); h = v(-1e9, -1e9, -1e9); c = 0;
    for (int i = 0; i < 15; i++) {
      if (n[i]) { grow(&l, &h, bl[i]); grow(&l, &h, bh[i]); } c += n[i];
      float cost = areaOf(l, h) * c + right[i + 1];
      if (c && rn[i + 1] && cost < best) { best = cost; bestAxis = k; bestBin = i; }
    }
  }
  if (bestAxis < 0) return;
  float a = axisOf(cl, bestAxis), size = axisOf(ch, bestAxis) - a;
  int i = from, j = from + count - 1;
  while (i <= j) {
    if ((int)((axisOf(middleOf(&tris[i]), bestAxis) - a) / size * 15.99f) <= bestBin) i++;
    else { Tri t = tris[i]; tris[i] = tris[j]; tris[j--] = t; }
  }
  int left = nodeCount; nodeCount += 2;
  node->left = left; node->count = 0;
  split(left, from, i - from); split(left + 1, i, from + count - i);
}

static inline float boxHit(const Node *n, V o, V inv, float far) {
  float x1 = (n->low.x - o.x) * inv.x, x2 = (n->high.x - o.x) * inv.x, y1 = (n->low.y - o.y) * inv.y, y2 = (n->high.y - o.y) * inv.y, z1 = (n->low.z - o.z) * inv.z, z2 = (n->high.z - o.z) * inv.z;
  float near = fmaxf(fmaxf(fminf(x1, x2), fminf(y1, y2)), fmaxf(fminf(z1, z2), 0)), end = fminf(fminf(fmaxf(x1, x2), fmaxf(y1, y2)), fminf(fmaxf(z1, z2), far));
  return near <= end ? near : 1e30f;
}

/** The first triangle on the way. Lamps are not in the way. any: one is enough. */
static int trace(V o, V d, float *far, int any) {
  V inv = v(1 / (fabsf(d.x) < 1e-9f ? 1e-9f : d.x), 1 / (fabsf(d.y) < 1e-9f ? 1e-9f : d.y), 1 / (fabsf(d.z) < 1e-9f ? 1e-9f : d.z));
  int stack[64], top = 0, hit = -1; stack[top++] = 0;
  while (top) {
    const Node *n = &nodes[stack[--top]];
    if (boxHit(n, o, inv, *far) > 1e29f) continue;
    if (n->count) {
      for (int i = n->left; i < n->left + n->count; i++) {
        const Tri *t = &tris[i];
        if (t->glow > 0 || (t->glow < 0 && !people)) continue;
        V p = cross(d, t->e2); float det = dot(t->e1, p);
        if (fabsf(det) < 1e-12f) continue;
        float f = 1 / det; V s = sub(o, t->a); float u = f * dot(s, p);
        if (u < -1e-5f || u > 1.00001f) continue;
        V q = cross(s, t->e1); float w = f * dot(d, q);
        if (w < -1e-5f || u + w > 1.00001f) continue;
        float at = f * dot(t->e2, q);
        if (at > 2e-4f && at < *far) { *far = at; hit = i; if (any) return hit; }
      }
    } else {
      float a = boxHit(&nodes[n->left], o, inv, *far), b = boxHit(&nodes[n->left + 1], o, inv, *far);
      if (a < b) { if (b < 1e29f) stack[top++] = n->left + 1; stack[top++] = n->left; }
      else { if (a < 1e29f) stack[top++] = n->left; if (b < 1e29f) stack[top++] = n->left + 1; }
    }
  }
  return hit;
}

/** Direct light of the lamps and the windows. Picks one, near lamps more often. way: where it came from. */
static V fromLamps(V p, V n, int flat, Rng *r, V *way) {
  float weight[1024], sum = 0;
  for (int i = 0; i < lampCount; i++) {
    V to = sub(lamps[i].middle, p); float d2 = dot(to, to);
    if (dot(to, lamps[i].face) > 0.6f) { weight[i] = 0; continue; } // behind it
    sum += (weight[i] = (lamps[i].color.x + lamps[i].color.y + lamps[i].color.z) * lamps[i].w * lamps[i].d / (d2 + 0.3f));
  }
  if (sum <= 0) return *way = v(0, 1, 0), v(0, 0, 0);
  float pick = rnd(r) * sum; int k = 0;
  while (k < lampCount - 1 && (pick -= weight[k]) >= 0) k++;
  if (weight[k] <= 0) return *way = v(0, 1, 0), v(0, 0, 0);
  const Lamp *l = &lamps[k];
  V at = add(l->middle, add(mul(l->along, (rnd(r) - 0.5f) * l->w), mul(l->side, (rnd(r) - 0.5f) * l->d)));
  V to = sub(at, p); float d2 = dot(to, to), d = sqrtf(d2); to = mul(to, 1 / d);
  float face = -dot(to, l->face), in = flat ? dot(to, n) : 1;
  *way = to;
  if (face <= 0 || in <= 0) return v(0, 0, 0);
  float far = d - 3e-3f;
  if (trace(p, to, &far, 1) >= 0) return v(0, 0, 0);
  return mul(l->color, face * in * l->w * l->d / fmaxf(d2, 0.004f) * sum / weight[k]);
}

static V fromSun(V p, V n, Rng *r) {
  V d = norm(add(sunWay, v((rnd(r) - 0.5f) * 0.03f, (rnd(r) - 0.5f) * 0.03f, (rnd(r) - 0.5f) * 0.03f)));
  float in = dot(d, n), far = 200;
  if (in <= 0 || trace(p, d, &far, 1) >= 0) return v(0, 0, 0);
  return mul(sunColor, in);
}

static V around(V n, Rng *r) { // more rays straight up than sideways
  float a = rnd(r) * 6.2831853f, z = rnd(r), s = sqrtf(z);
  V t = norm(fabsf(n.x) > 0.5f ? cross(n, v(0, 1, 0)) : cross(n, v(1, 0, 0))), b = cross(n, t);
  return norm(add(add(mul(t, cosf(a) * s), mul(b, sinf(a) * s)), mul(n, sqrtf(1 - z))));
}

/** The light that comes from one direction. back: did it hit the inside of something? */
static V radiance(V p, V d, Rng *r, int *back) {
  V sum = v(0, 0, 0), left = v(1, 1, 1);
  for (int step = 0; step < 4; step++) {
    float far = 1e9f; int hit = trace(p, d, &far, 0);
    if (hit < 0) return sum; // daylight comes from the windows, which are in the list of lamps
    const Tri *t = &tris[hit]; V n = t->n;
    if (dot(n, d) > 0) { if (step == 0) *back = 1; n = mul(n, -1); }
    p = add(add(p, mul(d, far)), mul(n, 1e-3f));
    V way, light = add(fromLamps(p, n, 1, r, &way), fromSun(p, n, r));
    left = times(left, t->color);
    sum = add(sum, times(left, mul(light, 0.31830989f)));
    d = around(n, r);
  }
  return sum;
}

static V clampv(V a, float m) { float top = fmaxf(a.x, fmaxf(a.y, a.z)); return top > m ? mul(a, m / top) : a; }

/** Fills dots without light from their neighbours. */
static void fill(float *map, uint8_t *ok, int w, int h, int times_) {
  float *copy = malloc(w * h * 12); uint8_t *next = malloc(w * h);
  for (int k = 0; k < times_; k++) {
    memcpy(copy, map, w * h * 12); memcpy(next, ok, w * h);
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
      if (ok[y * w + x]) continue;
      float s[3] = {0}; int n = 0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        int a = x + i, b = y + j; if (a < 0 || b < 0 || a >= w || b >= h || !ok[b * w + a]) continue;
        for (int c = 0; c < 3; c++) s[c] += map[(b * w + a) * 3 + c];
        n++;
      }
      if (n) { for (int c = 0; c < 3; c++) copy[(y * w + x) * 3 + c] = s[c] / n; next[y * w + x] = 1; }
    }
    memcpy(map, copy, w * h * 12); memcpy(ok, next, w * h);
  }
  free(copy); free(next);
}

/** Takes away noise, but keeps edges between light and dark. */
static void smooth(float *map, const uint8_t *ok, int w, int h, int reach, float edge) {
  float *copy = malloc(w * h * 12); memcpy(copy, map, w * h * 12);
  #pragma omp parallel for
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
    int here = y * w + x; if (!ok[here]) continue;
    float s[3] = {0}, sum = 0, me = copy[here * 3 + 1];
    for (int j = -reach; j <= reach; j++) for (int i = -reach; i <= reach; i++) {
      int a = x + i, b = y + j; if (a < 0 || b < 0 || a >= w || b >= h || !ok[b * w + a]) continue;
      const float *o = &copy[(b * w + a) * 3]; float diff = (o[1] - me) / (edge * (me + 0.15f));
      float weight = expf(-(i * i + j * j) / (0.5f * reach * reach + 0.1f) - diff * diff);
      for (int c = 0; c < 3; c++) s[c] += o[c] * weight;
      sum += weight;
    }
    for (int c = 0; c < 3; c++) map[here * 3 + c] = s[c] / sum;
  }
  free(copy);
}

static uint8_t tile[64][64]; static int tw, th;
static int onFloor(V p) { int x = (int)floorf(p.x), z = (int)floorf(p.z); return x >= 0 && z >= 0 && x < tw && z < th && tile[z][x]; }

static float *in; static float next(void) { return *in++; }
static V nextV(void) { V a; a.x = next(); a.y = next(); a.z = next(); return a; }

int main(int argc, char **argv) {
  if (argc < 5) return fprintf(stderr, "scene.bin out.bin rays-per-dot rays-in-the-air\n"), 1;
  FILE *f = fopen(argv[1], "rb"); fseek(f, 0, SEEK_END); long size = ftell(f); rewind(f);
  in = malloc(size); if (fread(in, 1, size, f) != (size_t)size) return 1; fclose(f);
  int dots = atoi(argv[3]), air = atoi(argv[4]);
  triCount = (int)next(); lampCount = (int)next(); int regions = (int)next(), wide = (int)next(), high = (int)next();
  int nx = (int)next(), ny = (int)next(), nz = (int)next(); V start = nextV(); float cell = next();
  sunWay = norm(nextV()); sunColor = nextV();
  tw = (int)next(); th = (int)next(); for (int z = 0; z < th; z++) for (int x = 0; x < tw; x++) tile[z][x] = next() > 0;
  tris = malloc(sizeof(Tri) * triCount); int kept = 0;
  for (int i = 0; i < triCount; i++) {
    Tri t; t.a = nextV(); V b = nextV(), c = nextV(); t.color = nextV(); t.glow = next();
    t.e1 = sub(b, t.a); t.e2 = sub(c, t.a); V n = cross(t.e1, t.e2); if (dot(n, n) < 1e-16f) continue;
    t.n = norm(n); tris[kept++] = t;
  }
  triCount = kept;
  lamps = malloc(sizeof(Lamp) * lampCount);
  for (int i = 0; i < lampCount; i++) { Lamp *l = &lamps[i]; l->middle = nextV(); l->along = nextV(); l->side = nextV(); l->color = nextV(); l->w = next(); l->d = next(); l->face = nextV(); }
  Region *region = malloc(sizeof(Region) * regions);
  for (int i = 0; i < regions; i++) { Region *g = &region[i]; g->start = nextV(); g->along = nextV(); g->up = nextV(); g->lng = next(); g->high = next(); g->x = next(); g->y = next(); g->w = next(); g->h = next(); g->n = norm(cross(g->along, g->up)); }
  nodes = malloc(sizeof(Node) * triCount * 2); nodeCount = 1; split(0, 0, triCount);
  fprintf(stderr, "%d triangles, %d lamps, %d regions, %d x %d\n", triCount, lampCount, regions, wide, high);

  float *map = calloc(wide * high, 12);
  for (int k = 0; k < regions; k++) {
    Region *g = &region[k]; int n = g->w * g->h;
    float *direct = calloc(n, 12), *bounced = calloc(n, 12); uint8_t *ok = calloc(n, 1);
    #pragma omp parallel for schedule(dynamic, 2)
    for (int y = 0; y < g->h; y++) for (int x = 0; x < g->w; x++) {
      Rng r = {mixbits(k * 7919 + y * 104729 + x * 31 + 5)}; for (int i = 0; i < 4; i++) rnd(&r);
      V p = add(g->start, add(mul(g->along, g->lng * fmaxf(0.004f, fminf(0.996f, x / (float)(g->w - 1)))), mul(g->up, g->high * fmaxf(0.004f, fminf(0.996f, y / (float)(g->h - 1))))));
      p = add(p, mul(g->n, 2.5e-3f));
      if (g->lng > 20) { // the floor and the ceiling of all rooms: stay inside the rooms
        const float e = 0.015f; V c[5] = {p, add(p, v(e, 0, e)), add(p, v(-e, 0, e)), add(p, v(e, 0, -e)), add(p, v(-e, 0, -e))}; int c0 = -1;
        for (int q = 1; q < 5; q++) if (onFloor(c[q])) { c0 = q; break; }
        if (c0 < 0) continue;
        if (!onFloor(c[1]) || !onFloor(c[2]) || !onFloor(c[3]) || !onFloor(c[4])) p = c[c0];
      }
      V a = v(0, 0, 0), b = a; int inside = 0, i;
      for (i = 0; i < dots; i++) {
        V way; a = add(a, clampv(fromLamps(p, g->n, 1, &r, &way), 60)); a = add(a, clampv(fromLamps(p, g->n, 1, &r, &way), 60));
        b = add(b, clampv(radiance(p, around(g->n, &r), &r, &inside), 7));
        if (i == 23 && a.x + b.x < 1e-4f) break; // under something that stands on the floor
      }
      if (i < dots) continue;
      int at = y * g->w + x; ok[at] = 1;
      direct[at * 3] = a.x / dots / 2; direct[at * 3 + 1] = a.y / dots / 2; direct[at * 3 + 2] = a.z / dots / 2;
      bounced[at * 3] = b.x * 3.1415927f / dots; bounced[at * 3 + 1] = b.y * 3.1415927f / dots; bounced[at * 3 + 2] = b.z * 3.1415927f / dots;
    }
    smooth(direct, ok, g->w, g->h, 1, 0.5f); smooth(bounced, ok, g->w, g->h, 3, 0.45f); smooth(bounced, ok, g->w, g->h, 2, 0.4f);
    for (int i = 0; i < n * 3; i++) direct[i] += bounced[i];
    fill(direct, ok, g->w, g->h, 3);
    for (int y = 0; y < g->h; y++) memcpy(&map[((g->y + y) * wide + g->x) * 3], &direct[y * g->w * 3], g->w * 12);
    free(direct); free(bounced); free(ok);
    if (k % 60 == 0) fprintf(stderr, "region %d of %d\n", k, regions);
  }

  people = 0;
  int cells = nx * ny * nz; float *color = calloc(cells, 12), *ways = calloc(cells, 12); uint8_t *ok = calloc(cells, 1);
  #pragma omp parallel for schedule(dynamic, 4) collapse(2)
  for (int z = 0; z < nz; z++) for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) {
    Rng r = {mixbits(z * 83492791 + y * 19349663 + x * 73856093 + 11)}; for (int i = 0; i < 4; i++) rnd(&r);
    V p = add(start, v(x * cell, y * cell, z * cell)), sum = v(0, 0, 0), dir = v(0, 0, 0); int behind = 0, i;
    for (i = 0; i < air; i++) {
      float u = rnd(&r) * 2 - 1, a = rnd(&r) * 6.2831853f, s = sqrtf(1 - u * u); V d = v(cosf(a) * s, u, sinf(a) * s); int back = 0;
      V l = clampv(radiance(p, d, &r, &back), 7); behind += back;
      if (i == 40 && behind > 14) break;
      l = mul(l, 12.566371f); sum = add(sum, mul(l, 0.25f)); dir = add(dir, mul(d, (l.x + l.y + l.z) / 3 * 0.5f));
      V way, lamp = clampv(fromLamps(p, d, 0, &r, &way), 60); sum = add(sum, mul(lamp, 0.25f)); dir = add(dir, mul(way, (lamp.x + lamp.y + lamp.z) / 3 * 0.5f));
    }
    if (i < air) continue;
    int at = (z * ny + y) * nx + x; ok[at] = 1; float grey = (sum.x + sum.y + sum.z) / 3 + 1e-6f;
    color[at * 3] = sum.x / air; color[at * 3 + 1] = sum.y / air; color[at * 3 + 2] = sum.z / air;
    ways[at * 3] = dir.x / grey; ways[at * 3 + 1] = dir.y / grey; ways[at * 3 + 2] = dir.z / grey;
  }
  // Points inside furniture and walls take the light of their neighbours
  for (int k = 0; k < 4; k++) {
    uint8_t *was = malloc(cells); memcpy(was, ok, cells);
    for (int z = 0; z < nz; z++) for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) {
      int at = (z * ny + y) * nx + x, n = 0; if (was[at]) continue; float s[6] = {0};
      for (int c = 0; c < 27; c++) {
        int a = x + c % 3 - 1, b = y + c / 3 % 3 - 1, e = z + c / 9 - 1, o = (e * ny + b) * nx + a;
        if (a < 0 || b < 0 || e < 0 || a >= nx || b >= ny || e >= nz || !was[o]) continue;
        for (int i = 0; i < 3; i++) { s[i] += color[o * 3 + i]; s[i + 3] += ways[o * 3 + i]; } n++;
      }
      if (n) { for (int i = 0; i < 3; i++) { color[at * 3 + i] = s[i] / n; ways[at * 3 + i] = s[i + 3] / n; } ok[at] = 1; }
    }
    free(was);
  }
  f = fopen(argv[2], "wb"); fwrite(map, 12, wide * high, f); fwrite(color, 12, cells, f); fwrite(ways, 12, cells, f); fclose(f);
  return 0;
}
