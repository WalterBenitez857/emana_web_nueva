import { INSTALLATION } from "./data/installation.js";
import { PARTS } from "./data/pump-parts.js";
import rigMarkup from "./sections/rig.html?raw";
import energyMarkup from "./sections/energy.html?raw";
import "./explorers.css";
import { createEmanaRig } from "./models/emana-rig.js";
import { mountExplorers } from "./viewers/explorers.js";
const views = ["pozo", "maquina", "bomba", "solar"];
const requestedView = new URLSearchParams(location.search).get("vista");
const currentView = views.includes(requestedView) ? requestedView : "pozo";
document.documentElement.dataset.visor = currentView;
document.querySelector("body > .skip").href = "#" +
  { pozo: "experiencia", maquina: "maquina", bomba: "bomba", solar: "energia" }[currentView];
document.querySelector("#proceso").insertAdjacentHTML("beforebegin", rigMarkup);
document.querySelector("#detalles").insertAdjacentHTML("beforebegin", energyMarkup);
import {
  clamp,
  lerp,
  smooth,
  segment,
  TAU,
  rand,
  rgb,
  V,
  M,
  Geo,
  curve,
  pathPoint,
  mesh,
} from "./engine/geometry.js";
/* Emana · Del subsuelo a la canilla
 * Frontend autónomo: HTML, CSS y WebGL nativo. Sin CDN, paquetes ni servicios externos.
 * Todas las medidas de geometría son unidades visuales, NO medidas de fabricación.
 */
("use strict");
(() => {
  const $ = (s) => document.querySelector(s),
    $$ = (s) => [...document.querySelectorAll(s)];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const VERT = `attribute vec3 aPosition;attribute vec3 aNormal;attribute vec3 aColor;
uniform mat4 uModel;uniform mat4 uVP;uniform vec3 uInvScale;
varying vec3 vWorld;varying vec3 vNormal;varying vec3 vColor;
void main(){vec4 w=uModel*vec4(aPosition,1.0);vWorld=w.xyz;vNormal=normalize(mat3(uModel)*(aNormal*uInvScale));vColor=aColor;gl_Position=uVP*w;}`;
  const FRAG = `precision highp float;
varying vec3 vWorld;varying vec3 vNormal;varying vec3 vColor;
uniform vec3 uEye;uniform float uKind;uniform float uAlpha;uniform float uHighlight;uniform vec2 uClip;
float hash(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
vec2 hash2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
vec3 rock(vec2 p){
 vec2 i=floor(p),f=fract(p);float one=8.0,two=8.0,id=0.0;
 for(int y=-1;y<=1;y++){for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y));vec2 h=hash2(i+g);vec2 r=g+.16+.68*h-f;float d=dot(r,r);if(d<one){two=one;one=d;id=h.x;}else if(d<two){two=d;}}}
 return vec3(one,two-one,id);
}
void main(){if(vWorld.y<uClip.x||vWorld.y>uClip.y)discard;vec3 n=normalize(vNormal);vec3 view=normalize(uEye-vWorld);vec3 light=normalize(vec3(-.6,.85,1.2));float diff=max(dot(n,light),0.);float back=max(dot(n,normalize(vec3(.9,.5,-.7))),0.);vec3 col=vColor;float shade=.53+.40*diff+.13*back;
 if(uKind>1.5&&uKind<2.5){float f=hash(floor(vWorld*145.));float b=hash(floor(vWorld*17.));float strata=sin(vWorld.y*38.+sin(vWorld.x*3.)*.9+vWorld.z*1.4);col*=.83+f*.23+b*.13+strata*.025;}
 if(uKind>4.5&&uKind<5.5){
 vec2 uv=abs(n.z)>.45?vWorld.xy:vWorld.zy;uv*=vec2(3.25,3.7);uv+=vec2(sin(uv.y*1.2)*.16,sin(uv.x*.8)*.12);
 vec3 r=rock(uv);float seam=smoothstep(.004,.075,r.y);float grain=hash(floor(vWorld*165.));
 col*=mix(.23,1.0,seam)*(.80+r.z*.33)+grain*.10;col+=vec3(.14,.14,.12)*pow(max(0.,1.0-r.x*2.2),7.)*.16;
 }
 vec3 result=col*shade;
 if(uKind>.5&&uKind<1.5){vec3 ref=reflect(-view,n);float band=pow(abs(sin(ref.x*3.0+ref.z*1.3+.8)),8.);float band2=pow(max(0.,dot(ref,normalize(vec3(-.6,1.,.7)))),16.);float sp=pow(max(0.,dot(n,normalize(light+view))),85.);result=col*(.24+.18*diff)+vec3(.77,.83,.85)*(.17+band*.52)+vec3(1.,.99,.91)*band2*.36+vec3(1.)*sp*.65;float brush=sin(vWorld.y*1700.)*.007;result+=brush;}
 if(uKind>2.5&&uKind<3.5){float fres=pow(1.-max(dot(n,view),0.),3.);result=col*(.75+.3*diff)+vec3(.2,.5,.55)*fres*.25;}
 if(uKind>3.5&&uKind<4.5)result=col;
 result=mix(result,vec3(.19,.80,.87),uHighlight*.43);
 gl_FragColor=vec4(pow(max(result,vec3(0.)),vec3(.96)),uAlpha);
}`;
  class Renderer {
    constructor(
      canvas,
      { dark = false, height = 10.5, yaw = 0.36, pitch = 0.22, target = [0, 0.1, 0] } = {},
    ) {
      this.canvas = canvas;
      this.dark = dark;
      this.height = height;
      this.goalHeight = height;
      this.yaw = yaw;
      this.pitch = pitch;
      this.target = [...target];
      this.goalTarget = [...target];
      this.dragged = false;
      this.enabled = true;
      const gl =
        canvas.getContext("webgl", {
          alpha: true,
          antialias: true,
          powerPreference: "low-power",
          preserveDrawingBuffer: true,
        }) || canvas.getContext("experimental-webgl");
      if (!gl) throw new Error("WebGL no disponible");
      this.gl = gl;
      const sh = (type, src) => {
        let s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      this.program = gl.createProgram();
      gl.attachShader(this.program, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(this.program, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(this.program);
      if (!gl.getProgramParameter(this.program, gl.LINK_STATUS))
        throw new Error(gl.getProgramInfoLog(this.program));
      gl.useProgram(this.program);
      this.attr = {};
      for (const name of ["aPosition", "aNormal", "aColor"])
        this.attr[name] = gl.getAttribLocation(this.program, name);
      this.u = {};
      for (const name of [
        "uModel",
        "uVP",
        "uEye",
        "uKind",
        "uAlpha",
        "uHighlight",
        "uClip",
        "uInvScale",
      ])
        this.u[name] = gl.getUniformLocation(this.program, name);
      this.buffers = new Map();
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.CULL_FACE);
      this.attach();
      canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        this.enabled = false;
        showFallback(canvas.id);
      });
      canvas.addEventListener("webglcontextrestored", () =>
        toast("La vista 3D se recuperó. Recargá la página para reiniciarla."),
      );
    }
    attach() {
      const c = this.canvas;
      let active = null,
        last = [0, 0],
        total = 0,
        pinch = 0,
        pointers = new Map();
      c.addEventListener("pointerdown", (e) => {
        if (e.button > 0) return;
        active = e.pointerId;
        pointers.set(e.pointerId, [e.clientX, e.clientY]);
        last = [e.clientX, e.clientY];
        total = 0;
        this.dragged = false;
        c.setPointerCapture(e.pointerId);
        c.classList.add("dragging");
      });
      c.addEventListener("pointermove", (e) => {
        if (!pointers.has(e.pointerId)) return;
        pointers.set(e.pointerId, [e.clientX, e.clientY]);
        if (pointers.size === 2) {
          let p = [...pointers.values()],
            d = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]);
          if (pinch) this.goalHeight = clamp((this.goalHeight * pinch) / d, 3, 17);
          pinch = d;
          this.dragged = true;
          return;
        }
        let dx = e.clientX - last[0],
          dy = e.clientY - last[1];
        total += Math.abs(dx) + Math.abs(dy);
        if (e.pointerType === "touch" && Math.abs(dy) > Math.abs(dx) * 1.8 && total < 18) return;
        this.yaw -= dx * 0.006;
        this.pitch = clamp(this.pitch + dy * 0.003, -0.07, 0.7);
        this.dragged = total > 5;
        last = [e.clientX, e.clientY];
      });
      const up = (e) => {
        pointers.delete(e.pointerId);
        if (!pointers.size) {
          active = null;
          pinch = 0;
          c.classList.remove("dragging");
        }
        if (c.hasPointerCapture(e.pointerId)) c.releasePointerCapture(e.pointerId);
      };
      c.addEventListener("pointerup", up);
      c.addEventListener("pointercancel", up);
      c.addEventListener("keydown", (e) => {
        let handled = true;
        switch (e.key) {
          case "ArrowLeft":
            this.yaw += 0.12;
            break;
          case "ArrowRight":
            this.yaw -= 0.12;
            break;
          case "ArrowUp":
            this.pitch = clamp(this.pitch + 0.08, -0.07, 0.7);
            break;
          case "ArrowDown":
            this.pitch = clamp(this.pitch - 0.08, -0.07, 0.7);
            break;
          case "+":
          case "=":
            this.goalHeight = clamp(this.goalHeight * 0.85, 3, 17);
            break;
          case "-":
            this.goalHeight = clamp(this.goalHeight / 0.85, 3, 17);
            break;
          default:
            handled = false;
        }
        if (handled) e.preventDefault();
      });
      // Normal scroll remains page scroll. Zoom is explicit, or Ctrl + wheel.
      c.addEventListener(
        "wheel",
        (e) => {
          if (e.ctrlKey) {
            e.preventDefault();
            this.goalHeight = clamp(this.goalHeight * Math.exp(e.deltaY * 0.001), 3, 17);
          }
        },
        { passive: false },
      );
    }
    project(p) {
      if (!this.vp) return [-1000, -1000];
      const v = M.point(this.vp, p);
      return [(v[0] * 0.5 + 0.5) * this.cssW, (-v[1] * 0.5 + 0.5) * this.cssH, v[2]];
    }
    render(objects, dt) {
      if (!this.enabled) return;
      const gl = this.gl,
        c = this.canvas,
        w = c.clientWidth,
        h = c.clientHeight;
      if (!w || !h) return;
      this.cssW = w;
      this.cssH = h;
      const dpr = Math.min(devicePixelRatio || 1, w < 500 ? 1.5 : 1.65);
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
        gl.viewport(0, 0, c.width, c.height);
      }
      let k = 1 - Math.exp(-dt * 7);
      this.height = lerp(this.height, this.goalHeight, k);
      this.target = this.target.map((v, i) => lerp(v, this.goalTarget[i], k));
      this.eye = V.add(this.target, [
        Math.sin(this.yaw) * Math.cos(this.pitch) * 25,
        Math.sin(this.pitch) * 25,
        Math.cos(this.yaw) * Math.cos(this.pitch) * 25,
      ]);
      const vh = this.height,
        vw = (vh * w) / h;
      this.vp = M.mul(M.ortho(-vw / 2, vw / 2, -vh / 2, vh / 2), M.look(this.eye, this.target));
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.program);
      gl.uniformMatrix4fv(this.u.uVP, false, this.vp);
      gl.uniform3fv(this.u.uEye, this.eye);
      const opaque = [],
        transparent = [];
      for (const o of objects) {
        if (o.visible === false || (o.alpha ?? 1) < 0.01) continue;
        ((o.alpha ?? 1) < 0.995 ? transparent : opaque).push(o);
      }
      transparent.sort(
        (a, b) =>
          V.len(V.sub(this.eye, b.center || b.p || [0, 0, 0])) -
          V.len(V.sub(this.eye, a.center || a.p || [0, 0, 0])),
      );
      gl.depthMask(true);
      for (const o of opaque) this.draw(o);
      gl.depthMask(false);
      for (const o of transparent) this.draw(o);
      gl.depthMask(true);
    }
    draw(o) {
      const gl = this.gl;
      let b = this.buffers.get(o.g);
      if (!b) {
        b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, o.g.array, gl.STATIC_DRAW);
        this.buffers.set(o.g, b);
      } else gl.bindBuffer(gl.ARRAY_BUFFER, b);
      let i = 0;
      for (const a of ["aPosition", "aNormal", "aColor"]) {
        gl.enableVertexAttribArray(this.attr[a]);
        gl.vertexAttribPointer(this.attr[a], 3, gl.FLOAT, false, 36, i * 12);
        i++;
      }
      const scale = o.s || [1, 1, 1];
      gl.uniformMatrix4fv(this.u.uModel, false, M.trs(o.p, o.r, scale));
      gl.uniform3fv(
        this.u.uInvScale,
        scale.map((x) => 1 / (x * x)),
      );
      gl.uniform1f(this.u.uKind, o.kind || 0);
      gl.uniform1f(this.u.uAlpha, o.alpha ?? 1);
      gl.uniform1f(this.u.uHighlight, o.highlight || 0);
      gl.uniform2fv(this.u.uClip, o.clip || [-999, 999]);
      gl.drawArrays(gl.TRIANGLES, 0, o.g.count);
    }
  }
  function geoRing(y, ro, ri, h = 0.04) {
    return new Geo().tube(y - h / 2, y + h / 2, ro, ri).build();
  }
  function impeller(y) {
    let g = new Geo();
    g.tube(y - 0.045, y + 0.005, 0.365, 0.075, "#c5cfca");
    g.tube(y + 0.125, y + 0.145, 0.355, 0.12, "#d2d9d3");
    g.tube(y - 0.04, y + 0.19, 0.1, 0.058, "#a5bcbf");
    for (let i = 0; i < 9; i++) {
      let a = (i / 9) * TAU;
      let pts = [];
      for (let j = 0; j < 7; j++) {
        let t = j / 6,
          r = lerp(0.12, 0.345, t),
          ang = a + t * 0.72;
        pts.push([r * Math.cos(ang), y + 0.067, r * Math.sin(ang)]);
      }
      for (let j = 1; j < pts.length; j++) {
        let a = pts[j - 1],
          b = pts[j];
        g.quad(
          [a[0], y + 0.004, a[2]],
          [b[0], y + 0.004, b[2]],
          [b[0], y + 0.126, b[2]],
          [a[0], y + 0.126, a[2]],
          "#90aaa9",
        );
      }
    }
    return g.build();
  }
  function cover(y) {
    return new Geo()
      .tube(y - 0.025, y + 0.027, 0.424, 0.075, "#bbc8c4")
      .torus([0, y + 0.032, 0], 0.365, 0.018, "#a5b7b6")
      .torus([0, y + 0.027, 0], 0.205, 0.012, "#c3d0ca")
      .build();
  }
  function suction() {
    let g = new Geo();
    g.tube(-2.19, -2.08, 0.415, 0.275)
      .tube(-1.66, -1.52, 0.44, 0.27)
      .tube(-2.08, -2.0, 0.315, 0.225);
    for (let i = 0; i < 6; i++) {
      let a = (i / 6) * TAU;
      g.cylinder(
        [0.345 * Math.cos(a), -2.1, 0.345 * Math.sin(a)],
        [0.345 * Math.cos(a), -1.59, 0.345 * Math.sin(a)],
        0.046,
        0.046,
        "#b9c6c9",
        10,
      );
    }
    return g.build();
  }
  function filter(y0 = -1.57, y1 = -1.07, r = 0.37) {
    let g = new Geo();
    for (let y = y0; y <= y1; y += 0.075) g.tube(y, y + 0.022, r, r - 0.018, "#b5c8ce", 0, TAU, 48);
    for (let i = 0; i < 26; i++) {
      let a = (i / 26) * TAU;
      g.cylinder(
        [r * Math.cos(a), y0, r * Math.sin(a)],
        [r * Math.cos(a), y1, r * Math.sin(a)],
        0.008,
        0.008,
        "#a9c0c7",
        5,
      );
    }
    return g.build();
  }
  // Parts geometries follow the provided exploded drawing. Internal dimensions are illustrative.
  const partGeos = {};
  partGeos[1] = [
    {
      g: new Geo()
        .tube(1.42, 1.56, 0.46, 0.28)
        .tube(1.56, 1.76, 0.43, 0.28)
        .tube(1.76, 2.05, 0.345, 0.255, "#afc0c6", 0, TAU, 8)
        .torus([0, 2.055, 0], 0.298, 0.017)
        .build(),
      kind: 1,
    },
  ];
  partGeos[2] = [
    {
      g: new Geo().cyl(1.53, 1.65, 0.045).cyl(1.65, 1.7, 0.075, "#abbec5", 6).build(),
      kind: 1,
    },
  ];
  for (const [id, y, ro, ri] of [
    [3, 1.51, 0.073, 0.045],
    [4, 1.445, 0.105, 0.045],
    [6, 1.25, 0.155, 0.065],
  ])
    partGeos[id] = [{ g: geoRing(y, ro, ri, 0.022), kind: 1 }];
  for (const [id, y, h, r, kind] of [
    [5, 1.34, 0.12, 0.092, 1],
    [7, 1.12, 0.14, 0.087, 0],
    [9, 0.83, 0.16, 0.096, 0],
    [12, 0.13, 0.11, 0.086, 0],
    [13, -0.045, 0.17, 0.09, 1],
    [15, -0.25, 0.14, 0.087, 0],
    [16, -0.43, 0.14, 0.099, 0],
  ])
    partGeos[id] = [
      {
        g: new Geo()
          .tube(
            y - h / 2,
            y + h / 2,
            r,
            0.06,
            kind ? "#b2c5cc" : id === 9 || id === 16 ? "#f1eee0" : "#d2d9d1",
          )
          .build(),
        kind,
      },
    ];
  partGeos[8] = [{ g: cover(0.975), kind: 0 }];
  partGeos[14] = [{ g: cover(-0.15), kind: 0 }];
  partGeos[19] = [{ g: cover(-1.0), kind: 0 }];
  partGeos[10] = [
    {
      g: new Geo().tube(0.34, 0.86, 0.427, 0.393, "#c4cebf").build(),
      kind: 0,
      hideCut: true,
    },
    {
      g: new Geo().tube(0.34, 0.86, 0.427, 0.393, "#c4cebf", Math.PI, TAU).build(),
      kind: 0,
      onlyCut: true,
    },
  ];
  partGeos[17] = [
    {
      g: new Geo().tube(-0.75, -0.36, 0.427, 0.393, "#c4cebf").build(),
      kind: 0,
      hideCut: true,
    },
    {
      g: new Geo().tube(-0.75, -0.36, 0.427, 0.393, "#c4cebf", Math.PI, TAU).build(),
      kind: 0,
      onlyCut: true,
    },
  ];
  partGeos[11] = [{ g: impeller(0.22), kind: 0 }];
  partGeos[18] = [{ g: impeller(-0.91), kind: 0 }];
  partGeos[20] = [
    {
      g: new Geo()
        .cyl(-1.99, 1.6, 0.054)
        .tube(-2.09, -1.8, 0.105, 0.055)
        .tube(-1.9, -1.7, 0.083, 0.052)
        .build(),
      kind: 1,
    },
  ];
  partGeos[21] = [
    {
      g: new Geo().tube(-1.055, 1.405, 0.474, 0.45).build(),
      kind: 1,
      hideCut: true,
    },
    {
      g: new Geo().tube(-1.055, 1.405, 0.474, 0.45, "#bac6cd", Math.PI, TAU).build(),
      kind: 1,
      onlyCut: true,
    },
    {
      g: new Geo().tube(-1.07, -1.02, 0.484, 0.45).tube(1.36, 1.42, 0.484, 0.445).build(),
      kind: 1,
    },
  ];
  partGeos[22] = [{ g: filter(), kind: 1 }];
  partGeos[23] = [{ g: suction(), kind: 1 }];
  partGeos[24] = [
    {
      g: new Geo()
        .cylinder([0.48, -1.43, 0.035], [0.48, 1.5, 0.035], 0.026, 0.026, "#c1cbd0", 12)
        .cylinder([0.48, 1.46, 0.035], [0.53, 1.5, 0.035], 0.05, 0.05, "#a5b7bd", 8)
        .cylinder([0.48, -1.35, 0.035], [0.53, -1.35, 0.035], 0.05, 0.05, "#a5b7bd", 8)
        .build(),
      kind: 1,
    },
  ];
  const shortName = (n) =>
    ({
      1: "Descarga",
      11: "Impulsor",
      18: "Impulsor",
      20: "Eje",
      21: "Carcasa",
      22: "Rejilla",
      23: "Succión",
      24: "Protector de cable",
    })[n] || PARTS[n - 1][1];
  const partY = {
    1: 1.86,
    2: 1.67,
    3: 1.51,
    4: 1.445,
    5: 1.34,
    6: 1.25,
    7: 1.12,
    8: 0.975,
    9: 0.83,
    10: 0.63,
    11: 0.29,
    12: 0.13,
    13: -0.045,
    14: -0.15,
    15: -0.25,
    16: -0.43,
    17: -0.6,
    18: -0.86,
    19: -1,
    20: -0.1,
    21: 0.2,
    22: -1.32,
    23: -1.89,
    24: 0.3,
  };
  const HIGHLIGHT_INTERNAL = new Set([
    2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  ]);
  function hydraulicObjects({
    mode = "assembled",
    explode = 0,
    scale = 1,
    position = [0, 0, 0],
    selected = 0,
    spin = 0,
  } = {}) {
    let objects = [];
    for (let id = 1; id <= 24; id++) {
      if (mode === "assembled" && id > 1 && id < 21) continue;
      let ey = 0,
        ex = 0;
      if (id <= 19) ey = (10 - id) * 0.2 * explode;
      else if (id === 20) ex = -1.25 * explode;
      else if (id === 21) ex = 1.47 * explode;
      else if (id === 22) ey = -1.43 * explode;
      else if (id === 23) ey = -1.65 * explode;
      else if (id === 24) ex = 2.0 * explode;
      let p = V.add(position, [ex * scale, ey * scale, 0]);
      for (const g of partGeos[id]) {
        if (g.onlyCut && mode !== "cut") continue;
        if (g.hideCut && mode === "cut") continue;
        objects.push(
          mesh(g.g, g.kind, {
            p,
            s: [scale, scale, scale],
            r: [0, id === 11 || id === 18 ? spin : 0, 0],
            highlight: id === selected ? 0.72 : 0,
            part: id,
          }),
        );
      }
    }
    return objects;
  }
  // ---------- Installation supplied by Emana: 30 m casing / 160 m pump / 180 m bore ----------
  // Vertical depth marks share one linear conversion. Equipment diameters are enlarged for legibility.
  const BX = -0.38,
    FZ = 1,
    GROUND = 4.2,
    BOTTOM = -5.0;
  const depthY = (m) => GROUND - (m * (GROUND - BOTTOM)) / INSTALLATION.boreDepthM;
  const CASING_BOTTOM = depthY(30),
    PUMP_Y = depthY(160),
    WATER_Y = depthY(60),
    HYDRO_Y = PUMP_Y + 0.4;
  const PX = 0.4,
    PY = 0.16,
    INTAKE_Y = HYDRO_Y - 1.32 * PY,
    MOTOR_TOP = HYDRO_Y - 2.18 * PY,
    MOTOR_BOTTOM = MOTOR_TOP - 0.52;
  const outline = [
    [-3.0, FZ],
    [BX - 0.61, FZ],
  ];
  for (let i = 1; i <= 40; i++) {
    const a = Math.PI + (i / 40) * Math.PI;
    outline.push([BX + 0.61 * Math.cos(a), FZ + 0.61 * Math.sin(a)]);
  }
  outline.push([2.7, FZ], [2.7, -1.9], [-3, -1.9]);
  const plugOutline = [];
  for (let i = 0; i <= 40; i++) {
    const a = Math.PI + (i / 40) * Math.PI;
    plugOutline.push([BX + 0.61 * Math.cos(a), FZ + 0.61 * Math.sin(a)]);
  }
  const strata = [
    {
      id: 0,
      name: "Suelo orgánico",
      from: 0,
      to: 5,
      color: "#573322",
      kind: 2,
    },
    {
      id: 1,
      name: "Limo arcilloso",
      from: 5,
      to: 15,
      color: "#aa562c",
      kind: 2,
    },
    {
      id: 2,
      name: "Saprolito / alteración",
      from: 15,
      to: 30,
      color: "#855538",
      kind: 2,
    },
    {
      id: 3,
      name: "Basalto alterado",
      from: 30,
      to: 100,
      color: "#656152",
      kind: 5,
    },
    {
      id: 4,
      name: "Basalto fracturado",
      from: 100,
      to: 180,
      color: "#384448",
      kind: 5,
    },
  ].map((l) => ({ ...l, top: depthY(l.from), bottom: depthY(l.to) }));
  const groundObjects = [],
    plugs = [];
  for (const layer of strata) {
    groundObjects.push({
      ...mesh(new Geo().extrude(outline, layer.bottom, layer.top, layer.color), layer.kind),
      layer: layer.id,
    });
    plugs.push(
      mesh(new Geo().extrude(plugOutline, layer.bottom, layer.top, layer.color), layer.kind),
    );
    const specks = new Geo();
    for (let i = 0; i < (layer.id > 2 ? 155 : 65); i++) {
      let x = lerp(-2.97, 2.67, rand());
      if (Math.abs(x - BX) < 0.65) continue;
      let y = lerp(layer.bottom + 0.03, layer.top - 0.03, rand()),
        r = lerp(0.015, layer.id > 2 ? 0.085 : 0.047, rand());
      let tint = lerp(0.74, 1.22, rand()),
        base = rgb(layer.color).map((v) => v * tint);
      specks.sphere([x, y, 1.008], r, base, 5, 3, [1.3, 0.75, 0.35]);
    }
    groundObjects.push({ ...mesh(specks, 2), layer: layer.id });
  }
  const rockCells = [
    [
      0,
      1.167,
      [
        [-2.9775, 0.3306],
        [-3.0, 0.1623],
        [-3.0, 0.35],
      ],
    ],
    [
      0,
      1.033,
      [
        [-3.0, 0.8119],
        [-2.9655, 0.7068],
        [-3.0, 0.6898],
      ],
    ],
    [
      0,
      1.037,
      [
        [-2.9097, -5.0],
        [-3.0, -4.9443],
        [-3.0, -5.0],
      ],
    ],
    [
      0,
      1.072,
      [
        [-3.0, -4.8183],
        [-2.7589, -4.6417],
        [-2.7298, -4.6735],
        [-2.7757, -5.0],
        [-2.9097, -5.0],
        [-3.0, -4.9443],
      ],
    ],
    [
      0,
      1.088,
      [
        [-3.0, -4.4438],
        [-2.9735, -4.4136],
        [-2.7784, -4.455],
        [-2.7589, -4.6417],
        [-3.0, -4.8183],
      ],
    ],
    [
      0,
      0.977,
      [
        [-2.7083, -4.0418],
        [-2.7294, -4.4096],
        [-2.7784, -4.455],
        [-2.9735, -4.4136],
        [-3.0, -4.383],
        [-3.0, -3.9727],
      ],
    ],
    [
      0,
      1.17,
      [
        [-2.7625, -3.5942],
        [-3.0, -3.7657],
        [-3.0, -3.9727],
        [-2.7083, -4.0418],
        [-2.7078, -4.0415],
        [-2.584, -3.7087],
      ],
    ],
    [
      0,
      0.983,
      [
        [-2.7625, -3.5942],
        [-3.0, -3.7657],
        [-3.0, -3.3559],
        [-2.85, -3.35],
        [-2.8184, -3.3739],
      ],
    ],
    [
      0,
      1.03,
      [
        [-3.0, -3.3559],
        [-2.85, -3.35],
        [-2.8355, -3.0021],
        [-3.0, -2.9327],
      ],
    ],
    [
      0,
      1.197,
      [
        [-2.7332, -2.956],
        [-2.8355, -3.0021],
        [-3.0, -2.9327],
        [-3.0, -2.6848],
        [-2.7084, -2.6016],
        [-2.6748, -2.6271],
      ],
    ],
    [
      0,
      0.975,
      [
        [-2.789, -2.3382],
        [-3.0, -2.4054],
        [-3.0, -2.6848],
        [-2.7084, -2.6016],
      ],
    ],
    [
      0,
      1.096,
      [
        [-2.7775, -2.3055],
        [-2.8141, -2.0991],
        [-2.9517, -2.0326],
        [-3.0, -2.0947],
        [-3.0, -2.4054],
        [-2.789, -2.3382],
      ],
    ],
    [
      0,
      1.008,
      [
        [-2.8141, -2.0991],
        [-2.9517, -2.0326],
        [-3.0, -1.9742],
        [-3.0, -1.7505],
        [-2.9587, -1.6212],
        [-2.6824, -1.6209],
        [-2.5939, -1.6733],
        [-2.6886, -2.0161],
      ],
    ],
    [
      0,
      1.188,
      [
        [-3.0, -1.3176],
        [-2.6689, -1.279],
        [-2.6824, -1.6209],
        [-2.9587, -1.6212],
        [-3.0, -1.5678],
      ],
    ],
    [
      0,
      0.907,
      [
        [-3.0, -1.3176],
        [-2.6689, -1.279],
        [-2.633, -1.2304],
        [-2.6986, -1.0316],
        [-2.7737, -0.9998],
        [-3.0, -1.0874],
      ],
    ],
    [
      0,
      0.947,
      [
        [-2.8417, -0.717],
        [-2.7737, -0.9998],
        [-3.0, -1.0874],
        [-3.0, -0.7339],
        [-2.9928, -0.7236],
      ],
    ],
    [
      0,
      0.969,
      [
        [-2.8417, -0.717],
        [-2.9928, -0.7236],
        [-3.0, -0.7155],
        [-3.0, -0.3105],
        [-2.992, -0.304],
        [-2.9213, -0.3167],
        [-2.7353, -0.6032],
      ],
    ],
    [
      0,
      0.885,
      [
        [-2.9213, -0.3167],
        [-2.6907, -0.1719],
        [-2.6943, 0.032],
        [-2.771, 0.0751],
        [-3.0, 0.104],
        [-3.0, -0.2839],
        [-2.992, -0.304],
      ],
    ],
    [
      0,
      0.885,
      [
        [-2.7512, 0.4543],
        [-2.771, 0.0751],
        [-3.0, 0.104],
        [-3.0, 0.1623],
        [-2.9775, 0.3306],
      ],
    ],
    [
      0,
      1.075,
      [
        [-2.7275, 0.4805],
        [-2.7494, 0.6769],
        [-2.9655, 0.7068],
        [-3.0, 0.6898],
        [-3.0, 0.35],
        [-2.9775, 0.3306],
        [-2.7512, 0.4543],
      ],
    ],
    [
      0,
      0.914,
      [
        [-2.7494, 0.6769],
        [-2.7234, 0.706],
        [-2.7471, 1.0831],
        [-3.0, 1.1383],
        [-3.0, 0.8119],
        [-2.9655, 0.7068],
      ],
    ],
    [
      0,
      1.202,
      [
        [-2.7574, 1.5465],
        [-2.6704, 1.4543],
        [-2.6438, 1.1533],
        [-2.7471, 1.0831],
        [-3.0, 1.1383],
        [-3.0, 1.4289],
      ],
    ],
    [
      0,
      1.175,
      [
        [-3.0, 1.4289],
        [-2.7574, 1.5465],
        [-2.7431, 1.6812],
        [-3.0, 1.8306],
      ],
    ],
    [
      0,
      1.125,
      [
        [-3.0, 2.0246],
        [-2.7812, 2.0321],
        [-2.7051, 1.7197],
        [-2.7431, 1.6812],
        [-3.0, 1.8306],
      ],
    ],
    [
      0,
      0.88,
      [
        [-2.8091, 2.3333],
        [-2.9601, 2.348],
        [-3.0, 2.2836],
        [-3.0, 2.0246],
        [-2.7812, 2.0321],
        [-2.6663, 2.1227],
      ],
    ],
    [
      0,
      0.936,
      [
        [-2.8091, 2.3333],
        [-2.9601, 2.348],
        [-3.0, 2.4497],
        [-3.0, 2.6667],
        [-2.6797, 2.6667],
        [-2.7106, 2.4112],
      ],
    ],
    [
      0,
      1.064,
      [
        [-2.4804, -4.8072],
        [-2.7298, -4.6735],
        [-2.7757, -5.0],
        [-2.4705, -5.0],
      ],
    ],
    [
      0,
      0.968,
      [
        [-2.4804, -4.8072],
        [-2.7298, -4.6735],
        [-2.7589, -4.6417],
        [-2.7784, -4.455],
        [-2.7294, -4.4096],
        [-2.36, -4.4031],
        [-2.3842, -4.7117],
      ],
    ],
    [
      0,
      1.088,
      [
        [-2.3872, -4.1009],
        [-2.3555, -4.3994],
        [-2.36, -4.4031],
        [-2.7294, -4.4096],
        [-2.7083, -4.0418],
        [-2.7078, -4.0415],
      ],
    ],
    [
      0,
      0.903,
      [
        [-2.584, -3.7087],
        [-2.7078, -4.0415],
        [-2.3872, -4.1009],
        [-2.3492, -4.0593],
        [-2.3826, -3.7372],
        [-2.4527, -3.6833],
      ],
    ],
    [
      0,
      1.218,
      [
        [-2.7625, -3.5942],
        [-2.584, -3.7087],
        [-2.4527, -3.6833],
        [-2.338, -3.3495],
        [-2.4175, -3.2399],
        [-2.8184, -3.3739],
      ],
    ],
    [
      0,
      1.11,
      [
        [-2.4573, -3.054],
        [-2.4182, -3.1213],
        [-2.4175, -3.2399],
        [-2.8184, -3.3739],
        [-2.85, -3.35],
        [-2.8355, -3.0021],
        [-2.7332, -2.956],
      ],
    ],
    [
      0,
      1.21,
      [
        [-2.4573, -3.054],
        [-2.3583, -2.6788],
        [-2.447, -2.6214],
        [-2.6748, -2.6271],
        [-2.7332, -2.956],
      ],
    ],
    [
      0,
      1.062,
      [
        [-2.6748, -2.6271],
        [-2.7084, -2.6016],
        [-2.789, -2.3382],
        [-2.7775, -2.3055],
        [-2.4324, -2.3006],
        [-2.447, -2.6214],
      ],
    ],
    [
      0,
      1.041,
      [
        [-2.3724, -2.232],
        [-2.4324, -2.3006],
        [-2.7775, -2.3055],
        [-2.8141, -2.0991],
        [-2.6886, -2.0161],
        [-2.4286, -2.0907],
      ],
    ],
    [
      0,
      1.082,
      [
        [-2.4286, -2.0907],
        [-2.6886, -2.0161],
        [-2.5939, -1.6733],
        [-2.5563, -1.6704],
        [-2.3462, -1.9338],
      ],
    ],
    [
      0,
      1.032,
      [
        [-2.6689, -1.279],
        [-2.633, -1.2304],
        [-2.4077, -1.2631],
        [-2.4172, -1.5858],
        [-2.5563, -1.6704],
        [-2.5939, -1.6733],
        [-2.6824, -1.6209],
      ],
    ],
    [
      0,
      1.153,
      [
        [-2.3077, -1.1969],
        [-2.4077, -1.2631],
        [-2.633, -1.2304],
        [-2.6986, -1.0316],
        [-2.44, -0.8612],
        [-2.3262, -1.0306],
      ],
    ],
    [
      0,
      0.986,
      [
        [-2.8417, -0.717],
        [-2.7737, -0.9998],
        [-2.6986, -1.0316],
        [-2.44, -0.8612],
        [-2.4051, -0.6285],
        [-2.4433, -0.5904],
        [-2.7353, -0.6032],
      ],
    ],
    [
      0,
      1.203,
      [
        [-2.7353, -0.6032],
        [-2.4433, -0.5904],
        [-2.449, -0.3971],
        [-2.4881, -0.2928],
        [-2.6907, -0.1719],
        [-2.9213, -0.3167],
      ],
    ],
    [
      0,
      1.191,
      [
        [-2.316, -0.0274],
        [-2.4393, 0.176],
        [-2.6943, 0.032],
        [-2.6907, -0.1719],
        [-2.4881, -0.2928],
      ],
    ],
    [
      0,
      1.176,
      [
        [-2.7275, 0.4805],
        [-2.5139, 0.3442],
        [-2.4303, 0.2127],
        [-2.4393, 0.176],
        [-2.6943, 0.032],
        [-2.771, 0.0751],
        [-2.7512, 0.4543],
      ],
    ],
    [
      0,
      1.049,
      [
        [-2.7275, 0.4805],
        [-2.5139, 0.3442],
        [-2.3526, 0.6326],
        [-2.5007, 0.7451],
        [-2.7234, 0.706],
        [-2.7494, 0.6769],
      ],
    ],
    [
      0,
      1.053,
      [
        [-2.6438, 1.1533],
        [-2.4822, 1.1249],
        [-2.3742, 0.9858],
        [-2.5007, 0.7451],
        [-2.7234, 0.706],
        [-2.7471, 1.0831],
      ],
    ],
    [
      0,
      1.065,
      [
        [-2.6438, 1.1533],
        [-2.4822, 1.1249],
        [-2.2533, 1.4142],
        [-2.3793, 1.4733],
        [-2.6704, 1.4543],
      ],
    ],
    [
      0,
      0.919,
      [
        [-2.7574, 1.5465],
        [-2.6704, 1.4543],
        [-2.3793, 1.4733],
        [-2.4968, 1.8183],
        [-2.7051, 1.7197],
        [-2.7431, 1.6812],
      ],
    ],
    [
      0,
      1.096,
      [
        [-2.6663, 2.1227],
        [-2.7812, 2.0321],
        [-2.7051, 1.7197],
        [-2.4968, 1.8183],
        [-2.4803, 1.8368],
        [-2.5428, 2.1045],
      ],
    ],
    [
      0,
      0.992,
      [
        [-2.8091, 2.3333],
        [-2.6663, 2.1227],
        [-2.5428, 2.1045],
        [-2.3998, 2.2508],
        [-2.3874, 2.355],
        [-2.7106, 2.4112],
      ],
    ],
    [
      0,
      1.184,
      [
        [-2.7106, 2.4112],
        [-2.6797, 2.6667],
        [-2.3723, 2.6667],
        [-2.3628, 2.3965],
        [-2.3874, 2.355],
      ],
    ],
    [
      0,
      1.137,
      [
        [-2.4705, -5.0],
        [-2.4804, -4.8072],
        [-2.3842, -4.7117],
        [-2.0415, -4.7781],
        [-2.0117, -4.8104],
        [-2.0579, -4.9876],
        [-2.0717, -5.0],
      ],
    ],
    [
      0,
      1.116,
      [
        [-2.3842, -4.7117],
        [-2.36, -4.4031],
        [-2.3555, -4.3994],
        [-2.1199, -4.4024],
        [-2.1171, -4.4041],
        [-2.0415, -4.7781],
      ],
    ],
    [
      0,
      0.947,
      [
        [-2.3492, -4.0593],
        [-2.0765, -4.033],
        [-2.1199, -4.4024],
        [-2.3555, -4.3994],
        [-2.3872, -4.1009],
      ],
    ],
    [
      0,
      1.127,
      [
        [-2.3826, -3.7372],
        [-2.1601, -3.7527],
        [-2.06, -4.0187],
        [-2.0765, -4.033],
        [-2.3492, -4.0593],
      ],
    ],
    [
      0,
      0.943,
      [
        [-2.338, -3.3495],
        [-2.1731, -3.3729],
        [-2.0282, -3.6271],
        [-2.1601, -3.7527],
        [-2.3826, -3.7372],
        [-2.4527, -3.6833],
      ],
    ],
    [
      0,
      0.868,
      [
        [-2.338, -3.3495],
        [-2.1731, -3.3729],
        [-2.0154, -3.269],
        [-2.0789, -2.9933],
        [-2.0884, -2.9866],
        [-2.4182, -3.1213],
        [-2.4175, -3.2399],
      ],
    ],
    [
      0,
      1.183,
      [
        [-2.4573, -3.054],
        [-2.4182, -3.1213],
        [-2.0884, -2.9866],
        [-2.1383, -2.6576],
        [-2.3583, -2.6788],
      ],
    ],
    [
      0,
      0.933,
      [
        [-2.3583, -2.6788],
        [-2.1383, -2.6576],
        [-2.1157, -2.6395],
        [-2.0676, -2.3544],
        [-2.1091, -2.2668],
        [-2.3724, -2.232],
        [-2.4324, -2.3006],
        [-2.447, -2.6214],
      ],
    ],
    [
      0,
      1.159,
      [
        [-2.1208, -1.8835],
        [-2.3462, -1.9338],
        [-2.4286, -2.0907],
        [-2.3724, -2.232],
        [-2.1091, -2.2668],
        [-2.007, -2.0163],
      ],
    ],
    [
      0,
      1.2,
      [
        [-2.1208, -1.8835],
        [-2.1214, -1.6264],
        [-2.1405, -1.6124],
        [-2.4172, -1.5858],
        [-2.5563, -1.6704],
        [-2.3462, -1.9338],
      ],
    ],
    [
      0,
      0.993,
      [
        [-2.1697, -1.2473],
        [-2.1405, -1.6124],
        [-2.4172, -1.5858],
        [-2.4077, -1.2631],
        [-2.3077, -1.1969],
      ],
    ],
    [
      0,
      1.037,
      [
        [-2.1697, -1.2473],
        [-2.3077, -1.1969],
        [-2.3262, -1.0306],
        [-2.0585, -0.9226],
        [-1.982, -0.989],
        [-2.0927, -1.2221],
      ],
    ],
    [
      0,
      1.133,
      [
        [-2.3262, -1.0306],
        [-2.44, -0.8612],
        [-2.4051, -0.6285],
        [-2.1912, -0.6282],
        [-2.1371, -0.6519],
        [-2.0585, -0.9226],
      ],
    ],
    [
      0,
      0.917,
      [
        [-2.0492, -0.1932],
        [-2.0403, -0.2062],
        [-2.1912, -0.6282],
        [-2.4051, -0.6285],
        [-2.4433, -0.5904],
        [-2.449, -0.3971],
      ],
    ],
    [
      0,
      0.908,
      [
        [-2.0757, -0.0949],
        [-2.316, -0.0274],
        [-2.4881, -0.2928],
        [-2.449, -0.3971],
        [-2.0492, -0.1932],
      ],
    ],
    [
      0,
      0.919,
      [
        [-2.0757, -0.0949],
        [-2.0241, -0.0146],
        [-2.0951, 0.3756],
        [-2.4303, 0.2127],
        [-2.4393, 0.176],
        [-2.316, -0.0274],
      ],
    ],
    [
      0,
      0.899,
      [
        [-2.0994, 0.6014],
        [-2.0995, 0.6016],
        [-2.3526, 0.6326],
        [-2.5139, 0.3442],
        [-2.4303, 0.2127],
        [-2.0951, 0.3756],
        [-2.0426, 0.4521],
      ],
    ],
    [
      0,
      0.879,
      [
        [-2.0995, 0.6016],
        [-2.3526, 0.6326],
        [-2.5007, 0.7451],
        [-2.3742, 0.9858],
        [-2.1342, 0.9634],
      ],
    ],
    [
      0,
      1.158,
      [
        [-2.1342, 0.9634],
        [-2.3742, 0.9858],
        [-2.4822, 1.1249],
        [-2.2533, 1.4142],
        [-2.2447, 1.4155],
        [-2.0415, 1.061],
      ],
    ],
    [
      0,
      1.219,
      [
        [-2.116, 1.5438],
        [-2.2447, 1.4155],
        [-2.2533, 1.4142],
        [-2.3793, 1.4733],
        [-2.4968, 1.8183],
        [-2.4803, 1.8368],
        [-2.1362, 1.8394],
        [-2.1031, 1.7557],
      ],
    ],
    [
      0,
      0.988,
      [
        [-2.5428, 2.1045],
        [-2.4803, 1.8368],
        [-2.1362, 1.8394],
        [-2.0846, 1.9847],
        [-2.3998, 2.2508],
      ],
    ],
    [
      0,
      1.097,
      [
        [-2.3874, 2.355],
        [-2.3628, 2.3965],
        [-2.0536, 2.364],
        [-1.9632, 2.2948],
        [-2.0258, 2.0317],
        [-2.0846, 1.9847],
        [-2.3998, 2.2508],
      ],
    ],
    [
      0,
      1.132,
      [
        [-2.3723, 2.6667],
        [-2.3628, 2.3965],
        [-2.0536, 2.364],
        [-2.0494, 2.6667],
      ],
    ],
    [
      0,
      1.023,
      [
        [-2.0117, -4.8104],
        [-1.7813, -4.7408],
        [-1.6428, -5.0],
        [-2.0374, -5.0],
        [-2.0579, -4.9876],
      ],
    ],
    [
      0,
      1.104,
      [
        [-1.8469, -4.3745],
        [-2.1171, -4.4041],
        [-2.0415, -4.7781],
        [-2.0117, -4.8104],
        [-1.7813, -4.7408],
        [-1.7438, -4.6916],
      ],
    ],
    [
      0,
      0.958,
      [
        [-1.8469, -4.3745],
        [-2.1171, -4.4041],
        [-2.1199, -4.4024],
        [-2.0765, -4.033],
        [-2.06, -4.0187],
        [-1.7977, -4.0068],
        [-1.8414, -4.3677],
      ],
    ],
    [
      0,
      0.96,
      [
        [-1.7619, -3.7603],
        [-1.8436, -3.6413],
        [-2.0282, -3.6271],
        [-2.1601, -3.7527],
        [-2.06, -4.0187],
        [-1.7977, -4.0068],
        [-1.7863, -3.9982],
      ],
    ],
    [
      0,
      1.15,
      [
        [-2.1731, -3.3729],
        [-2.0282, -3.6271],
        [-1.8436, -3.6413],
        [-1.7391, -3.3405],
        [-1.7673, -3.2905],
        [-2.0154, -3.269],
      ],
    ],
    [
      0,
      0.861,
      [
        [-2.0789, -2.9933],
        [-1.7201, -2.9747],
        [-1.7029, -3.0078],
        [-1.7673, -3.2905],
        [-2.0154, -3.269],
      ],
    ],
    [
      0,
      1.204,
      [
        [-2.0884, -2.9866],
        [-2.0789, -2.9933],
        [-1.7201, -2.9747],
        [-1.7178, -2.7582],
        [-1.7724, -2.7147],
        [-2.1157, -2.6395],
        [-2.1383, -2.6576],
      ],
    ],
    [
      0,
      0.971,
      [
        [-2.1157, -2.6395],
        [-1.7724, -2.7147],
        [-1.7638, -2.3643],
        [-2.0676, -2.3544],
      ],
    ],
    [
      0,
      1.198,
      [
        [-1.7014, -2.0198],
        [-1.6826, -2.3086],
        [-1.7638, -2.3643],
        [-2.0676, -2.3544],
        [-2.1091, -2.2668],
        [-2.007, -2.0163],
        [-1.742, -1.9773],
      ],
    ],
    [
      0,
      0.937,
      [
        [-1.6936, -1.7457],
        [-1.8615, -1.5539],
        [-2.1214, -1.6264],
        [-2.1208, -1.8835],
        [-2.007, -2.0163],
        [-1.742, -1.9773],
      ],
    ],
    [
      0,
      0.982,
      [
        [-2.1697, -1.2473],
        [-2.1405, -1.6124],
        [-2.1214, -1.6264],
        [-1.8615, -1.5539],
        [-1.8001, -1.356],
        [-2.0927, -1.2221],
      ],
    ],
    [
      0,
      1.004,
      [
        [-2.0927, -1.2221],
        [-1.8001, -1.356],
        [-1.7561, -1.3206],
        [-1.7974, -0.9764],
        [-1.982, -0.989],
      ],
    ],
    [
      0,
      1.173,
      [
        [-1.7374, -0.7042],
        [-1.712, -0.8877],
        [-1.7974, -0.9764],
        [-1.982, -0.989],
        [-2.0585, -0.9226],
        [-2.1371, -0.6519],
        [-1.8674, -0.6083],
      ],
    ],
    [
      0,
      1.105,
      [
        [-1.8342, -0.3149],
        [-2.0403, -0.2062],
        [-2.1912, -0.6282],
        [-2.1371, -0.6519],
        [-1.8674, -0.6083],
      ],
    ],
    [
      0,
      0.871,
      [
        [-1.6613, -0.2479],
        [-1.7692, 0.0686],
        [-2.0241, -0.0146],
        [-2.0757, -0.0949],
        [-2.0492, -0.1932],
        [-2.0403, -0.2062],
        [-1.8342, -0.3149],
      ],
    ],
    [
      0,
      1.02,
      [
        [-1.7136, 0.1557],
        [-1.7692, 0.0686],
        [-2.0241, -0.0146],
        [-2.0951, 0.3756],
        [-2.0426, 0.4521],
        [-1.7532, 0.392],
      ],
    ],
    [
      0,
      1.016,
      [
        [-1.7391, 0.4019],
        [-1.7441, 0.8348],
        [-2.0994, 0.6014],
        [-2.0426, 0.4521],
        [-1.7532, 0.392],
      ],
    ],
    [
      0,
      1.086,
      [
        [-1.7218, 0.8703],
        [-1.7441, 0.8348],
        [-2.0994, 0.6014],
        [-2.0995, 0.6016],
        [-2.1342, 0.9634],
        [-2.0415, 1.061],
        [-1.8595, 1.0902],
        [-1.7253, 0.9688],
      ],
    ],
    [
      0,
      1.103,
      [
        [-2.116, 1.5438],
        [-2.2447, 1.4155],
        [-2.0415, 1.061],
        [-1.8595, 1.0902],
        [-1.7652, 1.3911],
      ],
    ],
    [
      0,
      1.187,
      [
        [-2.116, 1.5438],
        [-1.7652, 1.3911],
        [-1.746, 1.4027],
        [-1.7147, 1.7225],
        [-2.1031, 1.7557],
      ],
    ],
    [
      0,
      1.189,
      [
        [-2.1031, 1.7557],
        [-2.1362, 1.8394],
        [-2.0846, 1.9847],
        [-2.0258, 2.0317],
        [-1.7864, 1.9939],
        [-1.6396, 1.8041],
        [-1.7147, 1.7225],
      ],
    ],
    [
      0,
      1.158,
      [
        [-1.6605, 2.1637],
        [-1.7864, 1.9939],
        [-2.0258, 2.0317],
        [-1.9632, 2.2948],
        [-1.7918, 2.372],
        [-1.7868, 2.3705],
      ],
    ],
    [
      0,
      1.211,
      [
        [-1.8498, 2.6667],
        [-1.7918, 2.372],
        [-1.9632, 2.2948],
        [-2.0536, 2.364],
        [-2.0494, 2.6667],
      ],
    ],
    [
      0,
      0.884,
      [
        [-1.3379, -4.706],
        [-1.4711, -5.0],
        [-1.6428, -5.0],
        [-1.7813, -4.7408],
        [-1.7438, -4.6916],
        [-1.4191, -4.6081],
      ],
    ],
    [
      0,
      1.198,
      [
        [-1.4084, -4.4659],
        [-1.4191, -4.6081],
        [-1.7438, -4.6916],
        [-1.8469, -4.3745],
        [-1.8414, -4.3677],
        [-1.4961, -4.3527],
      ],
    ],
    [
      0,
      1.108,
      [
        [-1.4961, -4.3527],
        [-1.8414, -4.3677],
        [-1.7977, -4.0068],
        [-1.7863, -3.9982],
        [-1.5187, -4.0865],
      ],
    ],
    [
      0,
      0.922,
      [
        [-1.3888, -3.7622],
        [-1.3721, -4.003],
        [-1.5187, -4.0865],
        [-1.7863, -3.9982],
        [-1.7619, -3.7603],
        [-1.4627, -3.6816],
      ],
    ],
    [
      0,
      0.934,
      [
        [-1.4294, -3.4631],
        [-1.4947, -3.401],
        [-1.7391, -3.3405],
        [-1.8436, -3.6413],
        [-1.7619, -3.7603],
        [-1.4627, -3.6816],
      ],
    ],
    [
      0,
      1.192,
      [
        [-1.7673, -3.2905],
        [-1.7029, -3.0078],
        [-1.376, -3.0538],
        [-1.4947, -3.401],
        [-1.7391, -3.3405],
      ],
    ],
    [
      0,
      0.966,
      [
        [-1.7029, -3.0078],
        [-1.7201, -2.9747],
        [-1.7178, -2.7582],
        [-1.5317, -2.6681],
        [-1.358, -2.7583],
        [-1.3183, -3.032],
        [-1.376, -3.0538],
      ],
    ],
    [
      0,
      1.144,
      [
        [-1.6826, -2.3086],
        [-1.7638, -2.3643],
        [-1.7724, -2.7147],
        [-1.7178, -2.7582],
        [-1.5317, -2.6681],
        [-1.4683, -2.4104],
      ],
    ],
    [
      0,
      1.04,
      [
        [-1.7014, -2.0198],
        [-1.6826, -2.3086],
        [-1.4683, -2.4104],
        [-1.3915, -2.3754],
        [-1.3935, -2.0415],
      ],
    ],
    [
      0,
      1.116,
      [
        [-1.539, -1.6859],
        [-1.2792, -1.9623],
        [-1.3935, -2.0415],
        [-1.7014, -2.0198],
        [-1.742, -1.9773],
        [-1.6936, -1.7457],
      ],
    ],
    [
      0,
      0.87,
      [
        [-1.539, -1.6859],
        [-1.464, -1.5945],
        [-1.5185, -1.3186],
        [-1.7561, -1.3206],
        [-1.8001, -1.356],
        [-1.8615, -1.5539],
        [-1.6936, -1.7457],
      ],
    ],
    [
      0,
      1.217,
      [
        [-1.5217, -0.9544],
        [-1.4379, -1.2498],
        [-1.5185, -1.3186],
        [-1.7561, -1.3206],
        [-1.7974, -0.9764],
        [-1.712, -0.8877],
      ],
    ],
    [
      0,
      0.981,
      [
        [-1.4947, -0.5461],
        [-1.4457, -0.568],
        [-1.3902, -0.8771],
        [-1.5217, -0.9544],
        [-1.712, -0.8877],
        [-1.7374, -0.7042],
      ],
    ],
    [
      0,
      0.861,
      [
        [-1.5538, -0.2668],
        [-1.4947, -0.5461],
        [-1.7374, -0.7042],
        [-1.8674, -0.6083],
        [-1.8342, -0.3149],
        [-1.6613, -0.2479],
      ],
    ],
    [
      0,
      1.185,
      [
        [-1.4891, 0.0771],
        [-1.4167, -0.057],
        [-1.4495, -0.1913],
        [-1.5538, -0.2668],
        [-1.6613, -0.2479],
        [-1.7692, 0.0686],
        [-1.7136, 0.1557],
      ],
    ],
    [
      0,
      1.112,
      [
        [-1.4891, 0.0771],
        [-1.3272, 0.3441],
        [-1.5688, 0.459],
        [-1.7391, 0.4019],
        [-1.7532, 0.392],
        [-1.7136, 0.1557],
      ],
    ],
    [
      0,
      0.936,
      [
        [-1.7391, 0.4019],
        [-1.7441, 0.8348],
        [-1.7218, 0.8703],
        [-1.4931, 0.6771],
        [-1.5688, 0.459],
      ],
    ],
    [
      0,
      1.04,
      [
        [-1.4766, 0.6854],
        [-1.3775, 1.0686],
        [-1.3805, 1.0708],
        [-1.7253, 0.9688],
        [-1.7218, 0.8703],
        [-1.4931, 0.6771],
      ],
    ],
    [
      0,
      0.956,
      [
        [-1.746, 1.4027],
        [-1.4361, 1.3783],
        [-1.3805, 1.0708],
        [-1.7253, 0.9688],
        [-1.8595, 1.0902],
        [-1.7652, 1.3911],
      ],
    ],
    [
      0,
      1.186,
      [
        [-1.3892, 1.7588],
        [-1.4517, 1.8255],
        [-1.6396, 1.8041],
        [-1.7147, 1.7225],
        [-1.746, 1.4027],
        [-1.4361, 1.3783],
        [-1.4096, 1.4079],
      ],
    ],
    [
      0,
      1.031,
      [
        [-1.4517, 1.8255],
        [-1.4059, 2.0486],
        [-1.4356, 2.1283],
        [-1.6605, 2.1637],
        [-1.7864, 1.9939],
        [-1.6396, 1.8041],
      ],
    ],
    [
      0,
      1.126,
      [
        [-1.6605, 2.1637],
        [-1.4356, 2.1283],
        [-1.3341, 2.4519],
        [-1.3899, 2.5121],
        [-1.7868, 2.3705],
      ],
    ],
    [
      0,
      0.919,
      [
        [-1.7868, 2.3705],
        [-1.7918, 2.372],
        [-1.8498, 2.6667],
        [-1.4819, 2.6667],
        [-1.4787, 2.6653],
        [-1.4049, 2.5735],
        [-1.3899, 2.5121],
      ],
    ],
    [
      0,
      1.203,
      [
        [-1.1486, -4.7612],
        [-1.1636, -5.0],
        [-1.4711, -5.0],
        [-1.3379, -4.706],
      ],
    ],
    [
      0,
      1.037,
      [
        [-1.4084, -4.4659],
        [-1.4191, -4.6081],
        [-1.3379, -4.706],
        [-1.1486, -4.7612],
        [-1.1155, -4.7524],
        [-1.015, -4.4548],
        [-1.015, -4.4081],
        [-1.1359, -4.2926],
      ],
    ],
    [
      0,
      0.932,
      [
        [-1.3721, -4.003],
        [-1.5187, -4.0865],
        [-1.4961, -4.3527],
        [-1.4084, -4.4659],
        [-1.1359, -4.2926],
        [-1.1166, -4.0838],
      ],
    ],
    [
      0,
      1.005,
      [
        [-1.083, -3.6907],
        [-1.0366, -3.7203],
        [-1.015, -3.8411],
        [-1.015, -4.0111],
        [-1.1166, -4.0838],
        [-1.3721, -4.003],
        [-1.3888, -3.7622],
      ],
    ],
    [
      0,
      0.865,
      [
        [-1.083, -3.6907],
        [-1.3888, -3.7622],
        [-1.4627, -3.6816],
        [-1.4294, -3.4631],
        [-1.1976, -3.4196],
      ],
    ],
    [
      0,
      0.973,
      [
        [-1.1976, -3.4196],
        [-1.0855, -3.2613],
        [-1.1136, -3.0972],
        [-1.3183, -3.032],
        [-1.376, -3.0538],
        [-1.4947, -3.401],
        [-1.4294, -3.4631],
      ],
    ],
    [
      0,
      1.196,
      [
        [-1.015, -2.9966],
        [-1.1136, -3.0972],
        [-1.3183, -3.032],
        [-1.358, -2.7583],
        [-1.0862, -2.6037],
        [-1.0565, -2.6232],
        [-1.015, -2.7861],
      ],
    ],
    [
      0,
      1.041,
      [
        [-1.4683, -2.4104],
        [-1.5317, -2.6681],
        [-1.358, -2.7583],
        [-1.0862, -2.6037],
        [-1.1663, -2.4167],
        [-1.3915, -2.3754],
      ],
    ],
    [
      0,
      1.111,
      [
        [-1.2792, -1.9623],
        [-1.2007, -1.9467],
        [-1.0839, -2.283],
        [-1.1663, -2.4167],
        [-1.3915, -2.3754],
        [-1.3935, -2.0415],
      ],
    ],
    [
      0,
      1.038,
      [
        [-1.539, -1.6859],
        [-1.464, -1.5945],
        [-1.1141, -1.6182],
        [-1.1136, -1.6186],
        [-1.145, -1.89],
        [-1.2007, -1.9467],
        [-1.2792, -1.9623],
      ],
    ],
    [
      0,
      0.959,
      [
        [-1.1141, -1.6182],
        [-1.2138, -1.2492],
        [-1.4379, -1.2498],
        [-1.5185, -1.3186],
        [-1.464, -1.5945],
      ],
    ],
    [
      0,
      1.176,
      [
        [-1.1001, -1.0378],
        [-1.1876, -0.8877],
        [-1.3902, -0.8771],
        [-1.5217, -0.9544],
        [-1.4379, -1.2498],
        [-1.2138, -1.2492],
        [-1.162, -1.1959],
      ],
    ],
    [
      0,
      1.043,
      [
        [-1.0914, -0.5721],
        [-1.1131, -0.5462],
        [-1.4457, -0.568],
        [-1.3902, -0.8771],
        [-1.1876, -0.8877],
      ],
    ],
    [
      0,
      1.169,
      [
        [-1.1275, -0.3273],
        [-1.1131, -0.5462],
        [-1.4457, -0.568],
        [-1.4947, -0.5461],
        [-1.5538, -0.2668],
        [-1.4495, -0.1913],
      ],
    ],
    [
      0,
      1.169,
      [
        [-1.124, 0.0672],
        [-1.0282, -0.0575],
        [-1.0311, -0.1996],
        [-1.1275, -0.3273],
        [-1.4495, -0.1913],
        [-1.4167, -0.057],
      ],
    ],
    [
      0,
      0.963,
      [
        [-1.4891, 0.0771],
        [-1.4167, -0.057],
        [-1.124, 0.0672],
        [-1.1219, 0.3596],
        [-1.3272, 0.3441],
      ],
    ],
    [
      0,
      1.203,
      [
        [-1.3272, 0.3441],
        [-1.1219, 0.3596],
        [-1.1093, 0.3724],
        [-1.1322, 0.6888],
        [-1.4766, 0.6854],
        [-1.4931, 0.6771],
        [-1.5688, 0.459],
      ],
    ],
    [
      0,
      0.87,
      [
        [-1.1322, 0.6888],
        [-1.4766, 0.6854],
        [-1.3775, 1.0686],
        [-1.2348, 1.0169],
        [-1.1024, 0.7563],
      ],
    ],
    [
      0,
      0.905,
      [
        [-1.0532, 1.1694],
        [-1.0802, 1.423],
        [-1.4096, 1.4079],
        [-1.4361, 1.3783],
        [-1.3805, 1.0708],
        [-1.3775, 1.0686],
        [-1.2348, 1.0169],
      ],
    ],
    [
      0,
      1.03,
      [
        [-1.1869, 1.7546],
        [-1.3892, 1.7588],
        [-1.4096, 1.4079],
        [-1.0802, 1.423],
        [-1.0357, 1.4697],
      ],
    ],
    [
      0,
      0.903,
      [
        [-1.1869, 1.7546],
        [-1.3892, 1.7588],
        [-1.4517, 1.8255],
        [-1.4059, 2.0486],
        [-1.015, 2.0627],
        [-1.015, 2.0118],
        [-1.0769, 1.8378],
      ],
    ],
    [
      0,
      0.998,
      [
        [-1.015, 2.1294],
        [-1.2699, 2.4434],
        [-1.3341, 2.4519],
        [-1.4356, 2.1283],
        [-1.4059, 2.0486],
        [-1.015, 2.0627],
      ],
    ],
    [
      0,
      1.043,
      [
        [-1.015, 2.6079],
        [-1.0326, 2.5355],
        [-1.2699, 2.4434],
        [-1.3341, 2.4519],
        [-1.3899, 2.5121],
        [-1.4049, 2.5735],
        [-1.3268, 2.6667],
        [-1.015, 2.6667],
      ],
    ],
    [
      0,
      0.912,
      [
        [-1.1486, -4.7612],
        [-1.1636, -5.0],
        [-1.015, -5.0],
        [-1.015, -4.7769],
        [-1.1155, -4.7524],
      ],
    ],
    [
      0,
      1.129,
      [
        [-1.1155, -4.7524],
        [-1.015, -4.7769],
        [-1.015, -4.4548],
      ],
    ],
    [
      0,
      1.007,
      [
        [-1.1166, -4.0838],
        [-1.1359, -4.2926],
        [-1.015, -4.4081],
        [-1.015, -4.0111],
      ],
    ],
    [
      0,
      0.901,
      [
        [-1.083, -3.6907],
        [-1.0366, -3.7203],
        [-1.015, -3.7056],
        [-1.015, -3.2961],
        [-1.0855, -3.2613],
        [-1.1976, -3.4196],
      ],
    ],
    [
      0,
      1.058,
      [
        [-1.015, -2.2673],
        [-1.0839, -2.283],
        [-1.1663, -2.4167],
        [-1.0862, -2.6037],
        [-1.0565, -2.6232],
        [-1.015, -2.6114],
      ],
    ],
    [
      0,
      0.924,
      [
        [-1.145, -1.89],
        [-1.015, -1.9281],
        [-1.015, -2.2673],
        [-1.0839, -2.283],
        [-1.2007, -1.9467],
      ],
    ],
    [
      0,
      1.165,
      [
        [-1.145, -1.89],
        [-1.1136, -1.6186],
        [-1.015, -1.5967],
        [-1.015, -1.9281],
      ],
    ],
    [
      0,
      0.917,
      [
        [-1.015, -1.5967],
        [-1.1136, -1.6186],
        [-1.1141, -1.6182],
        [-1.2138, -1.2492],
        [-1.162, -1.1959],
        [-1.015, -1.2608],
      ],
    ],
    [
      0,
      0.903,
      [
        [-1.015, -1.024],
        [-1.1001, -1.0378],
        [-1.162, -1.1959],
        [-1.015, -1.2608],
      ],
    ],
    [
      0,
      0.997,
      [
        [-1.015, -0.5855],
        [-1.0914, -0.5721],
        [-1.1876, -0.8877],
        [-1.1001, -1.0378],
        [-1.015, -1.024],
      ],
    ],
    [
      0,
      1.088,
      [
        [-1.0311, -0.1996],
        [-1.015, -0.2044],
        [-1.015, -0.5855],
        [-1.0914, -0.5721],
        [-1.1131, -0.5462],
        [-1.1275, -0.3273],
      ],
    ],
    [
      0,
      0.873,
      [
        [-1.015, -0.0531],
        [-1.0282, -0.0575],
        [-1.124, 0.0672],
        [-1.1219, 0.3596],
        [-1.1093, 0.3724],
        [-1.015, 0.3661],
      ],
    ],
    [
      0,
      1.082,
      [
        [-1.015, 0.7793],
        [-1.1024, 0.7563],
        [-1.1322, 0.6888],
        [-1.1093, 0.3724],
        [-1.015, 0.3661],
      ],
    ],
    [
      0,
      1.064,
      [
        [-1.015, 0.7793],
        [-1.1024, 0.7563],
        [-1.2348, 1.0169],
        [-1.0532, 1.1694],
        [-1.015, 1.1605],
      ],
    ],
    [
      0,
      0.926,
      [
        [-1.0357, 1.4697],
        [-1.0802, 1.423],
        [-1.0532, 1.1694],
        [-1.015, 1.1605],
        [-1.015, 1.4747],
      ],
    ],
    [
      0,
      1.132,
      [
        [-1.1869, 1.7546],
        [-1.0357, 1.4697],
        [-1.015, 1.4747],
        [-1.015, 1.7924],
        [-1.0769, 1.8378],
      ],
    ],
    [
      0,
      1.19,
      [
        [-1.0769, 1.8378],
        [-1.015, 2.0118],
        [-1.015, 1.7924],
      ],
    ],
    [
      0,
      0.869,
      [
        [-1.015, 2.1294],
        [-1.2699, 2.4434],
        [-1.0326, 2.5355],
        [-1.015, 2.5253],
      ],
    ],
    [
      0,
      0.966,
      [
        [0.255, -4.6883],
        [0.2797, -4.7079],
        [0.255, -4.8059],
      ],
    ],
    [
      0,
      1.186,
      [
        [0.255, 1.8425],
        [0.258, 1.7821],
        [0.255, 1.7807],
      ],
    ],
    [
      0,
      1.001,
      [
        [0.255, 2.5589],
        [0.3608, 2.4677],
        [0.255, 2.4093],
      ],
    ],
    [
      0,
      0.937,
      [
        [0.4555, -5.0],
        [0.4818, -4.9816],
        [0.4954, -5.0],
      ],
    ],
    [
      0,
      1.019,
      [
        [0.4555, -5.0],
        [0.4818, -4.9816],
        [0.4822, -4.7586],
        [0.2797, -4.7079],
        [0.255, -4.8059],
        [0.255, -5.0],
      ],
    ],
    [
      0,
      1.05,
      [
        [0.2797, -4.7079],
        [0.255, -4.6883],
        [0.255, -4.3827],
        [0.5539, -4.3259],
        [0.5691, -4.7253],
        [0.4822, -4.7586],
      ],
    ],
    [
      0,
      1.042,
      [
        [0.255, -4.121],
        [0.294, -3.9913],
        [0.4407, -3.9979],
        [0.5737, -4.306],
        [0.5539, -4.3259],
        [0.255, -4.3827],
      ],
    ],
    [
      0,
      0.966,
      [
        [0.255, -3.6043],
        [0.4573, -3.6081],
        [0.5909, -3.7565],
        [0.5658, -3.9171],
        [0.4407, -3.9979],
        [0.294, -3.9913],
        [0.255, -3.9532],
      ],
    ],
    [
      0,
      1.016,
      [
        [0.255, -3.3668],
        [0.5238, -3.1914],
        [0.6253, -3.3722],
        [0.4573, -3.6081],
        [0.255, -3.6043],
      ],
    ],
    [
      0,
      1.141,
      [
        [0.5135, -3.0343],
        [0.2667, -2.944],
        [0.255, -2.9537],
        [0.255, -3.3668],
        [0.5238, -3.1914],
        [0.5343, -3.0559],
      ],
    ],
    [
      0,
      0.989,
      [
        [0.255, -2.9126],
        [0.2667, -2.944],
        [0.5135, -3.0343],
        [0.5634, -2.6744],
        [0.255, -2.6298],
      ],
    ],
    [
      0,
      0.962,
      [
        [0.5955, -2.643],
        [0.5634, -2.6744],
        [0.255, -2.6298],
        [0.255, -2.4247],
        [0.5127, -2.3162],
      ],
    ],
    [
      0,
      0.99,
      [
        [0.5219, -2.3047],
        [0.5054, -2.1075],
        [0.3399, -1.9417],
        [0.255, -1.9527],
        [0.255, -2.4247],
        [0.5127, -2.3162],
      ],
    ],
    [
      0,
      1.135,
      [
        [0.255, -1.5783],
        [0.4428, -1.5796],
        [0.4857, -1.6667],
        [0.3399, -1.9417],
        [0.255, -1.9527],
      ],
    ],
    [
      0,
      0.91,
      [
        [0.4428, -1.5796],
        [0.463, -1.3953],
        [0.255, -1.2933],
        [0.255, -1.5783],
      ],
    ],
    [
      0,
      0.927,
      [
        [0.3627, -0.9417],
        [0.2791, -0.9465],
        [0.255, -0.9616],
        [0.255, -1.2933],
        [0.463, -1.3953],
        [0.562, -1.2963],
      ],
    ],
    [
      0,
      1.023,
      [
        [0.5192, -0.5873],
        [0.255, -0.5333],
        [0.255, -0.8612],
        [0.2791, -0.9465],
        [0.3627, -0.9417],
        [0.5429, -0.8279],
        [0.5755, -0.6506],
      ],
    ],
    [
      0,
      1.152,
      [
        [0.5266, -0.3081],
        [0.255, -0.3262],
        [0.255, -0.5333],
        [0.5192, -0.5873],
      ],
    ],
    [
      0,
      1.119,
      [
        [0.5266, -0.3081],
        [0.255, -0.3262],
        [0.255, 0.0178],
        [0.2603, 0.0237],
        [0.4093, 0.0061],
        [0.4211, -0.0012],
        [0.5428, -0.2858],
      ],
    ],
    [
      0,
      0.877,
      [
        [0.4805, 0.4601],
        [0.615, 0.34],
        [0.4093, 0.0061],
        [0.2603, 0.0237],
        [0.255, 0.0432],
        [0.255, 0.295],
      ],
    ],
    [
      0,
      1.059,
      [
        [0.4599, 0.6772],
        [0.255, 0.7],
        [0.255, 0.295],
        [0.4805, 0.4601],
      ],
    ],
    [
      0,
      1.141,
      [
        [0.4599, 0.6772],
        [0.4772, 0.6954],
        [0.5083, 1.0754],
        [0.255, 1.0633],
        [0.255, 0.7],
      ],
    ],
    [
      0,
      1.079,
      [
        [0.5083, 1.0754],
        [0.5295, 1.1001],
        [0.4385, 1.3975],
        [0.255, 1.3953],
        [0.255, 1.0633],
      ],
    ],
    [
      0,
      1.147,
      [
        [0.5126, 1.71],
        [0.258, 1.7821],
        [0.255, 1.7807],
        [0.255, 1.3953],
        [0.4385, 1.3975],
        [0.4977, 1.4955],
      ],
    ],
    [
      0,
      0.896,
      [
        [0.5864, 2.056],
        [0.5431, 1.7348],
        [0.5126, 1.71],
        [0.258, 1.7821],
        [0.255, 1.8425],
        [0.255, 2.0708],
        [0.4927, 2.1801],
      ],
    ],
    [
      0,
      0.896,
      [
        [0.4927, 2.1801],
        [0.255, 2.0708],
        [0.255, 2.4093],
        [0.3608, 2.4677],
        [0.471, 2.4553],
        [0.5078, 2.4128],
      ],
    ],
    [
      0,
      1.105,
      [
        [0.3608, 2.4677],
        [0.471, 2.4553],
        [0.5028, 2.6667],
        [0.255, 2.6667],
        [0.255, 2.5589],
      ],
    ],
    [
      0,
      0.976,
      [
        [0.9519, -5.0],
        [0.8631, -4.9173],
        [0.7655, -5.0],
      ],
    ],
    [
      0,
      1.033,
      [
        [0.4954, -5.0],
        [0.4818, -4.9816],
        [0.4822, -4.7586],
        [0.5691, -4.7253],
        [0.7357, -4.7372],
        [0.8162, -4.7998],
        [0.8631, -4.9173],
        [0.7655, -5.0],
      ],
    ],
    [
      0,
      1.099,
      [
        [0.8716, -4.3517],
        [0.7357, -4.7372],
        [0.5691, -4.7253],
        [0.5539, -4.3259],
        [0.5737, -4.306],
        [0.796, -4.2791],
      ],
    ],
    [
      0,
      1.004,
      [
        [0.796, -4.2791],
        [0.5737, -4.306],
        [0.4407, -3.9979],
        [0.5658, -3.9171],
        [0.7672, -4.0092],
        [0.8141, -4.0909],
      ],
    ],
    [
      0,
      1.204,
      [
        [0.9496, -3.6938],
        [0.7672, -4.0092],
        [0.5658, -3.9171],
        [0.5909, -3.7565],
        [0.8805, -3.6253],
      ],
    ],
    [
      0,
      1.048,
      [
        [0.8805, -3.6253],
        [0.5909, -3.7565],
        [0.4573, -3.6081],
        [0.6253, -3.3722],
        [0.848, -3.4634],
      ],
    ],
    [
      0,
      0.938,
      [
        [0.9259, -3.3725],
        [0.9061, -2.9678],
        [0.5343, -3.0559],
        [0.5238, -3.1914],
        [0.6253, -3.3722],
        [0.848, -3.4634],
      ],
    ],
    [
      0,
      1.128,
      [
        [0.8122, -2.6463],
        [0.8853, -2.7366],
        [0.9077, -2.9663],
        [0.9061, -2.9678],
        [0.5343, -3.0559],
        [0.5135, -3.0343],
        [0.5634, -2.6744],
        [0.5955, -2.643],
      ],
    ],
    [
      0,
      0.899,
      [
        [0.8122, -2.6463],
        [0.8589, -2.3468],
        [0.5219, -2.3047],
        [0.5127, -2.3162],
        [0.5955, -2.643],
      ],
    ],
    [
      0,
      0.875,
      [
        [0.5219, -2.3047],
        [0.5054, -2.1075],
        [0.8405, -1.9325],
        [0.8963, -1.9847],
        [0.8766, -2.3351],
        [0.8589, -2.3468],
      ],
    ],
    [
      0,
      1.046,
      [
        [0.3399, -1.9417],
        [0.5054, -2.1075],
        [0.8405, -1.9325],
        [0.7985, -1.7305],
        [0.4857, -1.6667],
      ],
    ],
    [
      0,
      0.975,
      [
        [0.7939, -1.2396],
        [0.562, -1.2963],
        [0.463, -1.3953],
        [0.4428, -1.5796],
        [0.4857, -1.6667],
        [0.7985, -1.7305],
        [0.8273, -1.6947],
        [0.8349, -1.2807],
      ],
    ],
    [
      0,
      1.001,
      [
        [0.7939, -1.2396],
        [0.562, -1.2963],
        [0.3627, -0.9417],
        [0.5429, -0.8279],
        [0.8007, -1.0176],
        [0.814, -1.0482],
      ],
    ],
    [
      0,
      1.105,
      [
        [0.884, -0.5406],
        [0.9895, -0.6232],
        [0.8007, -1.0176],
        [0.5429, -0.8279],
        [0.5755, -0.6506],
      ],
    ],
    [
      0,
      1.052,
      [
        [0.8619, -0.2661],
        [0.884, -0.5406],
        [0.5755, -0.6506],
        [0.5192, -0.5873],
        [0.5266, -0.3081],
        [0.5428, -0.2858],
        [0.8411, -0.2404],
      ],
    ],
    [
      0,
      1.068,
      [
        [0.8411, -0.2404],
        [0.8228, 0.0091],
        [0.4211, -0.0012],
        [0.5428, -0.2858],
      ],
    ],
    [
      0,
      1.167,
      [
        [0.778, 0.2994],
        [0.8432, 0.0501],
        [0.8228, 0.0091],
        [0.4211, -0.0012],
        [0.4093, 0.0061],
        [0.615, 0.34],
      ],
    ],
    [
      0,
      1.102,
      [
        [0.4599, 0.6772],
        [0.4772, 0.6954],
        [0.7706, 0.7057],
        [0.8376, 0.6579],
        [0.8939, 0.4258],
        [0.778, 0.2994],
        [0.615, 0.34],
        [0.4805, 0.4601],
      ],
    ],
    [
      0,
      0.91,
      [
        [0.5083, 1.0754],
        [0.5295, 1.1001],
        [0.7533, 1.1112],
        [0.8416, 1.0525],
        [0.7706, 0.7057],
        [0.4772, 0.6954],
      ],
    ],
    [
      0,
      0.861,
      [
        [0.4977, 1.4955],
        [0.4385, 1.3975],
        [0.5295, 1.1001],
        [0.7533, 1.1112],
        [0.8306, 1.3986],
      ],
    ],
    [
      0,
      1.053,
      [
        [0.5431, 1.7348],
        [0.8363, 1.7134],
        [0.9183, 1.4684],
        [0.8306, 1.3986],
        [0.4977, 1.4955],
        [0.5126, 1.71],
      ],
    ],
    [
      0,
      1.204,
      [
        [0.9307, 1.8156],
        [0.8363, 1.7134],
        [0.5431, 1.7348],
        [0.5864, 2.056],
        [0.8697, 2.0634],
      ],
    ],
    [
      0,
      1.215,
      [
        [0.8865, 2.0849],
        [0.8754, 2.4437],
        [0.5078, 2.4128],
        [0.4927, 2.1801],
        [0.5864, 2.056],
        [0.8697, 2.0634],
      ],
    ],
    [
      0,
      1.087,
      [
        [0.5078, 2.4128],
        [0.471, 2.4553],
        [0.5028, 2.6667],
        [0.8823, 2.6667],
        [0.8899, 2.4547],
        [0.8754, 2.4437],
      ],
    ],
    [
      0,
      1.207,
      [
        [1.2896, -4.7336],
        [1.1619, -4.6066],
        [0.8162, -4.7998],
        [0.8631, -4.9173],
        [0.9519, -5.0],
        [1.0855, -5.0],
      ],
    ],
    [
      0,
      1.152,
      [
        [1.0464, -4.3721],
        [0.8716, -4.3517],
        [0.7357, -4.7372],
        [0.8162, -4.7998],
        [1.1619, -4.6066],
        [1.135, -4.4404],
      ],
    ],
    [
      0,
      1.061,
      [
        [1.1777, -3.9776],
        [1.1722, -3.9701],
        [0.8141, -4.0909],
        [0.796, -4.2791],
        [0.8716, -4.3517],
        [1.0464, -4.3721],
      ],
    ],
    [
      0,
      1.036,
      [
        [1.1722, -3.9701],
        [1.1349, -3.7622],
        [0.9496, -3.6938],
        [0.7672, -4.0092],
        [0.8141, -4.0909],
      ],
    ],
    [
      0,
      0.873,
      [
        [1.1349, -3.7622],
        [0.9496, -3.6938],
        [0.8805, -3.6253],
        [0.848, -3.4634],
        [0.9259, -3.3725],
        [1.1623, -3.3431],
        [1.1931, -3.7134],
      ],
    ],
    [
      0,
      1.042,
      [
        [1.1901, -3.0372],
        [1.2727, -3.258],
        [1.1623, -3.3431],
        [0.9259, -3.3725],
        [0.9061, -2.9678],
        [0.9077, -2.9663],
        [1.1245, -2.9867],
      ],
    ],
    [
      0,
      1.175,
      [
        [1.1878, -2.5614],
        [0.8853, -2.7366],
        [0.9077, -2.9663],
        [1.1245, -2.9867],
        [1.2847, -2.6594],
      ],
    ],
    [
      0,
      1.098,
      [
        [1.1567, -2.3852],
        [0.8766, -2.3351],
        [0.8589, -2.3468],
        [0.8122, -2.6463],
        [0.8853, -2.7366],
        [1.1878, -2.5614],
      ],
    ],
    [
      0,
      1.077,
      [
        [1.1567, -2.3852],
        [0.8766, -2.3351],
        [0.8963, -1.9847],
        [1.1373, -1.9906],
        [1.2569, -2.0494],
        [1.1766, -2.3633],
      ],
    ],
    [
      0,
      0.966,
      [
        [1.1373, -1.9906],
        [0.8963, -1.9847],
        [0.8405, -1.9325],
        [0.7985, -1.7305],
        [0.8273, -1.6947],
        [1.1465, -1.6233],
      ],
    ],
    [
      0,
      1.21,
      [
        [0.8349, -1.2807],
        [0.8273, -1.6947],
        [1.1465, -1.6233],
        [1.2106, -1.5734],
        [1.2404, -1.3762],
        [1.1669, -1.3333],
      ],
    ],
    [
      0,
      1.019,
      [
        [0.7939, -1.2396],
        [0.814, -1.0482],
        [1.119, -0.9809],
        [1.1669, -1.3333],
        [0.8349, -1.2807],
      ],
    ],
    [
      0,
      1.148,
      [
        [1.119, -0.9809],
        [1.2041, -0.8894],
        [1.1333, -0.6509],
        [0.9895, -0.6232],
        [0.8007, -1.0176],
        [0.814, -1.0482],
      ],
    ],
    [
      0,
      1.026,
      [
        [0.8619, -0.2661],
        [1.182, -0.2243],
        [1.3079, -0.2813],
        [1.1557, -0.6347],
        [1.1333, -0.6509],
        [0.9895, -0.6232],
        [0.884, -0.5406],
      ],
    ],
    [
      0,
      1.054,
      [
        [0.8619, -0.2661],
        [1.182, -0.2243],
        [1.115, 0.084],
        [0.8432, 0.0501],
        [0.8228, 0.0091],
        [0.8411, -0.2404],
      ],
    ],
    [
      0,
      0.994,
      [
        [0.8939, 0.4258],
        [0.778, 0.2994],
        [0.8432, 0.0501],
        [1.115, 0.084],
        [1.2002, 0.1506],
        [1.1771, 0.3897],
        [1.1366, 0.4219],
      ],
    ],
    [
      0,
      1.137,
      [
        [1.1696, 0.7879],
        [1.1366, 0.4219],
        [0.8939, 0.4258],
        [0.8376, 0.6579],
        [1.1476, 0.8032],
      ],
    ],
    [
      0,
      1.015,
      [
        [1.1476, 0.8032],
        [1.046, 1.0387],
        [0.8416, 1.0525],
        [0.7706, 0.7057],
        [0.8376, 0.6579],
      ],
    ],
    [
      0,
      1.074,
      [
        [1.2012, 1.403],
        [0.9183, 1.4684],
        [0.8306, 1.3986],
        [0.7533, 1.1112],
        [0.8416, 1.0525],
        [1.046, 1.0387],
        [1.1612, 1.1849],
      ],
    ],
    [
      0,
      0.91,
      [
        [1.2012, 1.403],
        [0.9183, 1.4684],
        [0.8363, 1.7134],
        [0.9307, 1.8156],
        [1.1307, 1.8041],
        [1.2274, 1.6992],
        [1.2419, 1.4348],
      ],
    ],
    [
      0,
      1.033,
      [
        [1.1307, 1.8041],
        [1.227, 2.0815],
        [1.1865, 2.1181],
        [0.8865, 2.0849],
        [0.8697, 2.0634],
        [0.9307, 1.8156],
      ],
    ],
    [
      0,
      1.023,
      [
        [0.8865, 2.0849],
        [0.8754, 2.4437],
        [0.8899, 2.4547],
        [1.143, 2.433],
        [1.1865, 2.1181],
      ],
    ],
    [
      0,
      0.926,
      [
        [0.8899, 2.4547],
        [0.8823, 2.6667],
        [1.2662, 2.6667],
        [1.2268, 2.4878],
        [1.143, 2.433],
      ],
    ],
    [
      0,
      0.942,
      [
        [1.3496, -4.7445],
        [1.4949, -5.0],
        [1.0855, -5.0],
        [1.2896, -4.7336],
      ],
    ],
    [
      0,
      1.214,
      [
        [1.4691, -4.6531],
        [1.3496, -4.7445],
        [1.2896, -4.7336],
        [1.1619, -4.6066],
        [1.135, -4.4404],
        [1.4418, -4.2969],
        [1.5745, -4.4289],
      ],
    ],
    [
      0,
      1.024,
      [
        [1.4384, -4.0976],
        [1.4418, -4.2969],
        [1.135, -4.4404],
        [1.0464, -4.3721],
        [1.1777, -3.9776],
      ],
    ],
    [
      0,
      1.139,
      [
        [1.4384, -4.0976],
        [1.4507, -4.0885],
        [1.5961, -3.6782],
        [1.4503, -3.6218],
        [1.1931, -3.7134],
        [1.1349, -3.7622],
        [1.1722, -3.9701],
        [1.1777, -3.9776],
      ],
    ],
    [
      0,
      1.077,
      [
        [1.1931, -3.7134],
        [1.4503, -3.6218],
        [1.3781, -3.298],
        [1.2727, -3.258],
        [1.1623, -3.3431],
      ],
    ],
    [
      0,
      1.053,
      [
        [1.5166, -2.9178],
        [1.1901, -3.0372],
        [1.2727, -3.258],
        [1.3781, -3.298],
        [1.4014, -3.287],
        [1.559, -2.9576],
      ],
    ],
    [
      0,
      1.052,
      [
        [1.4755, -2.6835],
        [1.2847, -2.6594],
        [1.1245, -2.9867],
        [1.1901, -3.0372],
        [1.5166, -2.9178],
      ],
    ],
    [
      0,
      1.045,
      [
        [1.4957, -2.665],
        [1.5431, -2.3749],
        [1.5361, -2.3706],
        [1.1766, -2.3633],
        [1.1567, -2.3852],
        [1.1878, -2.5614],
        [1.2847, -2.6594],
        [1.4755, -2.6835],
      ],
    ],
    [
      0,
      1.118,
      [
        [1.1766, -2.3633],
        [1.2569, -2.0494],
        [1.3716, -2.0106],
        [1.5361, -2.3706],
      ],
    ],
    [
      0,
      1.054,
      [
        [1.3823, -2.0013],
        [1.4296, -1.7728],
        [1.2106, -1.5734],
        [1.1465, -1.6233],
        [1.1373, -1.9906],
        [1.2569, -2.0494],
        [1.3716, -2.0106],
      ],
    ],
    [
      0,
      0.995,
      [
        [1.38, -1.311],
        [1.4908, -1.3636],
        [1.6239, -1.6763],
        [1.4296, -1.7728],
        [1.2106, -1.5734],
        [1.2404, -1.3762],
      ],
    ],
    [
      0,
      1.012,
      [
        [1.119, -0.9809],
        [1.2041, -0.8894],
        [1.4579, -1.0081],
        [1.38, -1.311],
        [1.2404, -1.3762],
        [1.1669, -1.3333],
      ],
    ],
    [
      0,
      1.149,
      [
        [1.1333, -0.6509],
        [1.2041, -0.8894],
        [1.4579, -1.0081],
        [1.5596, -0.9496],
        [1.4484, -0.6413],
        [1.1557, -0.6347],
      ],
    ],
    [
      0,
      1.202,
      [
        [1.1557, -0.6347],
        [1.3079, -0.2813],
        [1.4126, -0.2494],
        [1.5032, -0.2972],
        [1.5761, -0.5008],
        [1.4484, -0.6413],
      ],
    ],
    [
      0,
      0.867,
      [
        [1.182, -0.2243],
        [1.115, 0.084],
        [1.2002, 0.1506],
        [1.4146, 0.07],
        [1.4326, 0.0378],
        [1.4126, -0.2494],
        [1.3079, -0.2813],
      ],
    ],
    [
      0,
      0.953,
      [
        [1.4146, 0.07],
        [1.2002, 0.1506],
        [1.1771, 0.3897],
        [1.4998, 0.475],
        [1.5586, 0.3529],
      ],
    ],
    [
      0,
      0.891,
      [
        [1.4892, 0.7858],
        [1.1696, 0.7879],
        [1.1366, 0.4219],
        [1.1771, 0.3897],
        [1.4998, 0.475],
        [1.5654, 0.7088],
      ],
    ],
    [
      0,
      1.171,
      [
        [1.1612, 1.1849],
        [1.046, 1.0387],
        [1.1476, 0.8032],
        [1.1696, 0.7879],
        [1.4892, 0.7858],
        [1.4911, 1.0022],
      ],
    ],
    [
      0,
      1.068,
      [
        [1.2012, 1.403],
        [1.1612, 1.1849],
        [1.4911, 1.0022],
        [1.5631, 1.1154],
        [1.3844, 1.4241],
        [1.2419, 1.4348],
      ],
    ],
    [
      0,
      0.905,
      [
        [1.2419, 1.4348],
        [1.2274, 1.6992],
        [1.4633, 1.8331],
        [1.6171, 1.7566],
        [1.5649, 1.5043],
        [1.3844, 1.4241],
      ],
    ],
    [
      0,
      0.94,
      [
        [1.4633, 1.8331],
        [1.2274, 1.6992],
        [1.1307, 1.8041],
        [1.227, 2.0815],
        [1.3993, 2.0749],
      ],
    ],
    [
      0,
      1.074,
      [
        [1.3993, 2.0749],
        [1.227, 2.0815],
        [1.1865, 2.1181],
        [1.143, 2.433],
        [1.2268, 2.4878],
        [1.501, 2.3662],
        [1.5045, 2.3618],
        [1.5288, 2.1867],
      ],
    ],
    [
      0,
      0.905,
      [
        [1.5769, 2.6667],
        [1.501, 2.3662],
        [1.2268, 2.4878],
        [1.2662, 2.6667],
      ],
    ],
    [
      0,
      0.909,
      [
        [1.7689, -4.7988],
        [1.721, -4.9916],
        [1.5976, -5.0],
        [1.4949, -5.0],
        [1.3496, -4.7445],
        [1.4691, -4.6531],
      ],
    ],
    [
      0,
      1.003,
      [
        [1.7689, -4.7988],
        [1.4691, -4.6531],
        [1.5745, -4.4289],
        [1.8319, -4.4359],
        [1.873, -4.6695],
      ],
    ],
    [
      0,
      0.873,
      [
        [1.8319, -4.4359],
        [1.8343, -4.433],
        [1.8454, -4.1221],
        [1.7971, -4.0708],
        [1.4507, -4.0885],
        [1.4384, -4.0976],
        [1.4418, -4.2969],
        [1.5745, -4.4289],
      ],
    ],
    [
      0,
      0.939,
      [
        [1.7971, -4.0708],
        [1.7946, -3.7407],
        [1.6925, -3.6636],
        [1.5961, -3.6782],
        [1.4507, -4.0885],
      ],
    ],
    [
      0,
      1.063,
      [
        [1.6925, -3.6636],
        [1.8225, -3.278],
        [1.8209, -3.2741],
        [1.4014, -3.287],
        [1.3781, -3.298],
        [1.4503, -3.6218],
        [1.5961, -3.6782],
      ],
    ],
    [
      0,
      1.147,
      [
        [1.8398, -3.0525],
        [1.8209, -3.2741],
        [1.4014, -3.287],
        [1.559, -2.9576],
      ],
    ],
    [
      0,
      0.964,
      [
        [1.8305, -2.6581],
        [1.4957, -2.665],
        [1.4755, -2.6835],
        [1.5166, -2.9178],
        [1.559, -2.9576],
        [1.8398, -3.0525],
        [1.8714, -3.0187],
        [1.8814, -2.6966],
      ],
    ],
    [
      0,
      1.178,
      [
        [1.8305, -2.6581],
        [1.7576, -2.3081],
        [1.7532, -2.3042],
        [1.5431, -2.3749],
        [1.4957, -2.665],
      ],
    ],
    [
      0,
      1.163,
      [
        [1.5431, -2.3749],
        [1.7532, -2.3042],
        [1.7633, -2.0622],
        [1.3823, -2.0013],
        [1.3716, -2.0106],
        [1.5361, -2.3706],
      ],
    ],
    [
      0,
      1.04,
      [
        [1.7633, -2.0622],
        [1.3823, -2.0013],
        [1.4296, -1.7728],
        [1.6239, -1.6763],
        [1.7746, -1.7016],
        [1.803, -1.7271],
        [1.8787, -1.9296],
      ],
    ],
    [
      0,
      0.982,
      [
        [1.4908, -1.3636],
        [1.6239, -1.6763],
        [1.7746, -1.7016],
        [1.8315, -1.3013],
      ],
    ],
    [
      0,
      0.874,
      [
        [1.4579, -1.0081],
        [1.38, -1.311],
        [1.4908, -1.3636],
        [1.8315, -1.3013],
        [1.8637, -1.2684],
        [1.8672, -1.0633],
        [1.7694, -0.9361],
        [1.5596, -0.9496],
      ],
    ],
    [
      0,
      0.974,
      [
        [1.4484, -0.6413],
        [1.5761, -0.5008],
        [1.8604, -0.6303],
        [1.8692, -0.6489],
        [1.7694, -0.9361],
        [1.5596, -0.9496],
      ],
    ],
    [
      0,
      0.887,
      [
        [1.8476, -0.158],
        [1.9288, -0.3197],
        [1.8604, -0.6303],
        [1.5761, -0.5008],
        [1.5032, -0.2972],
      ],
    ],
    [
      0,
      0.939,
      [
        [1.7876, 0.0359],
        [1.4326, 0.0378],
        [1.4126, -0.2494],
        [1.5032, -0.2972],
        [1.8476, -0.158],
        [1.8709, -0.0634],
      ],
    ],
    [
      0,
      0.879,
      [
        [1.7876, 0.0359],
        [1.4326, 0.0378],
        [1.4146, 0.07],
        [1.5586, 0.3529],
        [1.7578, 0.2675],
      ],
    ],
    [
      0,
      1.145,
      [
        [1.8428, 0.6396],
        [1.9125, 0.3807],
        [1.7578, 0.2675],
        [1.5586, 0.3529],
        [1.4998, 0.475],
        [1.5654, 0.7088],
        [1.6459, 0.7156],
      ],
    ],
    [
      0,
      1.095,
      [
        [1.7913, 1.1912],
        [1.5631, 1.1154],
        [1.4911, 1.0022],
        [1.4892, 0.7858],
        [1.5654, 0.7088],
        [1.6459, 0.7156],
        [1.8883, 1.0492],
      ],
    ],
    [
      0,
      0.927,
      [
        [1.8273, 1.3634],
        [1.5649, 1.5043],
        [1.3844, 1.4241],
        [1.5631, 1.1154],
        [1.7913, 1.1912],
      ],
    ],
    [
      0,
      1.162,
      [
        [1.9457, 1.4432],
        [1.8415, 1.7696],
        [1.7617, 1.8263],
        [1.6171, 1.7566],
        [1.5649, 1.5043],
        [1.8273, 1.3634],
      ],
    ],
    [
      0,
      0.871,
      [
        [1.7617, 1.8263],
        [1.7958, 2.0795],
        [1.7833, 2.0904],
        [1.5288, 2.1867],
        [1.3993, 2.0749],
        [1.4633, 1.8331],
        [1.6171, 1.7566],
      ],
    ],
    [
      0,
      1.173,
      [
        [1.7833, 2.0904],
        [1.8063, 2.4665],
        [1.5045, 2.3618],
        [1.5288, 2.1867],
      ],
    ],
    [
      0,
      1.199,
      [
        [1.8063, 2.4665],
        [1.5045, 2.3618],
        [1.501, 2.3662],
        [1.5769, 2.6667],
        [1.7524, 2.6667],
        [1.8094, 2.47],
      ],
    ],
    [
      0,
      1.025,
      [
        [1.7689, -4.7988],
        [1.721, -4.9916],
        [1.7289, -5.0],
        [2.0792, -5.0],
        [2.1175, -4.9802],
        [2.1377, -4.7848],
        [1.873, -4.6695],
      ],
    ],
    [
      0,
      1.07,
      [
        [1.873, -4.6695],
        [2.1377, -4.7848],
        [2.2562, -4.7075],
        [2.1944, -4.4193],
        [2.1381, -4.3862],
        [1.8343, -4.433],
        [1.8319, -4.4359],
      ],
    ],
    [
      0,
      1.052,
      [
        [2.1025, -4.0522],
        [1.8454, -4.1221],
        [1.8343, -4.433],
        [2.1381, -4.3862],
        [2.1581, -4.1057],
      ],
    ],
    [
      0,
      1.068,
      [
        [2.1025, -4.0522],
        [2.1292, -3.7409],
        [1.7946, -3.7407],
        [1.7971, -4.0708],
        [1.8454, -4.1221],
      ],
    ],
    [
      0,
      1.004,
      [
        [1.7946, -3.7407],
        [2.1292, -3.7409],
        [2.1317, -3.739],
        [2.1734, -3.4375],
        [1.8225, -3.278],
        [1.6925, -3.6636],
      ],
    ],
    [
      0,
      0.906,
      [
        [1.8714, -3.0187],
        [2.2144, -2.9992],
        [2.2832, -3.0834],
        [2.2376, -3.3958],
        [2.1734, -3.4375],
        [1.8225, -3.278],
        [1.8209, -3.2741],
        [1.8398, -3.0525],
      ],
    ],
    [
      0,
      1.019,
      [
        [1.8814, -2.6966],
        [2.1863, -2.5572],
        [2.3198, -2.6833],
        [2.2144, -2.9992],
        [1.8714, -3.0187],
      ],
    ],
    [
      0,
      1.174,
      [
        [1.8305, -2.6581],
        [1.7576, -2.3081],
        [2.1743, -2.3657],
        [2.1863, -2.5572],
        [1.8814, -2.6966],
      ],
    ],
    [
      0,
      1.12,
      [
        [2.1473, -1.9829],
        [1.8787, -1.9296],
        [1.7633, -2.0622],
        [1.7532, -2.3042],
        [1.7576, -2.3081],
        [2.1743, -2.3657],
        [2.2355, -2.2448],
        [2.1629, -2.0084],
      ],
    ],
    [
      0,
      1.009,
      [
        [2.1473, -1.9829],
        [1.8787, -1.9296],
        [1.803, -1.7271],
        [2.0962, -1.554],
        [2.3031, -1.7021],
      ],
    ],
    [
      0,
      1.142,
      [
        [2.0962, -1.554],
        [1.803, -1.7271],
        [1.7746, -1.7016],
        [1.8315, -1.3013],
        [1.8637, -1.2684],
        [2.0712, -1.385],
      ],
    ],
    [
      0,
      1.128,
      [
        [2.2887, -1.2801],
        [2.0712, -1.385],
        [1.8637, -1.2684],
        [1.8672, -1.0633],
        [2.1201, -1.0281],
      ],
    ],
    [
      0,
      0.882,
      [
        [2.0758, -0.6598],
        [1.8692, -0.6489],
        [1.7694, -0.9361],
        [1.8672, -1.0633],
        [2.1201, -1.0281],
        [2.2428, -0.9045],
      ],
    ],
    [
      0,
      1.092,
      [
        [2.2116, -0.5629],
        [2.2582, -0.3559],
        [2.2441, -0.3377],
        [1.9288, -0.3197],
        [1.8604, -0.6303],
        [1.8692, -0.6489],
        [2.0758, -0.6598],
      ],
    ],
    [
      0,
      1.033,
      [
        [2.1244, 0.0443],
        [1.8709, -0.0634],
        [1.8476, -0.158],
        [1.9288, -0.3197],
        [2.2441, -0.3377],
        [2.2595, 0.0098],
      ],
    ],
    [
      0,
      1.153,
      [
        [2.0433, 0.3445],
        [1.9125, 0.3807],
        [1.7578, 0.2675],
        [1.7876, 0.0359],
        [1.8709, -0.0634],
        [2.1244, 0.0443],
      ],
    ],
    [
      0,
      1.015,
      [
        [1.8428, 0.6396],
        [1.9125, 0.3807],
        [2.0433, 0.3445],
        [2.2439, 0.4912],
        [2.1877, 0.7509],
        [2.1508, 0.7722],
      ],
    ],
    [
      0,
      1.114,
      [
        [1.8883, 1.0492],
        [1.6459, 0.7156],
        [1.8428, 0.6396],
        [2.1508, 0.7722],
        [2.0684, 0.9865],
      ],
    ],
    [
      0,
      0.896,
      [
        [1.9457, 1.4432],
        [1.8273, 1.3634],
        [1.7913, 1.1912],
        [1.8883, 1.0492],
        [2.0684, 0.9865],
        [2.1073, 1.0392],
        [2.1685, 1.4445],
      ],
    ],
    [
      0,
      1.065,
      [
        [1.9457, 1.4432],
        [1.8415, 1.7696],
        [2.1032, 1.8122],
        [2.1992, 1.6947],
        [2.1845, 1.4518],
        [2.1685, 1.4445],
      ],
    ],
    [
      0,
      1.142,
      [
        [1.7617, 1.8263],
        [1.8415, 1.7696],
        [2.1032, 1.8122],
        [2.1482, 2.1622],
        [1.7958, 2.0795],
      ],
    ],
    [
      0,
      1.19,
      [
        [1.7833, 2.0904],
        [1.8063, 2.4665],
        [1.8094, 2.47],
        [2.1236, 2.4263],
        [2.1609, 2.3788],
        [2.1593, 2.1716],
        [2.1482, 2.1622],
        [1.7958, 2.0795],
      ],
    ],
    [
      0,
      1.219,
      [
        [2.1236, 2.4263],
        [2.1026, 2.6667],
        [1.7524, 2.6667],
        [1.8094, 2.47],
      ],
    ],
    [
      0,
      1.173,
      [
        [2.1408, -5.0],
        [2.1175, -4.9802],
        [2.1377, -4.7848],
        [2.2562, -4.7075],
        [2.4864, -4.7375],
        [2.4971, -5.0],
      ],
    ],
    [
      0,
      1.124,
      [
        [2.4864, -4.7375],
        [2.2562, -4.7075],
        [2.1944, -4.4193],
        [2.5094, -4.3128],
        [2.5758, -4.3773],
        [2.5321, -4.7012],
      ],
    ],
    [
      0,
      1.053,
      [
        [2.1581, -4.1057],
        [2.4694, -4.1077],
        [2.5094, -4.3128],
        [2.1944, -4.4193],
        [2.1381, -4.3862],
      ],
    ],
    [
      0,
      1.197,
      [
        [2.1025, -4.0522],
        [2.1292, -3.7409],
        [2.1317, -3.739],
        [2.4636, -3.8181],
        [2.5348, -3.961],
        [2.4694, -4.1077],
        [2.1581, -4.1057],
      ],
    ],
    [
      0,
      1.045,
      [
        [2.554, -3.6271],
        [2.5523, -3.4498],
        [2.2376, -3.3958],
        [2.1734, -3.4375],
        [2.1317, -3.739],
        [2.4636, -3.8181],
      ],
    ],
    [
      0,
      0.992,
      [
        [2.6112, -3.3952],
        [2.4564, -3.0892],
        [2.2832, -3.0834],
        [2.2376, -3.3958],
        [2.5523, -3.4498],
      ],
    ],
    [
      0,
      1.205,
      [
        [2.3198, -2.6833],
        [2.2144, -2.9992],
        [2.2832, -3.0834],
        [2.4564, -3.0892],
        [2.6018, -2.9792],
        [2.3335, -2.6833],
      ],
    ],
    [
      0,
      1.018,
      [
        [2.1743, -2.3657],
        [2.1863, -2.5572],
        [2.3198, -2.6833],
        [2.3335, -2.6833],
        [2.4732, -2.6325],
        [2.6135, -2.3766],
        [2.4938, -2.2451],
        [2.2355, -2.2448],
      ],
    ],
    [
      0,
      0.971,
      [
        [2.1629, -2.0084],
        [2.2355, -2.2448],
        [2.4938, -2.2451],
        [2.6459, -1.9903],
        [2.6263, -1.9665],
      ],
    ],
    [
      0,
      0.889,
      [
        [2.1473, -1.9829],
        [2.3031, -1.7021],
        [2.3818, -1.6691],
        [2.5383, -1.7274],
        [2.6263, -1.9665],
        [2.1629, -2.0084],
      ],
    ],
    [
      0,
      0.938,
      [
        [2.4284, -1.3001],
        [2.3818, -1.6691],
        [2.3031, -1.7021],
        [2.0962, -1.554],
        [2.0712, -1.385],
        [2.2887, -1.2801],
      ],
    ],
    [
      0,
      1.198,
      [
        [2.2428, -0.9045],
        [2.1201, -1.0281],
        [2.2887, -1.2801],
        [2.4284, -1.3001],
        [2.5095, -1.2454],
        [2.4931, -0.9006],
        [2.4841, -0.8903],
      ],
    ],
    [
      0,
      1.015,
      [
        [2.2116, -0.5629],
        [2.4866, -0.7125],
        [2.4841, -0.8903],
        [2.2428, -0.9045],
        [2.0758, -0.6598],
      ],
    ],
    [
      0,
      0.867,
      [
        [2.2116, -0.5629],
        [2.2582, -0.3559],
        [2.3964, -0.3692],
        [2.5491, -0.6086],
        [2.4866, -0.7125],
      ],
    ],
    [
      0,
      1.081,
      [
        [2.6008, -0.2225],
        [2.3964, -0.3692],
        [2.2582, -0.3559],
        [2.2441, -0.3377],
        [2.2595, 0.0098],
        [2.2931, 0.0228],
      ],
    ],
    [
      0,
      0.98,
      [
        [2.4956, 0.2437],
        [2.4885, 0.3441],
        [2.2439, 0.4912],
        [2.0433, 0.3445],
        [2.1244, 0.0443],
        [2.2595, 0.0098],
        [2.2931, 0.0228],
      ],
    ],
    [
      0,
      1.06,
      [
        [2.5189, 0.8646],
        [2.1877, 0.7509],
        [2.2439, 0.4912],
        [2.4885, 0.3441],
        [2.5998, 0.4671],
        [2.5488, 0.8339],
      ],
    ],
    [
      0,
      1.175,
      [
        [2.0684, 0.9865],
        [2.1508, 0.7722],
        [2.1877, 0.7509],
        [2.5189, 0.8646],
        [2.5452, 1.1123],
        [2.5171, 1.1604],
        [2.1073, 1.0392],
      ],
    ],
    [
      0,
      0.908,
      [
        [2.1685, 1.4445],
        [2.1845, 1.4518],
        [2.4757, 1.3691],
        [2.5171, 1.1604],
        [2.1073, 1.0392],
      ],
    ],
    [
      0,
      1.198,
      [
        [2.1845, 1.4518],
        [2.4757, 1.3691],
        [2.517, 1.4105],
        [2.5655, 1.6652],
        [2.4051, 1.8194],
        [2.1992, 1.6947],
      ],
    ],
    [
      0,
      1.137,
      [
        [2.1992, 1.6947],
        [2.4051, 1.8194],
        [2.42, 2.0077],
        [2.3509, 2.0884],
        [2.1593, 2.1716],
        [2.1482, 2.1622],
        [2.1032, 1.8122],
      ],
    ],
    [
      0,
      1.074,
      [
        [2.1593, 2.1716],
        [2.1609, 2.3788],
        [2.5289, 2.5449],
        [2.6899, 2.3948],
        [2.3509, 2.0884],
      ],
    ],
    [
      0,
      0.946,
      [
        [2.1609, 2.3788],
        [2.5289, 2.5449],
        [2.5247, 2.6667],
        [2.1026, 2.6667],
        [2.1236, 2.4263],
      ],
    ],
    [
      0,
      0.891,
      [
        [2.4971, -5.0],
        [2.4864, -4.7375],
        [2.5321, -4.7012],
        [2.7, -4.7338],
        [2.7, -5.0],
      ],
    ],
    [
      0,
      1.213,
      [
        [2.7, -4.3643],
        [2.5758, -4.3773],
        [2.5321, -4.7012],
        [2.7, -4.7338],
      ],
    ],
    [
      0,
      1.11,
      [
        [2.5348, -3.961],
        [2.4694, -4.1077],
        [2.5094, -4.3128],
        [2.5758, -4.3773],
        [2.7, -4.3643],
        [2.7, -3.9586],
      ],
    ],
    [
      0,
      0.96,
      [
        [2.554, -3.6271],
        [2.7, -3.6696],
        [2.7, -3.9586],
        [2.5348, -3.961],
        [2.4636, -3.8181],
      ],
    ],
    [
      0,
      0.961,
      [
        [2.7, -3.3665],
        [2.6112, -3.3952],
        [2.5523, -3.4498],
        [2.554, -3.6271],
        [2.7, -3.6696],
      ],
    ],
    [
      0,
      1.15,
      [
        [2.6112, -3.3952],
        [2.4564, -3.0892],
        [2.6018, -2.9792],
        [2.7, -2.9696],
        [2.7, -3.3665],
      ],
    ],
    [
      0,
      1.164,
      [
        [2.3335, -2.6833],
        [2.6018, -2.9792],
        [2.7, -2.9696],
        [2.7, -2.714],
        [2.4732, -2.6325],
      ],
    ],
    [
      0,
      1.12,
      [
        [2.6135, -2.3766],
        [2.7, -2.3847],
        [2.7, -2.714],
        [2.4732, -2.6325],
      ],
    ],
    [
      0,
      1.187,
      [
        [2.7, -2.3847],
        [2.6135, -2.3766],
        [2.4938, -2.2451],
        [2.6459, -1.9903],
        [2.7, -1.9979],
      ],
    ],
    [
      0,
      0.994,
      [
        [2.7, -1.9979],
        [2.6459, -1.9903],
        [2.6263, -1.9665],
        [2.5383, -1.7274],
        [2.7, -1.6296],
      ],
    ],
    [
      0,
      0.939,
      [
        [2.7, -1.6296],
        [2.5383, -1.7274],
        [2.3818, -1.6691],
        [2.4284, -1.3001],
        [2.5095, -1.2454],
        [2.7, -1.3052],
      ],
    ],
    [
      0,
      0.926,
      [
        [2.7, -1.3052],
        [2.5095, -1.2454],
        [2.4931, -0.9006],
        [2.7, -0.8956],
      ],
    ],
    [
      0,
      0.922,
      [
        [2.4866, -0.7125],
        [2.5491, -0.6086],
        [2.7, -0.532],
        [2.7, -0.8956],
        [2.4931, -0.9006],
        [2.4841, -0.8903],
      ],
    ],
    [
      0,
      1.011,
      [
        [2.7, -0.532],
        [2.5491, -0.6086],
        [2.3964, -0.3692],
        [2.6008, -0.2225],
        [2.7, -0.2222],
      ],
    ],
    [
      0,
      1.114,
      [
        [2.7, 0.1109],
        [2.4956, 0.2437],
        [2.2931, 0.0228],
        [2.6008, -0.2225],
        [2.7, -0.2222],
      ],
    ],
    [
      0,
      1.059,
      [
        [2.7, 0.4793],
        [2.5998, 0.4671],
        [2.4885, 0.3441],
        [2.4956, 0.2437],
        [2.7, 0.1109],
      ],
    ],
    [
      0,
      1.09,
      [
        [2.5488, 0.8339],
        [2.5998, 0.4671],
        [2.7, 0.4793],
        [2.7, 0.8125],
      ],
    ],
    [
      0,
      1.122,
      [
        [2.5189, 0.8646],
        [2.5452, 1.1123],
        [2.7, 1.1133],
        [2.7, 0.8125],
        [2.5488, 0.8339],
      ],
    ],
    [
      0,
      1.197,
      [
        [2.7, 1.4286],
        [2.517, 1.4105],
        [2.4757, 1.3691],
        [2.5171, 1.1604],
        [2.5452, 1.1123],
        [2.7, 1.1133],
      ],
    ],
    [
      0,
      0.963,
      [
        [2.517, 1.4105],
        [2.5655, 1.6652],
        [2.7, 1.7524],
        [2.7, 1.4286],
      ],
    ],
    [
      0,
      0.931,
      [
        [2.42, 2.0077],
        [2.7, 1.9965],
        [2.7, 1.7524],
        [2.5655, 1.6652],
        [2.4051, 1.8194],
      ],
    ],
    [
      0,
      0.979,
      [
        [2.3509, 2.0884],
        [2.6899, 2.3948],
        [2.7, 2.3911],
        [2.7, 1.9965],
        [2.42, 2.0077],
      ],
    ],
    [
      0,
      0.872,
      [
        [2.6899, 2.3948],
        [2.7, 2.3911],
        [2.7, 2.6667],
        [2.5247, 2.6667],
        [2.5289, 2.5449],
      ],
    ],
    [
      1,
      1.178,
      [
        [-1.8824, 0.3219],
        [-1.8535, 0.0449],
        [-1.9, 0.019],
        [-1.9, 0.3376],
        [-1.8979, 0.3378],
      ],
    ],
    [
      1,
      1.007,
      [
        [-1.8774, 1.3869],
        [-1.8765, 1.7209],
        [-1.9, 1.7438],
        [-1.9, 1.3923],
      ],
    ],
    [
      1,
      0.979,
      [
        [-1.6389, -4.9254],
        [-1.8346, -5.0],
        [-1.5491, -5.0],
      ],
    ],
    [
      1,
      1.186,
      [
        [-1.6418, -4.732],
        [-1.6782, -4.6707],
        [-1.9, -4.6643],
        [-1.9, -5.0],
        [-1.8346, -5.0],
        [-1.6389, -4.9254],
      ],
    ],
    [
      1,
      0.873,
      [
        [-1.9, -4.6643],
        [-1.6782, -4.6707],
        [-1.6258, -4.4242],
        [-1.7041, -4.3352],
        [-1.8701, -4.3102],
        [-1.9, -4.3327],
      ],
    ],
    [
      1,
      0.896,
      [
        [-1.9, -4.0024],
        [-1.6666, -3.9332],
        [-1.584, -4.0332],
        [-1.7041, -4.3352],
        [-1.8701, -4.3102],
        [-1.9, -4.2221],
      ],
    ],
    [
      1,
      1.125,
      [
        [-1.9, -4.0024],
        [-1.6666, -3.9332],
        [-1.6561, -3.7834],
        [-1.7333, -3.6631],
        [-1.9, -3.6077],
      ],
    ],
    [
      1,
      0.986,
      [
        [-1.9, -3.6077],
        [-1.7333, -3.6631],
        [-1.5012, -3.376],
        [-1.6636, -3.2809],
        [-1.9, -3.4189],
      ],
    ],
    [
      1,
      0.907,
      [
        [-1.9, -3.0549],
        [-1.7447, -3.0834],
        [-1.6636, -3.2809],
        [-1.9, -3.4189],
      ],
    ],
    [
      1,
      1.062,
      [
        [-1.9, -2.7203],
        [-1.7219, -2.6795],
        [-1.6027, -2.9567],
        [-1.7447, -3.0834],
        [-1.9, -3.0549],
      ],
    ],
    [
      1,
      1.193,
      [
        [-1.9, -2.2952],
        [-1.6879, -2.2718],
        [-1.5803, -2.3714],
        [-1.6114, -2.5425],
        [-1.7219, -2.6795],
        [-1.9, -2.7203],
      ],
    ],
    [
      1,
      1.215,
      [
        [-1.9, -1.8777],
        [-1.6829, -2.0933],
        [-1.6879, -2.2718],
        [-1.9, -2.2952],
      ],
    ],
    [
      1,
      1.117,
      [
        [-1.9, -1.8777],
        [-1.6829, -2.0933],
        [-1.5355, -1.9181],
        [-1.7216, -1.6808],
        [-1.9, -1.7917],
      ],
    ],
    [
      1,
      0.889,
      [
        [-1.7491, -1.3414],
        [-1.9, -1.3474],
        [-1.9, -1.7917],
        [-1.7216, -1.6808],
        [-1.6383, -1.4915],
        [-1.6883, -1.381],
      ],
    ],
    [
      1,
      1.032,
      [
        [-1.7491, -1.3414],
        [-1.9, -1.3474],
        [-1.9, -0.9638],
        [-1.7332, -0.9517],
      ],
    ],
    [
      1,
      1.039,
      [
        [-1.6996, -0.9126],
        [-1.7354, -0.6581],
        [-1.9, -0.6213],
        [-1.9, -0.9638],
        [-1.7332, -0.9517],
      ],
    ],
    [
      1,
      1.17,
      [
        [-1.7354, -0.6581],
        [-1.9, -0.6213],
        [-1.9, -0.3012],
        [-1.6986, -0.2807],
        [-1.7221, -0.6451],
      ],
    ],
    [
      1,
      0.89,
      [
        [-1.9, 0.019],
        [-1.8535, 0.0449],
        [-1.7146, -0.0212],
        [-1.6708, -0.2534],
        [-1.6986, -0.2807],
        [-1.9, -0.3012],
      ],
    ],
    [
      1,
      1.088,
      [
        [-1.49, 0.1155],
        [-1.7146, -0.0212],
        [-1.8535, 0.0449],
        [-1.8824, 0.3219],
        [-1.7286, 0.3248],
      ],
    ],
    [
      1,
      0.965,
      [
        [-1.8819, 0.5863],
        [-1.8979, 0.3378],
        [-1.8824, 0.3219],
        [-1.7286, 0.3248],
        [-1.5395, 0.4702],
        [-1.6342, 0.6854],
      ],
    ],
    [
      1,
      1.038,
      [
        [-1.9, 0.6007],
        [-1.8819, 0.5863],
        [-1.6342, 0.6854],
        [-1.6125, 0.7284],
        [-1.6966, 0.97],
        [-1.8902, 1.0002],
        [-1.9, 0.9698],
      ],
    ],
    [
      1,
      0.922,
      [
        [-1.9, 1.3217],
        [-1.8743, 1.3819],
        [-1.71, 1.358],
        [-1.6513, 1.021],
        [-1.6966, 0.97],
        [-1.8902, 1.0002],
        [-1.9, 1.0091],
      ],
    ],
    [
      1,
      0.919,
      [
        [-1.8743, 1.3819],
        [-1.71, 1.358],
        [-1.5457, 1.4216],
        [-1.5452, 1.7095],
        [-1.8765, 1.7209],
        [-1.8774, 1.3869],
      ],
    ],
    [
      1,
      0.932,
      [
        [-1.8765, 1.7209],
        [-1.9, 1.7438],
        [-1.9, 1.9934],
        [-1.6547, 2.0264],
        [-1.5239, 1.731],
        [-1.5452, 1.7095],
      ],
    ],
    [
      1,
      1.153,
      [
        [-1.9, 2.3467],
        [-1.6849, 2.424],
        [-1.6842, 2.4238],
        [-1.5807, 2.1213],
        [-1.6547, 2.0264],
        [-1.9, 1.9934],
      ],
    ],
    [
      1,
      1.1,
      [
        [-1.9, 2.3467],
        [-1.6849, 2.424],
        [-1.729, 2.6667],
        [-1.9, 2.6667],
      ],
    ],
    [
      1,
      0.92,
      [
        [-1.2375, -4.689],
        [-1.273, -4.6714],
        [-1.6418, -4.732],
        [-1.6389, -4.9254],
        [-1.5491, -5.0],
        [-1.2518, -5.0],
      ],
    ],
    [
      1,
      1.149,
      [
        [-1.6418, -4.732],
        [-1.6782, -4.6707],
        [-1.6258, -4.4242],
        [-1.4466, -4.4081],
        [-1.273, -4.6714],
      ],
    ],
    [
      1,
      1.099,
      [
        [-1.2987, -4.0906],
        [-1.332, -4.0645],
        [-1.584, -4.0332],
        [-1.7041, -4.3352],
        [-1.6258, -4.4242],
        [-1.4466, -4.4081],
        [-1.2968, -4.2495],
      ],
    ],
    [
      1,
      0.904,
      [
        [-1.3394, -3.7411],
        [-1.332, -4.0645],
        [-1.584, -4.0332],
        [-1.6666, -3.9332],
        [-1.6561, -3.7834],
        [-1.3734, -3.7087],
      ],
    ],
    [
      1,
      1.0,
      [
        [-1.5012, -3.376],
        [-1.378, -3.3694],
        [-1.3734, -3.7087],
        [-1.6561, -3.7834],
        [-1.7333, -3.6631],
      ],
    ],
    [
      1,
      1.064,
      [
        [-1.5012, -3.376],
        [-1.378, -3.3694],
        [-1.3502, -3.3504],
        [-1.3757, -2.9659],
        [-1.6027, -2.9567],
        [-1.7447, -3.0834],
        [-1.6636, -3.2809],
      ],
    ],
    [
      1,
      1.017,
      [
        [-1.6027, -2.9567],
        [-1.7219, -2.6795],
        [-1.6114, -2.5425],
        [-1.3073, -2.834],
        [-1.309, -2.8944],
        [-1.3757, -2.9659],
      ],
    ],
    [
      1,
      1.191,
      [
        [-1.3694, -2.3375],
        [-1.5803, -2.3714],
        [-1.6114, -2.5425],
        [-1.3073, -2.834],
        [-1.1738, -2.622],
      ],
    ],
    [
      1,
      1.094,
      [
        [-1.3028, -2.2736],
        [-1.3694, -2.3375],
        [-1.5803, -2.3714],
        [-1.6879, -2.2718],
        [-1.6829, -2.0933],
        [-1.5355, -1.9181],
        [-1.4042, -1.8841],
        [-1.2781, -2.0153],
      ],
    ],
    [
      1,
      1.187,
      [
        [-1.6383, -1.4915],
        [-1.3205, -1.6129],
        [-1.4042, -1.8841],
        [-1.5355, -1.9181],
        [-1.7216, -1.6808],
      ],
    ],
    [
      1,
      1.108,
      [
        [-1.3036, -1.1166],
        [-1.6883, -1.381],
        [-1.6383, -1.4915],
        [-1.3205, -1.6129],
        [-1.3022, -1.6052],
        [-1.3007, -1.121],
        [-1.3023, -1.1174],
      ],
    ],
    [
      1,
      1.03,
      [
        [-1.3036, -1.1166],
        [-1.6883, -1.381],
        [-1.7491, -1.3414],
        [-1.7332, -0.9517],
        [-1.6996, -0.9126],
        [-1.3704, -0.9753],
      ],
    ],
    [
      1,
      1.17,
      [
        [-1.3704, -0.9753],
        [-1.6996, -0.9126],
        [-1.7354, -0.6581],
        [-1.7221, -0.6451],
        [-1.3421, -0.5586],
        [-1.272, -0.7092],
      ],
    ],
    [
      1,
      0.978,
      [
        [-1.7221, -0.6451],
        [-1.6986, -0.2807],
        [-1.6708, -0.2534],
        [-1.3629, -0.3039],
        [-1.3039, -0.3939],
        [-1.3421, -0.5586],
      ],
    ],
    [
      1,
      1.13,
      [
        [-1.49, 0.1155],
        [-1.7146, -0.0212],
        [-1.6708, -0.2534],
        [-1.3629, -0.3039],
        [-1.3096, 0.0397],
        [-1.3617, 0.1331],
      ],
    ],
    [
      1,
      1.121,
      [
        [-1.49, 0.1155],
        [-1.7286, 0.3248],
        [-1.5395, 0.4702],
        [-1.3175, 0.346],
        [-1.3019, 0.3206],
        [-1.3617, 0.1331],
      ],
    ],
    [
      1,
      0.957,
      [
        [-1.6342, 0.6854],
        [-1.5395, 0.4702],
        [-1.3175, 0.346],
        [-1.2808, 0.7794],
        [-1.283, 0.7812],
        [-1.6125, 0.7284],
      ],
    ],
    [
      1,
      0.87,
      [
        [-1.6125, 0.7284],
        [-1.283, 0.7812],
        [-1.3147, 1.0794],
        [-1.3629, 1.1281],
        [-1.6513, 1.021],
        [-1.6966, 0.97],
      ],
    ],
    [
      1,
      1.12,
      [
        [-1.71, 1.358],
        [-1.6513, 1.021],
        [-1.3629, 1.1281],
        [-1.3768, 1.3122],
        [-1.5457, 1.4216],
      ],
    ],
    [
      1,
      1.093,
      [
        [-1.5457, 1.4216],
        [-1.5452, 1.7095],
        [-1.5239, 1.731],
        [-1.2957, 1.8072],
        [-1.1683, 1.4628],
        [-1.3768, 1.3122],
      ],
    ],
    [
      1,
      1.034,
      [
        [-1.2776, 1.833],
        [-1.2953, 2.0773],
        [-1.5807, 2.1213],
        [-1.6547, 2.0264],
        [-1.5239, 1.731],
        [-1.2957, 1.8072],
      ],
    ],
    [
      1,
      0.965,
      [
        [-1.3595, 2.4785],
        [-1.6842, 2.4238],
        [-1.5807, 2.1213],
        [-1.2953, 2.0773],
        [-1.2747, 2.1113],
        [-1.3078, 2.4471],
      ],
    ],
    [
      1,
      1.133,
      [
        [-1.729, 2.6667],
        [-1.6849, 2.424],
        [-1.6842, 2.4238],
        [-1.3595, 2.4785],
        [-1.3713, 2.6667],
      ],
    ],
    [
      1,
      0.884,
      [
        [-0.9824, -4.9754],
        [-0.9429, -4.6343],
        [-1.037, -4.5717],
        [-1.2375, -4.689],
        [-1.2518, -5.0],
        [-1.0404, -5.0],
      ],
    ],
    [
      1,
      0.977,
      [
        [-1.037, -4.5717],
        [-1.0356, -4.4471],
        [-1.2968, -4.2495],
        [-1.4466, -4.4081],
        [-1.273, -4.6714],
        [-1.2375, -4.689],
      ],
    ],
    [
      1,
      0.9,
      [
        [-0.9203, -4.3114],
        [-1.0356, -4.4471],
        [-1.2968, -4.2495],
        [-1.2987, -4.0906],
        [-1.0088, -3.9921],
        [-0.9575, -4.0324],
      ],
    ],
    [
      1,
      1.052,
      [
        [-1.2987, -4.0906],
        [-1.332, -4.0645],
        [-1.3394, -3.7411],
        [-1.0061, -3.7253],
        [-1.0088, -3.9921],
      ],
    ],
    [
      1,
      1.131,
      [
        [-1.3502, -3.3504],
        [-1.1633, -3.367],
        [-0.9799, -3.6803],
        [-1.0061, -3.7253],
        [-1.3394, -3.7411],
        [-1.3734, -3.7087],
        [-1.378, -3.3694],
      ],
    ],
    [
      1,
      0.92,
      [
        [-1.3502, -3.3504],
        [-1.1633, -3.367],
        [-1.0287, -3.2573],
        [-1.0236, -2.9869],
        [-1.309, -2.8944],
        [-1.3757, -2.9659],
      ],
    ],
    [
      1,
      1.078,
      [
        [-1.0287, -2.6058],
        [-1.1738, -2.622],
        [-1.3073, -2.834],
        [-1.309, -2.8944],
        [-1.0236, -2.9869],
        [-0.984, -2.9621],
        [-0.9677, -2.6444],
      ],
    ],
    [
      1,
      1.107,
      [
        [-1.0287, -2.6058],
        [-1.1738, -2.622],
        [-1.3694, -2.3375],
        [-1.3028, -2.2736],
        [-1.0243, -2.2733],
        [-0.9759, -2.3507],
      ],
    ],
    [
      1,
      1.16,
      [
        [-1.3028, -2.2736],
        [-1.0243, -2.2733],
        [-0.8865, -2.0145],
        [-1.0, -1.9247],
        [-1.2781, -2.0153],
      ],
    ],
    [
      1,
      1.055,
      [
        [-1.2781, -2.0153],
        [-1.4042, -1.8841],
        [-1.3205, -1.6129],
        [-1.3022, -1.6052],
        [-1.0642, -1.6088],
        [-1.0, -1.9247],
      ],
    ],
    [
      1,
      1.034,
      [
        [-1.3022, -1.6052],
        [-1.3007, -1.121],
        [-1.0078, -1.403],
        [-1.054, -1.5996],
        [-1.0642, -1.6088],
      ],
    ],
    [
      1,
      1.17,
      [
        [-1.3023, -1.1174],
        [-1.3007, -1.121],
        [-1.0078, -1.403],
        [-0.949, -1.3499],
        [-0.9419, -1.0217],
      ],
    ],
    [
      1,
      1.029,
      [
        [-1.3036, -1.1166],
        [-1.3704, -0.9753],
        [-1.272, -0.7092],
        [-0.9401, -0.7589],
        [-0.9262, -1.0075],
        [-0.9419, -1.0217],
        [-1.3023, -1.1174],
      ],
    ],
    [
      1,
      1.098,
      [
        [-0.9401, -0.7589],
        [-0.9383, -0.757],
        [-1.0043, -0.3425],
        [-1.3039, -0.3939],
        [-1.3421, -0.5586],
        [-1.272, -0.7092],
      ],
    ],
    [
      1,
      1.035,
      [
        [-1.3039, -0.3939],
        [-1.3629, -0.3039],
        [-1.3096, 0.0397],
        [-1.0228, -0.023],
        [-0.9065, -0.2694],
        [-1.0043, -0.3425],
      ],
    ],
    [
      1,
      1.017,
      [
        [-1.3617, 0.1331],
        [-1.3096, 0.0397],
        [-1.0228, -0.023],
        [-0.9686, 0.0545],
        [-0.991, 0.3704],
        [-1.012, 0.3835],
        [-1.3019, 0.3206],
      ],
    ],
    [
      1,
      0.927,
      [
        [-0.987, 0.7423],
        [-1.012, 0.3835],
        [-1.3019, 0.3206],
        [-1.3175, 0.346],
        [-1.2808, 0.7794],
      ],
    ],
    [
      1,
      1.017,
      [
        [-1.0115, 1.1141],
        [-1.3147, 1.0794],
        [-1.283, 0.7812],
        [-1.2808, 0.7794],
        [-0.987, 0.7423],
        [-0.9555, 0.7642],
        [-0.9084, 1.0251],
      ],
    ],
    [
      1,
      0.993,
      [
        [-1.3768, 1.3122],
        [-1.1683, 1.4628],
        [-1.0109, 1.4318],
        [-1.0115, 1.1141],
        [-1.3147, 1.0794],
        [-1.3629, 1.1281],
      ],
    ],
    [
      1,
      1.13,
      [
        [-1.0109, 1.4318],
        [-1.0023, 1.4359],
        [-0.8259, 1.7507],
        [-0.9861, 1.8294],
        [-1.2776, 1.833],
        [-1.2957, 1.8072],
        [-1.1683, 1.4628],
      ],
    ],
    [
      1,
      1.106,
      [
        [-0.9861, 1.8294],
        [-0.982, 2.1581],
        [-1.2747, 2.1113],
        [-1.2953, 2.0773],
        [-1.2776, 1.833],
      ],
    ],
    [
      1,
      0.87,
      [
        [-0.9888, 2.4324],
        [-1.0424, 2.5088],
        [-1.3078, 2.4471],
        [-1.2747, 2.1113],
        [-0.982, 2.1581],
        [-0.9416, 2.1879],
      ],
    ],
    [
      1,
      0.929,
      [
        [-1.0059, 2.6667],
        [-0.9853, 2.6293],
        [-1.0424, 2.5088],
        [-1.3078, 2.4471],
        [-1.3595, 2.4785],
        [-1.3713, 2.6667],
      ],
    ],
    [
      1,
      1.17,
      [
        [-0.7966, -5.0],
        [-0.9824, -4.9754],
        [-1.0404, -5.0],
      ],
    ],
    [
      1,
      1.107,
      [
        [-0.9824, -4.9754],
        [-0.9429, -4.6343],
        [-0.6282, -4.6976],
        [-0.6136, -4.7134],
        [-0.6521, -4.9036],
        [-0.7326, -5.0],
        [-0.7966, -5.0],
      ],
    ],
    [
      1,
      1.074,
      [
        [-0.9429, -4.6343],
        [-0.6282, -4.6976],
        [-0.6366, -4.3371],
        [-0.9203, -4.3114],
        [-1.0356, -4.4471],
        [-1.037, -4.5717],
      ],
    ],
    [
      1,
      0.976,
      [
        [-0.6366, -4.3371],
        [-0.9203, -4.3114],
        [-0.9575, -4.0324],
        [-0.7161, -4.017],
        [-0.7128, -4.0191],
        [-0.6142, -4.3107],
      ],
    ],
    [
      1,
      1.023,
      [
        [-0.7161, -4.017],
        [-0.6662, -3.6523],
        [-0.7447, -3.6163],
        [-0.9799, -3.6803],
        [-1.0061, -3.7253],
        [-1.0088, -3.9921],
        [-0.9575, -4.0324],
      ],
    ],
    [
      1,
      1.121,
      [
        [-0.9799, -3.6803],
        [-0.7447, -3.6163],
        [-0.7653, -3.3019],
        [-0.7706, -3.2947],
        [-1.0287, -3.2573],
        [-1.1633, -3.367],
      ],
    ],
    [
      1,
      0.918,
      [
        [-0.6934, -2.9594],
        [-0.683, -2.9829],
        [-0.7706, -3.2947],
        [-1.0287, -3.2573],
        [-1.0236, -2.9869],
        [-0.984, -2.9621],
      ],
    ],
    [
      1,
      1.037,
      [
        [-0.7138, -2.6405],
        [-0.6245, -2.7387],
        [-0.6934, -2.9594],
        [-0.984, -2.9621],
        [-0.9677, -2.6444],
      ],
    ],
    [
      1,
      0.977,
      [
        [-0.7047, -2.3997],
        [-0.9759, -2.3507],
        [-1.0287, -2.6058],
        [-0.9677, -2.6444],
        [-0.7138, -2.6405],
      ],
    ],
    [
      1,
      1.174,
      [
        [-0.7047, -2.3997],
        [-0.6673, -2.3513],
        [-0.6742, -2.0129],
        [-0.8865, -2.0145],
        [-1.0243, -2.2733],
        [-0.9759, -2.3507],
      ],
    ],
    [
      1,
      1.019,
      [
        [-0.8865, -2.0145],
        [-0.6742, -2.0129],
        [-0.667, -2.0078],
        [-0.6445, -1.6262],
        [-1.054, -1.5996],
        [-1.0642, -1.6088],
        [-1.0, -1.9247],
      ],
    ],
    [
      1,
      1.034,
      [
        [-0.6445, -1.6262],
        [-1.054, -1.5996],
        [-1.0078, -1.403],
        [-0.949, -1.3499],
        [-0.7271, -1.3288],
        [-0.6479, -1.4121],
        [-0.6138, -1.5927],
      ],
    ],
    [
      1,
      0.935,
      [
        [-0.9262, -1.0075],
        [-0.7064, -1.0793],
        [-0.7271, -1.3288],
        [-0.949, -1.3499],
        [-0.9419, -1.0217],
      ],
    ],
    [
      1,
      1.218,
      [
        [-0.9262, -1.0075],
        [-0.7064, -1.0793],
        [-0.5239, -1.0039],
        [-0.6734, -0.6658],
        [-0.6796, -0.662],
        [-0.9383, -0.757],
        [-0.9401, -0.7589],
      ],
    ],
    [
      1,
      0.869,
      [
        [-0.8393, -0.273],
        [-0.9065, -0.2694],
        [-1.0043, -0.3425],
        [-0.9383, -0.757],
        [-0.6796, -0.662],
        [-0.6949, -0.3994],
      ],
    ],
    [
      1,
      1.149,
      [
        [-0.6318, -0.0066],
        [-0.8393, -0.273],
        [-0.9065, -0.2694],
        [-1.0228, -0.023],
        [-0.9686, 0.0545],
        [-0.6882, 0.1076],
      ],
    ],
    [
      1,
      0.992,
      [
        [-0.6813, 0.3309],
        [-0.6889, 0.3367],
        [-0.991, 0.3704],
        [-0.9686, 0.0545],
        [-0.6882, 0.1076],
      ],
    ],
    [
      1,
      0.874,
      [
        [-0.9555, 0.7642],
        [-0.7118, 0.6954],
        [-0.6889, 0.3367],
        [-0.991, 0.3704],
        [-1.012, 0.3835],
        [-0.987, 0.7423],
      ],
    ],
    [
      1,
      1.163,
      [
        [-0.9084, 1.0251],
        [-0.7037, 1.1031],
        [-0.6334, 1.0459],
        [-0.6173, 0.7425],
        [-0.7118, 0.6954],
        [-0.9555, 0.7642],
      ],
    ],
    [
      1,
      0.958,
      [
        [-1.0115, 1.1141],
        [-1.0109, 1.4318],
        [-1.0023, 1.4359],
        [-0.6675, 1.3104],
        [-0.7037, 1.1031],
        [-0.9084, 1.0251],
      ],
    ],
    [
      1,
      1.021,
      [
        [-0.8259, 1.7507],
        [-0.7169, 1.7778],
        [-0.5558, 1.4085],
        [-0.6675, 1.3104],
        [-1.0023, 1.4359],
      ],
    ],
    [
      1,
      0.987,
      [
        [-0.9416, 2.1879],
        [-0.982, 2.1581],
        [-0.9861, 1.8294],
        [-0.8259, 1.7507],
        [-0.7169, 1.7778],
        [-0.7078, 1.7885],
        [-0.6152, 2.0897],
        [-0.6339, 2.1124],
      ],
    ],
    [
      1,
      0.938,
      [
        [-0.9888, 2.4324],
        [-0.6505, 2.4006],
        [-0.6481, 2.3978],
        [-0.6339, 2.1124],
        [-0.9416, 2.1879],
      ],
    ],
    [
      1,
      1.165,
      [
        [-0.9888, 2.4324],
        [-1.0424, 2.5088],
        [-0.9853, 2.6293],
        [-0.8666, 2.6667],
        [-0.7211, 2.6667],
        [-0.6505, 2.4006],
      ],
    ],
    [
      1,
      0.892,
      [
        [-0.525, -5.0],
        [-0.6521, -4.9036],
        [-0.7326, -5.0],
      ],
    ],
    [
      1,
      1.045,
      [
        [-0.2654, -5.0],
        [-0.2497, -4.9795],
        [-0.3259, -4.7593],
        [-0.4112, -4.6948],
        [-0.6136, -4.7134],
        [-0.6521, -4.9036],
        [-0.525, -5.0],
      ],
    ],
    [
      1,
      1.213,
      [
        [-0.6366, -4.3371],
        [-0.6282, -4.6976],
        [-0.6136, -4.7134],
        [-0.4112, -4.6948],
        [-0.2855, -4.4833],
        [-0.4536, -4.2653],
        [-0.6142, -4.3107],
      ],
    ],
    [
      1,
      0.882,
      [
        [-0.6142, -4.3107],
        [-0.4536, -4.2653],
        [-0.2818, -4.0145],
        [-0.3213, -3.9608],
        [-0.7128, -4.0191],
      ],
    ],
    [
      1,
      0.995,
      [
        [-0.7161, -4.017],
        [-0.6662, -3.6523],
        [-0.4752, -3.6502],
        [-0.3697, -3.7526],
        [-0.3213, -3.9608],
        [-0.7128, -4.0191],
      ],
    ],
    [
      1,
      1.104,
      [
        [-0.6662, -3.6523],
        [-0.7447, -3.6163],
        [-0.7653, -3.3019],
        [-0.3671, -3.3101],
        [-0.4752, -3.6502],
      ],
    ],
    [
      1,
      1.106,
      [
        [-0.3447, -3.2861],
        [-0.3671, -3.3101],
        [-0.7653, -3.3019],
        [-0.7706, -3.2947],
        [-0.683, -2.9829],
        [-0.3815, -3.1401],
      ],
    ],
    [
      1,
      1.111,
      [
        [-0.6934, -2.9594],
        [-0.683, -2.9829],
        [-0.3815, -3.1401],
        [-0.2836, -2.9602],
        [-0.4289, -2.7026],
        [-0.6245, -2.7387],
      ],
    ],
    [
      1,
      0.934,
      [
        [-0.7047, -2.3997],
        [-0.6673, -2.3513],
        [-0.342, -2.402],
        [-0.3896, -2.6613],
        [-0.4289, -2.7026],
        [-0.6245, -2.7387],
        [-0.7138, -2.6405],
      ],
    ],
    [
      1,
      0.903,
      [
        [-0.6673, -2.3513],
        [-0.342, -2.402],
        [-0.3407, -2.4007],
        [-0.3902, -2.0288],
        [-0.667, -2.0078],
        [-0.6742, -2.0129],
      ],
    ],
    [
      1,
      1.172,
      [
        [-0.667, -2.0078],
        [-0.6445, -1.6262],
        [-0.6138, -1.5927],
        [-0.3448, -1.5905],
        [-0.2692, -1.7195],
        [-0.3718, -2.0186],
        [-0.3902, -2.0288],
      ],
    ],
    [
      1,
      1.029,
      [
        [-0.3448, -1.5905],
        [-0.2522, -1.4192],
        [-0.4255, -1.2325],
        [-0.6479, -1.4121],
        [-0.6138, -1.5927],
      ],
    ],
    [
      1,
      0.955,
      [
        [-0.4483, -1.0235],
        [-0.4255, -1.2325],
        [-0.6479, -1.4121],
        [-0.7271, -1.3288],
        [-0.7064, -1.0793],
        [-0.5239, -1.0039],
      ],
    ],
    [
      1,
      1.018,
      [
        [-0.2788, -0.6049],
        [-0.6734, -0.6658],
        [-0.5239, -1.0039],
        [-0.4483, -1.0235],
        [-0.2893, -0.9486],
        [-0.2308, -0.6606],
      ],
    ],
    [
      1,
      0.994,
      [
        [-0.2788, -0.6049],
        [-0.6734, -0.6658],
        [-0.6796, -0.662],
        [-0.6949, -0.3994],
        [-0.4042, -0.3208],
        [-0.3144, -0.386],
      ],
    ],
    [
      1,
      1.218,
      [
        [-0.442, -0.0533],
        [-0.4042, -0.3208],
        [-0.6949, -0.3994],
        [-0.8393, -0.273],
        [-0.6318, -0.0066],
      ],
    ],
    [
      1,
      1.044,
      [
        [-0.3385, 0.0251],
        [-0.442, -0.0533],
        [-0.6318, -0.0066],
        [-0.6882, 0.1076],
        [-0.6813, 0.3309],
        [-0.4025, 0.3819],
        [-0.3395, 0.3369],
      ],
    ],
    [
      1,
      1.122,
      [
        [-0.4025, 0.3819],
        [-0.3894, 0.7019],
        [-0.391, 0.7036],
        [-0.6173, 0.7425],
        [-0.7118, 0.6954],
        [-0.6889, 0.3367],
        [-0.6813, 0.3309],
      ],
    ],
    [
      1,
      1.218,
      [
        [-0.391, 0.7036],
        [-0.3573, 1.0297],
        [-0.6334, 1.0459],
        [-0.6173, 0.7425],
      ],
    ],
    [
      1,
      1.096,
      [
        [-0.3573, 1.0297],
        [-0.3125, 1.0688],
        [-0.3314, 1.3578],
        [-0.3619, 1.3957],
        [-0.5558, 1.4085],
        [-0.6675, 1.3104],
        [-0.7037, 1.1031],
        [-0.6334, 1.0459],
      ],
    ],
    [
      1,
      1.153,
      [
        [-0.3619, 1.3957],
        [-0.2329, 1.7025],
        [-0.7078, 1.7885],
        [-0.7169, 1.7778],
        [-0.5558, 1.4085],
      ],
    ],
    [
      1,
      1.211,
      [
        [-0.7078, 1.7885],
        [-0.6152, 2.0897],
        [-0.406, 2.1077],
        [-0.1922, 1.7364],
        [-0.2329, 1.7025],
      ],
    ],
    [
      1,
      0.912,
      [
        [-0.6339, 2.1124],
        [-0.6152, 2.0897],
        [-0.406, 2.1077],
        [-0.3514, 2.1533],
        [-0.2623, 2.4316],
        [-0.3702, 2.5225],
        [-0.6481, 2.3978],
      ],
    ],
    [
      1,
      1.062,
      [
        [-0.6505, 2.4006],
        [-0.7211, 2.6667],
        [-0.409, 2.6667],
        [-0.3702, 2.5225],
        [-0.6481, 2.3978],
      ],
    ],
    [
      1,
      1.138,
      [
        [-0.2654, -5.0],
        [-0.2497, -4.9795],
        [-0.0243, -5.0],
      ],
    ],
    [
      1,
      0.927,
      [
        [0.0527, -4.7028],
        [-0.3259, -4.7593],
        [-0.2497, -4.9795],
        [-0.0243, -5.0],
        [-0.0024, -5.0],
      ],
    ],
    [
      1,
      0.975,
      [
        [0.0527, -4.7028],
        [-0.3259, -4.7593],
        [-0.4112, -4.6948],
        [-0.2855, -4.4833],
        [-0.0662, -4.4195],
        [0.0555, -4.6992],
      ],
    ],
    [
      1,
      0.883,
      [
        [-0.0596, -4.081],
        [-0.2818, -4.0145],
        [-0.4536, -4.2653],
        [-0.2855, -4.4833],
        [-0.0662, -4.4195],
        [-0.0424, -4.3602],
      ],
    ],
    [
      1,
      1.056,
      [
        [0.0105, -4.0409],
        [0.0118, -3.6554],
        [-0.0755, -3.6012],
        [-0.3697, -3.7526],
        [-0.3213, -3.9608],
        [-0.2818, -4.0145],
        [-0.0596, -4.081],
      ],
    ],
    [
      1,
      1.165,
      [
        [-0.3697, -3.7526],
        [-0.0755, -3.6012],
        [-0.1075, -3.3244],
        [-0.3447, -3.2861],
        [-0.3671, -3.3101],
        [-0.4752, -3.6502],
      ],
    ],
    [
      1,
      1.15,
      [
        [-0.2836, -2.9602],
        [-0.3815, -3.1401],
        [-0.3447, -3.2861],
        [-0.1075, -3.3244],
        [-0.022, -3.2741],
        [0.0331, -2.9881],
        [-0.0516, -2.9218],
      ],
    ],
    [
      1,
      1.016,
      [
        [-0.3896, -2.6613],
        [-0.0764, -2.6916],
        [-0.0516, -2.9218],
        [-0.2836, -2.9602],
        [-0.4289, -2.7026],
      ],
    ],
    [
      1,
      0.916,
      [
        [-0.342, -2.402],
        [-0.3896, -2.6613],
        [-0.0764, -2.6916],
        [0.0464, -2.5288],
        [0.0342, -2.4575],
        [-0.0743, -2.3747],
        [-0.3407, -2.4007],
      ],
    ],
    [
      1,
      0.993,
      [
        [-0.3902, -2.0288],
        [-0.3718, -2.0186],
        [-0.0806, -2.0795],
        [-0.0743, -2.3747],
        [-0.3407, -2.4007],
      ],
    ],
    [
      1,
      0.864,
      [
        [-0.2692, -1.7195],
        [0.0185, -1.7625],
        [0.0251, -2.0027],
        [-0.0806, -2.0795],
        [-0.3718, -2.0186],
      ],
    ],
    [
      1,
      1.059,
      [
        [-0.2692, -1.7195],
        [0.0185, -1.7625],
        [0.0596, -1.7193],
        [-0.0246, -1.3364],
        [-0.0317, -1.3326],
        [-0.2522, -1.4192],
        [-0.3448, -1.5905],
      ],
    ],
    [
      1,
      1.194,
      [
        [-0.2522, -1.4192],
        [-0.4255, -1.2325],
        [-0.4483, -1.0235],
        [-0.2893, -0.9486],
        [-0.0813, -1.0719],
        [-0.0317, -1.3326],
      ],
    ],
    [
      1,
      1.044,
      [
        [0.0604, -0.6329],
        [0.0695, -0.9696],
        [-0.0813, -1.0719],
        [-0.2893, -0.9486],
        [-0.2308, -0.6606],
      ],
    ],
    [
      1,
      1.2,
      [
        [0.1144, -0.5957],
        [0.0604, -0.6329],
        [-0.2308, -0.6606],
        [-0.2788, -0.6049],
        [-0.3144, -0.386],
        [-0.0616, -0.2349],
        [0.0561, -0.3294],
      ],
    ],
    [
      1,
      1.0,
      [
        [-0.0631, -0.0425],
        [-0.0616, -0.2349],
        [-0.3144, -0.386],
        [-0.4042, -0.3208],
        [-0.442, -0.0533],
        [-0.3385, 0.0251],
      ],
    ],
    [
      1,
      0.897,
      [
        [-0.0631, -0.0425],
        [-0.3385, 0.0251],
        [-0.3395, 0.3369],
        [0.0067, 0.3711],
        [0.0403, 0.3375],
        [0.0297, 0.0491],
      ],
    ],
    [
      1,
      0.893,
      [
        [0.0067, 0.3711],
        [-0.0014, 0.716],
        [-0.3894, 0.7019],
        [-0.4025, 0.3819],
        [-0.3395, 0.3369],
      ],
    ],
    [
      1,
      1.216,
      [
        [-0.391, 0.7036],
        [-0.3894, 0.7019],
        [-0.0014, 0.716],
        [0.0071, 0.7283],
        [0.0155, 0.9824],
        [-0.3125, 1.0688],
        [-0.3573, 1.0297],
      ],
    ],
    [
      1,
      1.081,
      [
        [0.1196, 1.1006],
        [0.0155, 0.9824],
        [-0.3125, 1.0688],
        [-0.3314, 1.3578],
        [0.0372, 1.3289],
      ],
    ],
    [
      1,
      1.191,
      [
        [0.0393, 1.761],
        [-0.1922, 1.7364],
        [-0.2329, 1.7025],
        [-0.3619, 1.3957],
        [-0.3314, 1.3578],
        [0.0372, 1.3289],
        [0.0829, 1.4544],
      ],
    ],
    [
      1,
      0.976,
      [
        [0.0393, 1.761],
        [-0.1922, 1.7364],
        [-0.406, 2.1077],
        [-0.3514, 2.1533],
        [0.0268, 2.0952],
        [0.0415, 1.7631],
      ],
    ],
    [
      1,
      0.94,
      [
        [0.0541, 2.3869],
        [-0.0689, 2.472],
        [-0.2623, 2.4316],
        [-0.3514, 2.1533],
        [0.0268, 2.0952],
        [0.0759, 2.1751],
      ],
    ],
    [
      1,
      1.198,
      [
        [-0.409, 2.6667],
        [-0.3702, 2.5225],
        [-0.2623, 2.4316],
        [-0.0689, 2.472],
        [-0.0485, 2.6667],
      ],
    ],
    [
      1,
      0.983,
      [
        [0.3146, -4.7267],
        [0.2649, -4.6863],
        [0.0555, -4.6992],
        [0.0527, -4.7028],
        [-0.0024, -5.0],
        [0.3084, -5.0],
        [0.3184, -4.9909],
      ],
    ],
    [
      1,
      0.879,
      [
        [0.3462, -4.3941],
        [0.2649, -4.6863],
        [0.0555, -4.6992],
        [-0.0662, -4.4195],
        [-0.0424, -4.3602],
      ],
    ],
    [
      1,
      0.881,
      [
        [0.0105, -4.0409],
        [0.1883, -4.0259],
        [0.3939, -4.1303],
        [0.3861, -4.3535],
        [0.3462, -4.3941],
        [-0.0424, -4.3602],
        [-0.0596, -4.081],
      ],
    ],
    [
      1,
      1.059,
      [
        [0.0105, -4.0409],
        [0.0118, -3.6554],
        [0.2673, -3.5966],
        [0.3114, -3.6724],
        [0.1883, -4.0259],
      ],
    ],
    [
      1,
      1.017,
      [
        [0.2989, -3.4247],
        [0.2673, -3.5966],
        [0.0118, -3.6554],
        [-0.0755, -3.6012],
        [-0.1075, -3.3244],
        [-0.022, -3.2741],
        [0.2576, -3.3707],
      ],
    ],
    [
      1,
      1.208,
      [
        [0.3434, -3.0274],
        [0.2174, -2.9415],
        [0.0331, -2.9881],
        [-0.022, -3.2741],
        [0.2576, -3.3707],
      ],
    ],
    [
      1,
      0.98,
      [
        [-0.0516, -2.9218],
        [0.0331, -2.9881],
        [0.2174, -2.9415],
        [0.2679, -2.6802],
        [0.0464, -2.5288],
        [-0.0764, -2.6916],
      ],
    ],
    [
      1,
      0.862,
      [
        [0.4365, -2.6211],
        [0.269, -2.2709],
        [0.0342, -2.4575],
        [0.0464, -2.5288],
        [0.2679, -2.6802],
      ],
    ],
    [
      1,
      1.134,
      [
        [0.0251, -2.0027],
        [-0.0806, -2.0795],
        [-0.0743, -2.3747],
        [0.0342, -2.4575],
        [0.269, -2.2709],
        [0.3016, -2.2138],
        [0.2782, -2.1048],
      ],
    ],
    [
      1,
      1.172,
      [
        [0.0596, -1.7193],
        [0.3435, -1.6849],
        [0.4116, -1.9283],
        [0.2782, -2.1048],
        [0.0251, -2.0027],
        [0.0185, -1.7625],
      ],
    ],
    [
      1,
      0.936,
      [
        [0.0596, -1.7193],
        [-0.0246, -1.3364],
        [0.2754, -1.3184],
        [0.3655, -1.6501],
        [0.3435, -1.6849],
      ],
    ],
    [
      1,
      0.937,
      [
        [-0.0246, -1.3364],
        [0.2754, -1.3184],
        [0.3363, -1.2507],
        [0.3418, -1.0174],
        [0.0695, -0.9696],
        [-0.0813, -1.0719],
        [-0.0317, -1.3326],
      ],
    ],
    [
      1,
      0.861,
      [
        [0.1144, -0.5957],
        [0.0604, -0.6329],
        [0.0695, -0.9696],
        [0.3418, -1.0174],
        [0.4275, -0.913],
        [0.32, -0.6454],
        [0.2891, -0.6147],
      ],
    ],
    [
      1,
      1.214,
      [
        [0.1144, -0.5957],
        [0.0561, -0.3294],
        [0.2524, -0.2314],
        [0.4014, -0.3904],
        [0.2891, -0.6147],
      ],
    ],
    [
      1,
      1.206,
      [
        [0.0561, -0.3294],
        [-0.0616, -0.2349],
        [-0.0631, -0.0425],
        [0.0297, 0.0491],
        [0.2973, -0.0511],
        [0.2524, -0.2314],
      ],
    ],
    [
      1,
      1.157,
      [
        [0.4993, 0.0292],
        [0.2973, -0.0511],
        [0.0297, 0.0491],
        [0.0403, 0.3375],
        [0.3294, 0.3533],
      ],
    ],
    [
      1,
      1.204,
      [
        [0.438, 0.4931],
        [0.3294, 0.3533],
        [0.0403, 0.3375],
        [0.0067, 0.3711],
        [-0.0014, 0.716],
        [0.0071, 0.7283],
        [0.3953, 0.6894],
      ],
    ],
    [
      1,
      1.11,
      [
        [0.4123, 0.7177],
        [0.3736, 1.033],
        [0.3074, 1.0991],
        [0.1196, 1.1006],
        [0.0155, 0.9824],
        [0.0071, 0.7283],
        [0.3953, 0.6894],
      ],
    ],
    [
      1,
      1.012,
      [
        [0.0829, 1.4544],
        [0.0372, 1.3289],
        [0.1196, 1.1006],
        [0.3074, 1.0991],
        [0.4723, 1.3546],
        [0.4167, 1.4312],
      ],
    ],
    [
      1,
      1.181,
      [
        [0.0393, 1.761],
        [0.0829, 1.4544],
        [0.4167, 1.4312],
        [0.3937, 1.7702],
        [0.3601, 1.7854],
        [0.0415, 1.7631],
      ],
    ],
    [
      1,
      0.906,
      [
        [0.0759, 2.1751],
        [0.0268, 2.0952],
        [0.0415, 1.7631],
        [0.3601, 1.7854],
        [0.3623, 2.1399],
      ],
    ],
    [
      1,
      1.132,
      [
        [0.2621, 2.4841],
        [0.0541, 2.3869],
        [0.0759, 2.1751],
        [0.3623, 2.1399],
        [0.3996, 2.1696],
        [0.4005, 2.4131],
      ],
    ],
    [
      1,
      1.07,
      [
        [0.2621, 2.4841],
        [0.2761, 2.6667],
        [-0.0485, 2.6667],
        [-0.0689, 2.472],
        [0.0541, 2.3869],
      ],
    ],
    [
      1,
      0.996,
      [
        [0.3184, -4.9909],
        [0.3084, -5.0],
        [0.353, -5.0],
      ],
    ],
    [
      1,
      1.097,
      [
        [0.6426, -4.8024],
        [0.6756, -4.9539],
        [0.633, -5.0],
        [0.353, -5.0],
        [0.3184, -4.9909],
        [0.3146, -4.7267],
        [0.5712, -4.7375],
      ],
    ],
    [
      1,
      0.868,
      [
        [0.6106, -4.4684],
        [0.3861, -4.3535],
        [0.3462, -4.3941],
        [0.2649, -4.6863],
        [0.3146, -4.7267],
        [0.5712, -4.7375],
      ],
    ],
    [
      1,
      1.206,
      [
        [0.8294, -4.3808],
        [0.4936, -4.08],
        [0.3939, -4.1303],
        [0.3861, -4.3535],
        [0.6106, -4.4684],
      ],
    ],
    [
      1,
      1.206,
      [
        [0.3939, -4.1303],
        [0.4936, -4.08],
        [0.6199, -3.9386],
        [0.5978, -3.7752],
        [0.3114, -3.6724],
        [0.1883, -4.0259],
      ],
    ],
    [
      1,
      0.874,
      [
        [0.5866, -3.3692],
        [0.6944, -3.6384],
        [0.5978, -3.7752],
        [0.3114, -3.6724],
        [0.2673, -3.5966],
        [0.2989, -3.4247],
      ],
    ],
    [
      1,
      1.04,
      [
        [0.5643, -3.0173],
        [0.3434, -3.0274],
        [0.2576, -3.3707],
        [0.2989, -3.4247],
        [0.5866, -3.3692],
        [0.6472, -3.272],
        [0.6267, -3.0701],
      ],
    ],
    [
      1,
      1.089,
      [
        [0.5643, -3.0173],
        [0.5826, -2.6263],
        [0.4365, -2.6211],
        [0.2679, -2.6802],
        [0.2174, -2.9415],
        [0.3434, -3.0274],
      ],
    ],
    [
      1,
      0.942,
      [
        [0.4365, -2.6211],
        [0.269, -2.2709],
        [0.3016, -2.2138],
        [0.6618, -2.3236],
        [0.6649, -2.3322],
        [0.5934, -2.6184],
        [0.5826, -2.6263],
      ],
    ],
    [
      1,
      1.047,
      [
        [0.4116, -1.9283],
        [0.6769, -1.9732],
        [0.751, -2.0369],
        [0.6618, -2.3236],
        [0.3016, -2.2138],
        [0.2782, -2.1048],
      ],
    ],
    [
      1,
      1.157,
      [
        [0.4116, -1.9283],
        [0.6769, -1.9732],
        [0.685, -1.5753],
        [0.6795, -1.5706],
        [0.3655, -1.6501],
        [0.3435, -1.6849],
      ],
    ],
    [
      1,
      0.958,
      [
        [0.6795, -1.5706],
        [0.3655, -1.6501],
        [0.2754, -1.3184],
        [0.3363, -1.2507],
        [0.6723, -1.3211],
      ],
    ],
    [
      1,
      0.988,
      [
        [0.7007, -1.2888],
        [0.6056, -0.9177],
        [0.4275, -0.913],
        [0.3418, -1.0174],
        [0.3363, -1.2507],
        [0.6723, -1.3211],
      ],
    ],
    [
      1,
      1.121,
      [
        [0.4275, -0.913],
        [0.32, -0.6454],
        [0.7203, -0.5652],
        [0.7355, -0.6078],
        [0.7165, -0.8566],
        [0.6056, -0.9177],
      ],
    ],
    [
      1,
      1.067,
      [
        [0.2891, -0.6147],
        [0.32, -0.6454],
        [0.7203, -0.5652],
        [0.7402, -0.4061],
        [0.6016, -0.3015],
        [0.4014, -0.3904],
      ],
    ],
    [
      1,
      1.015,
      [
        [0.4014, -0.3904],
        [0.6016, -0.3015],
        [0.5513, 0.0132],
        [0.4993, 0.0292],
        [0.2973, -0.0511],
        [0.2524, -0.2314],
      ],
    ],
    [
      1,
      1.008,
      [
        [0.6596, 0.4577],
        [0.7429, 0.4053],
        [0.5991, 0.0364],
        [0.5513, 0.0132],
        [0.4993, 0.0292],
        [0.3294, 0.3533],
        [0.438, 0.4931],
      ],
    ],
    [
      1,
      0.869,
      [
        [0.6596, 0.4577],
        [0.7028, 0.8031],
        [0.4123, 0.7177],
        [0.3953, 0.6894],
        [0.438, 0.4931],
      ],
    ],
    [
      1,
      0.883,
      [
        [0.4123, 0.7177],
        [0.3736, 1.033],
        [0.678, 1.0119],
        [0.7365, 0.8311],
        [0.7028, 0.8031],
      ],
    ],
    [
      1,
      1.076,
      [
        [0.678, 1.0119],
        [0.3736, 1.033],
        [0.3074, 1.0991],
        [0.4723, 1.3546],
        [0.7028, 1.3576],
        [0.7271, 1.1093],
      ],
    ],
    [
      1,
      1.094,
      [
        [0.3937, 1.7702],
        [0.6926, 1.8099],
        [0.7187, 1.7908],
        [0.7617, 1.4121],
        [0.7028, 1.3576],
        [0.4723, 1.3546],
        [0.4167, 1.4312],
      ],
    ],
    [
      1,
      0.901,
      [
        [0.3996, 2.1696],
        [0.6859, 2.1236],
        [0.6926, 1.8099],
        [0.3937, 1.7702],
        [0.3601, 1.7854],
        [0.3623, 2.1399],
      ],
    ],
    [
      1,
      1.184,
      [
        [0.4005, 2.4131],
        [0.6838, 2.5113],
        [0.7056, 2.4926],
        [0.7153, 2.1637],
        [0.6859, 2.1236],
        [0.3996, 2.1696],
      ],
    ],
    [
      1,
      1.178,
      [
        [0.2621, 2.4841],
        [0.2761, 2.6667],
        [0.6482, 2.6667],
        [0.6838, 2.5113],
        [0.4005, 2.4131],
      ],
    ],
    [
      1,
      1.084,
      [
        [0.9815, -4.5858],
        [1.0, -4.6025],
        [1.0, -4.9538],
        [0.9954, -4.9639],
        [0.9394, -5.0],
        [0.8202, -5.0],
        [0.6756, -4.9539],
        [0.6426, -4.8024],
      ],
    ],
    [
      1,
      0.897,
      [
        [0.9115, -4.3797],
        [0.9815, -4.5858],
        [0.6426, -4.8024],
        [0.5712, -4.7375],
        [0.6106, -4.4684],
        [0.8294, -4.3808],
      ],
    ],
    [
      1,
      0.939,
      [
        [0.9115, -4.3797],
        [0.9267, -4.3536],
        [0.8871, -4.0199],
        [0.6199, -3.9386],
        [0.4936, -4.08],
        [0.8294, -4.3808],
      ],
    ],
    [
      1,
      1.045,
      [
        [0.6944, -3.6384],
        [0.5978, -3.7752],
        [0.6199, -3.9386],
        [0.8871, -4.0199],
        [0.9964, -3.93],
        [1.0, -3.9161],
        [1.0, -3.6665],
        [0.9324, -3.6163],
      ],
    ],
    [
      1,
      1.167,
      [
        [0.5866, -3.3692],
        [0.6944, -3.6384],
        [0.9324, -3.6163],
        [0.9436, -3.3384],
        [0.6472, -3.272],
      ],
    ],
    [
      1,
      0.948,
      [
        [0.6267, -3.0701],
        [0.9077, -2.9712],
        [1.0, -3.0388],
        [1.0, -3.2932],
        [0.9436, -3.3384],
        [0.6472, -3.272],
      ],
    ],
    [
      1,
      1.094,
      [
        [0.5643, -3.0173],
        [0.5826, -2.6263],
        [0.5934, -2.6184],
        [0.918, -2.7208],
        [0.9077, -2.9712],
        [0.6267, -3.0701],
      ],
    ],
    [
      1,
      1.13,
      [
        [0.6649, -2.3322],
        [1.0, -2.4053],
        [1.0, -2.6628],
        [0.918, -2.7208],
        [0.5934, -2.6184],
      ],
    ],
    [
      1,
      0.949,
      [
        [0.751, -2.0369],
        [0.9478, -1.9893],
        [1.0, -2.0223],
        [1.0, -2.4053],
        [0.6649, -2.3322],
        [0.6618, -2.3236],
      ],
    ],
    [
      1,
      0.915,
      [
        [0.685, -1.5753],
        [0.6769, -1.9732],
        [0.751, -2.0369],
        [0.9478, -1.9893],
        [0.9999, -1.6467],
        [0.9936, -1.6411],
      ],
    ],
    [
      1,
      1.077,
      [
        [0.685, -1.5753],
        [0.9936, -1.6411],
        [0.9947, -1.2817],
        [0.9211, -1.2221],
        [0.7007, -1.2888],
        [0.6723, -1.3211],
        [0.6795, -1.5706],
      ],
    ],
    [
      1,
      0.896,
      [
        [0.7007, -1.2888],
        [0.6056, -0.9177],
        [0.7165, -0.8566],
        [0.955, -0.9465],
        [0.9607, -0.9549],
        [0.9211, -1.2221],
      ],
    ],
    [
      1,
      0.969,
      [
        [0.955, -0.9465],
        [1.0, -0.8322],
        [1.0, -0.6569],
        [0.7355, -0.6078],
        [0.7165, -0.8566],
      ],
    ],
    [
      1,
      1.085,
      [
        [0.7355, -0.6078],
        [0.7203, -0.5652],
        [0.7402, -0.4061],
        [1.0, -0.3061],
        [1.0, -0.6569],
      ],
    ],
    [
      1,
      1.021,
      [
        [0.5991, 0.0364],
        [0.8794, 0.0104],
        [1.0, -0.2359],
        [1.0, -0.3061],
        [0.7402, -0.4061],
        [0.6016, -0.3015],
        [0.5513, 0.0132],
      ],
    ],
    [
      1,
      1.065,
      [
        [0.5991, 0.0364],
        [0.8794, 0.0104],
        [1.0, 0.1597],
        [1.0, 0.1867],
        [0.9182, 0.4287],
        [0.7429, 0.4053],
      ],
    ],
    [
      1,
      1.212,
      [
        [0.6596, 0.4577],
        [0.7429, 0.4053],
        [0.9182, 0.4287],
        [0.9362, 0.4511],
        [0.9577, 0.7651],
        [0.7365, 0.8311],
        [0.7028, 0.8031],
      ],
    ],
    [
      1,
      1.142,
      [
        [0.9577, 0.7651],
        [0.7365, 0.8311],
        [0.678, 1.0119],
        [0.7271, 1.1093],
        [1.0, 1.0772],
        [1.0, 0.7938],
      ],
    ],
    [
      1,
      1.015,
      [
        [1.0, 1.3842],
        [0.7617, 1.4121],
        [0.7028, 1.3576],
        [0.7271, 1.1093],
        [1.0, 1.0772],
      ],
    ],
    [
      1,
      1.099,
      [
        [1.0, 1.8228],
        [0.7187, 1.7908],
        [0.7617, 1.4121],
        [1.0, 1.3842],
      ],
    ],
    [
      1,
      0.893,
      [
        [0.7153, 2.1637],
        [1.0, 2.1605],
        [1.0, 1.8228],
        [0.7187, 1.7908],
        [0.6926, 1.8099],
        [0.6859, 2.1236],
      ],
    ],
    [
      1,
      0.906,
      [
        [1.0, 2.1605],
        [0.7153, 2.1637],
        [0.7056, 2.4926],
        [0.9097, 2.4982],
        [1.0, 2.4328],
      ],
    ],
    [
      1,
      1.037,
      [
        [0.6838, 2.5113],
        [0.7056, 2.4926],
        [0.9097, 2.4982],
        [1.0, 2.6581],
        [1.0, 2.6667],
        [0.6482, 2.6667],
      ],
    ],
    [
      1,
      1.005,
      [
        [0.9954, -4.9639],
        [1.0, -4.967],
        [1.0, -5.0],
        [0.9394, -5.0],
      ],
    ],
    [
      1,
      0.968,
      [
        [0.9267, -4.3536],
        [0.8871, -4.0199],
        [0.9964, -3.93],
        [1.0, -3.9319],
        [1.0, -4.3285],
      ],
    ],
    [
      1,
      1.087,
      [
        [1.0, -3.6665],
        [0.9324, -3.6163],
        [0.9436, -3.3384],
        [1.0, -3.2932],
      ],
    ],
    [
      1,
      0.959,
      [
        [0.918, -2.7208],
        [1.0, -2.6628],
        [1.0, -3.0388],
        [0.9077, -2.9712],
      ],
    ],
    [
      1,
      1.17,
      [
        [0.9936, -1.6411],
        [0.9999, -1.6467],
        [1.0, -1.6466],
        [1.0, -1.2815],
        [0.9947, -1.2817],
      ],
    ],
    [
      1,
      1.191,
      [
        [0.9947, -1.2817],
        [1.0, -1.2815],
        [1.0, -0.9595],
        [0.9607, -0.9549],
        [0.9211, -1.2221],
      ],
    ],
    [
      1,
      1.137,
      [
        [1.0, -0.8322],
        [0.955, -0.9465],
        [0.9607, -0.9549],
        [1.0, -0.9595],
      ],
    ],
    [
      1,
      1.084,
      [
        [0.8794, 0.0104],
        [1.0, -0.2359],
        [1.0, 0.1597],
      ],
    ],
    [
      1,
      1.015,
      [
        [0.9182, 0.4287],
        [1.0, 0.1867],
        [1.0, 0.4518],
        [0.9362, 0.4511],
      ],
    ],
    [
      1,
      0.901,
      [
        [0.9577, 0.7651],
        [0.9362, 0.4511],
        [1.0, 0.4518],
        [1.0, 0.7938],
      ],
    ],
    [
      1,
      0.891,
      [
        [1.0, 2.6581],
        [0.9097, 2.4982],
        [1.0, 2.4328],
      ],
    ],
  ];
  const rockRelief = new Geo();
  for (const [side, tint, poly] of rockCells) {
    const signed = poly.reduce(
      (a, p, i) =>
        a + p[0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * p[1],
      0,
    );
    if ((side === 0 && signed < 0) || (side === 1 && signed > 0)) poly.reverse();
    const center = poly.reduce(
      (a, p) => [a[0] + p[0] / poly.length, a[1] + p[1] / poly.length],
      [0, 0],
    );
    const base = rgb(center[1] > depthY(100) ? "#656152" : "#384448").map((v) => v * tint);
    const edge = poly.map((p) => [lerp(p[0], center[0], 0.014), lerp(p[1], center[1], 0.014)]),
      inner = poly.map((p) => [lerp(p[0], center[0], 0.13), lerp(p[1], center[1], 0.13)]);
    const pos = (p, h) => (side === 0 ? [p[0], p[1], FZ + h] : [2.7 + h, p[1], p[0]]);
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      rockRelief.tri(pos(center, 0.05), pos(inner[i], 0.049), pos(inner[j], 0.049), base);
      rockRelief.quad(
        pos(edge[i], 0.002),
        pos(edge[j], 0.002),
        pos(inner[j], 0.049),
        pos(inner[i], 0.049),
        base.map((v) => v * 0.85),
      );
    }
  }
  groundObjects.push(mesh(rockRelief, 2));
  const boreFloor = mesh(
    new Geo().extrude(plugOutline, BOTTOM - 0.02, BOTTOM + 0.005, "#394648"),
    5,
  );
  groundObjects.push(boreFloor);
  const turf = mesh(new Geo().extrude(outline, GROUND, GROUND + 0.075, "#567441"), 2);
  groundObjects.push(turf);
  plugs.push(mesh(new Geo().extrude(plugOutline, GROUND, GROUND + 0.075, "#567441"), 2));
  const roots = new Geo();
  for (let i = 0; i < 25; i++) {
    let x = lerp(-2.95, 2.64, rand());
    if (Math.abs(x - BX) < 0.67) continue;
    let pts = [
      [x, GROUND - 0.02, FZ + 0.008],
      [x + 0.02, GROUND - 0.1, FZ + 0.01],
      [x - 0.04, GROUND - 0.15, FZ + 0.01],
      [x + 0.03, GROUND - 0.24, FZ + 0.01],
    ];
    roots.path(pts, 0.006, "#b49869", 5);
  }
  groundObjects.push(mesh(roots, 0));
  const scenery = [],
    grass = new Geo();
  for (let i = 0; i < 660; i++) {
    let x = lerp(-2.96, 2.66, rand()),
      z = lerp(-1.87, 0.98, rand());
    if (Math.hypot(x - BX, z - FZ) < 0.73 || (x > 1.3 && z > 0.4)) continue;
    let h = lerp(0.025, 0.15, rand()),
      w = 0.013;
    grass.tri(
      [x - w, GROUND + 0.07, z],
      [x + w, GROUND + 0.07, z],
      [x + 0.032, GROUND + 0.07 + h, z],
      ["#6f914d", "#4d763c", "#98ae61"][i % 3],
    );
  }
  scenery.push(mesh(grass, 0));
  for (const [x, z, s] of [
    [-2.27, -1.34, 0.52],
    [-1.6, -1.64, 0.37],
    [2.07, -1.39, 0.42],
  ]) {
    const trunk = new Geo().cylinder(
      [x, GROUND + 0.03, z],
      [x, GROUND + 0.6 * s, z],
      0.05 * s,
      0.026 * s,
      "#765537",
      9,
    );
    scenery.push(mesh(trunk, 2));
    const crown = new Geo();
    for (let i = 0; i < 7; i++)
      crown.sphere(
        [
          x + lerp(-0.27, 0.27, rand()) * s,
          GROUND + 0.62 * s + lerp(-0.1, 0.24, rand()) * s,
          z + lerp(-0.27, 0.27, rand()) * s,
        ],
        0.35 * s,
        ["#67834b", "#4e713e", "#849b59"][i % 3],
        8,
        6,
        [1, 1.12, 1],
      );
    scenery.push(mesh(crown, 0));
  }
  const shadow = new Geo();
  for (let i = 0; i < 10; i++) {
    let r = 1 - i / 10;
    for (let j = 0; j < 48; j++) {
      let a = (j / 48) * TAU,
        b = ((j + 1) / 48) * TAU;
      shadow.tri(
        [0, BOTTOM - 0.09, -0.3],
        [Math.cos(a) * 3.9 * r, BOTTOM - 0.09, Math.sin(a) * 1.9 * r - 0.3],
        [Math.cos(b) * 3.9 * r, BOTTOM - 0.09, Math.sin(b) * 1.9 * r - 0.3],
        "#466075",
        [0, 1, 0],
      );
    }
  }
  const groundShadow = mesh(shadow, 4, { alpha: 0.014 });
  // Jagged paths are water-bearing fractures, NOT a continuous blue underground layer.
  const fractures = [],
    fractureGeo = new Geo();
  for (let row = 0; row < 12; row++) {
    const d = 68 + row * 9.1,
      yy = depthY(d),
      side = row % 2 === 0 ? -1 : 1,
      endX = BX + side * 0.63,
      startX = side < 0 ? -2.98 : 2.68;
    let path = [];
    for (let j = 0; j < 10; j++) {
      let u = j / 9;
      path.push([
        lerp(startX, endX, u),
        yy + Math.sin(j * 1.8 + row) * 0.075 + (rand() - 0.5) * 0.085,
        FZ + 0.095,
      ]);
    }
    fractures.push(path);
    fractureGeo.path(path, row < 4 ? 0.008 : 0.013, "#42b4ce", 5);
    for (let j = 2; j < 8; j += 3) {
      let p = path[j],
        branch = [
          p,
          [p[0] + 0.04, p[1] + 0.2, FZ + 0.095],
          [p[0] - 0.04, p[1] + 0.37, FZ + 0.095],
          [p[0] + 0.05, p[1] + 0.54, FZ + 0.095],
        ];
      fractureGeo.path(branch, 0.007, "#398fab", 5);
    }
  }
  const fractureMesh = mesh(fractureGeo, 4, { alpha: 0.76 });
  // PVC exists only between the surface and 30 m. Below it is an open rock bore.
  const sleevePieces = [
    mesh(
      new Geo().tube(
        CASING_BOTTOM,
        GROUND + 0.18,
        0.475,
        0.413,
        "#0087bc",
        Math.PI,
        TAU,
        56,
        BX,
        FZ,
      ),
      0,
    ),
    mesh(
      new Geo().tube(
        CASING_BOTTOM,
        CASING_BOTTOM + 0.065,
        0.492,
        0.413,
        "#047aab",
        Math.PI,
        TAU,
        56,
        BX,
        FZ,
      ),
      0,
    ),
    mesh(
      new Geo().tube(CASING_BOTTOM, GROUND + 0.18, 0.474, 0.46, "#6bddf5", 0, Math.PI, 40, BX, FZ),
      3,
      { alpha: 0.11 },
    ),
  ];
  const collarMesh = mesh(
    new Geo().tube(GROUND + 0.15, GROUND + 0.22, 0.5, 0.41, "#d6e5ec", 0, TAU, 48, BX, FZ),
    1,
  );
  const wellhead = mesh(
    new Geo()
      .tube(GROUND + 0.01, GROUND + 0.14, 0.62, 0.477, "#d9dbce", 0, TAU, 56, BX, FZ)
      .tube(GROUND + 0.22, GROUND + 0.3, 0.53, 0.103, "#b5ccd7", 0, TAU, 56, BX, FZ),
    1,
  );
  const bolts = new Geo();
  for (let i = 0; i < 6; i++) {
    let a = (i / 6) * TAU;
    bolts.cyl(
      GROUND + 0.29,
      GROUND + 0.34,
      0.033,
      "#9db6c3",
      6,
      BX + 0.42 * Math.cos(a),
      FZ + 0.42 * Math.sin(a),
    );
  }
  const boltMesh = mesh(bolts, 1);
  const DISCHARGE_Y = HYDRO_Y + 2.05 * PY,
    VALVE_Y = DISCHARGE_Y + 0.19;
  const riserMesh = mesh(
    new Geo().tube(VALVE_Y + 0.14, GROUND + 0.68, 0.116, 0.08, "#925b3d", Math.PI, TAU, 36, BX, FZ),
    0,
  );
  const pipeFront = mesh(
    new Geo().tube(VALVE_Y + 0.14, GROUND + 0.68, 0.116, 0.095, "#d49870", 0, Math.PI, 28, BX, FZ),
    0,
    { alpha: 0.22 },
  );
  const joinGeo = new Geo();
  for (let y = VALVE_Y + 0.48; y < GROUND + 0.5; y += 1.15)
    joinGeo.tube(y, y + 0.1, 0.139, 0.082, "#b7c4cc", Math.PI, TAU, 32, BX, FZ);
  const joinsMesh = mesh(joinGeo, 1);
  const valveMesh = mesh(
    new Geo()
      .cyl(DISCHARGE_Y, VALVE_Y + 0.15, 0.105, "#b6c7d1", 36, BX, FZ)
      .cyl(VALVE_Y - 0.065, VALVE_Y + 0.07, 0.167, "#34667f", 8, BX, FZ)
      .tube(VALVE_Y + 0.07, VALVE_Y + 0.115, 0.139, 0.089, "#a3b5c2", 0, TAU, 32, BX, FZ),
    1,
  );
  const motorMesh = mesh(
    new Geo()
      .cyl(MOTOR_BOTTOM, MOTOR_TOP, 0.172, "#b4c6ce", 48, BX, FZ)
      .cyl(MOTOR_TOP - 0.09, MOTOR_TOP + 0.016, 0.179, "#1377a0", 40, BX, FZ)
      .cyl(MOTOR_BOTTOM - 0.045, MOTOR_BOTTOM + 0.02, 0.15, "#14739c", 40, BX, FZ)
      .tube(MOTOR_BOTTOM + 0.05, MOTOR_BOTTOM + 0.08, 0.178, 0.165, "#365d6d", 0, TAU, 36, BX, FZ),
    1,
  );
  const motorPlate = mesh(
    new Geo().box([BX, MOTOR_TOP - 0.27, FZ + 0.175], [0.105, 0.16, 0.007], "#0069a6"),
    0,
  );
  const cablePath = curve(
    [
      [BX + 0.24, MOTOR_TOP, FZ + 0.02],
      [BX + 0.28, HYDRO_Y + 0.35, FZ + 0.03],
      [BX + 0.29, GROUND + 0.38, FZ + 0.025],
      [BX + 0.17, GROUND + 0.56, FZ - 0.2],
      [BX - 0.88, GROUND + 0.73, FZ - 0.55],
    ],
    8,
  );
  const cableMesh = mesh(new Geo().path(cablePath, 0.022, "#242d31", 9), 0);
  const cableAccent = mesh(
    new Geo().path(
      cablePath.map((p) => [p[0] + 0.018, p[1], p[2] + 0.008]),
      0.009,
      "#cba548",
      6,
    ),
    0,
  );
  const cBox = [BX - 0.97, GROUND + 0.9, FZ - 0.67];
  const controlBox = mesh(
    new Geo()
      .box(cBox, [0.48, 0.72, 0.25], "#075c8e")
      .box([cBox[0], cBox[1], cBox[2] + 0.14], [0.41, 0.65, 0.027], "#158eb8")
      .box([cBox[0], cBox[1] + 0.12, cBox[2] + 0.16], [0.25, 0.11, 0.012], "#082e48")
      .cyl(GROUND + 0.02, GROUND + 0.57, 0.045, "#6c8a96", 12, cBox[0], cBox[2]),
    0,
  );
  const controlLED = mesh(
    new Geo().sphere([cBox[0] + 0.1, cBox[1] - 0.18, cBox[2] + 0.17], 0.024, "#82efbf", 9, 6),
    4,
  );
  const upperPipe = curve(
    [
      [BX, GROUND + 0.54, FZ],
      [BX, GROUND + 0.76, FZ],
      [BX + 0.13, GROUND + 0.83, FZ],
      [1.42, GROUND + 0.83, FZ],
      [1.66, GROUND + 0.83, FZ],
    ],
    8,
  );
  const pipeMesh = mesh(new Geo().path(upperPipe, 0.115, "#895035", 24), 0);
  const pipeWaterMesh = mesh(
    new Geo().path(
      upperPipe.map((p) => [p[0], p[1], p[2] + 0.119]),
      0.026,
      "#35cfee",
      9,
    ),
    4,
    { alpha: 0.92 },
  );
  const faucetPath = curve(
    [
      [1.59, GROUND + 0.83, FZ],
      [1.85, GROUND + 0.83, FZ],
      [2.02, GROUND + 0.82, FZ],
      [2.17, GROUND + 0.74, FZ],
      [2.2, GROUND + 0.6, FZ],
    ],
    9,
  );
  const faucetMesh = mesh(
    new Geo()
      .path(faucetPath, 0.082, "#c4a052", 24)
      .cyl(GROUND + 0.79, GROUND + 1.01, 0.09, "#d3af69", 24, 1.77, FZ)
      .tube(GROUND + 0.57, GROUND + 0.63, 0.1, 0.062, "#c4a052", 0, TAU, 32, 2.2, FZ),
    1,
  );
  const handleGeo = new Geo()
    .cyl(0, 0.06, 0.036, "#cbae70")
    .cylinder([-0.15, 0.065, 0], [0.15, 0.065, 0], 0.03, 0.03, "#c2a371", 16)
    .cylinder([0, 0.065, -0.09], [0, 0.065, 0.09], 0.025, 0.025, "#c8aa78", 16)
    .build();
  const handleMesh = mesh(handleGeo, 1, { p: [1.77, GROUND + 1.01, FZ] });
  const tapBase = mesh(
    new Geo()
      .box([1.54, GROUND + 0.21, 0.47], [0.22, 0.28, 0.27], "#b7c3c6")
      .cylinder([1.54, GROUND + 0.29, 0.47], [1.54, GROUND + 0.81, FZ], 0.035, 0.035, "#8cabb8", 12)
      .cyl(GROUND + 0.08, GROUND + 0.095, 0.36, "#dce5df", 48, 2.2, FZ),
    0,
  );
  const wellWater = mesh(
    new Geo().tube(BOTTOM + 0.01, WATER_Y, 0.57, 0.535, "#279dce", Math.PI, TAU, 48, BX, FZ),
    3,
    { alpha: 0.15 },
  );
  const waterLine = mesh(
    new Geo().tube(
      WATER_Y - 0.016,
      WATER_Y + 0.012,
      0.59,
      0.15,
      "#60d3ea",
      Math.PI,
      TAU,
      48,
      BX,
      FZ,
    ),
    4,
    { alpha: 0.7 },
  );
  const riserWater = mesh(
    new Geo().cyl(DISCHARGE_Y, GROUND + 0.69, 0.055, "#39d6f3", 20, BX, FZ + 0.074),
    4,
    { alpha: 0.94 },
  );
  const sinkWater = mesh(
    new Geo().cyl(GROUND + 0.1, GROUND + 0.106, 0.3, "#7edbec", 40, 2.2, FZ),
    3,
    { alpha: 0.65 },
  );
  // The drill visibly removes the rock plug down to 180 m.
  const realRig = createEmanaRig();
  // Same Emana model in the overview and the dedicated inspection scene.
  function overviewRig(clock, feed) {
    const scale = 0.42;
    const origin = [BX - realRig.mastX * scale, GROUND, FZ - 0.25 * scale];
    return realRig.objects({ feed, time: clock, running: !reducedMotion }).map((o) => ({
      ...o,
      p: V.add(origin, V.mul(o.p, scale)),
      s: o.s.map((v) => v * scale),
    }));
  }
  const bitGeo = new Geo()
    .cyl(-0.11, 0.12, 0.22, "#839caa", 24)
    .cyl(-0.21, -0.1, 0.09, "#617989", 20, 0, 0, 0.22)
    .torus([0, 0.075, 0], 0.21, 0.025, "#d4b06b");
  for (let i = 0; i < 6; i++) {
    let a = (i / 6) * TAU;
    bitGeo.sphere([0.19 * Math.cos(a), -0.09, 0.19 * Math.sin(a)], 0.054, "#b3c0c2", 6, 4);
  }
  const bitMesh = mesh(bitGeo, 1);
  const rodMesh = mesh(new Geo().cyl(0, 1, 0.045, "#7a919e", 16), 1);
  const waterBeadGeo = new Geo().sphere([0, 0, 0], 0.028, "#79eaff", 8, 5, [0.8, 1.5, 0.8]).build();
  const fineWaterGeo = new Geo().sphere([0, 0, 0], 0.015, "#bcf2ff", 6, 4, [0.7, 1.7, 0.7]).build();
  const dustGeo = new Geo().sphere([0, 0, 0], 0.033, "#ad977c", 6, 4).build();
  const intakeRoutes = [
    curve(
      [
        [-2.6, depthY(140), FZ + 0.095],
        [-1.95, depthY(138), FZ + 0.095],
        [-1.66, depthY(145), FZ + 0.095],
        [BX - 0.59, depthY(148), FZ + 0.06],
        [BX - 0.39, INTAKE_Y - 0.13, FZ + 0.1],
        [BX - 0.2, INTAKE_Y, FZ + 0.2],
        [BX, INTAKE_Y, FZ + 0.205],
      ],
      7,
    ),
    curve(
      [
        [2.5, depthY(174), FZ + 0.095],
        [1.93, depthY(175), FZ + 0.095],
        [1.64, depthY(171), FZ + 0.095],
        [BX + 0.59, depthY(172), FZ + 0.06],
        [BX + 0.38, MOTOR_BOTTOM, FZ + 0.1],
        [BX + 0.32, INTAKE_Y - 0.1, FZ + 0.17],
        [BX, INTAKE_Y, FZ + 0.205],
      ],
      7,
    ),
  ];
  const intakeLines = intakeRoutes.map((p) =>
    mesh(new Geo().path(p, 0.012, "#49c6e9", 6), 4, { alpha: 0.8 }),
  );
  // Inlet -> hydraulic stages -> check valve -> rising main -> tap. Never through the motor.
  function routeSamples(points, spacing = 0.085) {
    let out = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i],
        n = Math.max(1, Math.ceil(V.len(V.sub(b, a)) / spacing));
      for (let j = 1; j <= n; j++) out.push(a.map((v, k) => lerp(v, b[k], j / n)));
    }
    return out;
  }
  const liftRoute = routeSamples([
    [BX, INTAKE_Y, FZ + 0.215],
    [BX, HYDRO_Y + 0.04, FZ + 0.218],
    [BX, DISCHARGE_Y, FZ + 0.13],
    [BX, VALVE_Y + 0.1, FZ + 0.13],
    [BX, GROUND + 0.64, FZ + 0.13],
    ...upperPipe.filter((_, i) => i % 8 === 0).map((p) => [p[0], p[1], p[2] + 0.13]),
    [1.78, GROUND + 0.84, FZ + 0.1],
    [2.12, GROUND + 0.76, FZ + 0.1],
    [2.2, GROUND + 0.59, FZ],
    [2.2, GROUND + 0.14, FZ],
  ]);
  const waterStreamGeo = new Geo()
    .cylinder(
      [2.2, GROUND + 0.59, FZ],
      [2.2, GROUND + 0.13, FZ],
      0.034,
      0.052,
      "#55cbed",
      16,
      false,
    )
    .build();
  const state = {
    t: 1,
    target: 1,
    transition: null,
    playing: false,
    water: true,
    labels: true,
    soil: true,
    fractures: true,
    stage: 4,
    pumpMode: "assembled",
    explode: 0,
    selected: 11,
    selectedLayer: -1,
    simTime: 0,
  };
  const STAGES = [
    {
      title: "Un corte del subsuelo de Misiones",
      desc: "Explorá el suelo orgánico, el limo arcilloso, el saprolito y los basaltos del perfil de referencia. El agua se representa en fracturas.",
    },
    {
      title: "Perforación hasta los 180 m",
      desc: "La herramienta atraviesa las capas y abre el pozo. Los 180 m corresponden al fondo de esta instalación de referencia.",
    },
    {
      title: "Encamisado: solamente de 0 a 30 m",
      desc: "El PVC CL10 protege el tramo superior. Su extremo queda en 30 m: por debajo, la perforación continúa abierta en la roca.",
    },
    {
      title: "El equipo desciende hasta los 160 m",
      desc: "Bomba sumergible de 3 HP trifásica, tubería PPN de 1″, cuplas galvanizadas, válvula de retención y cable hacia el motor.",
    },
    {
      title: "De las fracturas a la canilla",
      desc: "El agua entra a la bomba, recibe energía en las etapas y asciende por la tubería. La animación muestra el recorrido, no un caudal calculado.",
    },
  ];
  const STOPS = [0, 0.36, 0.6, 0.85, 1];
  function stageFrom(t) {
    return t < 0.08 ? 0 : t < 0.37 ? 1 : t < 0.605 ? 2 : t < 0.87 ? 3 : 4;
  }
  function worldObjects(t, clock) {
    const drill = segment(t, 0.08, 0.36),
      casing = segment(t, 0.37, 0.6),
      pump = segment(t, 0.605, 0.85),
      installed = pump > 0.99,
      flow = state.water && t > 0.9 && installed,
      objects = [];
    const drillY = lerp(GROUND + 0.21, BOTTOM, drill);
    if (state.soil) {
      objects.push(
        groundShadow,
        ...groundObjects.map((o) => ({
          ...o,
          highlight: o.layer === state.selectedLayer ? 0.25 : 0,
        })),
        ...scenery,
      );
      for (const p of plugs) objects.push({ ...p, clip: [-999, drillY] });
      if (state.fractures) objects.push(fractureMesh);
    }
    if (t >= 0.075 && t < 0.38) {
      objects.push(
        ...overviewRig(clock, 0.5 + 0.25 * Math.sin(clock * 0.5)),
        {
          ...bitMesh,
          p: [BX, drillY + 0.19, FZ],
          r: [0, state.playing || state.transition ? clock * 2.5 : 0, 0],
        },
        {
          ...rodMesh,
          p: [BX, drillY + 0.28, FZ],
          s: [1, Math.max(0.02, GROUND + 1.35 - drillY), 1],
        },
      );
      if (state.playing || state.transition)
        for (let i = 0; i < 14; i++) {
          let q = (clock * 0.28 + i / 14) % 1,
            a = i * 2.399;
          objects.push(
            mesh(dustGeo, 2, {
              p: [
                BX + Math.cos(a) * (0.24 + q * 0.32),
                drillY + 0.2 + q * 0.45,
                FZ + Math.sin(a) * (0.2 + q * 0.2),
              ],
              alpha: 1 - q,
            }),
          );
        }
    }
    if (drill > 0.4) {
      objects.push(
        { ...wellWater, clip: [drillY, 999] },
        { ...waterLine, alpha: drillY < WATER_Y ? 0.7 : 0 },
      );
    }
    if (casing > 0.002) {
      const offset = (1 - casing) * (GROUND - CASING_BOTTOM + 0.45);
      for (const o of sleevePieces) objects.push({ ...o, p: [0, offset, 0] });
      if (casing > 0.95) objects.push(collarMesh);
    }
    if (pump > 0.002) {
      const offset = (1 - pump) * (GROUND - HYDRO_Y + 1.1);
      objects.push(
        ...hydraulicObjects().map((o) => ({
          ...o,
          p: [BX, HYDRO_Y + offset, FZ],
          s: [PX, PY, PX],
        })),
        { ...motorMesh, p: [0, offset, 0] },
        { ...motorPlate, p: [0, offset, 0] },
        { ...riserMesh, p: [0, offset, 0], clip: [-999, GROUND + 0.72] },
        { ...pipeFront, p: [0, offset, 0], clip: [-999, GROUND + 0.72] },
        { ...joinsMesh, p: [0, offset, 0], clip: [-999, GROUND + 0.72] },
        { ...valveMesh, p: [0, offset, 0] },
        { ...cableMesh, p: [0, offset, 0], clip: [-999, GROUND + 1.5] },
        { ...cableAccent, p: [0, offset, 0], clip: [-999, GROUND + 1.5] },
      );
    }
    if (installed)
      objects.push(
        wellhead,
        boltMesh,
        controlBox,
        { ...controlLED, alpha: flow ? 1 : 0.16 },
        pipeMesh,
        faucetMesh,
        tapBase,
        { ...handleMesh, r: [0, flow ? 0 : Math.PI / 2, 0] },
      );
    if (flow) {
      objects.push(
        riserWater,
        pipeWaterMesh,
        ...intakeLines,
        sinkWater,
        mesh(waterStreamGeo, 3, { alpha: 0.65 }),
      );
      for (let r = 0; r < intakeRoutes.length; r++)
        for (let i = 0; i < 8; i++) {
          let u = (clock * 0.14 + i / 8 + r * 0.06) % 1;
          objects.push(
            mesh(waterBeadGeo, 4, {
              p: pathPoint(intakeRoutes[r], u),
              alpha: 0.95,
            }),
          );
        }
      for (let i = 0; i < 37; i++) {
        let u = (clock * 0.068 + i / 37) % 1;
        objects.push(mesh(waterBeadGeo, 4, { p: pathPoint(liftRoute, u), alpha: 0.96 }));
      }
      for (let i = 0; i < 15; i++) {
        const u = (clock * 0.68 + i / 15) % 1,
          a = i * 2.4;
        objects.push(
          mesh(fineWaterGeo, 4, {
            p: [
              2.2 + Math.cos(a) * (0.01 + u * 0.025),
              lerp(GROUND + 0.59, GROUND + 0.12, u),
              FZ + Math.sin(a) * (0.01 + u * 0.025),
            ],
            alpha: 0.92,
          }),
        );
      }
    }
    return objects;
  }

  // ---------- Labels, details and accessible controls ----------
  /* Software 3D fallback: same meshes, camera and interactions when WebGL is unavailable.
   * Static geometry is cached; animated water markers are redrawn separately.
   */
  let geoSerial = 0;
  class SoftwareRenderer {
    constructor(
      canvas,
      { dark = false, height = 10.5, yaw = 0.36, pitch = 0.22, target = [0, 0.1, 0] } = {},
    ) {
      this.canvas = canvas;
      this.dark = dark;
      this.height = height;
      this.goalHeight = height;
      this.yaw = yaw;
      this.pitch = pitch;
      this.target = [...target];
      this.goalTarget = [...target];
      this.dragged = false;
      this.enabled = true;
      this.ctx = canvas.getContext("2d", { alpha: true });
      if (!this.ctx) throw Error("Canvas no disponible");
      this.cache = document.createElement("canvas");
      this.cc = this.cache.getContext("2d");
      this.lastKey = "";
      this.lastPaint = 0;
      this.patterns = new Map();
      Renderer.prototype.attach.call(this);
    }
    project(p) {
      return Renderer.prototype.project.call(this, p);
    }
    render(objects, dt) {
      const c = this.canvas,
        w = c.clientWidth,
        h = c.clientHeight;
      if (!w || !h) return;
      this.cssW = w;
      this.cssH = h;
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = this.cache.width = Math.round(w * dpr);
        c.height = this.cache.height = Math.round(h * dpr);
        this.lastKey = "";
      }
      let k = 1 - Math.exp(-dt * 7);
      this.height = lerp(this.height, this.goalHeight, k);
      if (Math.abs(this.height - this.goalHeight) < 0.003) this.height = this.goalHeight;
      this.target = this.target.map((v, i) =>
        Math.abs(v - this.goalTarget[i]) < 0.003
          ? this.goalTarget[i]
          : lerp(v, this.goalTarget[i], k),
      );
      this.eye = V.add(this.target, [
        Math.sin(this.yaw) * Math.cos(this.pitch) * 25,
        Math.sin(this.pitch) * 25,
        Math.cos(this.yaw) * Math.cos(this.pitch) * 25,
      ]);
      const view = M.look(this.eye, this.target),
        vh = this.height,
        vw = (vh * w) / h;
      this.vp = M.mul(M.ortho(-vw / 2, vw / 2, -vh / 2, vh / 2), view);
      const still = [],
        moving = [];
      for (const o of objects) {
        if (o.visible === false || (o.alpha ?? 1) < 0.01) continue;
        if (o.g === waterBeadGeo || o.g === fineWaterGeo || o.g === dustGeo) moving.push(o);
        else still.push(o);
      }
      const key =
        [
          w,
          h,
          this.yaw.toFixed(3),
          this.pitch.toFixed(3),
          this.height.toFixed(3),
          this.target.map((v) => v.toFixed(3)).join(","),
        ].join("|") +
        "|" +
        still
          .map((o) => {
            o.g._id ||= ++geoSerial;
            return [
              o.g._id,
              (o.alpha ?? 1).toFixed(2),
              o.highlight || 0,
              (o.p || []).map((v) => v.toFixed(3)),
              (o.r || []).map((v) => v.toFixed(2)),
              (o.s || []).map((v) => v.toFixed(3)),
              (o.clip || []).map((v) => v.toFixed(2)),
            ].join(":");
          })
          .join(";");
      if (key !== this.lastKey) {
        this.paint(still, dpr);
        this.lastKey = key;
      }
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(this.cache, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const o of moving) {
        const p = o.p;
        const q = this.project(p);
        if (q[0] < 0 || q[0] > w || q[1] < 0 || q[1] > h) continue;
        let r = ((o.g === waterBeadGeo ? 0.028 : o.g === fineWaterGeo ? 0.015 : 0.026) * h) / vh;
        ctx.globalAlpha = o.alpha ?? 1;
        ctx.fillStyle = o.g === dustGeo ? "#b7a085" : o.g === fineWaterGeo ? "#d3f6f5" : "#48ccdf";
        ctx.beginPath();
        ctx.ellipse(q[0], q[1], Math.max(0.7, r), Math.max(0.8, r * 1.4), 0, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    paint(objects, dpr) {
      const ctx = this.cc;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, this.cssW, this.cssH);
      const faces = [],
        eye = this.eye,
        vp = this.vp,
        light = V.norm([-0.6, 0.85, 1.2]),
        back = V.norm([0.9, 0.5, -0.7]);
      const project = (p) => {
        const q = M.point(vp, p);
        return [(q[0] * 0.5 + 0.5) * this.cssW, (-q[1] * 0.5 + 0.5) * this.cssH, q[2]];
      };
      function clipPoly(poly, lim, greater) {
        let out = [];
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i],
            b = poly[(i + 1) % poly.length],
            ia = greater ? a[1] >= lim : a[1] <= lim,
            ib = greater ? b[1] >= lim : b[1] <= lim;
          if (ia) out.push(a);
          if (ia !== ib) {
            const t = (lim - a[1]) / (b[1] - a[1]);
            out.push(a.map((v, k) => lerp(v, b[k], t)));
          }
        }
        return out;
      }
      for (const o of objects) {
        const m = M.trs(o.p, o.r, o.s),
          arr = o.g.array,
          inv = (o.s || [1, 1, 1]).map((v) => 1 / (v * v)),
          alpha = o.alpha ?? 1;
        for (let i = 0; i < arr.length; i += 27) {
          let world = [
            M.point(m, [arr[i], arr[i + 1], arr[i + 2]]),
            M.point(m, [arr[i + 9], arr[i + 10], arr[i + 11]]),
            M.point(m, [arr[i + 18], arr[i + 19], arr[i + 20]]),
          ];
          let n = [0, 0, 0];
          for (let j = 0; j < 3; j++) {
            let k = i + j * 9 + 3;
            n[0] += arr[k];
            n[1] += arr[k + 1];
            n[2] += arr[k + 2];
          }
          n = V.norm([
            m[0] * n[0] * inv[0] + m[4] * n[1] * inv[1] + m[8] * n[2] * inv[2],
            m[1] * n[0] * inv[0] + m[5] * n[1] * inv[1] + m[9] * n[2] * inv[2],
            m[2] * n[0] * inv[0] + m[6] * n[1] * inv[1] + m[10] * n[2] * inv[2],
          ]);
          const center = world[0].map((v, k) => (v + world[1][k] + world[2][k]) / 3),
            view = V.norm(V.sub(eye, center));
          if (V.dot(n, view) < -0.025) continue;
          if (o.clip) {
            world = clipPoly(world, o.clip[0], true);
            if (!world.length) continue;
            world = clipPoly(world, o.clip[1], false);
            if (world.length < 3) continue;
          }
          const projected = world.map(project);
          let minx = Infinity,
            miny = Infinity,
            maxx = -Infinity,
            maxy = -Infinity;
          for (const p of projected) {
            minx = Math.min(minx, p[0]);
            miny = Math.min(miny, p[1]);
            maxx = Math.max(maxx, p[0]);
            maxy = Math.max(maxy, p[1]);
          }
          if (
            maxx < 0 ||
            minx > this.cssW ||
            maxy < 0 ||
            miny > this.cssH ||
            (maxx - minx) * (maxy - miny) < 0.12
          )
            continue;
          const diff = Math.max(0, V.dot(n, light)),
            fill = Math.max(0, V.dot(n, back));
          let color = [arr[i + 6], arr[i + 7], arr[i + 8]],
            shade = 0.53 + 0.4 * diff + 0.13 * fill,
            col = color.map((v) => v * shade);
          if (o.kind === 1) {
            const ref = V.sub(V.mul(n, 2 * V.dot(n, view)), view),
              band = Math.pow(Math.abs(Math.sin(ref[0] * 3 + ref[2] * 1.3 + 0.8)), 8),
              band2 = Math.pow(Math.max(0, V.dot(ref, V.norm([-0.6, 1, 0.7]))), 16),
              sp = Math.pow(Math.max(0, V.dot(n, V.norm(V.add(light, view)))), 85);
            col = color.map(
              (v, k) =>
                v * (0.24 + 0.18 * diff) +
                [0.77, 0.83, 0.85][k] * (0.17 + band * 0.52) +
                [1, 0.99, 0.91][k] * band2 * 0.36 +
                sp * 0.65,
            );
          }
          if (o.kind === 2) col = col.map((v) => v * 0.97);
          if (o.kind === 3) col = color.map((v) => v * (0.8 + 0.3 * diff));
          if (o.kind === 4) col = color;
          if (o.highlight)
            col = col.map((v, k) => lerp(v, [0.19, 0.8, 0.87][k], o.highlight * 0.43));
          const css =
            "rgb(" + col.map((v) => Math.round(Math.pow(clamp(v), 0.96) * 255)).join(",") + ")";
          let depth = projected.reduce((s, p) => s + p[2], 0) / projected.length;
          faces.push({
            p: projected,
            color: css,
            alpha,
            z: depth,
            kind: o.kind,
            large: (maxx - minx) * (maxy - miny) > 220,
          });
        }
      }
      faces.sort((a, b) => b.z - a.z);
      ctx.lineJoin = "round";
      ctx.lineWidth = 0.42;
      for (const f of faces) {
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = f.color;
        if ((f.kind === 2 || f.kind === 5) && f.large) {
          let pat = this.patterns.get(f.color);
          if (!pat) {
            const tile = document.createElement("canvas");
            tile.width = tile.height = 48;
            const tx = tile.getContext("2d"),
              im = tx.createImageData(48, 48),
              base = f.color.match(/\d+/g).map(Number);
            for (let j = 0; j < 48 * 48; j++) {
              const n = ((Math.sin(j * 78.23 + 11.8) * 43213.37) % 1) * 6;
              for (let k = 0; k < 3; k++) im.data[j * 4 + k] = clamp(base[k] + n, 0, 255);
              im.data[j * 4 + 3] = 255;
            }
            tx.putImageData(im, 0, 0);
            pat = ctx.createPattern(tile, "repeat");
            this.patterns.set(f.color, pat);
          }
          ctx.fillStyle = pat;
        }
        ctx.beginPath();
        ctx.moveTo(f.p[0][0], f.p[0][1]);
        for (let j = 1; j < f.p.length; j++) ctx.lineTo(f.p[j][0], f.p[j][1]);
        ctx.closePath();
        ctx.fill();
        if (f.alpha > 0.995) {
          ctx.strokeStyle = f.color;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      this.faceCount = faces.length;
    }
  }

  const explorers = mountExplorers({
    reducedMotion,
    makeRenderer(canvas, options) {
      if (canvas.id !== { maquina: "rig-canvas", solar: "energy-canvas" }[currentView]) return null;
      try {
        return new Renderer(canvas, options);
      } catch (error) {
        try {
          return new SoftwareRenderer(canvas, options);
        } catch (fallbackError) {
          showFallback(canvas.id);
          return null;
        }
      }
    },
  });
  let mainRenderer = null,
    pumpRenderer = null;
  function toast(text) {
    const t = $("#toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => (t.hidden = true), 4300);
  }
  function showFallback(id) {
    if (id === "rig-canvas" || id === "energy-canvas") {
      const name = id === "rig-canvas" ? "rig" : "energy";
      document.querySelector("#" + name + "-fallback").hidden = false;
      document.querySelector("#" + name + "-selected-label").hidden = true;
      return;
    }
    const main = id === "world";
    $(main ? "#main-fallback" : "#pump-fallback").hidden = false;
    $(main ? "#world-labels" : "#pump-labels").hidden = true;
    if (main) {
      $("#loading").hidden = true;
      for (const id of ["zoom-in", "zoom-out", "reset-view"]) $("#" + id).disabled = true;
      $$("[data-camera]").forEach((b) => (b.disabled = true));
    }
  }
  if (currentView === "pozo") try {
    mainRenderer = new Renderer($("#world"), {
      height: 12.8,
      yaw: 0.23,
      pitch: 0.12,
      target: state.stage === 1 ? [0, 0.6, -0.1] : [0, -0.12, -0.1],
    });
  } catch (e) {
    try {
      mainRenderer = new SoftwareRenderer($("#world"), {
        height: 12.8,
        yaw: 0.23,
        pitch: 0.12,
        target: state.stage === 1 ? [0, 0.6, -0.1] : [0, -0.12, -0.1],
      });
    } catch (err) {
      console.warn("Vista 3D no disponible:", err.message);
      showFallback("world");
    }
  }
  if (currentView === "bomba") try {
    pumpRenderer = new Renderer($("#pump-canvas"), {
      height: 6.1,
      yaw: -0.22,
      pitch: 0.12,
      target: [0, 0.1, 0],
      dark: true,
    });
  } catch (e) {
    try {
      pumpRenderer = new SoftwareRenderer($("#pump-canvas"), {
        height: 6.1,
        yaw: -0.22,
        pitch: 0.12,
        target: [0, 0.1, 0],
        dark: true,
      });
    } catch (err) {
      console.warn("Vista de bomba no disponible:", err.message);
      showFallback("pump-canvas");
    }
  }
  $(".fallback-art").innerHTML =
    '<p><strong>Encamisado: 0–30 m · Bomba: 160 m · Perforación: 180 m</strong></p><button class="source-button" data-open-reference="install">Abrir esquema de instalación ↗</button>';
  const labelDefs = [
    {
      id: "control",
      name: "Tablero de protección",
      p: [cBox[0] + 0.15, cBox[1], cBox[2] + 0.17],
      min: 0.86,
      display: false,
      camera: "tap",
      info: "Tablero en superficie: protección y automatización del sistema. La conexión trifásica, el conductor de protección y los ajustes reales deben verificarse para el motor instalado.",
    },
    {
      id: "tap",
      name: "Salida por la canilla",
      p: [2.2, GROUND + 0.68, FZ],
      min: 0.86,
      camera: "tap",
      info: "El agua llega por la tubería de impulsión. En esta experiencia, cerrar la canilla también detiene la animación del bombeo; el control real requiere sus protecciones.",
    },
    {
      id: "casing",
      name: "PVC CL10 · Fin a 30 m",
      p: [BX + 0.47, CASING_BOTTOM, FZ],
      min: 0.59,
      key: true,
      camera: "casing",
      info: "El encamisado empieza en la boca del pozo y termina a 30 m, exactamente según el esquema suministrado. Debajo continúa la perforación abierta en roca hasta 180 m.",
    },
    {
      id: "water",
      name: "Referencia de agua · 60 m",
      p: [BX + 0.53, WATER_Y, FZ],
      min: 0.36,
      camera: "general",
      info: "La lámina de instalación marca el inicio de agua a 60 m. Se conserva como referencia visual; no es una medición de nivel dinámico ni demuestra la sumergencia real durante el bombeo.",
    },
    {
      id: "riser",
      name: "Impulsión · PPN de 1″",
      p: [BX + 0.13, depthY(91), FZ + 0.1],
      min: 0.85,
      camera: "general",
      info: "La tubería PPN de 1″ une la descarga de la bomba con la superficie. Se muestra separada del encamisado azul. Diámetro y aptitud deben verificarse mediante el dimensionamiento de la instalación.",
    },
    {
      id: "joins",
      name: "Cuplas galvanizadas de 1″",
      p: [BX + 0.13, VALVE_Y + 0.48 + 3 * 1.15, FZ + 0.1],
      min: 0.85,
      display: false,
      camera: "general",
      info: "Uniones entre tramos de tubería de impulsión. Su cantidad y separación en el dibujo son visuales, no un despiece de longitudes reales.",
    },
    {
      id: "cable",
      name: "Cable · 3 × 6 mm²",
      p: [BX + 0.29, depthY(116), FZ + 0.04],
      min: 0.85,
      display: false,
      camera: "general",
      info: "El cable baja desde el tablero y llega a la conexión del motor, junto a la tubería. La lámina rotula 0–180 m para el cable y sitúa la bomba a 160 m: se debe confirmar longitud y reservas. No se agrega un extremo libre hasta el fondo.",
    },
    {
      id: "valve",
      name: "Válvula de retención",
      p: [BX + 0.17, VALVE_Y, FZ + 0.1],
      min: 0.85,
      display: false,
      camera: "pump",
      info: "Está situada sobre la descarga de la bomba, no en el fondo del pozo. Limita el retorno de la columna de agua al detener el equipo.",
    },
    {
      id: "pump",
      name: "Bomba 3 HP · 160 m",
      p: [BX + 0.2, PUMP_Y, FZ + 0.1],
      min: 0.85,
      key: true,
      camera: "pump",
      info: "Equipo trifásico representado a la profundidad de referencia de 160 m. Cuerpo hidráulico arriba y motor abajo. Las dimensiones se amplían para que el conjunto sea visible; 3 HP no identifica por sí solo un modelo ni su capacidad hidráulica.",
    },
    {
      id: "intake",
      name: "Rejilla de admisión",
      p: [BX + 0.16, INTAKE_Y, FZ + 0.18],
      min: 0.85,
      display: false,
      camera: "pump",
      info: "Protege la entrada al cuerpo hidráulico. Se ubica en la zona de succión, próxima a la unión con el motor. No es un filtro de fondo de pozo y no garantiza potabilidad.",
    },
    {
      id: "motor",
      name: "Motor trifásico",
      p: [BX + 0.18, MOTOR_TOP - 0.26, FZ + 0.18],
      min: 0.85,
      display: false,
      camera: "pump",
      info: "Transforma la electricidad en movimiento del eje. Este motor es esquemático y no forma parte del despiece ST/RP/FPS de 24 piezas.",
    },
    {
      id: "aquifer",
      name: "Fracturas con agua",
      p: [1.45, depthY(128), FZ + 0.05],
      min: 0,
      soil: true,
      display: false,
      camera: "general",
      info: "El azul sobre la roca representa caminos a través de fracturas, no una capa libre de agua ni un depósito debajo de toda la tierra.",
    },
  ];
  function showDetails(id) {
    const d = labelDefs.find((d) => d.id === id);
    if (!d) return;
    state.focus = id;
    const h = $("#hotspot-card");
    h.querySelector("h3").textContent = d.name;
    h.querySelector("p").textContent = d.info;
    h.hidden = false;
  }
  const mainLabels = labelDefs.map((d) => {
    const el = document.createElement("button");
    el.className = "label" + (d.left ? " left" : "") + (d.key ? " key-label" : "");
    el.innerHTML =
      '<span class="pin"></span><span class="label-line"></span><span class="label-name"></span>';
    el.querySelector(".label-name").textContent = d.name;
    el.setAttribute("aria-label", "Conocer: " + d.name);
    el.onclick = () => showDetails(d.id);
    $("#world-labels").append(el);
    return { ...d, el };
  });
  const layerLabels = [];
  const depthTicks = [0, 5, 15, 30, 60, 100, 160, 180].map((depth) => {
    const el = document.createElement("div");
    el.className = "depth-tick" + ([0, 30, 60, 160, 180].includes(depth) ? " important" : "");
    el.innerHTML = "<span>" + depth + " m</span><i></i>";
    $("#depth-overlay").append(el);
    return { depth, el };
  });
  const depthRule = document.createElement("div");
  depthRule.className = "depth-rule";
  $("#depth-overlay").prepend(depthRule);
  const depthLabel = document.createElement("span");
  depthLabel.className = "depth-label";
  depthLabel.textContent = "PROFUNDIDAD";
  $("#depth-overlay").append(depthLabel);
  function updateDepth() {
    if (!mainRenderer) return;
    const top = mainRenderer.project([-3.18, GROUND, FZ + 0.1]),
      bottom = mainRenderer.project([-3.18, BOTTOM, FZ + 0.1]);
    const rx = clamp(top[0] - 5, 48, mainRenderer.cssW - 50);
    depthRule.hidden = !state.soil;
    depthLabel.hidden = !state.soil;
    depthRule.style.transform = `translate(${rx}px,${Math.max(0, top[1])}px)`;
    depthRule.style.height =
      Math.max(0, Math.min(mainRenderer.cssH - 70, bottom[1]) - Math.max(0, top[1])) + "px";
    depthLabel.style.transform = `translate(${clamp(rx - 38, 4, mainRenderer.cssW - 75)}px,${top[1] - 25}px)`;
    for (const d of depthTicks) {
      const q = mainRenderer.project([-3.18, depthY(d.depth), FZ + 0.1]);
      d.el.hidden = !state.soil || q[1] < 15 || q[1] > mainRenderer.cssH - 66;
      d.el.style.transform = `translate(${rx - (innerWidth < 521 ? 39 : 46)}px,${q[1] - 6}px)`;
    }
  }
  const miniLabels = [1, 11, 18, 20, 21, 22, 23].map((id) => {
    let el = document.createElement("button");
    el.className = "label";
    el.innerHTML =
      '<span class="pin"></span><span class="label-line"></span><span class="label-name">' +
      String(id).padStart(2, "0") +
      " · " +
      shortName(id) +
      "</span>";
    el.setAttribute("aria-label", "Ver pieza " + id + ": " + shortName(id));
    el.onclick = () => selectPart(id, false);
    $("#pump-labels").append(el);
    return { id, el };
  });
  function positionLabel(el, renderer, p, left = false) {
    const [px, py, z] = renderer.project(p),
      width = el.offsetWidth || 100,
      margin = 8;
    const outside =
      py < 18 ||
      py > renderer.cssH - (renderer.dark ? 18 : 46) ||
      z > 1 ||
      z < -1 ||
      px < -25 ||
      px > renderer.cssW + 25;
    if (outside) {
      el.style.visibility = "hidden";
      return;
    }
    el.style.visibility = "visible";
    let x = px + (left ? -width + 5 : -5),
      y = py - 11;
    x = clamp(x, margin, renderer.cssW - width - margin);
    el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }
  function updateLabels() {
    if (mainRenderer) {
      const occupied = [];
      for (const d of mainLabels) {
        d.el.hidden =
          !state.labels ||
          state.t < d.min ||
          (d.display === false && state.focus !== d.id) ||
          (d.soil && !state.soil);
        if (d.el.hidden) continue;
        positionLabel(d.el, mainRenderer, d.p, d.left);
        if (d.el.style.visibility === "hidden") continue;
        const v = d.el.style.transform.match(/translate\(([-\d.]+)px,([-\d.]+)px\)/);
        if (!v) continue;
        let x = +v[1],
          y = +v[2],
          w = d.el.offsetWidth,
          h = d.el.offsetHeight;
        for (const r of occupied)
          if (x < r.x + r.w && x + w > r.x && y < r.y + r.h + 5 && y + h > r.y - 5)
            y = r.y + r.h + 5;
        if (y + h < mainRenderer.cssH - 61) {
          d.el.style.transform = `translate(${x}px,${y}px)`;
          occupied.push({ x, y, w, h });
        } else d.el.style.visibility = "hidden";
      }
      updateDepth();
    }
    if (pumpRenderer) {
      for (const d of miniLabels) {
        let id = d.id,
          expl = state.explode,
          p = [0, partY[id], 0];
        if (id <= 19) p[1] += (10 - id) * 0.2 * expl;
        else if (id === 20) p[0] = -1.25 * expl;
        else if (id === 21) p[0] = 1.47 * expl;
        else if (id === 22) p[1] -= 1.43 * expl;
        else if (id === 23) p[1] -= 1.65 * expl;
        let visible =
          state.pumpMode === "exploded"
            ? [1, 20, 21, 23].includes(id)
            : state.pumpMode === "cut"
              ? [1, 11, 18, 22].includes(id)
              : [1, 21, 22].includes(id);
        d.el.hidden = !visible;
        if (visible) {
          const left = state.pumpMode === "exploded" && id === 20;
          d.el.classList.toggle("left", left);
          p[0] += left ? -0.03 : 0.39;
          if (state.pumpMode === "exploded" && id === 21) p[1] += 0.35;
          positionLabel(d.el, pumpRenderer, p, left);
        }
      }
    }
  }
  function updateUI() {
    let stage = stageFrom(state.t);
    state.stage = stage;
    $("#stage-count").textContent = String(stage + 1).padStart(2, "0") + " / 05";
    for (const b of $$("[data-step]")) {
      let sel = +b.dataset.step === stage;
      b.classList.toggle("active", sel);
      b.setAttribute("aria-pressed", sel);
    }
    $("#stage-title").textContent =
      stage === 4 && !state.water ? "La bomba está detenida" : STAGES[stage].title;
    $("#stage-desc").textContent =
      stage === 4 && !state.water
        ? "La canilla está cerrada y la bomba se detiene en esta demostración. Activá el interruptor para seguir el agua."
        : STAGES[stage].desc;
    $("#timeline").value = Math.round(state.t * 1000);
    $("#timeline").style.setProperty("--progress", Math.round(state.t * 100) + "%");
    $("#timeline-value").textContent = Math.round(state.t * 100) + "%";
    $("#flow-indicator").classList.toggle("inactive", stage !== 4 || !state.water);
    $("#water-toggle").disabled = state.t < 0.87;
    $("#water-toggle").classList.toggle("on", state.water && state.t >= 0.87);
    $("#water-toggle").setAttribute("aria-checked", String(state.water && state.t >= 0.87));
    $("#flow-hint").textContent = state.t < 0.87 ? "disponible en el paso 5" : "y activar bomba";
    const p = $("#play");
    p.querySelector("span").textContent = state.playing
      ? "Pausar recorrido"
      : state.t > 0.99
        ? "Ver todo el proceso"
        : state.t < 0.01
          ? "Iniciar recorrido"
          : "Continuar recorrido";
    p.querySelector("svg").innerHTML = state.playing
      ? '<path d="M9 5v14m7-14v14"/>'
      : '<path d="m9 5 11 7-11 7Z"/>';
    p.setAttribute("aria-label", p.querySelector("span").textContent);
  }
  function goStage(n) {
    state.playing = false;
    state.water = true;
    const end = STOPS[clamp(n, 0, 4)];
    state.transition = {
      from: state.t,
      to: end,
      start: performance.now(),
      duration: reducedMotion ? 1 : 1700,
    };
    $("#hotspot-card").hidden = true;
    cameraPreset(n === 1 ? "drilling" : "general");
  }
  $$("[data-step]").forEach((b) => (b.onclick = () => goStage(+b.dataset.step)));
  $$("[data-goto]").forEach(
    (b) =>
      (b.onclick = () => {
        goStage(+b.dataset.goto);
        $("#experiencia").scrollIntoView({
          behavior: reducedMotion ? "auto" : "smooth",
        });
      }),
  );
  $("#play").onclick = () => {
    if (state.playing) {
      state.playing = false;
    } else {
      if (state.t > 0.99) state.t = 0;
      state.transition = null;
      state.playing = true;
      state.water = true;
      cameraPreset("general");
    }
    updateUI();
  };
  $("#timeline").addEventListener("input", (e) => {
    state.t = +e.target.value / 1000;
    state.transition = null;
    state.playing = false;
    state.water = true;
    updateUI();
  });
  $("#labels-toggle").onclick = () => {
    state.labels = !state.labels;
    $("#labels-toggle").classList.toggle("on", state.labels);
    $("#labels-toggle").setAttribute("aria-checked", String(state.labels));
    if (!state.labels) {
      $("#hotspot-card").hidden = true;
      state.focus = null;
    }
  };
  $("#water-toggle").onclick = () => {
    state.water = !state.water;
    updateUI();
  };
  function setSoil(soil) {
    state.soil = soil;
    $("#cut-view").classList.toggle("selected", soil);
    $("#system-view").classList.toggle("selected", !soil);
    $("#cut-view").setAttribute("aria-pressed", String(soil));
    $("#system-view").setAttribute("aria-pressed", String(!soil));
  }
  $("#cut-view").onclick = () => setSoil(true);
  $("#system-view").onclick = () => setSoil(false);
  $("#close-hotspot").onclick = () => {
    $("#hotspot-card").hidden = true;
    state.focus = null;
  };
  function cameraPreset(mode) {
    if (!mainRenderer) return;
    const mobile = innerWidth < 521;
    const settings = {
      general: {
        height: state.stage === 1 ? 14.2 : mobile ? 13.0 : 12.8,
        target: state.stage === 1 ? [0, 0.6, -0.1] : [0, -0.12, -0.1],
        yaw: 0.23,
        pitch: 0.12,
      },
      drilling: {
        height: 14.2,
        target: [0, 0.65, -0.1],
        yaw: 0.23,
        pitch: 0.12,
      },
      casing: { height: 5.15, target: [BX, 3.8, FZ], yaw: 0.2, pitch: 0.12 },
      pump: {
        height: 3.45,
        target: [BX, PUMP_Y + 0.12, FZ],
        yaw: 0.13,
        pitch: 0.08,
      },
      tap: {
        height: 3.5,
        target: [0.6, GROUND + 0.59, 0.77],
        yaw: 0.15,
        pitch: 0.14,
      },
    }[mode];
    if (!settings) return;
    state.camera = mode;
    mainRenderer.goalHeight = settings.height;
    mainRenderer.goalTarget = [...settings.target];
    mainRenderer.yaw = settings.yaw;
    mainRenderer.pitch = settings.pitch;
    $$("[data-camera]").forEach((b) => {
      const yes = b.dataset.camera === mode;
      b.classList.toggle("selected", yes);
      b.setAttribute("aria-pressed", String(yes));
    });
  }
  $$("[data-camera]").forEach((b) => (b.onclick = () => cameraPreset(b.dataset.camera)));
  $("#zoom-in").onclick = () => {
    if (mainRenderer) mainRenderer.goalHeight = clamp(mainRenderer.goalHeight * 0.86, 3, 16);
  };
  $("#zoom-out").onclick = () => {
    if (mainRenderer) mainRenderer.goalHeight = clamp(mainRenderer.goalHeight / 0.86, 3, 16);
  };
  $("#reset-view").onclick = () => {
    cameraPreset("general");
    setSoil(true);
    $("#hotspot-card").hidden = true;
  };
  $("#fullscreen").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if ($("#scene-wrap").requestFullscreen) await $("#scene-wrap").requestFullscreen();
      else toast("La pantalla completa no está disponible en este navegador.");
    } catch (e) {
      toast("El navegador no permitió abrir la pantalla completa.");
    }
  };
  const select = $("#part-select"),
    table = $("#parts-table");
  for (const [id, name, mat, desc] of PARTS) {
    let o = document.createElement("option");
    o.value = id;
    o.textContent = String(id).padStart(2, "0") + " · " + name;
    select.append(o);
    let tr = document.createElement("tr");
    for (const txt of [String(id).padStart(2, "0"), name, mat, desc]) {
      let td = document.createElement("td");
      td.textContent = txt;
      tr.append(td);
    }
    table.append(tr);
  }
  select.value = 11;
  function setPumpMode(mode) {
    state.pumpMode = mode;
    if (pumpRenderer) {
      pumpRenderer.goalHeight = mode === "exploded" ? 10.2 : 6.1;
      pumpRenderer.goalTarget = mode === "exploded" ? [0.2, 0.5, 0] : [0, 0.1, 0];
    }
    $$("[data-pump-mode]").forEach((b) => {
      const active = b.dataset.pumpMode === mode;
      b.classList.toggle("selected", active);
      b.setAttribute("aria-pressed", String(active));
    });
  }
  function selectPart(id, changeMode = true) {
    state.selected = id;
    select.value = id;
    const p = PARTS[id - 1],
      d = $("#component-detail");
    d.querySelector(".part-index").textContent = String(id).padStart(2, "0");
    d.querySelector(".part-material").textContent = p[2].toUpperCase() + " · SEGÚN EL DESPIECE";
    d.querySelector("h3").textContent = p[1];
    d.querySelector("p").textContent = p[3];
    if (changeMode && HIGHLIGHT_INTERNAL.has(id) && state.pumpMode === "assembled")
      setPumpMode("cut");
  }
  select.onchange = () => selectPart(+select.value);
  $$("[data-pump-mode]").forEach((b) => (b.onclick = () => setPumpMode(b.dataset.pumpMode)));
  $("#parts-open").onclick = () => $("#parts-dialog").showModal();
  $("#parts-close").onclick = () => $("#parts-dialog").close();
  $("#parts-dialog").onclick = (e) => {
    if (e.target === $("#parts-dialog")) {
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        e.target.close();
    }
  };
  $("#restart-bottom").onclick = () => {
    state.t = 0;
    state.transition = null;
    state.playing = true;
    state.water = true;
    cameraPreset("general");
    $("#experiencia").scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
    });
    updateUI();
  };
  // Keep source links useful: opening a reference marker opens the source disclosure.
  $$('a[href="#fuentes"]').forEach((a) =>
    a.addEventListener("click", () => {
      $("#fuentes").open = true;
    }),
  );
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") $("#hotspot-card").hidden = true;
  });
  // Real visibility-driven rendering; the explainer does not keep drawing offscreen canvases.
  const visible = { world: true, pump: false };
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          visible[e.target.id === "world" ? "world" : "pump"] = e.isIntersecting;
      },
      { rootMargin: "100px" },
    );
    io.observe($("#world"));
    io.observe($("#pump-canvas"));
  }
  let lastTime = performance.now(),
    lastUI = 0,
    frameCount = 0;
  function animate(now) {
    requestAnimationFrame(animate);
    if (document.hidden) {
      lastTime = now;
      return;
    }
    if (
      now - lastTime <
      1000 / (mainRenderer instanceof SoftwareRenderer && state.playing ? 12 : 30)
    )
      return;
    let elapsed = Math.min((now - lastTime) / 1000, 3),
      dt = Math.min(elapsed, 0.12);
    lastTime = now;
    frameCount++;
    if (state.playing) {
      state.t = clamp(state.t + elapsed / 30);
      if (state.t >= 1) state.playing = false;
    }
    if (state.transition) {
      let q = clamp((now - state.transition.start) / state.transition.duration);
      state.t = lerp(state.transition.from, state.transition.to, smooth(q));
      if (q >= 1) state.transition = null;
    }
    if (!state.freeze && (!reducedMotion || state.playing)) state.simTime += dt;
    state.explode = lerp(
      state.explode,
      state.pumpMode === "exploded" ? 1 : 0,
      1 - Math.exp(-dt * 5.5),
    );
    if (mainRenderer && visible.world)
      mainRenderer.render(worldObjects(state.t, state.simTime), dt);
    if (pumpRenderer && visible.pump)
      pumpRenderer.render(
        hydraulicObjects({
          mode: state.pumpMode,
          explode: state.explode,
          selected: state.selected,
          spin:
            state.pumpMode === "cut" && !reducedMotion && pumpRenderer instanceof Renderer
              ? state.simTime * 0.35
              : 0,
        }),
        dt,
      );
    explorers.tick(dt);
    updateLabels();
    if (now - lastUI > 120) {
      updateUI();
      lastUI = now;
    }
    if (frameCount === 2) $("#loading").hidden = true;
  }
  updateUI();
  cameraPreset("general");
  requestAnimationFrame(animate);
  // Small, explicit inspection surface for automated smoke tests and reproducible previews.
  window.EmanaExperience = {
    installation: INSTALLATION,
    depthY,
    geometryCheck() {
      return {
        casingBottomY: CASING_BOTTOM,
        boreBottomY: BOTTOM,
        pumpReferenceY: PUMP_Y,
        motorBottomY: MOTOR_BOTTOM,
        inletY: INTAKE_Y,
        valveY: VALVE_Y,
        dischargeY: DISCHARGE_Y,
        cableEndY: cablePath[0][1],
        riserStartY: VALVE_Y + 0.14,
      };
    },
    setStage(n) {
      state.t = STOPS[clamp(n, 0, 4)];
      state.transition = null;
      state.playing = false;
      state.water = true;
      updateUI();
      return state.t;
    },
    setProgress(t) {
      state.t = clamp(t);
      state.transition = null;
      state.playing = false;
      updateUI();
    },
    setPumpMode,
    snapshot() {
      return {
        installation: INSTALLATION,
        fractures: state.fractures,
        selectedLayer: state.selectedLayer,
        camera: state.camera,
        stage: state.stage,
        progress: state.t,
        playing: state.playing,
        water: state.water,
        labels: state.labels,
        soil: state.soil,
        pumpMode: state.pumpMode,
        selectedPart: state.selected,
        webgl: mainRenderer instanceof Renderer,
        pumpWebgl: pumpRenderer instanceof Renderer,
        renderer:
          mainRenderer instanceof SoftwareRenderer
            ? "software-3d"
            : mainRenderer
              ? "webgl"
              : "static",
        frames: frameCount,
        cameraYaw: mainRenderer?.yaw,
        zoom: mainRenderer?.goalHeight,
        worldFaces: mainRenderer?.faceCount,
        pumpFaces: pumpRenderer?.faceCount,
      };
    },
    resetCamera() {
      cameraPreset("general");
    },
    pauseMotion() {
      state.simTime = 5;
      state.freeze = true;
    },
    renderNow() {
      if (mainRenderer) mainRenderer.render(worldObjects(state.t, state.simTime), 1);
      if (pumpRenderer)
        pumpRenderer.render(
          hydraulicObjects({
            mode: state.pumpMode,
            explode: state.explode,
            selected: state.selected,
          }),
          1,
        );
      updateLabels();
    },
  };

  $("#fractures-toggle").onclick = () => {
    state.fractures = !state.fractures;
    $("#fractures-toggle").classList.toggle("on", state.fractures);
    $("#fractures-toggle").setAttribute("aria-checked", String(state.fractures));
  };
  $$("[data-hotspot]").forEach(
    (b) =>
      (b.onclick = () => {
        const d = labelDefs.find((d) => d.id === b.dataset.hotspot);
        state.t = 1;
        state.transition = null;
        state.playing = false;
        state.water = true;
        state.labels = true;
        $("#labels-toggle").classList.add("on");
        $("#labels-toggle").setAttribute("aria-checked", "true");
        showDetails(d.id);
        cameraPreset(d.camera || "general");
        updateUI();
        $("#experiencia").scrollIntoView({
          behavior: reducedMotion ? "auto" : "smooth",
        });
      }),
  );
  function selectLayer(i) {
    state.selectedLayer = i < 5 ? i : -1;
    $$("[data-layer]").forEach((b) => {
      const yes = +b.dataset.layer === i;
      b.classList.toggle("active", yes);
      b.setAttribute("aria-pressed", String(yes));
    });
    $$("[data-band]").forEach((b) => {
      const yes = +b.dataset.band === i;
      b.classList.toggle("active", yes);
      b.classList.toggle("dimmed", !yes);
    });
  }
  $$("[data-layer]").forEach((b) => (b.onclick = () => selectLayer(+b.dataset.layer)));
  // Preserve the top installation as an 180 m example when exploring the deeper reference strata.
  selectLayer(4);
  state.selectedLayer = -1;
  const referenceData = {
    solar: {
      title: "Referencia del bombeo con energía solar",
      caption:
        "Imagen suministrada: paneles solares inclinados, controlador, bomba sumergible y tanque elevado. Guía visual para esta escena; no establece potencia, cantidad de módulos ni dimensionamiento.",
      src: "/assets/bombeo-solar-referencia.png",
      alt: "Referencia de bombeo solar con paneles fotovoltaicos, controlador, bomba en el pozo y tanque elevado.",
    },
    rigReal: {
      title: "La máquina real de Emana",
      caption:
        "Fotografía de Emana trabajando. Referencia visual del panel lateral, mástil, estabilizadores y orugas. No se deducen especificaciones del fabricante.",
      src: "/assets/maquina-emana-real.jpg",
      alt: "La perforadora de Emana trabajando junto a un operador.",
    },
    rigRender: {
      title: "Referencia visual de la máquina",
      caption: "Render suministrado: guía de apariencia para la reconstrucción tridimensional.",
      src: "/assets/maquina-emana-referencia.png",
      alt: "Render de la perforadora amarilla de Emana sobre orugas.",
    },
    install: {
      title: "Perforación y equipamiento del pozo",
      caption:
        "Esquema suministrado: encamisado de 0 a 30 m, bomba a 160 m y fondo a 180 m. Los rótulos de la lámina no son un dimensionamiento validado. La escena distingue la entrada de la bomba, la conexión del cable y el tramo abierto en roca.",
      src: "/assets/instalacion-referencia.jpeg",
      alt: "Lámina original de instalación, con tablero, encamisado PVC CL10, tubería PPN de una pulgada, cable, válvula y bomba.",
    },
    geology: {
      title: "Perfil estratigráfico de referencia",
      caption:
        "Lámina suministrada para representar las unidades del subsuelo. Los espesores y las indicaciones de productividad son referenciales: no se garantizan para cada ubicación. El pozo de la experiencia permanece en 180 m.",
      src: "/assets/estratigrafia-referencia.jpeg",
      alt: "Perfil estratigráfico suministrado de Misiones, desde suelo orgánico hasta basaltos a más de 300 metros.",
    },
  };
  const referenceDialog = $("#reference-dialog");
  const referenceFrame = window.frameElement;
  const referenceWindow = referenceFrame?.ownerDocument.defaultView;

  function positionReferenceDialog() {
    if (!referenceWindow) return;
    const frame = referenceFrame.getBoundingClientRect();
    const top = Math.max(0, frame.top);
    const bottom = Math.min(referenceWindow.innerHeight, frame.bottom);
    const available = bottom - top;
    if (available <= 0) return;

    const center = (top + bottom) / 2 - frame.top;
    const spacing = Math.min(24, available * 0.05);
    referenceDialog.style.setProperty("--reference-dialog-center", center + "px");
    referenceDialog.style.setProperty("--reference-dialog-height", available - 2 * spacing + "px");
    referenceDialog.setAttribute("data-in-frame", "");
  }

  function openReference(which) {
    const d = referenceData[which];
    if (!d) return;
    $("#reference-title").textContent = d.title;
    $("#reference-caption").textContent = d.caption;
    $("#reference-image").src = d.src;
    $("#reference-image").alt = d.alt;
    positionReferenceDialog();
    referenceDialog.showModal();
    referenceDialog.scrollTop = 0;
    referenceWindow?.addEventListener("scroll", positionReferenceDialog, { passive: true });
    referenceWindow?.addEventListener("resize", positionReferenceDialog);
  }
  referenceDialog.addEventListener("close", () => {
    referenceWindow?.removeEventListener("scroll", positionReferenceDialog);
    referenceWindow?.removeEventListener("resize", positionReferenceDialog);
  });
  $("#open-geology-reference").onclick = () => openReference("geology");
  $("#open-install-reference").onclick = () => openReference("install");
  $$("[data-open-reference]").forEach(
    (b) => (b.onclick = () => openReference(b.dataset.openReference)),
  );
  $("#reference-close").onclick = () => $("#reference-dialog").close();
  $("#reference-dialog").addEventListener("click", (e) => {
    if (e.target === $("#reference-dialog")) {
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        e.target.close();
    }
  });
  const thumbs = [];
  function buildThumbnails() {
    if (thumbs.length) return;
    for (const canvas of $$(".step-preview")) {
      const stage = +canvas.dataset.preview;
      const opt = {
        1: {
          height: 6.0,
          target: [BX, GROUND - 1.15, 0.8],
          yaw: 0.25,
          pitch: 0.12,
        },
        2: {
          height: 4.8,
          target: [BX, GROUND - 0.6, 0.8],
          yaw: 0.22,
          pitch: 0.12,
        },
        3: {
          height: 3.0,
          target: [BX, PUMP_Y + 0.08, FZ],
          yaw: 0.12,
          pitch: 0.07,
        },
        4: {
          height: 3.1,
          target: [0.6, GROUND + 0.53, 0.65],
          yaw: 0.2,
          pitch: 0.12,
        },
      }[stage];
      let r;
      try {
        r = new Renderer(canvas, opt);
      } catch (e) {
        try {
          r = new SoftwareRenderer(canvas, opt);
        } catch (e) {
          continue;
        }
      }
      thumbs.push({ r, stage });
    }
    renderThumbnails();
  }
  function renderThumbnails() {
    for (const { r, stage } of thumbs) r.render(worldObjects(STOPS[stage], 5), 1);
  }
  if (currentView === "pozo" && "IntersectionObserver" in window) {
    const thumbnailObserver = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          buildThumbnails();
          thumbnailObserver.disconnect();
        }
      },
      { rootMargin: "250px" },
    );
    thumbnailObserver.observe($("#proceso"));
  } else if (currentView === "pozo") setTimeout(buildThumbnails, 300);
  let resizeTimer;
  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(renderThumbnails, 240);
  });
  // Public inspection hooks are read-only except explicit UI setters, for reproducible testing.
  window.EmanaExperience.explorers = explorers;
  window.EmanaExperience.selectLayer = selectLayer;
  window.EmanaExperience.showDetails = showDetails;
  window.EmanaExperience.buildThumbnails = buildThumbnails;
})();
