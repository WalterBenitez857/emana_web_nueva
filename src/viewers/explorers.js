import { clamp, lerp, M } from "../engine/geometry.js";
import { createEmanaRig } from "../models/emana-rig.js";
import { createSolarSystem } from "../models/solar-system.js";

// Screen-space triangle picking uses the same transformed meshes as the renderer.
// A click selects the nearest visible triangle, rather than a decorative hotspot.
export function pickPart(renderer, objects, x, y, allowed) {
  if (!renderer?.vp) return null;
  let closest = Infinity,
    result = null;
  for (const o of objects) {
    if (!allowed.has(o.part) || (o.alpha ?? 1) < 0.15) continue;
    const model = M.trs(o.p, o.r, o.s),
      a = o.g.array;
    for (let i = 0; i < a.length; i += 27) {
      const p = [0, 9, 18].map((k) =>
        renderer.project(M.point(model, [a[i + k], a[i + k + 1], a[i + k + 2]])),
      );
      if (
        x < Math.min(p[0][0], p[1][0], p[2][0]) ||
        x > Math.max(p[0][0], p[1][0], p[2][0]) ||
        y < Math.min(p[0][1], p[1][1], p[2][1]) ||
        y > Math.max(p[0][1], p[1][1], p[2][1])
      )
        continue;
      const [a0, b, c] = p,
        den = (b[1] - c[1]) * (a0[0] - c[0]) + (c[0] - b[0]) * (a0[1] - c[1]);
      if (Math.abs(den) < 1e-6) continue;
      const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den;
      const v = ((c[1] - a0[1]) * (x - c[0]) + (a0[0] - c[0]) * (y - c[1])) / den,
        w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      const z = u * a0[2] + v * b[2] + w * c[2];
      if (z < closest) {
        closest = z;
        result = o.part;
      }
    }
  }
  return result;
}

export function mountExplorers({ makeRenderer, reducedMotion }) {
  const rig = createEmanaRig(),
    solar = createSolarSystem();
  const rigCanvas = document.querySelector("#rig-canvas"),
    energyCanvas = document.querySelector("#energy-canvas");
  const rigRenderer = makeRenderer(rigCanvas, {
    height: 9.2,
    yaw: -0.56,
    pitch: 0.18,
    target: [-0.4, 3.4, 0],
  });
  const solarRenderer = makeRenderer(energyCanvas, {
    height: 8.3,
    yaw: -0.16,
    pitch: 0.13,
    target: [-0.3, 0.05, 0],
  });
  const state = {
    rigMode: "assembled",
    explode: 0,
    rigPart: "cabezal",
    feed: 0.5,
    moving: !reducedMotion,
    energyRunning: false,
    boardOpen: false,
    energyPart: "panels",
    time: 0,
    visible: { rig: false, energy: false },
  };
  let rigObjects = [],
    energyObjects = [];
  const $ = (s) => document.querySelector(s);
  const announce = $("#explorer-status");
  const rigSelect = $("#rig-part"),
    energySelect = $("#energy-part");
  for (const [select, parts] of [
    [rigSelect, rig.parts],
    [energySelect, solar.parts],
  ]) {
    for (const part of parts) {
      const option = document.createElement("option");
      option.value = part.id;
      option.textContent = part.name;
      select.append(option);
    }
  }

  function selectRig(id, notify = true) {
    const part = rig.parts.find((p) => p.id === id);
    if (!part) return;
    state.rigPart = id;
    rigSelect.value = id;
    $("#rig-detail-title").textContent = part.name;
    $("#rig-detail-text").textContent = part.description;
    $("#rig-selected-label").textContent = part.name;
    if (notify) announce.textContent = "Componente seleccionado: " + part.name;
  }
  function selectEnergy(id, notify = true) {
    const part = solar.parts.find((p) => p.id === id);
    if (!part) return;
    state.energyPart = id;
    energySelect.value = id;
    $("#energy-detail-title").textContent = part.name;
    $("#energy-detail-text").textContent = part.description;
    $("#energy-selected-label").textContent = part.name;
    if (id === "breaker" || id === "controller") setBoard(true);
    if (notify) announce.textContent = "Componente seleccionado: " + part.name;
  }
  function setBoard(open) {
    state.boardOpen = open;
    $("#board-open").classList.toggle("selected", open);
    $("#board-open").setAttribute("aria-pressed", String(open));
    $("#board-open").textContent = open ? "Cerrar tablero" : "Abrir tablero";
  }
  function setRigMode(mode) {
    state.rigMode = mode;
    for (const b of document.querySelectorAll("[data-rig-mode]")) {
      const selected = b.dataset.rigMode === mode;
      b.classList.toggle("selected", selected);
      b.setAttribute("aria-pressed", String(selected));
    }
    if (rigRenderer) {
      rigRenderer.goalHeight = mode === "exploded" ? 11 : 9.2;
      rigRenderer.goalTarget = [-0.4, 3.4, 0];
    }
  }
  function setEnergyRunning(running) {
    state.energyRunning = running;
    const b = $("#energy-start");
    b.classList.toggle("is-running", running);
    b.setAttribute("aria-pressed", String(running));
    $("#energy-action").textContent = running ? "Detener bombeo" : "Iniciar bombeo";
    $("#energy-state").textContent = running
      ? "Energía solar al motor · agua en movimiento"
      : "Sistema listo · bomba detenida";
    $("#energy-led").classList.toggle("off", !running);
  }
  rigSelect.onchange = () => selectRig(rigSelect.value);
  energySelect.onchange = () => selectEnergy(energySelect.value);
  document
    .querySelectorAll("[data-rig-mode]")
    .forEach((b) => (b.onclick = () => setRigMode(b.dataset.rigMode)));
  function setRigMoving(moving) {
    state.moving = moving;
    $("#rig-motion").setAttribute("aria-pressed", String(state.moving));
    $("#rig-motion-text").textContent = state.moving ? "Pausar máquina" : "Activar movimiento";
  }
  $("#rig-motion").onclick = () => setRigMoving(!state.moving);
  $("#rig-feed").oninput = (e) => {
    state.feed = +e.target.value / 100;
    $("#rig-feed-value").textContent = Math.round(state.feed * 100) + "%";
  };
  $("#board-open").onclick = () => setBoard(!state.boardOpen);
  $("#energy-start").onclick = () => setEnergyRunning(!state.energyRunning);
  for (const [prefix, r] of [
    ["rig", rigRenderer],
    ["energy", solarRenderer],
  ]) {
    $("#" + prefix + "-zoom-in").onclick = () => {
      if (r) r.goalHeight = clamp(r.goalHeight * 0.85, 3, 17);
    };
    $("#" + prefix + "-zoom-out").onclick = () => {
      if (r) r.goalHeight = clamp(r.goalHeight / 0.85, 3, 17);
    };
    $("#" + prefix + "-reset").onclick = () => {
      if (r) {
        r.goalHeight = prefix === "rig" ? (state.rigMode === "exploded" ? 11 : 9.2) : 8.3;
        r.goalTarget = prefix === "rig" ? [-0.4, 3.4, 0] : [-0.3, 0.05, 0];
        r.yaw = prefix === "rig" ? -0.56 : -0.16;
        r.pitch = prefix === "rig" ? 0.18 : 0.13;
      }
    };
    const canvas = prefix === "rig" ? rigCanvas : energyCanvas;
    canvas.addEventListener("pointerup", (e) => {
      if (!r || r.dragged) return;
      const rect = canvas.getBoundingClientRect();
      const list = prefix === "rig" ? rigObjects : energyObjects,
        parts = prefix === "rig" ? rig.parts : solar.parts;
      const id = pickPart(
        r,
        list,
        e.clientX - rect.left,
        e.clientY - rect.top,
        new Set(parts.map((p) => p.id)),
      );
      if (id) (prefix === "rig" ? selectRig : selectEnergy)(id);
    });
  }
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          state.visible[entry.target === rigCanvas ? "rig" : "energy"] = entry.isIntersecting;
      },
      { rootMargin: "80px" },
    );
    observer.observe(rigCanvas);
    observer.observe(energyCanvas);
  } else {
    state.visible.rig = state.visible.energy = true;
  }
  function positionLabel(id, renderer, p) {
    const el = $(id);
    if (!renderer?.vp) return;
    const [x, y, z] = renderer.project(p);
    el.hidden = x < 0 || x > renderer.cssW || y < 20 || y > renderer.cssH - 65 || z > 1 || z < -1;
    el.style.left = clamp(x, 30, renderer.cssW - 130) + "px";
    el.style.top = clamp(y, 20, renderer.cssH - 80) + "px";
  }
  selectRig(state.rigPart, false);
  selectEnergy(state.energyPart, false);
  setRigMoving(state.moving);
  setEnergyRunning(false);
  return {
    tick(dt) {
      if (state.moving || state.energyRunning) state.time += dt;
      state.explode = lerp(
        state.explode,
        state.rigMode === "exploded" ? 1 : 0,
        reducedMotion ? 1 : 1 - Math.exp(-dt * 5),
      );
      if (rigRenderer && state.visible.rig) {
        rigObjects = rig.objects({
          explode: state.explode,
          selected: state.rigPart,
          feed: state.feed,
          time: state.time,
          running: state.moving,
        });
        rigRenderer.render(rigObjects, dt);
        positionLabel(
          "#rig-selected-label",
          rigRenderer,
          rig.anchor(state.rigPart, state.feed, state.explode),
        );
      }
      if (solarRenderer && state.visible.energy) {
        energyObjects = solar.objects({
          running: state.energyRunning,
          time: state.time,
          open: state.boardOpen,
          selected: state.energyPart,
        });
        solarRenderer.render(energyObjects, dt);
        const part = solar.parts.find((p) => p.id === state.energyPart);
        const p = [...part.anchor];
        if (part.id === "cabinet" && state.boardOpen) {
          p[0] += 1.12;
          p[2] += 0.13;
        }
        positionLabel("#energy-selected-label", solarRenderer, p);
      }
    },
    selectRig,
    selectEnergy,
    setRigMode,
    setEnergyRunning,
    setBoard,
    snapshot() {
      return {
        rigMode: state.rigMode,
        rigPart: state.rigPart,
        feed: state.feed,
        moving: state.moving,
        energyRunning: state.energyRunning,
        boardOpen: state.boardOpen,
        energyPart: state.energyPart,
        rigParts: rig.parts.length,
        solarParts: solar.parts.length,
        rigMeshes: rigObjects.length,
        energyMeshes: energyObjects.length,
        rigWebgl: !!rigRenderer?.gl,
        solarWebgl: !!solarRenderer?.gl,
        explode: state.explode,
      };
    },
  };
}
