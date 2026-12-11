// ===== Configuración =====
const ANIO = 2026;
const HORA_APERTURA = 7;          // 7:00 hora de Madrid
const ZONA = "Europe/Madrid";
const UTC_OFFSET_DIC = 1;         // En diciembre Madrid está en UTC+1
// Orden de las puertas en la rejilla (desordenado, como un calendario de verdad). El 25 va al final.
const ORDEN = [7, 14, 2, 19, 11, 23, 5, 16, 1, 21, 9, 13, 18, 3, 24, 10, 6, 20, 15, 4, 22, 12, 17, 8];

// ===== Almacenamiento local (puede fallar en algunos contextos) =====
// En vista previa no se guarda nada: cada vez que abres una puerta empieza de cero
const pref = () => "";
const mem = {
  get(k, def) { if (modoVista) return def; try { const v = localStorage.getItem(pref() + k); return v === null ? def : JSON.parse(v); } catch { return def; } },
  set(k, v) { if (modoVista) return; try { localStorage.setItem(pref() + k, JSON.stringify(v)); } catch { /* nada */ } },
};

// ===== Hora "real" =====
// Se usa la hora del servidor (cabecera Date) para que cambiar la fecha del móvil no sirva de nada.
// Para probar (solo en local): ?fecha=2026-12-05T08:00:00+01:00
let desfase = 0;
// Vista previa para Jon: ?vista=CLAVE (solo se guarda el hash de la clave)
const HASH_VISTA = "733073ff0f66a112c47e1c86e5b22fd7cd32afbf1754953caea6c429fda48cc2";
let modoVista = false;
async function comprobarVista() {
  const v = new URLSearchParams(location.search).get("vista");
  if (!v || !crypto.subtle) return;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  const hex = [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, "0")).join("");
  modoVista = hex === HASH_VISTA;
}
async function sincronizarHora() {
  const prueba = new URLSearchParams(location.search).get("fecha");
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (local && prueba && !isNaN(Date.parse(prueba))) { desfase = Date.parse(prueba) - Date.now(); return; }
  try {
    const r = await fetch(location.href.split("?")[0], { method: "HEAD", cache: "no-store" });
    const cabecera = r.headers.get("Date");
    if (cabecera) desfase = Date.parse(cabecera) - Date.now();
  } catch { /* sin conexión: hora del móvil */ }
}
const ahora = () => new Date(Date.now() + desfase);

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
  if (modoVista) return 25;
  const { anio, mes, dia, hora } = partesMadrid(fecha);
  if (anio > ANIO) return 25;
  if (anio < ANIO || mes < 12) return 0;
  const n = hora >= HORA_APERTURA ? dia : dia - 1;
  return Math.max(0, Math.min(25, n));
}

// Momento exacto (ms) en que se abre la siguiente puerta, o null si ya están todas
function proximaApertura(ultima) {
  if (ultima >= 25) return null;
  return Date.UTC(ANIO, 11, ultima + 1, HORA_APERTURA - UTC_OFFSET_DIC, 0, 0);
}

// ===== Utilidades DOM =====
function el(tag, props = {}, hijos = []) {
  const e = document.createElement(tag);
  Object.assign(e, props);
  for (const h of hijos) e.appendChild(h);
  return e;
}
const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
function mezclar(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// WhatsApp sin número: abre WhatsApp con el texto escrito y ella elige el contacto
function whatsapp(texto) { window.open("https://wa.me/?text=" + encodeURIComponent(texto), "_blank"); }

// ===== Decoración: nieve y guirnalda =====
function decorar() {
  const nieve = document.getElementById("nieve");
  for (let i = 0; i < 22; i++) {
    const c = el("span", { className: "copo", textContent: i % 3 ? "❄" : "✦" });
    c.style.left = Math.random() * 100 + "%";
    c.style.fontSize = 8 + Math.random() * 12 + "px";
    c.style.animationDuration = 12 + Math.random() * 14 + "s";
    c.style.animationDelay = -Math.random() * 26 + "s";
    c.style.setProperty("--dx", Math.random() * 80 - 40 + "px");
    nieve.appendChild(c);
  }
  const N = 9, g = document.getElementById("guirnalda");
  let d = "M0,3";
  for (let i = 0; i < N; i++) { const x0 = (i * 100) / N, x1 = ((i + 1) * 100) / N; d += ` Q${(x0 + x1) / 2},21 ${x1},3`; }
  document.getElementById("cable").setAttribute("d", d);
  const colores = ["#e8849b", "#c9a45c", "#3f6b5a", "#f7d6df", "#b84d68"];
  for (let i = 0; i < N; i++) {
    const b = el("i", { className: "bombilla" });
    b.style.left = ((i + 0.5) * 100) / N + "%";
    b.style.setProperty("--c", colores[i % colores.length]);
    b.style.animationDelay = (i % 3) * 0.7 + "s";
    g.appendChild(b);
  }
}

// ===== Rejilla =====
const rejilla = document.getElementById("rejilla");
const cuenta = document.getElementById("cuenta");

function pintar(ultima) {
  const abiertas = new Set(mem.get("adviento-abiertas", []));
  rejilla.innerHTML = "";
  for (const dia of [...ORDEN, 25]) {
    const b = el("button", { className: "puerta" });
    if (dia === 25) { b.classList.add("dia-25"); b.appendChild(el("span", { className: "lazo", textContent: "🎀" })); }
    b.appendChild(el("span", { className: "numero", textContent: dia }));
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
}

// ===== Cuenta atrás =====
let ultimaPintada = -1;
const dos = n => String(n).padStart(2, "0");
function tick() {
  const t = ahora();
  const u = ultimaDisponible(t);
  if (u !== ultimaPintada) { ultimaPintada = u; pintar(u); }
  const p = proximaApertura(u);
  if (modoVista) { cuenta.innerHTML = '<span class="cuenta-label">👀 Vista previa de Jon · todo abierto</span>'; return; }
  if (p === null) {
    // TODO: decidir qué pasa cuando ya no quedan puertas
    cuenta.innerHTML = '<span class="cuenta-label">¡Feliz Navidad!</span>';
    return;
  }
  const s = Math.max(0, Math.floor((p - t.getTime()) / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const tiempo = (d ? `${d}d ` : "") + `${dos(h)}:${dos(m)}:${dos(sec)}`;
  if (!cuenta.querySelector(".cuenta-num")) {
    cuenta.innerHTML = '<span class="cuenta-label">Tu próxima sorpresa en</span><span class="cuenta-num"></span>';
  }
  cuenta.querySelector(".cuenta-num").textContent = tiempo;
}

// ===== Modal =====
const modal = document.getElementById("modal");
const tDia = document.getElementById("tarjeta-dia");
const tTitulo = document.getElementById("tarjeta-titulo");
const tCuerpo = document.getElementById("tarjeta-cuerpo");

document.getElementById("cerrar").addEventListener("click", () => modal.close());
modal.addEventListener("click", e => { if (e.target === modal) modal.close(); });

function celebrar() {
  const capa = el("div", { className: "confeti" });
  const simbolos = ["❤", "✦", "❄", "♥", "✧"];
  const colores = ["#e8849b", "#c9a45c", "#b84d68", "#f2b5c4", "#3f6b5a"];
  for (let i = 0; i < 40; i++) {
    const s = el("span", { textContent: simbolos[i % simbolos.length] });
    s.style.left = Math.random() * 100 + "%";
    s.style.fontSize = 10 + Math.random() * 16 + "px";
    s.style.color = colores[i % colores.length];
    s.style.animationDelay = Math.random() * 0.4 + "s";
    s.style.animationDuration = 1.8 + Math.random() * 1.2 + "s";
    s.style.setProperty("--dx", Math.random() * 160 - 80 + "px");
    capa.appendChild(s);
  }
  modal.appendChild(capa);
  setTimeout(() => capa.remove(), 3500);
}

async function abrir(dia, boton) {
  tDia.textContent = `${dia} de diciembre`;
  tTitulo.textContent = "";
  tCuerpo.innerHTML = "<p>Abriendo…</p>";
  modal.showModal();

  let datos;
  try {
    let r = null;
    if (modoVista) {
      r = await fetch(`borradores/${dos(dia)}.json?t=${Date.now()}`, { cache: "no-store" });
      if (r.ok) tDia.textContent += " · BORRADOR";
    }
    if (!r || !r.ok) r = await fetch(`dias/${dos(dia)}.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) throw new Error("no está");
    datos = await r.json();
  } catch {
    tTitulo.textContent = "Todavía envolviendo…";
    tCuerpo.innerHTML = "<p>Esta puerta aún se está preparando 🎁 Vuelve en un ratito.</p>";
    return;
  }

  tTitulo.textContent = datos.titulo || "";
  tCuerpo.innerHTML = "";
  renderBloques(datos.bloques || [], tCuerpo, String(dia));
  celebrar();

  const abiertas = new Set(mem.get("adviento-abiertas", []));
  abiertas.add(dia);
  mem.set("adviento-abiertas", [...abiertas]);
  boton.classList.remove("disponible");
  boton.classList.add("abierta");
}

// ===== Bloques de contenido =====
function renderBloques(lista, contenedor, clave) {
  lista.forEach((b, i) => {
    try { contenedor.appendChild(renderBloque(b, `${clave}-${i}`)); }
    catch (e) { console.error("Bloque con error", b, e); }
  });
}

function embedSpotify(url) {
  const m = url.match(/open\.spotify\.com\/(track|playlist|album)\/([A-Za-z0-9]+)/);
  return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}` : null;
}
function embedYoutube(url) {
  const m = url.match(/(?:youtu\.be\/|v=|shorts\/)([\w-]{11})/);
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
}

function renderBloque(b, clave) {
  switch (b.tipo) {
    case "texto":
      return el("p", { textContent: b.texto, className: b.estilo === "carta" ? "carta" : "" });

    case "imagen": {
      const fig = el("figure", {}, [el("img", { src: b.src, alt: b.pie || "", loading: "lazy" })]);
      if (b.pie) fig.appendChild(el("figcaption", { textContent: b.pie }));
      return fig;
    }

    case "cita": {
      const caja = el("div", { className: "caja" }, [el("p", { className: "etiqueta", textContent: "Cita sorpresa" })]);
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

    case "video": return el("video", { src: b.src, controls: true, playsInline: true });
    case "audio": return el("audio", { src: b.src, controls: true });
    case "enlace": return el("a", { className: "boton", href: b.url, target: "_blank", rel: "noopener", textContent: b.texto || "Abrir" });
    case "firma": return el("p", { className: "firma", textContent: b.texto });

    // --- Pistas que se desbloquean a horas fijas del día de la puerta ---
    case "pistas": {
      const dia = parseInt(clave, 10);
      const caja = el("div", { className: "caja" }, [el("p", { className: "etiqueta", textContent: b.titulo || "Pistas" })]);
      const lista = el("ol", { className: "revelar-lista" });
      const espera = el("p", { className: "pista-espera" });
      caja.append(lista, espera);
      const momento = h => { const [hh, mm] = h.split(":").map(Number); return Date.UTC(ANIO, 11, dia, hh - UTC_OFFSET_DIC, mm || 0); };
      let mostradas = -1;
      const actualizar = () => {
        const t = ahora().getTime();
        const pistas = b.pistas || [];
        const visibles = pistas.filter(p => !p.hora || momento(p.hora) <= t);
        if (visibles.length !== mostradas) {
          if (mostradas >= 0 && visibles.length > mostradas) celebrar();
          mostradas = visibles.length;
          lista.innerHTML = "";
          visibles.forEach(p => lista.appendChild(el("li", { textContent: p.texto })));
        }
        const sig = pistas.find(p => p.hora && momento(p.hora) > t);
        if (!sig) { espera.textContent = ""; return false; }
        const s = Math.floor((momento(sig.hora) - t) / 1000);
        espera.textContent = `Siguiente pista a las ${sig.hora} (en ${dos(Math.floor(s / 3600))}:${dos(Math.floor((s % 3600) / 60))}:${dos(s % 60)})`;
        return true;
      };
      actualizar();
      const iv = setInterval(() => { if (!caja.isConnected || !actualizar()) clearInterval(iv); }, 1000);
      return caja;
    }

    // --- Caja para que ella escriba y te lo mande por WhatsApp ---
    case "escribir": {
      const caja = el("div", { className: "caja" });
      if (b.titulo) caja.appendChild(el("p", { className: "etiqueta", textContent: b.titulo }));
      if (b.pregunta) caja.appendChild(el("p", { className: "dato", textContent: b.pregunta }));
      const area = el("textarea", { className: "escribir-area", placeholder: b.placeholder || "Escribe aquí…", rows: 3 });
      const btn = el("button", { className: "boton", textContent: b.boton || "Mandárselo a Jon" });
      btn.addEventListener("click", () => {
        const txt = area.value.trim();
        if (!txt) { area.focus(); return; }
        whatsapp((b.prefijo ? b.prefijo + " " : "") + txt);
      });
      caja.append(area, btn);
      return caja;
    }

    // --- ¿Qué prefieres? Dilemas con la respuesta de Jon y su apuesta ---
    case "dilemas": {
      const k = `dilemas-${clave}`;
      const items = b.items || [];
      const elegidas = mem.get(k, []);
      const caja = el("div", { className: "dilemas" });
      const pintarFinal = animar => {
        const aciertos = items.filter((it, i) => elegidas[i] === it.creo).length;
        const f = b.finales || {};
        const txt = (aciertos === items.length ? f.alto : aciertos >= Math.ceil(items.length / 2) ? f.medio : f.bajo) || "";
        const fin = el("div", { className: "dilema-final" }, [
          el("p", { className: "dilema-marcador", textContent: `Te conozco ${aciertos} de ${items.length}` }),
          el("p", { className: "carta", textContent: txt.replace("{n}", aciertos) }),
        ]);
        caja.appendChild(fin);
        if (b.firma) caja.appendChild(el("p", { className: "firma", textContent: b.firma }));
        if (animar) celebrar();
      };
      const pintarItem = (i, animar) => {
        if (i >= items.length) { pintarFinal(animar); return; }
        const it = items[i];
        const tarjeta = el("div", { className: "caja dilema" }, [
          el("p", { className: "etiqueta", textContent: `${b.etiqueta || "¿Qué prefieres?"} · ${i + 1}/${items.length}` }),
        ]);
        if (it.pregunta) tarjeta.appendChild(el("p", { className: "dato", textContent: it.pregunta }));
        const opciones = [it.a, it.b];
        const fila = el("div", { className: "dilema-fila" });
        const botones = opciones.map((op, j) => el("button", { className: "dilema-op", textContent: op }));
        botones.forEach(x => fila.appendChild(x));
        tarjeta.appendChild(fila);
        caja.appendChild(tarjeta);
        const revelar = (j, anim) => {
          botones.forEach((x, n) => { x.disabled = true; x.classList.toggle("elegida", n === j); });
          const ok = j === it.creo;
          tarjeta.append(
            el("p", { className: "dilema-res", textContent: `Yo: ${opciones[it.jon]}` }),
            el("p", { className: "dilema-res", textContent: `Creía que tú: ${opciones[it.creo]} ${ok ? "✅" : "❌"}` })
          );
          if (it.nota) tarjeta.appendChild(el("p", { className: "dilema-nota", textContent: it.nota }));
          pintarItem(i + 1, anim);
        };
        if (elegidas[i] !== undefined) { revelar(elegidas[i], false); return; }
        botones.forEach((x, j) => x.addEventListener("click", () => {
          elegidas[i] = j; mem.set(k, elegidas); revelar(j, true);
          setTimeout(() => caja.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
        }));
      };
      pintarItem(0, false);
      return caja;
    }

    // --- Cartas boca abajo (verdad o reto) ---
    case "cartas": {
      const k = `cartas-${clave}`;
      const items = b.cartas || [];
      let estado = mem.get(k, null);
      if (!estado || estado.orden?.length !== items.length) {
        estado = { orden: mezclar([...items.keys()]), giradas: [] };
        mem.set(k, estado);
      }
      const rejillaC = el("div", { className: "cartas" });
      estado.orden.forEach(idx => {
        const it = items[idx];
        const carta = el("button", { className: "carta-jugar" });
        carta.setAttribute("aria-label", "Dar la vuelta a la carta");
        const dentro = el("span", { className: "carta-dentro" }, [
          el("span", { className: `carta-cara carta-dorso ${it.tipo === "Reto" ? "dorso-reto" : ""}` }, [
            el("span", { className: "dorso-tipo", textContent: it.tipo }),
            el("span", { className: "dorso-signo", textContent: "?" }),
          ]),
          el("span", { className: `carta-cara carta-frente ${it.tipo === "Reto" ? "es-reto" : "es-verdad"}` }, [
            el("span", { className: "carta-tipo", textContent: it.tipo }),
            el("span", { className: "carta-texto", textContent: it.texto }),
          ]),
        ]);
        carta.appendChild(dentro);
        if (estado.giradas.includes(idx)) carta.classList.add("girada");
        carta.addEventListener("click", () => {
          if (carta.classList.contains("girada")) return;
          carta.classList.add("girada");
          estado.giradas.push(idx); mem.set(k, estado);
          if (estado.giradas.length === items.length) { mostrarFinal(); celebrar(); }
        });
        rejillaC.appendChild(carta);
      });
      const envoltorio = el("div", {}, [rejillaC]);
      const finalC = el("div", { className: "desbloqueado" });
      const mostrarFinal = () => { if (!finalC.childElementCount) renderBloques(b.final || [], finalC, clave); };
      envoltorio.appendChild(finalC);
      if (estado.giradas.length === items.length) mostrarFinal();
      return envoltorio;
    }

    // --- Revelado tocando ---
    case "revelar": {
      const caja = el("div", { className: "caja" });
      if (b.titulo) caja.appendChild(el("p", { className: "etiqueta", textContent: b.titulo }));
      const lista = el("ol", { className: "revelar-lista" });
      const items = b.items || [];
      let n = 0;
      const btn = el("button", { className: "boton" });
      const actualizar = () => { btn.textContent = `Toca para descubrir (${n}/${items.length})`; };
      btn.addEventListener("click", () => {
        lista.appendChild(el("li", { textContent: items[n++] }));
        if (n >= items.length) { btn.remove(); celebrar(); } else actualizar();
      });
      actualizar();
      caja.append(lista, btn);
      return caja;
    }

    // --- Vale canjeable ---
    case "vale": {
      const k = `vale-${clave}`;
      const caja = el("div", { className: "vale" }, [
        el("p", { className: "etiqueta", textContent: "Vale por" }),
        el("p", { className: "vale-texto", textContent: b.texto }),
      ]);
      if (b.condiciones) caja.appendChild(el("p", { className: "vale-cond", textContent: b.condiciones }));
      const btn = el("button", { className: "boton", textContent: "Canjear" });
      const marcarUsado = () => { caja.classList.add("usado"); btn.textContent = "Canjeado ✓"; btn.disabled = true; };
      let confirmando = false;
      btn.addEventListener("click", () => {
        if (!confirmando) { confirmando = true; btn.textContent = "¿Seguro? Toca otra vez"; return; }
        mem.set(k, true);
        marcarUsado();
        whatsapp(b.mensaje || `Quiero canjear mi vale: ${b.texto} 🎁`);
      });
      if (mem.get(k, false)) marcarUsado();
      caja.appendChild(btn);
      return caja;
    }

    // --- Reto del día ---
    case "reto": {
      const caja = el("div", { className: "caja reto" }, [
        el("p", { className: "etiqueta", textContent: "Reto del día" }),
        el("p", { className: "dato", textContent: b.texto }),
      ]);
      const btn = el("button", { className: "boton", textContent: b.boton || "Responder por WhatsApp" });
      btn.addEventListener("click", () => whatsapp(b.mensaje || `Reto cumplido ✦ ${b.texto}`));
      caja.appendChild(btn);
      return caja;
    }

    // --- Pregunta con candado ---
    case "candado": {
      const k = `candado-${clave}`;
      const caja = el("div", { className: "caja candado" });
      const desbloquear = animar => {
        caja.innerHTML = "";
        caja.className = "desbloqueado";
        renderBloques(b.bloques || [], caja, clave);
        if (animar) celebrar();
      };
      if (mem.get(k, false)) { desbloquear(false); return caja; }
      const input = el("input", { type: "text", placeholder: "Tu respuesta", autocomplete: "off", autocapitalize: "off" });
      const btn = el("button", { className: "boton", textContent: "Abrir" });
      const msg = el("p", { className: "candado-msg" });
      let fallos = 0;
      const probar = () => {
        const resp = norm(input.value), validas = (b.respuestas || []).map(norm);
        if (b.cualquiera ? resp.length >= 3 : b.contiene ? validas.some(v => resp.includes(v)) : validas.includes(resp)) { mem.set(k, true); desbloquear(true); return; }
        fallos++;
        msg.textContent = b.pista && !b.botonPista && fallos >= 2 ? `Pista: ${b.pista}` : "Mmm… no 🙈 Prueba otra vez";
        caja.classList.remove("temblar"); void caja.offsetWidth; caja.classList.add("temblar");
      };
      btn.addEventListener("click", probar);
      input.addEventListener("keydown", e => { if (e.key === "Enter") probar(); });
      caja.append(
        el("p", { className: "etiqueta", textContent: b.etiqueta || "🔒 Solo para ti" }),
        el(b.grande ? "p" : "p", { className: b.grande ? "candado-grande" : "dato", textContent: b.pregunta }),
        el("div", { className: "candado-fila" }, [input, btn]),
        msg
      );
      if (b.subtitulo) caja.insertBefore(el("p", { className: "dato", textContent: b.subtitulo }), caja.querySelector(".candado-fila"));
      if (b.pista && b.botonPista) {
        const bp = el("button", { className: "boton-pista", textContent: "💡 Obtener pista" });
        bp.addEventListener("click", () => { bp.replaceWith(el("p", { className: "candado-msg", textContent: `Pista: ${b.pista}` })); });
        caja.appendChild(bp);
      }
      return caja;
    }

    // --- Sobre sellado ---
    case "sobre": {
      const caja = el("div", { className: "sobre-caja" });
      const sobre = el("button", { className: "sobre" });
      sobre.setAttribute("aria-label", "Abrir el sobre");
      sobre.append(
        el("span", { className: "sobre-solapa" }),
        el("span", { className: "sobre-sello", textContent: "♥" }),
        el("span", { className: "sobre-texto", textContent: b.remite || "Toca para abrir" })
      );
      sobre.addEventListener("click", () => {
        sobre.classList.add("abriendo");
        setTimeout(() => {
          caja.innerHTML = "";
          const carta = el("div", { className: "carta-salida" });
          renderBloques(b.bloques || [], carta, clave);
          caja.appendChild(carta);
        }, 750);
      }, { once: true });
      caja.appendChild(sobre);
      return caja;
    }

    // --- Rasca y gana ---
    case "rasca": {
      const k = `rasca-${clave}`;
      const caja = el("div", { className: "rasca" });
      const fondo = b.src ? el("img", { src: b.src, alt: "" }) : el("div", { className: "rasca-texto", textContent: b.texto || "" });
      caja.appendChild(fondo);
      if (mem.get(k, false)) return caja;
      const cv = el("canvas", { className: "rasca-capa" });
      caja.appendChild(cv);
      const iniciar = () => requestAnimationFrame(() => prepararRasca(cv, caja, k));
      if (b.src && !fondo.complete) fondo.addEventListener("load", iniciar, { once: true });
      else iniciar();
      return caja;
    }

    // --- Entonces vs ahora ---
    case "comparar": {
      const caja = el("div", { className: "comparar" });
      caja.style.aspectRatio = b.proporcion || "4 / 5";
      const antes = el("img", { src: b.antes, alt: "" });
      const despues = el("img", { src: b.despues, alt: "", className: "comparar-despues" });
      const linea = el("div", { className: "comparar-linea" });
      const rango = el("input", { type: "range", min: 0, max: 100, value: 50, className: "comparar-rango" });
      rango.setAttribute("aria-label", "Deslizar para comparar");
      const fijar = v => { despues.style.clipPath = `inset(0 0 0 ${v}%)`; linea.style.left = v + "%"; };
      rango.addEventListener("input", () => fijar(rango.value));
      fijar(50);
      caja.append(antes, despues, linea, rango);
      const [e1, e2] = b.etiquetas || [];
      if (e1) caja.appendChild(el("span", { className: "comparar-et izq", textContent: e1 }));
      if (e2) caja.appendChild(el("span", { className: "comparar-et der", textContent: e2 }));
      return caja;
    }

    // --- Puzzle ---
    case "puzzle": {
      const N = b.tamano || 5;
      const k = `puzzle-${clave}`;
      const caja = el("div", { className: "puzzle" });
      const tablero = el("div", { className: "puzzle-tablero" });
      tablero.style.gridTemplateColumns = `repeat(${N}, 1fr)`;
      const info = el("p", { className: "puzzle-info", textContent: "Toca dos piezas para cambiarlas de sitio" });
      caja.append(tablero, info);
      const premio = el("div", { className: "puzzle-premio" });
      caja.appendChild(premio);
      const resuelto = () => {
        info.textContent = b.mensaje || "¡Conseguido! ✦";
        if (b.bloques && !premio.childElementCount) renderBloques(b.bloques, premio, clave);
      };

      recortarCuadrado(b.src).then(url => {
        if (mem.get(k, false)) { tablero.replaceWith(el("img", { src: url, className: "puzzle-final", alt: "" })); resuelto(); return; }
        const orden = [...Array(N * N).keys()];
        do mezclar(orden); while (orden.every((v, i) => v === i));
        let sel = null;
        const piezas = orden.map(() => {
          const p = el("button", { className: "pieza" });
          p.style.backgroundImage = `url(${url})`;
          p.style.backgroundSize = `${N * 100}% ${N * 100}%`;
          tablero.appendChild(p);
          return p;
        });
        const dibujar = () => piezas.forEach((p, pos) => {
          const pieza = orden[pos];
          p.style.backgroundPosition = `${((pieza % N) * 100) / (N - 1)}% ${(Math.floor(pieza / N) * 100) / (N - 1)}%`;
          p.classList.toggle("sel", sel === pos);
        });
        piezas.forEach((p, pos) => p.addEventListener("click", () => {
          if (sel === null) sel = pos;
          else if (sel === pos) sel = null;
          else { [orden[sel], orden[pos]] = [orden[pos], orden[sel]]; sel = null; }
          dibujar();
          if (orden.every((v, i) => v === i)) {
            mem.set(k, true);
            tablero.classList.add("resuelto");
            piezas.forEach(x => (x.disabled = true));
            resuelto();
            celebrar();
          }
        }));
        dibujar();
      });
      return caja;
    }

    default:
      return el("p", { textContent: b.texto || "" });
  }
}

function prepararRasca(cv, caja, k) {
  const r = caja.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  cv.width = r.width * dpr; cv.height = r.height * dpr;
  const ctx = cv.getContext("2d");
  ctx.scale(dpr, dpr);
  const g = ctx.createLinearGradient(0, 0, r.width, r.height);
  g.addColorStop(0, "#e8849b"); g.addColorStop(1, "#d9a86c");
  ctx.fillStyle = g; ctx.fillRect(0, 0, r.width, r.height);
  ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.font = "14px serif";
  for (let i = 0; i < 40; i++) ctx.fillText("✦", Math.random() * r.width, Math.random() * r.height);
  ctx.fillStyle = "#fff"; ctx.font = "600 20px Fraunces, Georgia, serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("Rasca aquí", r.width / 2, r.height / 2);
  ctx.globalCompositeOperation = "destination-out";
  ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = 36;

  let pintando = false, ultimo = null, movs = 0, hecho = false;
  const pos = e => { const b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const comprobar = () => {
    if (hecho) return;
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    let total = 0, limpio = 0;
    for (let i = 3; i < d.length; i += 4 * 50) { total++; if (d[i] === 0) limpio++; }
    if (limpio / total > 0.55) {
      hecho = true; mem.set(k, true);
      cv.classList.add("fuera"); celebrar();
      setTimeout(() => cv.remove(), 700);
    }
  };
  cv.addEventListener("pointerdown", e => {
    pintando = true; ultimo = pos(e); cv.setPointerCapture(e.pointerId);
    ctx.beginPath(); ctx.arc(ultimo.x, ultimo.y, 18, 0, Math.PI * 2); ctx.fill();
  });
  cv.addEventListener("pointermove", e => {
    if (!pintando) return;
    const p = pos(e);
    ctx.beginPath(); ctx.moveTo(ultimo.x, ultimo.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    ultimo = p;
    if (++movs % 15 === 0) comprobar();
  });
  const fin = () => { pintando = false; comprobar(); };
  cv.addEventListener("pointerup", fin);
  cv.addEventListener("pointercancel", fin);
}

// Recorta la foto al centro en cuadrado para que el puzzle no se deforme
function recortarCuadrado(src) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight), L = 900;
      const c = el("canvas", { width: L, height: L });
      c.getContext("2d").drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, L, L);
      try { resolve(c.toDataURL("image/jpeg", 0.85)); } catch { resolve(src); }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

// ===== Arranque =====
try { Object.keys(localStorage).filter(k => k.startsWith("vista-")).forEach(k => localStorage.removeItem(k)); } catch { /* nada */ }
decorar();
Promise.all([comprobarVista(), sincronizarHora()]).then(() => { tick(); setInterval(tick, 1000); });
// Al volver a la app, se resincroniza la hora
document.addEventListener("visibilitychange", () => { if (!document.hidden) sincronizarHora().then(tick); });

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
