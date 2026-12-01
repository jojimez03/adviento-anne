// ===== Configuración =====
const ANIO = 2026;
const HORA_APERTURA = 7;          // 7:00 hora de Madrid
const ZONA = "Europe/Madrid";
// Orden de las puertas en la rejilla (desordenado, como un calendario de verdad). El 25 va al final.
const ORDEN = [7, 14, 2, 19, 11, 23, 5, 16, 1, 21, 9, 13, 18, 3, 24, 10, 6, 20, 15, 4, 22, 12, 17, 8];

const CLAVE_ABIERTAS = "adviento-abiertas";

// ===== Utilidades de almacenamiento (puede fallar en algunos contextos) =====
function leerAbiertas() {
  try { return new Set(JSON.parse(localStorage.getItem(CLAVE_ABIERTAS) || "[]")); }
  catch { return new Set(); }
}
function guardarAbierta(dia) {
  try {
    const s = leerAbiertas(); s.add(dia);
    localStorage.setItem(CLAVE_ABIERTAS, JSON.stringify([...s]));
  } catch { /* sin almacenamiento, no pasa nada */ }
}

// ===== Hora "real" =====
// Se usa la hora del servidor (cabecera Date) para que cambiar la fecha del móvil no sirva de nada.
// Para probar (solo en local): ?fecha=2026-12-05T08:00:00+01:00
async function ahora() {
  const prueba = new URLSearchParams(location.search).get("fecha");
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (local && prueba && !isNaN(Date.parse(prueba))) return new Date(prueba);
  try {
    const r = await fetch(location.href.split("?")[0], { method: "HEAD", cache: "no-store" });
    const cabecera = r.headers.get("Date");
    if (cabecera) return new Date(cabecera);
  } catch { /* sin conexión: usamos la del móvil */ }
  return new Date();
}

function partesMadrid(fecha) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
    }).formatToParts(fecha).map(x => [x.type, x.value])
  );
  return { anio: +p.year, mes: +p.month, dia: +p.day, hora: +p.hour };
}

// Número de la última puerta disponible (0 = ninguna)
function ultimaDisponible(fecha) {
  const { anio, mes, dia, hora } = partesMadrid(fecha);
  if (anio > ANIO) return 25;
  if (anio < ANIO || mes < 12) return 0;
  const n = hora >= HORA_APERTURA ? dia : dia - 1;
  return Math.max(0, Math.min(25, n));
}

// ===== Pintar la rejilla =====
const rejilla = document.getElementById("rejilla");
const estado = document.getElementById("estado");

function pintar(ultima) {
  const abiertas = leerAbiertas();
  rejilla.innerHTML = "";
  for (const dia of [...ORDEN, 25]) {
    const b = document.createElement("button");
    b.className = "puerta";
    if (dia === 25) b.classList.add("dia-25");
    const span = document.createElement("span");
    span.textContent = dia;
    b.appendChild(span);

    if (dia > ultima) {
      b.classList.add("bloqueada");
      b.disabled = true;
      b.setAttribute("aria-label", `Día ${dia}, todavía cerrada`);
    } else {
      b.classList.add(abiertas.has(dia) ? "abierta" : "disponible");
      b.setAttribute("aria-label", `Abrir el día ${dia}`);
      b.addEventListener("click", () => abrir(dia, b));
    }
    rejilla.appendChild(b);
  }

  if (ultima === 0) estado.textContent = "La primera puerta se abre el 1 de diciembre ✦";
  else if (ultima === 25) estado.textContent = "¡Feliz Navidad! 🎄";
  else estado.textContent = `Hoy se ha abierto la puerta ${ultima} · la siguiente, mañana a las 7:00`;
}

// ===== Abrir una puerta =====
const modal = document.getElementById("modal");
const tDia = document.getElementById("tarjeta-dia");
const tTitulo = document.getElementById("tarjeta-titulo");
const tCuerpo = document.getElementById("tarjeta-cuerpo");

document.getElementById("cerrar").addEventListener("click", () => modal.close());
modal.addEventListener("click", e => { if (e.target === modal) modal.close(); });

async function abrir(dia, boton) {
  tDia.textContent = `${dia} de diciembre`;
  tTitulo.textContent = "";
  tCuerpo.innerHTML = "<p>Abriendo…</p>";
  modal.showModal();

  let datos;
  try {
    const num = String(dia).padStart(2, "0");
    const r = await fetch(`dias/${num}.json`, { cache: "no-store" });
    if (!r.ok) throw new Error("no está");
    datos = await r.json();
  } catch {
    tTitulo.textContent = "Todavía envolviendo…";
    tCuerpo.innerHTML = "<p>Esta puerta aún se está preparando 🎁 Vuelve en un ratito.</p>";
    return;
  }

  tTitulo.textContent = datos.titulo || "";
  tCuerpo.innerHTML = "";
  for (const bloque of datos.bloques || []) tCuerpo.appendChild(renderBloque(bloque));

  guardarAbierta(dia);
  boton.classList.remove("disponible");
  boton.classList.add("abierta");
}

function el(tag, props = {}, hijos = []) {
  const e = document.createElement(tag);
  Object.assign(e, props);
  for (const h of hijos) e.appendChild(h);
  return e;
}

function embedSpotify(url) {
  const m = url.match(/open\.spotify\.com\/(track|playlist|album)\/([A-Za-z0-9]+)/);
  return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}` : null;
}
function embedYoutube(url) {
  const m = url.match(/(?:youtu\.be\/|v=|shorts\/)([\w-]{11})/);
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
}

function renderBloque(b) {
  switch (b.tipo) {
    case "texto":
      return el("p", { textContent: b.texto, className: b.estilo === "carta" ? "carta" : "" });
    case "imagen": {
      const fig = el("figure", {}, [el("img", { src: b.src, alt: b.pie || "", loading: "lazy" })]);
      if (b.pie) fig.appendChild(el("figcaption", { textContent: b.pie }));
      return fig;
    }
    case "cita": {
      const caja = el("div", { className: "cita" }, [el("p", { className: "etiqueta", textContent: "Cita sorpresa" })]);
      if (b.cuando) caja.appendChild(el("p", { className: "dato", textContent: `📅 ${b.cuando}` }));
      if (b.donde) caja.appendChild(el("p", { className: "dato", textContent: `📍 ${b.donde}` }));
      if (b.ropa) caja.appendChild(el("p", { className: "dato", textContent: `👗 ${b.ropa}` }));
      if (b.pista) caja.appendChild(el("p", { textContent: b.pista }));
      return caja;
    }
    case "spotify": {
      const src = embedSpotify(b.url);
      if (!src) return el("a", { className: "boton", href: b.url, target: "_blank", textContent: "🎵 Escuchar" });
      return el("iframe", { src, height: 152, allow: "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture", loading: "lazy" });
    }
    case "youtube": {
      const src = embedYoutube(b.url);
      if (!src) return el("a", { className: "boton", href: b.url, target: "_blank", textContent: "▶︎ Ver vídeo" });
      const f = el("iframe", { src, allow: "encrypted-media; picture-in-picture", allowFullscreen: true, loading: "lazy" });
      f.style.aspectRatio = "16 / 9";
      return f;
    }
    case "video":
      return el("video", { src: b.src, controls: true, playsInline: true });
    case "audio":
      return el("audio", { src: b.src, controls: true });
    case "enlace":
      return el("a", { className: "boton", href: b.url, target: "_blank", rel: "noopener", textContent: b.texto || "Abrir" });
    case "firma":
      return el("p", { className: "firma", textContent: b.texto });
    default:
      return el("p", { textContent: b.texto || "" });
  }
}

// ===== Arranque =====
async function iniciar() {
  pintar(ultimaDisponible(await ahora()));
}
iniciar();
// Si deja la app abierta y vuelve a ella más tarde, se recalcula
document.addEventListener("visibilitychange", () => { if (!document.hidden) iniciar(); });

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
