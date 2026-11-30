import { Geo, mesh, curve, V, TAU, lerp } from "../engine/geometry.js";

// Reconstruction of the visible equipment in the supplied Emana photograph.
// Units are visual. This is not a manufacturer CAD or an assembly manual.
export const RIG_PARTS = [
  {
    id: "orugas",
    name: "Orugas",
    material: "Tracción y apoyo",
    anchor: [-1.2, 0.4, 1.05],
    spread: [-0.7, -0.15, 1.1],
    description:
      "Las dos orugas distribuyen el peso y permiten desplazar el equipo. Durante la perforación la máquina permanece estabilizada.",
  },
  {
    id: "chasis",
    name: "Chasis",
    material: "Estructura del equipo",
    anchor: [-1.1, 0.95, 0.9],
    spread: [0, -0.35, 0],
    description:
      "Vincula el tren de orugas, el cuerpo de la máquina y el mástil. Transmite los esfuerzos a los apoyos.",
  },
  {
    id: "motor",
    name: "Unidad de potencia",
    material: "Cuerpo amarillo de la referencia",
    anchor: [-1.8, 1.8, 0.85],
    spread: [-1.1, 0.35, -0.4],
    description:
      "El cuerpo de potencia alimenta los mecanismos del equipo. Su distribución interna y sus especificaciones no se deducen de una fotografía.",
  },
  {
    id: "mandos",
    name: "Panel de mandos",
    material: "Indicadores, palancas y controles",
    anchor: [-1.55, 1.85, 1.04],
    spread: [-0.15, 0.2, 1.45],
    description:
      "El panel lateral reproduce los indicadores y mandos visibles en la foto de Emana. Permite al operador controlar las funciones de la perforación.",
  },
  {
    id: "estabilizadores",
    name: "Estabilizadores",
    material: "Apoyos hidráulicos",
    anchor: [0.55, 0.5, 1.36],
    spread: [1.25, -0.05, 0.7],
    description:
      "Los apoyos se extienden y asientan la máquina sobre el terreno. Reducen movimientos durante el trabajo.",
  },
  {
    id: "mastil",
    name: "Mástil y guías",
    material: "Estructura vertical",
    anchor: [0.43, 4.5, -0.17],
    spread: [0, 0.55, -0.95],
    description:
      "El mástil mantiene alineado el conjunto de perforación. Sus guías conducen el desplazamiento vertical del cabezal.",
  },
  {
    id: "cabezal",
    name: "Cabezal de rotación",
    material: "Conjunto móvil",
    anchor: [0.64, 4.3, 0.44],
    spread: [1.25, 0.6, 0.6],
    description:
      "Transmite el movimiento de giro a la barra. En el visor podés moverlo por las guías con el control de avance.",
  },
  {
    id: "avance",
    name: "Sistema de avance",
    material: "Guías, cilindros y poleas",
    anchor: [0.1, 5.1, -0.28],
    spread: [-0.9, 0.5, -0.5],
    description:
      "Hace descender o ascender el conjunto móvil sobre el mástil. La animación muestra su movimiento sin atribuirle una carrera o fuerza calculada.",
  },
  {
    id: "mangueras",
    name: "Mangueras",
    material: "Líneas flexibles protegidas",
    anchor: [1.2, 4.4, -0.25],
    spread: [1.3, 0.3, -1.0],
    description:
      "Las mangueras enlazan los conjuntos de la máquina. Se reproduce su recorrido visible; el detalle de cada circuito requiere documentación del fabricante.",
  },
  {
    id: "barra",
    name: "Barra de perforación",
    material: "Transmisión de giro y avance",
    anchor: [0.62, 2.5, 0.34],
    spread: [0.9, 0.2, 0.6],
    description:
      "Lleva el movimiento del cabezal hasta la herramienta. Se agregan tramos de barra a medida que el pozo gana profundidad.",
  },
  {
    id: "mordaza",
    name: "Mordaza y guía inferior",
    material: "Sujeción de la columna",
    anchor: [0.64, 0.95, 0.5],
    spread: [0.9, -0.1, 1.0],
    description:
      "El conjunto inferior guía y sujeta la columna durante las operaciones con las barras. Su forma se basa en la zona visible de la máquina.",
  },
  {
    id: "herramienta",
    name: "Herramienta de perforación",
    material: "Representación del extremo de trabajo",
    anchor: [0.62, -0.14, 0.34],
    spread: [1.2, -0.6, 0.3],
    description:
      "Trabaja en el extremo de la columna para abrir el pozo. La foto no permite confirmar el modelo de herramienta: esta pieza es esquemática.",
  },
];

export function createEmanaRig() {
  const objects = [];
  const yellow = "#d7a12d",
    light = "#f0bc43",
    dark = "#293136",
    steel = "#9caaac";
  const mastX = 0.62;
  const add = (id, geo, kind = 0, options = {}) =>
    objects.push(mesh(geo, kind, { part: id, ...options }));

  // Capsule-shaped track belts, individual shoes and five supporting wheels.
  const track = new Geo();
  for (const z of [-0.89, 0.89]) {
    track.box([-1.15, 0.42, z], [2.64, 0.42, 0.47], dark);
    for (const x of [-2.48, 0.18]) {
      track.cylinder([x, 0.42, z - 0.22], [x, 0.42, z + 0.22], 0.35, 0.35, dark, 24);
      track.cylinder([x, 0.42, z + 0.23], [x, 0.42, z + 0.25], 0.22, 0.22, steel, 20);
      track.cylinder([x, 0.42, z - 0.25], [x, 0.42, z - 0.23], 0.22, 0.22, steel, 20);
    }
    for (let x = -2.32; x <= 0.05; x += 0.23) {
      for (const y of [0.075, 0.77]) track.box([x, y, z], [0.21, 0.06, 0.58], "#424b4f");
    }
    for (const [cx, sign] of [
      [-2.48, -1],
      [0.18, 1],
    ]) {
      for (let j = 0; j < 10; j++) {
        const a = -Math.PI / 2 + (j / 9) * Math.PI;
        const x = cx + sign * Math.cos(a) * 0.36,
          y = 0.42 + Math.sin(a) * 0.36;
        track.box([x, y, z], [0.095, 0.085, 0.58], "#424b4f");
      }
    }
    for (let x = -2.17; x <= -0.17; x += 0.5)
      track.cylinder([x, 0.39, z - 0.26], [x, 0.39, z + 0.26], 0.19, 0.19, "#77878b", 18);
  }
  add("orugas", track);
  add(
    "chasis",
    new Geo()
      .box([-1.12, 0.9, 0], [3.42, 0.23, 1.9], dark)
      .box([0.56, 1.12, 0], [0.48, 0.25, 1.2], yellow),
  );

  const body = new Geo()
    .box([-1.62, 1.91, -0.08], [1.83, 1.76, 1.34], yellow)
    .box([-2.57, 1.89, -0.09], [0.14, 1.58, 1.37], light)
    .box([-1.62, 2.83, -0.08], [1.88, 0.12, 1.43], dark);
  for (let i = 0; i < 9; i++)
    body.box([-2.648, 1.35 + i * 0.13, -0.08], [0.012, 0.045, 0.89], dark);
  for (let i = 0; i < 3; i++) body.box([-1.02, 1.4 + i * 0.45, 0.602], [0.42, 0.19, 0.014], dark);
  body
    .cylinder([-2.23, 2.85, -0.45], [-2.23, 3.64, -0.45], 0.095, 0.095, steel, 16)
    .cylinder([-2.23, 3.64, -0.45], [-2.43, 3.64, -0.45], 0.095, 0.095, steel, 16);
  add("motor", body);

  const panel = new Geo().box([-1.9, 1.94, 0.71], [0.95, 1.38, 0.1], dark);
  for (const x of [-2.19, -1.92, -1.65]) {
    panel.cylinder([x, 2.39, 0.765], [x, 2.39, 0.79], 0.105, 0.105, steel, 20);
    panel.cylinder([x, 2.39, 0.796], [x, 2.39, 0.803], 0.086, 0.086, "#e1e4d6", 20);
    panel.path(
      [
        [x, 2.39, 0.81],
        [x + 0.046, 2.42, 0.81],
      ],
      0.008,
      "#314654",
      6,
    );
  }
  for (let i = 0; i < 5; i++) {
    const x = -2.21 + i * 0.145;
    panel
      .cylinder([x, 1.38, 0.8], [x, 1.55, 0.88], 0.015, 0.015, steel, 8)
      .sphere([x, 1.56, 0.89], 0.035, i === 0 ? "#b93834" : dark, 8, 6);
  }
  panel
    .box([-1.95, 1.98, 0.78], [0.41, 0.26, 0.027], "#142e3b")
    .box([-1.95, 1.98, 0.8], [0.3, 0.12, 0.014], "#719896");
  add("mandos", panel);

  const legs = new Geo();
  for (const x of [-2.55, 0.42])
    for (const z of [-1.3, 1.3]) {
      legs
        .box([x, 0.91, z * 0.79], [0.15, 0.13, 0.5], dark)
        .cylinder([x, 0.56, z], [x, 1.28, z], 0.074, 0.074, yellow, 12)
        .cylinder([x, 0.08, z], [x, 0.62, z], 0.042, 0.042, steel, 12)
        .cylinder([x, 0.025, z], [x, 0.09, z], 0.17, 0.17, yellow, 20);
    }
  add("estabilizadores", legs);

  const mast = new Geo();
  for (const x of [mastX - 0.28, mastX + 0.28]) {
    mast
      .box([x, 4.03, -0.23], [0.11, 5.65, 0.16], yellow)
      .cylinder([x, 1.26, -0.115], [x, 6.65, -0.115], 0.034, 0.034, steel, 10);
  }
  for (let y = 1.48; y < 6.91; y += 0.45) mast.box([mastX, y, -0.23], [0.53, 0.085, 0.16], light);
  mast.box([mastX, 6.99, -0.21], [0.7, 0.21, 0.34], yellow);
  add("mastil", mast);

  const advance = new Geo()
    .cylinder([mastX - 0.45, 1.32, -0.37], [mastX - 0.45, 4.28, -0.37], 0.076, 0.076, yellow, 16)
    .cylinder([mastX - 0.45, 4.28, -0.37], [mastX - 0.45, 6.67, -0.37], 0.042, 0.042, steel, 14);
  for (const y of [6.8, 6.35]) {
    advance
      .cylinder([mastX - 0.18, y, -0.3], [mastX + 0.18, y, -0.3], 0.16, 0.16, dark, 20)
      .cylinder([mastX - 0.205, y, -0.3], [mastX - 0.18, y, -0.3], 0.185, 0.185, light, 20);
  }
  advance.path(
    [
      [mastX - 0.1, 1.65, -0.3],
      [mastX - 0.1, 6.8, -0.3],
      [mastX + 0.1, 6.8, -0.3],
      [mastX + 0.1, 1.65, -0.3],
    ],
    0.013,
    dark,
    6,
  );
  add("avance", advance);

  // The head geometry is local to the carriage so it can travel on the mast.
  const head = new Geo()
    .box([mastX, 0.04, -0.035], [0.78, 0.74, 0.47], yellow)
    .cylinder([mastX, -0.55, 0.25], [mastX, 0.32, 0.25], 0.19, 0.24, yellow, 24)
    .cylinder([mastX, -0.24, 0.25], [mastX, -0.12, 0.25], 0.22, 0.22, dark, 24)
    .cylinder([mastX, -0.57, 0.25], [mastX, -0.48, 0.25], 0.13, 0.13, steel, 20);
  for (const x of [mastX - 0.28, mastX + 0.28])
    head.cylinder([x, -0.22, 0.23], [x, -0.22, 0.29], 0.042, 0.042, steel, 10);
  add("cabezal", head, 0, { carriage: true });

  const hoses = new Geo();
  for (let i = 0; i < 3; i++) {
    const z = -0.4 + i * 0.16;
    hoses.path(
      curve(
        [
          [mastX + 0.04, 6.55, z],
          [mastX + 0.72, 6.41, z],
          [mastX + 0.98, 4.83, z],
          [mastX + 0.91, 2.65, z],
          [mastX + 0.67, 2.35, z],
          [mastX + 0.28, 4.05, z],
        ],
        10,
      ),
      0.043,
      dark,
      8,
    );
  }
  hoses.path(
    curve(
      [
        [-2.37, 2.45, 0.82],
        [-2.66, 2.06, 1.0],
        [-2.38, 1.18, 0.99],
        [-1.62, 1.1, 0.99],
        [-1.44, 1.48, 0.75],
      ],
      8,
    ),
    0.035,
    dark,
    8,
  );
  add("mangueras", hoses);

  add(
    "barra",
    new Geo().cylinder([mastX, 0.14, 0.25], [mastX, 1, 0.25], 0.052, 0.052, steel, 18),
    1,
    { column: true },
  );
  const clampGeo = new Geo()
    .box([mastX, 0.87, 0.16], [0.95, 0.23, 0.57], yellow)
    .box([mastX, 0.73, 0.31], [0.46, 0.14, 0.46], dark);
  for (const x of [mastX - 0.37, mastX + 0.37])
    clampGeo.cylinder([x, 0.85, 0.45], [x, 1.1, 0.45], 0.045, 0.045, steel, 10);
  add("mordaza", clampGeo);
  const bit = new Geo().cylinder([mastX, -0.22, 0.25], [mastX, 0.14, 0.25], 0.075, 0.05, steel, 18);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    bit.sphere(
      [mastX + Math.cos(a) * 0.066, -0.22, 0.25 + Math.sin(a) * 0.066],
      0.021,
      steel,
      6,
      4,
    );
  }
  add("herramienta", bit, 1);

  const byId = new Map(RIG_PARTS.map((p) => [p.id, p]));
  return {
    parts: RIG_PARTS,
    mastX,
    headY(feed = 0.5) {
      return lerp(5.8, 1.75, feed);
    },
    anchor(id, feed = 0.5, explode = 0) {
      const p = byId.get(id);
      let a = [...p.anchor];
      if (id === "cabezal") a[1] = this.headY(feed);
      return V.add(a, V.mul(p.spread, explode));
    },
    objects({ explode = 0, selected = "", feed = 0.5, time = 0, running = false } = {}) {
      const headY = this.headY(feed);
      return objects.map((o) => {
        const def = byId.get(o.part),
          p = V.mul(def.spread, explode),
          s = [1, 1, 1];
        if (o.carriage) p[1] += headY;
        if (o.column) s[1] = Math.max(1, (headY - 0.6) / 0.86);
        const r = [0, 0, 0];
        // Translate around the bar's centre before rotating its geometry.
        if ((o.part === "barra" || o.part === "herramienta") && running) {
          r[1] = time * 2.0;
          p[0] += mastX * (1 - Math.cos(r[1])) - 0.25 * Math.sin(r[1]);
          p[2] += 0.25 * (1 - Math.cos(r[1])) + mastX * Math.sin(r[1]);
        }
        return { ...o, p, s, r, highlight: o.part === selected ? 0.8 : 0 };
      });
    },
  };
}
