import zones from "../../config/zonas.json" with { type: "json" };

export { zones };
export const provinces = ["Misiones", "Corrientes"];
export const services = [
  "Perforación de agua",
  "Bombeo solar",
  "Instalación de bomba",
  "Asesoramiento técnico",
  "Otro",
];

const normalize = (value) => value.normalize("NFC").trim().toLocaleLowerCase("es-AR");

export function findZone(province, locality) {
  return zones.find(
    (zone) => zone.provincia === province &&
      zone.localidades.some((name) => normalize(name) === normalize(locality)),
  );
}

export function consultationMessage({ nombre, localidad, provincia, motivo }) {
  const zone = findZone(provincia, localidad)?.nombre;
  const context = zone ? ` (zona ${zone})` : "";
  const request = motivo === "Otro" ? "sobre un proyecto de agua" :
    `por ${motivo.toLocaleLowerCase("es-AR")}`;
  return `Hola, Micaela. Soy ${nombre}, de ${localidad}, ${provincia}${context}. Quiero consultar ${request}. ¿Podés derivarme al asesor de mi zona?`;
}
