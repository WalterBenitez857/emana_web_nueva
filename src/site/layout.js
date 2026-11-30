const links = [
  ["/servicios/", "Servicios"], ["/experiencia-3d/", "Experiencia 3D"],
  ["/bombeo-solar/", "Bombeo solar"], ["/obras/", "Obras"],
  ["/testimonios/", "Testimonios"], ["/empresa/", "Empresa"], ["/zonas/", "Zonas"],
];
const logo = '<img src="/media/logo-emana.webp" alt="Emana Perforaciones" width="136" height="47">';
const whiteLogo = logo.replace("logo-emana.webp", "logo-emana-blanco.webp");
const pin = '<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 10-8 10S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>';
const phoneIcon = '<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h3l1.5 4.5-2 2a12 12 0 0 0 6 6l2-2L21 15v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2Z"/></svg>';
const phoneLink = `<a class="contact-phone" href="tel:+543764246095">${phoneIcon}<span>Consultanos: 3764 246095</span></a>`;

export function pageLayout(html) {
  if (!html.includes("<!-- emana:header -->")) return html;
  const active = html.match(/data-page="([^"]+)"/)?.[1];
  const nav = links.map(([url, name]) =>
    `<a href="${url}"${url === active ? ' aria-current="page"' : ""}>${name}</a>`,
  ).join("");
  const header = `
    <a class="skip" href="#contenido">Saltar al contenido</a>
    <header class="site-header">
      <div class="nav-backdrop" data-nav-backdrop></div>
      <div class="shell header-inner">
        <a class="site-brand" href="/" aria-label="Emana Perforaciones, inicio">${active === "/" ? whiteLogo : logo}</a>
        <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="navegacion" hidden>
          <svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg><span class="sr-only">Menú</span>
        </button>
        <nav class="site-nav" id="navegacion" aria-label="Navegación principal">
          <div class="nav-drawer-head">
            <a class="site-brand" href="/" aria-label="Emana Perforaciones, inicio">${whiteLogo}</a>
            <button class="nav-close" type="button" aria-label="Cerrar menú">
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
            </button>
          </div>
          <div class="nav-links">${nav}</div>
          <div class="nav-drawer-foot">
            <a class="button button-aqua" href="/zonas/">Consultar por zona ${pin}</a>
            ${phoneLink}
          </div>
        </nav>
        <a class="button header-contact" href="/zonas/">Consultar por zona ${pin}</a>
      </div>
    </header>`;
  const footer = `
    <footer class="site-footer">
      <div class="shell footer-inner">
        <div class="footer-brand">
          <a href="/" class="site-brand">${whiteLogo}</a>
          <p>Donde no llega el agua,<br>llega Emana.</p>
        </div>
        <div class="footer-office">
          <strong>Edificio La Estación</strong>
          <p>Cnel. López 2138, 2.º piso · Posadas, Misiones</p>
          <p class="footer-hours">Lunes a viernes de 8 a 17 h<br>Sábados de 8 a 12 h</p>
        </div>
        <div>
          ${phoneLink}
          <p><a href="mailto:info@emana.com.ar">info@emana.com.ar</a></p>
          <p><a href="https://www.instagram.com/emana_perforaciones/">@emana_perforaciones</a></p>
        </div>
        <a class="button button-outline" href="/zonas/">Consultar por zona ${pin}</a>
      </div>
    </footer>`;
  return html.replace("<!-- emana:header -->", header)
    .replace("<!-- emana:footer -->", footer)
    .replace("<!-- emana:phone -->", phoneLink);
}
