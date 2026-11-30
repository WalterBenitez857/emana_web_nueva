const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
const segment = (t, a, b) => smooth((t - a) / (b - a));
const TAU = Math.PI * 2;
let seed = 19;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
function rgb(h) {
  if (Array.isArray(h)) return h;
  h = h.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ];
}
const V = {
  add: (a, b) => a.map((v, i) => v + b[i]),
  sub: (a, b) => a.map((v, i) => v - b[i]),
  mul: (a, s) => a.map((v) => v * s),
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  len: (a) => Math.hypot(...a),
  norm(a) {
    return this.mul(a, 1 / (this.len(a) || 1));
  },
};
const M = {
  identity: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul(a, b) {
    const o = new Array(16).fill(0);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++)
        for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    return o;
  },
  trs(p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
    let [x, y, z] = r,
      cx = Math.cos(x),
      sx = Math.sin(x),
      cy = Math.cos(y),
      sy = Math.sin(y),
      cz = Math.cos(z),
      sz = Math.sin(z);
    const rx = [1, 0, 0, 0, 0, cx, sx, 0, 0, -sx, cx, 0, 0, 0, 0, 1],
      ry = [cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1],
      rz = [cz, sz, 0, 0, -sz, cz, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    let m = this.mul(rz, this.mul(ry, rx));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) m[i * 4 + j] *= s[i];
    m[12] = p[0];
    m[13] = p[1];
    m[14] = p[2];
    return m;
  },
  look(eye, target) {
    const z = V.norm(V.sub(eye, target)),
      x = V.norm(V.cross([0, 1, 0], z)),
      y = V.cross(z, x);
    return [
      x[0],
      y[0],
      z[0],
      0,
      x[1],
      y[1],
      z[1],
      0,
      x[2],
      y[2],
      z[2],
      0,
      -V.dot(x, eye),
      -V.dot(y, eye),
      -V.dot(z, eye),
      1,
    ];
  },
  ortho(l, r, b, t, n = 0.1, f = 100) {
    return [
      2 / (r - l),
      0,
      0,
      0,
      0,
      2 / (t - b),
      0,
      0,
      0,
      0,
      -2 / (f - n),
      0,
      -(r + l) / (r - l),
      -(t + b) / (t - b),
      -(f + n) / (f - n),
      1,
    ];
  },
  point(m, v) {
    const [x, y, z] = v,
      w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [
      (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
      (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
      (m[2] * x + m[6] * y + m[10] * z + m[14]) / w,
    ];
  },
};
// Geometry builders. Everything is real mesh geometry, not a prerendered image.
class Geo {
  constructor() {
    this.data = [];
  }
  vertex(p, n, c) {
    this.data.push(...p, ...n, ...rgb(c));
  }
  tri(a, b, c, color, n) {
    n = n || V.norm(V.cross(V.sub(b, a), V.sub(c, a)));
    this.vertex(a, n, color);
    this.vertex(b, n, color);
    this.vertex(c, n, color);
    return this;
  }
  quad(a, b, c, d, color, n) {
    this.tri(a, b, c, color, n);
    this.tri(a, c, d, color, n);
    return this;
  }
  box(c, s, color) {
    let [x, y, z] = c,
      [a, b, d] = s.map((v) => v / 2);
    this.quad(
      [x - a, y - b, z + d],
      [x + a, y - b, z + d],
      [x + a, y + b, z + d],
      [x - a, y + b, z + d],
      color,
      [0, 0, 1],
    );
    this.quad(
      [x + a, y - b, z - d],
      [x - a, y - b, z - d],
      [x - a, y + b, z - d],
      [x + a, y + b, z - d],
      color,
      [0, 0, -1],
    );
    this.quad(
      [x + a, y - b, z + d],
      [x + a, y - b, z - d],
      [x + a, y + b, z - d],
      [x + a, y + b, z + d],
      color,
      [1, 0, 0],
    );
    this.quad(
      [x - a, y - b, z - d],
      [x - a, y - b, z + d],
      [x - a, y + b, z + d],
      [x - a, y + b, z - d],
      color,
      [-1, 0, 0],
    );
    this.quad(
      [x - a, y + b, z + d],
      [x + a, y + b, z + d],
      [x + a, y + b, z - d],
      [x - a, y + b, z - d],
      color,
      [0, 1, 0],
    );
    this.quad(
      [x - a, y - b, z - d],
      [x + a, y - b, z - d],
      [x + a, y - b, z + d],
      [x - a, y - b, z + d],
      color,
      [0, -1, 0],
    );
    return this;
  }
  cylinder(a, b, r, rt = r, color = "#b7c5c9", n = 32, caps = true) {
    const axis = V.norm(V.sub(b, a));
    let u = V.norm(V.cross(Math.abs(axis[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], axis)),
      v = V.cross(axis, u);
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * TAU,
        t1 = ((i + 1) / n) * TAU,
        d0 = V.add(V.mul(u, Math.cos(t0)), V.mul(v, Math.sin(t0))),
        d1 = V.add(V.mul(u, Math.cos(t1)), V.mul(v, Math.sin(t1))),
        p0 = V.add(a, V.mul(d0, r)),
        p1 = V.add(a, V.mul(d1, r)),
        p2 = V.add(b, V.mul(d1, rt)),
        p3 = V.add(b, V.mul(d0, rt));
      let slope = (r - rt) / (V.len(V.sub(b, a)) || 1),
        n0 = V.norm(V.add(d0, V.mul(axis, slope))),
        n1 = V.norm(V.add(d1, V.mul(axis, slope)));
      this.vertex(p0, n0, color);
      this.vertex(p1, n1, color);
      this.vertex(p2, n1, color);
      this.vertex(p0, n0, color);
      this.vertex(p2, n1, color);
      this.vertex(p3, n0, color);
      if (caps) {
        this.tri(a, p1, p0, color, V.mul(axis, -1));
        this.tri(b, p3, p2, color, axis);
      }
    }
    return this;
  }
  cyl(y0, y1, r, color = "#b7c5c9", n = 48, x = 0, z = 0, rt = r) {
    return this.cylinder([x, y0, z], [x, y1, z], r, rt, color, n);
  }
  tube(y0, y1, ro, ri, color = "#a5b7bd", start = 0, end = TAU, n = 48, x = 0, z = 0) {
    for (let i = 0; i < n; i++) {
      const a = start + ((end - start) * i) / n,
        b = start + ((end - start) * (i + 1)) / n,
        n0 = [Math.cos(a), 0, Math.sin(a)],
        n1 = [Math.cos(b), 0, Math.sin(b)],
        p = (r, y, t) => [x + r * Math.cos(t), y, z + r * Math.sin(t)];
      for (const [r, sign] of [
        [ro, 1],
        [ri, -1],
      ]) {
        const a0 = p(r, y0, a),
          a1 = p(r, y0, b),
          a2 = p(r, y1, b),
          a3 = p(r, y1, a);
        for (const [pos, norm] of [
          [a0, n0],
          [a1, n1],
          [a2, n1],
          [a0, n0],
          [a2, n1],
          [a3, n0],
        ])
          this.vertex(pos, V.mul(norm, sign), color);
      }
      this.quad(p(ro, y1, a), p(ro, y1, b), p(ri, y1, b), p(ri, y1, a), color, [0, 1, 0]);
      this.quad(p(ri, y0, a), p(ri, y0, b), p(ro, y0, b), p(ro, y0, a), color, [0, -1, 0]);
    }
    if (end - start < TAU - 0.01) {
      for (const t of [start, end])
        this.quad(
          [x + ro * Math.cos(t), y0, z + ro * Math.sin(t)],
          [x + ri * Math.cos(t), y0, z + ri * Math.sin(t)],
          [x + ri * Math.cos(t), y1, z + ri * Math.sin(t)],
          [x + ro * Math.cos(t), y1, z + ro * Math.sin(t)],
          color,
        );
    }
    return this;
  }
  sphere(c, r, color = "#8caaa2", n = 12, m = 8, scale = [1, 1, 1]) {
    const pos = (a, b) => [
      c[0] + r * Math.sin(a) * Math.cos(b) * scale[0],
      c[1] + r * Math.cos(a) * scale[1],
      c[2] + r * Math.sin(a) * Math.sin(b) * scale[2],
    ];
    for (let i = 0; i < m; i++)
      for (let j = 0; j < n; j++) {
        let a = (i / m) * Math.PI,
          b = ((i + 1) / m) * Math.PI,
          t = (j / n) * TAU,
          s = ((j + 1) / n) * TAU;
        const points = [pos(a, t), pos(b, t), pos(b, s), pos(a, t), pos(b, s), pos(a, s)];
        for (const p of points) {
          const normal = V.norm(p.map((v, k) => (v - c[k]) / (scale[k] * scale[k])));
          this.vertex(p, normal, color);
        }
      }
    return this;
  }
  torus(center, R, r, color = "#beced0", n = 40, m = 8) {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const p = (a, b) => [
            center[0] + (R + r * Math.cos(b)) * Math.cos(a),
            center[1] + r * Math.sin(b),
            center[2] + (R + r * Math.cos(b)) * Math.sin(a),
          ],
          q = [
            [(i / n) * TAU, (j / m) * TAU],
            [((i + 1) / n) * TAU, (j / m) * TAU],
            [((i + 1) / n) * TAU, ((j + 1) / m) * TAU],
            [(i / n) * TAU, ((j + 1) / m) * TAU],
          ];
        for (const k of [0, 1, 2, 0, 2, 3]) {
          let [a, b] = q[k];
          this.vertex(
            p(a, b),
            [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)],
            color,
          );
        }
      }
    return this;
  }
  path(points, r, color = "#2b7e90", n = 16) {
    let prev = null,
      prevNormals = null,
      oldU = null;
    for (let i = 0; i < points.length; i++) {
      const t = V.norm(
        V.sub(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]),
      );
      let u = oldU
        ? V.norm(V.sub(oldU, V.mul(t, V.dot(oldU, t))))
        : V.norm(V.cross(Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t));
      if (V.len(u) < 0.1) u = V.norm(V.cross([0, 0, 1], t));
      let v = V.cross(t, u),
        ring = [],
        normals = [];
      for (let j = 0; j <= n; j++) {
        const a = (j / n) * TAU,
          no = V.add(V.mul(u, Math.cos(a)), V.mul(v, Math.sin(a)));
        ring.push(V.add(points[i], V.mul(no, r)));
        normals.push(no);
      }
      if (prev)
        for (let j = 0; j < n; j++) {
          for (const [p, no] of [
            [prev[j], prevNormals[j]],
            [prev[j + 1], prevNormals[j + 1]],
            [ring[j + 1], normals[j + 1]],
            [prev[j], prevNormals[j]],
            [ring[j + 1], normals[j + 1]],
            [ring[j], normals[j]],
          ])
            this.vertex(p, no, color);
        }
      prev = ring;
      prevNormals = normals;
      oldU = u;
    }
    return this;
  }
  extrude(poly, y0, y1, color) {
    const idx = triangulate(poly);
    for (const [a, b, c] of idx) {
      this.tri(
        [poly[a][0], y1, poly[a][1]],
        [poly[b][0], y1, poly[b][1]],
        [poly[c][0], y1, poly[c][1]],
        color,
        [0, 1, 0],
      );
      this.tri(
        [poly[c][0], y0, poly[c][1]],
        [poly[b][0], y0, poly[b][1]],
        [poly[a][0], y0, poly[a][1]],
        color,
        [0, -1, 0],
      );
    }
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length],
        d = V.norm(
          poly.reduce(
            (s, p, j) =>
              s + p[0] * poly[(j + 1) % poly.length][1] - poly[(j + 1) % poly.length][0] * p[1],
            0,
          ) > 0
            ? [b[1] - a[1], 0, a[0] - b[0]]
            : [a[1] - b[1], 0, b[0] - a[0]],
        );
      this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], color, d);
    }
    return this;
  }
  build() {
    return { array: new Float32Array(this.data), count: this.data.length / 9 };
  }
}
function triangulate(poly) {
  let ids = poly.map((_, i) => i),
    out = [];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let area = poly.reduce(
    (s, p, i) => s + p[0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * p[1],
    0,
  );
  if (area < 0) ids.reverse();
  let guard = 0;
  while (ids.length > 3 && guard++ < 500) {
    let found = false;
    for (let j = 0; j < ids.length; j++) {
      let a = ids[(j + ids.length - 1) % ids.length],
        b = ids[j],
        c = ids[(j + 1) % ids.length];
      if (cross(poly[a], poly[b], poly[c]) <= 1e-8) continue;
      let inside = ids.some(
        (i) =>
          i !== a &&
          i !== b &&
          i !== c &&
          cross(poly[a], poly[b], poly[i]) >= -1e-8 &&
          cross(poly[b], poly[c], poly[i]) >= -1e-8 &&
          cross(poly[c], poly[a], poly[i]) >= -1e-8,
      );
      if (!inside) {
        out.push([a, b, c]);
        ids.splice(j, 1);
        found = true;
        break;
      }
    }
    if (!found) break;
  }
  if (ids.length === 3) out.push(ids);
  return out;
}
function curve(points, sub = 8) {
  let out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)],
      p1 = points[i],
      p2 = points[i + 1],
      p3 = points[Math.min(points.length - 1, i + 2)];
    for (let j = 0; j < sub; j++) {
      const t = j / sub,
        t2 = t * t,
        t3 = t2 * t;
      out.push(
        p1.map(
          (_, k) =>
            0.5 *
            (2 * p1[k] +
              (-p0[k] + p2[k]) * t +
              (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
              (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3),
        ),
      );
    }
  }
  out.push(points.at(-1));
  return out;
}
function pathPoint(path, u) {
  u = clamp(u);
  let a = (path.length - 1) * u,
    i = Math.floor(a),
    t = a - i;
  return path[Math.min(i, path.length - 1)].map((v, k) =>
    lerp(v, path[Math.min(i + 1, path.length - 1)][k], t),
  );
}

export const mesh = (g, kind = 0, more = {}) => ({
  g: g instanceof Geo ? g.build() : g,
  kind,
  p: [0, 0, 0],
  r: [0, 0, 0],
  s: [1, 1, 1],
  alpha: 1,
  ...more,
});
export { clamp, lerp, smooth, segment, TAU, rand, rgb, V, M, Geo, curve, pathPoint };
