import { Geo, mesh, curve, pathPoint, TAU, M } from "../engine/geometry.js";

export const SOLAR_PARTS = [
  {
    id: "panels",
    name: "Paneles solares",
    description:
      "Las células fotovoltaicas convierten la luz del sol en electricidad. El conjunto sobre una estructura inclinada sigue la imagen de referencia; su cantidad es ilustrativa.",
    anchor: [-2.46, 1.65, 0.2],
  },
  {
    id: "structure",
    name: "Estructura de los paneles",
    description:
      "Sostiene los módulos inclinados mediante perfiles, patas y travesaños. Podés girar la escena para observar sus apoyos.",
    anchor: [-3.35, 1.15, 0.75],
  },
  {
    id: "cabinet",
    name: "Tablero de protección",
    description:
      "Aloja las protecciones y el controlador de bombeo solar. Abrí su vista interna para observar sus componentes esquemáticos.",
    anchor: [-0.95, 2.25, 0.4],
  },
  {
    id: "breaker",
    name: "Protección eléctrica",
    description:
      "La protección frente a cortocircuitos y sobrecargas se selecciona para el motor y el cable instalados. El modelo es una explicación funcional.",
    anchor: [-1.09, 2.65, 0.63],
  },
  {
    id: "controller",
    name: "Controlador de bombeo solar",
    description:
      "Gestiona la energía de los paneles y adapta la alimentación al equipo de bombeo compatible. En esta demostración permite iniciar o detener el motor; el interior no es un plano de conexionado.",
    anchor: [-1.07, 2.22, 0.63],
  },
  {
    id: "cable",
    name: "Cable al motor",
    description:
      "Transporta la energía desde el tablero hasta el motor sumergible. La instalación real también necesita conductor de protección y puesta a tierra.",
    anchor: [0.3, -0.95, 0.42],
  },
  {
    id: "motor",
    name: "Motor sumergible",
    description:
      "Convierte energía eléctrica en giro del eje. Permanece debajo de la admisión del cuerpo hidráulico; el agua no atraviesa su interior.",
    anchor: [0.4, -2.76, 0.4],
  },
  {
    id: "pump",
    name: "Cuerpo hidráulico",
    description:
      "Los impulsores giran con el eje y entregan energía al agua. Los difusores permanecen fijos y conducen el flujo entre etapas.",
    anchor: [0.4, -1.72, 0.4],
  },
  {
    id: "pipe",
    name: "Tubería de impulsión",
    description:
      "El agua asciende desde la descarga de la bomba hasta la superficie y el tanque. Es un circuito distinto del cable eléctrico.",
    anchor: [0.5, 0.15, 0.31],
  },
  {
    id: "tank",
    name: "Tanque y salida",
    description:
      "El tanque almacena el agua bombeada y alimenta la salida. Esta vista ilustra el recorrido; no calcula su volumen ni el caudal.",
    anchor: [2.07, 2.8, 0],
  },
];

export function createSolarSystem() {
  const fixed = [];
  const add = (id, g, kind = 0, extra = {}) => fixed.push(mesh(g, kind, { part: id, ...extra }));
  const steel = "#b6c7c9",
    teal = "#377b87",
    dark = "#203f4e";
  // Compact section: depths are stated in labels, not inferred from this scale.
  add(
    "terrain",
    new Geo()
      .box([0.48, -1.25, -0.51], [1.4, 4.5, 0.9], "#474c41")
      .box([0.48, 0.62, -0.51], [1.4, 0.36, 0.9], "#986039")
      .box([0.48, 0.85, -0.51], [1.4, 0.1, 0.94], "#79935a"),
    2,
  );
  add(
    "casing",
    new Geo().tube(
      0.09,
      0.91,
      0.31,
      0.24,
      "#377f9f",
      Math.PI * 0.06,
      Math.PI * 1.17,
      24,
      0.48,
      0.3,
    ),
  );
  // Six illustrative modules: no panel count, wattage or tilt is dimensioned.
  const panelPose = { p: [-2.46, 1.52, 0], r: [-1.0, 0, 0] };
  const panels = new Geo();
  for (const x of [-0.71, 0, 0.71])
    for (const y of [-0.52, 0.52]) {
      panels.box([x, y, 0], [0.69, 1.01, 0.06], steel);
      panels.box([x, y, 0.036], [0.645, 0.965, 0.017], "#153b55");
      for (let column = 0; column < 4; column++)
        for (let row = 0; row < 6; row++) {
          const cx = x - 0.238 + column * 0.159;
          const cy = y - 0.393 + row * 0.157;
          panels.box([cx, cy, 0.047], [0.151, 0.148, 0.009], row % 2 ? "#1d4969" : "#19455f");
          panels.box([cx, cy, 0.053], [0.002, 0.145, 0.002], "#799aaa");
        }
    }
  add("panels", panels, 1, panelPose);
  const support = new Geo();
  const pose = M.trs(panelPose.p, panelPose.r);
  for (const x of [-0.96, 0.96]) {
    const front = M.point(pose, [x, -0.9, -0.06]);
    const back = M.point(pose, [x, 0.9, -0.06]);
    for (const top of [front, back]) {
      support.box([top[0], (top[1] + 0.9) / 2, top[2]], [0.055, top[1] - 0.9, 0.055], steel);
      support.box([top[0], 0.91, top[2]], [0.21, 0.035, 0.18], steel);
    }
    support.cylinder(front, back, 0.027, 0.027, steel, 8);
    support.cylinder([front[0], 0.96, front[2]], back, 0.021, 0.021, steel, 8);
  }
  for (const y of [-0.88, 0.88])
    support.cylinder(
      M.point(pose, [-1.03, y, -0.06]),
      M.point(pose, [1.03, y, -0.06]),
      0.03,
      0.03,
      steel,
      8,
    );
  add("structure", support, 1);
  const solarWire = curve(
    [
      [-1.49, 1.08, 0.7],
      [-1.24, 1.32, 0.58],
      [-1.22, 1.7, 0.43],
    ],
    10,
  );
  add("panels", new Geo().path(solarWire, 0.026, dark, 8));
  const sun = new Geo().sphere([-2.65, 2.8, -0.18], 0.12, "#e7b944", 12, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    sun.cylinder(
      [-2.65 + Math.cos(a) * 0.18, 2.8 + Math.sin(a) * 0.18, -0.18],
      [-2.65 + Math.cos(a) * 0.27, 2.8 + Math.sin(a) * 0.27, -0.18],
      0.012,
      0.012,
      "#c99833",
      6,
    );
  }
  add("sun", sun, 4);

  add(
    "cabinet",
    new Geo()
      .box([-1.04, 2.35, 0.08], [0.96, 1.44, 0.2], teal)
      .box([-1.55, 2.35, 0.35], [0.06, 1.44, 0.52], teal)
      .box([-0.54, 2.35, 0.35], [0.06, 1.44, 0.52], teal)
      .box([-1.04, 3.06, 0.35], [1.08, 0.06, 0.52], teal)
      .box([-1.04, 1.64, 0.35], [1.08, 0.06, 0.52], teal),
  );
  add(
    "cabinet",
    new Geo()
      .box([-1.04, 2.35, 0.64], [1.02, 1.42, 0.055], teal)
      .box([-1.04, 2.64, 0.682], [0.58, 0.26, 0.02], dark)
      .cylinder([-0.76, 2.0, 0.675], [-0.76, 2.0, 0.71], 0.04, 0.04, "#d7ac57", 12),
    0,
    { door: true },
  );
  add(
    "breaker",
    new Geo()
      .box([-1.07, 2.73, 0.43], [0.56, 0.37, 0.24], "#e0e3d8")
      .box([-1.22, 2.72, 0.575], [0.1, 0.2, 0.05], dark)
      .box([-1.06, 2.72, 0.575], [0.1, 0.2, 0.05], dark)
      .box([-0.9, 2.72, 0.575], [0.1, 0.2, 0.05], dark),
    0,
    { inside: true },
  );
  add(
    "controller",
    new Geo()
      .box([-1.05, 2.13, 0.43], [0.59, 0.48, 0.25], "#a9b6b6")
      .box([-1.05, 2.17, 0.58], [0.24, 0.17, 0.04], dark)
      .box([-1.05, 2.17, 0.603], [0.16, 0.07, 0.01], "#649c9f"),
    0,
    { inside: true },
  );
  const fins = new Geo();
  for (let x = -1.31; x < -1.18; x += 0.032)
    fins.box([x, 2.12, 0.584], [0.012, 0.39, 0.036], steel);
  add("controller", fins, 1, { inside: true });
  const cabinetLegs = new Geo();
  for (const x of [-1.34, -0.74]) cabinetLegs.box([x, 1.265, 0.08], [0.045, 0.75, 0.06], steel);
  add("cabinet", cabinetLegs, 1);
  const wiring = new Geo();
  for (let i = 0; i < 3; i++)
    wiring.path(
      [
        [-1.22 + i * 0.16, 2.52, 0.57],
        [-1.22 + i * 0.16, 2.39, 0.57],
        [-1.22 + i * 0.16, 2.33, 0.58],
      ],
      0.013,
      ["#d3aa58", "#537e9a", "#874f40"][i],
      7,
    );
  add("controller", wiring, 0, { inside: true });
  const powerPath = curve(
    [
      [-1.04, 1.7, 0.4],
      [-0.5, 1.2, 0.4],
      [0.26, 0.86, 0.42],
      [0.26, -2.57, 0.42],
      [0.48, -2.62, 0.4],
    ],
    8,
  );
  add("cable", new Geo().path(powerPath, 0.032, dark, 8));
  add(
    "motor",
    new Geo()
      .cylinder([0.48, -3.0, 0.3], [0.48, -2.33, 0.3], 0.15, 0.15, steel, 24)
      .cylinder([0.48, -3.09, 0.3], [0.48, -3.0, 0.3], 0.16, 0.15, dark, 24),
    1,
  );
  const housing = new Geo().tube(
    -2.24,
    -1.12,
    0.18,
    0.151,
    steel,
    Math.PI * 0.09,
    Math.PI * 1.08,
    24,
    0.48,
    0.3,
  );
  housing.cylinder([0.48, -1.12, 0.3], [0.48, -0.98, 0.3], 0.13, 0.09, steel, 18);
  add("pump", housing, 1);
  for (let y = -2.1; y < -1.21; y += 0.19) {
    const g = new Geo().cylinder([0, y, 0], [0, y + 0.04, 0], 0.14, 0.14, "#8eaba6", 18);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      g.box([Math.cos(a) * 0.075, y + 0.055, Math.sin(a) * 0.075], [0.06, 0.06, 0.035], "#adc7c0");
    }
    add("pump", g, 0, { rotor: true, p: [0.48, 0, 0.3] });
  }
  // Suction is between motor and hydraulic body, not at the bottom of the motor.
  const strainer = new Geo();
  for (let y = -2.31; y < -2.2; y += 0.026)
    strainer.tube(y, y + 0.01, 0.17, 0.15, steel, 0, TAU, 20, 0.48, 0.3);
  add("pump", strainer, 1);
  const waterPath = curve(
    [
      [0.48, -2.26, 0.31],
      [0.48, -1.0, 0.31],
      [0.48, 0.94, 0.31],
      [1.03, 1.1, 0.31],
      [1.5, 1.2, 0.31],
      [1.5, 3.15, 0.01],
      [2.02, 3.15, 0.01],
    ],
    5,
  );
  add("pipe", new Geo().path(waterPath, 0.049, "#916c4c", 12));
  const tank = new Geo()
    .cylinder([2.05, 1.93, -0.1], [2.05, 3.0, -0.1], 0.53, 0.53, dark, 32)
    .cylinder([2.05, 3.0, -0.1], [2.05, 3.09, -0.1], 0.53, 0.37, dark, 32);
  for (let y = 2.02; y <= 2.95; y += 0.15)
    tank.torus([2.05, y, -0.1], 0.531, 0.014, "#4b6670", 24, 6);
  tank.box([2.05, 1.88, -0.1], [1.22, 0.12, 1.22], steel);
  for (const x of [1.54, 2.57])
    for (const z of [-0.6, 0.4]) tank.box([x, 1.33, z], [0.06, 1.05, 0.06], steel);
  tank.path(
    curve(
      [
        [2.47, 2.08, 0.15],
        [2.65, 1.93, 0.23],
        [2.65, 1.04, 0.32],
        [2.78, 1.04, 0.32],
        [2.78, 0.91, 0.32],
      ],
      6,
    ),
    0.044,
    "#bc985b",
    10,
  );
  add("tank", tank);
  // Surface tracers make both routes visible without changing the physical
  // separation of the cable, motor and water pipe. Their offset is illustrative.
  const waterTrace = waterPath.map(([x, y, z]) => [x, y, z + 0.36]);
  const supplyTrace = curve(
    [
      [-2.46, 1.55, 0.12],
      [-1.49, 1.08, 0.78],
      [-1.24, 1.7, 0.76],
      [-1.23, 2.74, 0.76],
      [-1.04, 2.18, 0.76],
      [-1.04, 1.7, 0.76],
    ],
    8,
  );
  const motorTrace = curve(
    [
      [-1.04, 1.7, 0.76],
      [-0.5, 1.2, 0.56],
      [0.26, 0.86, 0.53],
      [0.26, -2.57, 0.53],
      [0.48, -2.62, 0.53],
    ],
    8,
  );
  const sunlight = curve(
    [
      [-2.65, 2.53, -0.18],
      [-2.58, 2.1, -0.05],
      [-2.46, 1.58, 0.1],
    ],
    8,
  );
  const routes = [
    mesh(new Geo().path(waterTrace, 0.012, "#138aa4", 7), 4),
    mesh(new Geo().path(supplyTrace, 0.009, "#c99833", 7), 4),
    mesh(new Geo().path(motorTrace, 0.009, "#c99833", 7), 4),
  ];
  const marker = new Geo().sphere([0, 0, 0], 0.05, "#62d3df", 8, 5).build();
  const spark = new Geo().sphere([0, 0, 0], 0.043, "#f1c461", 7, 5).build();
  return {
    parts: SOLAR_PARTS,
    objects({ running = false, time = 0, open = false, selected = "" } = {}) {
      const out = fixed
        .filter((o) => !o.inside || open)
        .map((o) => {
          const p = [...o.p];
          if (o.door && open) {
            p[0] += 1.12;
            p[2] += 0.13;
          }
          return {
            ...o,
            p,
            r: o.rotor ? [0, running ? time * 1.3 : 0, 0] : o.r,
            highlight: o.part === selected ? 0.85 : 0,
          };
        });
      if (running) {
        out.push(...routes);
        for (let i = 0; i < 4; i++)
          out.push(mesh(spark, 4, { p: pathPoint(sunlight, (time * 0.16 + i / 4) % 1) }));
        for (let i = 0; i < 14; i++)
          out.push(
            mesh(marker, 4, {
              p: pathPoint(waterTrace, (time * 0.09 + i / 14) % 1),
            }),
          );
        for (let i = 0; i < 9; i++)
          out.push(
            mesh(spark, 4, {
              p: pathPoint(motorTrace, (time * 0.17 + i / 9) % 1),
            }),
          );
        for (let i = 0; i < 6; i++)
          out.push(
            mesh(spark, 4, {
              p: pathPoint(supplyTrace, (time * 0.17 + i / 6) % 1),
            }),
          );
        for (let i = 0; i < 7; i++) {
          const q = (time * 0.65 + i / 7) % 1;
          out.push(
            mesh(marker, 4, {
              p: [2.78, 0.9 - q * 0.47, 0.32],
              alpha: 1 - q * 0.2,
            }),
          );
        }
      }
      return out;
    },
  };
}
