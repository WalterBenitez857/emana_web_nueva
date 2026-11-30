import "./site.css";

const menu = document.querySelector(".menu-toggle");
if (menu) {
  const header = document.querySelector(".site-header");
  const nav = document.getElementById(menu.getAttribute("aria-controls"));
  const backdrop = document.querySelector("[data-nav-backdrop]");
  const closeBtn = nav?.querySelector(".nav-close");
  const mobileMq = window.matchMedia("(max-width: 1080px)");
  const setMenu = (open) => {
    const isOpen = Boolean(open) && mobileMq.matches;
    menu.setAttribute("aria-expanded", String(isOpen));
    nav.classList.toggle("is-open", isOpen);
    backdrop?.classList.toggle("is-open", isOpen);
    document.body.classList.toggle("nav-open", isOpen);
    nav.inert = mobileMq.matches && !isOpen;
  };
  menu.hidden = false;
  header?.classList.add("menu-ready");
  document.querySelector(".header-inner")?.classList.add("menu-ready");
  nav.inert = mobileMq.matches;
  menu.addEventListener("click", () => {
    const next = menu.getAttribute("aria-expanded") !== "true";
    setMenu(next);
    if (next) closeBtn?.focus();
  });
  closeBtn?.addEventListener("click", () => {
    setMenu(false);
    menu.focus();
  });
  backdrop?.addEventListener("click", () => setMenu(false));
  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) setMenu(false);
  });
  mobileMq.addEventListener("change", () => setMenu(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
      setMenu(false);
      menu.focus();
    }
  });
}

const viewer = document.querySelector("[data-visor]");
if (viewer) {
  const views = {
    pozo: "Pozo e instalación",
    maquina: "Perforadora Emana",
    bomba: "Bomba sumergible",
    solar: "Bombeo con energía solar",
  };
  const selected = new URLSearchParams(location.search).get("vista");
  const view = viewer.dataset.visor === "solar" ? "solar" :
    ["pozo", "maquina", "bomba"].includes(selected) ? selected : "pozo";
  document.querySelector(`[data-view="${view}"]`)?.setAttribute("aria-current", "page");
  viewer.title = `Visor 3D · ${views[view]}`;
  viewer.src = "/visor/?vista=" + view;
  let observer;
  viewer.addEventListener("load", () => {
    observer?.disconnect();
    const doc = viewer.contentDocument;
    if (!doc?.body) return;
    const resize = () => {
      viewer.style.height = Math.ceil(doc.body.getBoundingClientRect().height + 4) + "px";
    };
    observer = new ResizeObserver(resize);
    observer.observe(doc.body);
    resize();
  });
}

const coveragePreview = document.querySelector("[data-coverage-preview]");
if (coveragePreview) {
  import("./map.svg?raw").then(({ default: map }) => { coveragePreview.innerHTML = map; });
}
