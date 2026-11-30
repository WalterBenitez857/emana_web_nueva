import testimonials from "../../config/testimonios.json" with { type: "json" };

const stories = testimonials
  .filter((story) => story.cita || story.video)
  .map((story, index) => ({
    ...story,
    id: story.id || `testimonio-${index + 1}`,
    titulo: story.titulo || story.nombre || "Testimonio de un cliente",
  }));
const preview = document.querySelector("[data-stories-preview]");
const gallery = document.querySelector("[data-stories-gallery]");

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content) node.textContent = content;
  return node;
}

function makeQuote(story) {
  const quote = element("blockquote", "client-quote", `“${story.cita}”`);
  if (story.nombre) quote.append(element("cite", "", story.nombre));
  return quote;
}

if (preview) {
  const highlights = stories.filter((story) => story.destacado && story.cita).slice(0, 3);
  for (const [index, story] of highlights.entries()) {
    const link = element("a", "story-teaser");
    link.href = "/testimonios/#" + encodeURIComponent(story.id);
    if (index === 0 && story.foto) {
      const poster = element("img", "teaser-poster");
      poster.src = story.foto;
      poster.alt = "";
      poster.loading = "lazy";
      poster.decoding = "async";
      link.append(poster);
    }
    const quote = makeQuote(story);
    link.append(quote, element("span", "story-teaser-label", story.titulo));
    preview.append(link);
  }
  if (highlights.length) document.querySelector("[data-stories-section]").hidden = false;
}

function makeVideo(story) {
  const player = document.createElement("video");
  player.controls = true;
  player.playsInline = true;
  player.preload = "none";
  player.src = story.video;
  player.setAttribute("aria-label", story.titulo);
  if (story.foto) {
    player.poster = story.foto;
    player.addEventListener("loadeddata", () => player.classList.add("has-video-frame"), { once: true });
  }
  if (story.subtitulos) {
    const track = document.createElement("track");
    track.kind = "captions";
    track.srclang = "es";
    track.label = "Español";
    track.src = story.subtitulos;
    player.append(track);
  }
  return player;
}

function formatTime(seconds) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

if (gallery) {
  const featured = document.querySelector("[data-featured-story]");
  const storiesById = new Map(stories.map((story) => [story.id, story]));
  const players = [];
  for (const [index, story] of [...storiesById.values()].entries()) {
    const article = element("article", index === 0 ? "video-story video-story-featured" : "video-story");
    article.id = story.id;
    const body = element("div", "video-story-copy");
    body.append(element("h2", "", story.titulo));
    if (story.cita) body.append(makeQuote(story));
    const context = [story.localidad, story.proyecto].filter(Boolean).join(" · ");
    if (context) body.append(element("p", "story-context", context));

    if (story.video) {
      const media = element("div", "video-story-media");
      if (story.formato === "vertical") media.classList.add("is-portrait");
      const player = makeVideo(story);
      players.push(player);
      player.addEventListener("play", () => {
        for (const other of players) if (other !== player) other.pause();
      });
      media.append(player);
      article.append(media);
      if (Number.isFinite(story.segundoCita) && story.segundoCita >= 0) {
        const jump = element("button", "button button-outline quote-jump",
          `Escuchar la frase · ${formatTime(story.segundoCita)}`);
        jump.type = "button";
        jump.addEventListener("click", () => {
          player.currentTime = story.segundoCita;
          player.play().catch(() => player.focus());
        });
        body.append(jump);
      }
    }
    article.append(body);
    (index === 0 ? featured : gallery).append(article);
  }
  if (stories.length) {
    document.querySelector("[data-stories-content]").hidden = false;
    document.querySelector("[data-stories-empty]").hidden = true;
    const target = location.hash && document.getElementById(location.hash.slice(1));
    if (target && storiesById.has(target.id)) target.scrollIntoView();
  }
}
