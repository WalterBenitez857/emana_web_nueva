import assert from "node:assert/strict";
import { createEmanaRig } from "../src/models/emana-rig.js";
import { createSolarSystem } from "../src/models/solar-system.js";
import { INSTALLATION } from "../src/data/installation.js";
import { PARTS } from "../src/data/pump-parts.js";

assert.equal(INSTALLATION.casingEndM, 30);
assert.equal(INSTALLATION.pumpDepthM, 160);
assert.equal(INSTALLATION.boreDepthM, 180);
assert.equal(PARTS.length, 24);
assert.equal(new Set(PARTS.map((p) => p[0])).size, 24);
const rig = createEmanaRig();
assert.equal(rig.parts.length, 12);
// Exercise extreme carriage positions, assembly and explosion. NaNs cause invisible meshes.
for (const feed of [0, 0.5, 1])
  for (const explode of [0, 1]) {
    const objects = rig.objects({ feed, explode, running: true, time: 3.4 });
    assert.equal(new Set(objects.map((o) => o.part)).size, 12);
    validate(objects);
  }
const solar = createSolarSystem();
assert.equal(solar.parts.length, 10);
assert(solar.parts.some((p) => p.id === "panels"));
assert(solar.parts.some((p) => p.id === "controller"));
assert(!solar.parts.some((p) => p.id === "supply"));
for (const open of [false, true])
  for (const running of [false, true]) {
    const objects = solar.objects({ open, running, time: 3 });
    assert.equal(
      objects.some((o) => o.inside),
      open,
    );
    validate(objects);
  }
function validate(objects) {
  for (const o of objects) {
    assert(o.g.count > 0 && o.g.array.length % 27 === 0);
    assert(
      [...o.g.array, ...o.p, ...o.r, ...o.s].every(Number.isFinite),
      "Invalid mesh coordinates",
    );
    assert(
      o.s.every((n) => n > 0),
      "Invalid scale",
    );
  }
}
console.log(
  "Modelos verificados: 12 conjuntos de máquina, 24 piezas de bomba, 10 componentes del bombeo solar; profundidades 30/160/180 m.",
);
