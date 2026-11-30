import mapMarkup from "./map-zonificacion.svg?raw";
import { findZone, provinces, zones } from "./coverage.js";

const params = new URLSearchParams(location.search);
const otherValue = "__otra__";
const form = document.getElementById("form-zona");
const province = document.getElementById("provincia");
const locality = document.getElementById("localidad");
const otherField = document.getElementById("otra-campo");
const other = document.getElementById("otra-localidad");
const submit = document.getElementById("continuar");
const map = document.getElementById("mapa-arte");
const mapViewport = document.getElementById("mapa");
const photo = document.getElementById("foto-asesor");
const avatar = document.getElementById("avatar-placeholder");
const defaultPinZone = "alberto-sosa";
map.innerHTML = mapMarkup;

for (const zone of zones) {
  if (!Array.isArray(zone.punto)) continue;
  const pin = document.createElement("button");
  pin.type = "button";
  pin.className = "map-pin";
  pin.style.left = zone.punto[0] + "%";
  pin.style.top = zone.punto[1] + "%";
  pin.dataset.zone = zone.id;
  pin.setAttribute("aria-pressed", "false");
  pin.setAttribute("aria-label", `Seleccionar ${zone.asesor?.nombre || zone.nombre}`);
  const label = document.createElement("span");
  label.textContent = zone.asesor?.nombre || zone.localidades[0];
  label.hidden = zone.id !== defaultPinZone;
  pin.append(label);
  map.append(pin);
}

let zoom = 1;
const zoomButtons = mapViewport?.querySelectorAll("[data-zoom]") ?? [];
const updateZoom = () => {
  const selected = map.querySelector('.map-pin[aria-pressed="true"]');
  map.style.transformOrigin = selected ? `${selected.style.left} ${selected.style.top}` : "center";
  map.style.transform = `scale(${zoom})`;
  for (const button of zoomButtons) {
    const dir = Number(button.dataset.zoom);
    button.disabled = (dir < 0 && zoom <= 1) || (dir > 0 && zoom >= 1.8);
  }
};

function setProvince(name) {
  province.value = name;
  locality.replaceChildren(new Option("Seleccioná una localidad", ""));
  locality.disabled = !name;
  if (name) {
    const places = zones.filter((zone) => zone.provincia === name)
      .flatMap((zone) => zone.localidades).sort((a, b) => a.localeCompare(b, "es-AR"));
    for (const place of places) locality.add(new Option(place, place));
    locality.add(new Option("Otra localidad", otherValue));
  }
  other.value = "";
}

function render() {
  const custom = locality.value === otherValue;
  otherField.hidden = !custom;
  other.disabled = !custom;
  other.required = custom;
  const place = custom ? other.value.trim() : locality.value;
  const zone = findZone(province.value, place);
  submit.disabled = !province.value || place.length < 2;
  const advisor = zone?.asesor;
  document.getElementById("zona-etiqueta").textContent =
    zone ? `Zona ${zone.nombre} · ${zone.provincia}` : province.value || "Primer contacto";
  document.getElementById("asesor-nombre").textContent =
    advisor?.nombre || (place ? "Asesor de tu zona" : "Micaela te orienta");
  document.getElementById("asesor-estado").textContent = advisor?.cargo ||
    (place ? "Micaela te confirma quién te va a atender." : "Elegí una localidad para ver la atención disponible.");
  photo.hidden = !advisor?.foto;
  avatar.hidden = !photo.hidden;
  if (advisor?.foto) {
    photo.src = advisor.foto;
    photo.alt = `Foto de ${advisor.nombre}`;
  } else {
    photo.removeAttribute("src");
  }
  map.classList.toggle("has-selection", Boolean(zone));
  for (const region of map.querySelectorAll("[data-zone]")) {
    const selected = zone?.id === region.dataset.zone;
    region.classList.toggle("is-selected", selected);
    if (region instanceof HTMLButtonElement) {
      region.setAttribute("aria-pressed", String(selected));
      region.firstElementChild.hidden = zone ? !selected : region.dataset.zone !== defaultPinZone;
    }
  }
  updateZoom();
}

province.addEventListener("change", () => {
  setProvince(province.value);
  render();
});
locality.addEventListener("change", () => {
  render();
  if (!other.hidden && locality.value === otherValue) other.focus();
});
other.addEventListener("input", render);

map.addEventListener("click", (event) => {
  const target = event.target.closest("[data-zone]");
  const zone = zones.find((item) => item.id === target?.dataset.zone);
  if (!zone) return;
  const currentLocality = locality.value;
  setProvince(zone.provincia);
  locality.value = zone.localidades.includes(currentLocality) ? currentLocality : zone.localidades[0];
  render();
});

let hoveredZone = "";
const setHoveredZone = (zoneId) => {
  if (hoveredZone === zoneId) return;
  hoveredZone = zoneId;
  for (const region of map.querySelectorAll("[data-zone]")) {
    region.classList.toggle("is-hovered", Boolean(zoneId) && region.dataset.zone === zoneId);
  }
};
map.addEventListener("pointerover", (event) => {
  const target = event.target.closest("[data-zone]");
  setHoveredZone(target?.dataset.zone || "");
});
map.addEventListener("pointerleave", () => setHoveredZone(""));

document.getElementById("no-encuentro").addEventListener("click", () => {
  if (!province.value) {
    province.focus();
    return;
  }
  locality.value = otherValue;
  render();
  other.focus();
});

for (const button of zoomButtons) {
  button.addEventListener("click", () => {
    zoom = Math.min(1.8, Math.max(1, Number((zoom + Number(button.dataset.zoom) * 0.2).toFixed(2))));
    updateZoom();
  });
}

const initialProvince = params.get("provincia");
const initialLocality = params.get("localidad")?.trim().slice(0, 80);
if (provinces.includes(initialProvince)) {
  setProvince(initialProvince);
  if (initialLocality) {
    locality.value = initialLocality;
    if (!locality.value) {
      locality.value = otherValue;
      other.value = initialLocality;
    }
  }
}
render();

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const place = locality.value === otherValue ? other.value.trim() : locality.value;
  if (!province.value || place.length < 2) return;
  const query = new URLSearchParams({ provincia: province.value, localidad: place });
  if (params.get("motivo") === "solar") query.set("motivo", "solar");
  location.assign("/consulta/?" + query);
});
