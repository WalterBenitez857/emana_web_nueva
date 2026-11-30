import { consultationMessage, findZone, provinces } from "./coverage.js";

const whatsappNumber = import.meta.env.VITE_WHATSAPP_NUMBER || "";
const params = new URLSearchParams(location.search);
const province = params.get("provincia") ?? "";
const locality = (params.get("localidad") ?? "").trim().slice(0, 80);
const form = document.getElementById("form-consulta");
const send = document.getElementById("registrar");
const status = document.getElementById("consulta-estado");
const openWhatsApp = document.getElementById("abrir-whatsapp");
const message = document.getElementById("mensaje-previo");
const name = form.elements.nombre;
const phone = form.elements.telefono;
const service = form.elements.motivo;
const zone = findZone(province, locality);
const context = provinces.includes(province) && locality.length >= 2;

function updatePreview() {
  message.textContent = consultationMessage({
    nombre: name.value.trim() || "[nombre]",
    localidad: locality, provincia: province, motivo: service.value,
  });
}

if (context) {
  document.getElementById("contact-zone").textContent =
    `${locality} · ${province}${zone ? ` · ${zone.nombre}` : ""}`;
  const zoneQuery = new URLSearchParams({ provincia: province, localidad: locality });
  if (params.get("motivo") === "solar") {
    service.value = "Bombeo solar";
    zoneQuery.set("motivo", "solar");
  }
  document.getElementById("editar-zona").href = "/zonas/?" + zoneQuery;
  send.disabled = false;
  form.addEventListener("input", updatePreview);
  updatePreview();
} else {
  status.textContent = "Primero elegí tu provincia y localidad en la página Zonas.";
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!context) return;
  const text = consultationMessage({
    nombre: name.value.trim(), localidad: locality,
    provincia: province, motivo: service.value,
  });
  if (whatsappNumber) {
    const url = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}`;
    status.textContent = "Abrimos WhatsApp con el mensaje preparado.";
    openWhatsApp.href = url;
    openWhatsApp.hidden = false;
    location.assign(url);
  } else {
    status.textContent = "El WhatsApp de Micaela está pendiente de configuración.";
  }
});
