/* ===== PardoHT ===== */

// Fecha del próximo drop (cuenta atrás), en hora de España. Al llegar a cero, la cuenta atrás se esconde sola.
const FECHA_DROP = new Date("2026-11-20T20:00:00+01:00");

// Servicio que guarda los emails (Brevo, Mailchimp…): dirección que recibe { email, origen } por POST.
// Mientras esté vacía no se enseñan ni el acceso anticipado ni la ventana del 10%: pedirían un email que se pierde.
const EMAILS_URL = "";

// Nombre del modelo: provisional hasta que la marca lo decida (se cambia solo aquí)
const NOMBRE_MODELO = "GORRA PARDOHT";

// Un modelo en dos colores. Cada color es una referencia del carrito.
// hex = pelo del frontal; el resto de colores los usa la gorra 3D (sacados de las fotos reales).
const PRODUCTOS = [
  {
    id: "rosa", nombre: NOMBRE_MODELO, color: "Rosa", precio: 34.99, logo: "blanco",
    hex: "#c38f86", rejilla: "#f2a9c7", forro: "#f3b4c9", cinta: "#f1a7c3", tinta: "#1a1a1a", hilo: "#e6d8c6",
    fotos: ["rosa-1", "rosa-2", "rosa-3", "rosa-4"],
  },
  {
    id: "negro", nombre: NOMBRE_MODELO, color: "Negro", precio: 34.99, logo: "blanco",
    hex: "#1a1a1c", rejilla: "#1c1c1e", forro: "#1e1e20", cinta: "#151515", tinta: "#f2f2f2", hilo: "#f2f2f2",
    fotos: ["negro-1", "negro-2", "negro-3", "negro-4"],
  },
];

const $ = (s) => document.querySelector(s);
const euros = (n) => n.toFixed(2).replace(".", ",") + " €";
const porId = (id) => PRODUCTOS.find((p) => p.id === id);

let colorActivo = "rosa";

/* ---------- Gorra dibujada (respaldo si no hay 3D) ---------- */
function mezcla(hex, con, cuanto) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(con.slice(1), 16);
  const c = (x, y) => Math.round(x + (y - x) * cuanto);
  const r = c(a >> 16, b >> 16), g = c((a >> 8) & 255, (b >> 8) & 255), bl = c(a & 255, b & 255);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

let svgId = 0;
function gorraSVG(p) {
  const i = ++svgId;
  const claro = mezcla(p.hex, "#ffffff", .38), oscuro = mezcla(p.hex, "#000000", .5), sombra = mezcla(p.hex, "#000000", .7);
  return `
  <svg viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${p.nombre} ${p.color}">
    <defs>
      <radialGradient id="c${i}" cx="38%" cy="28%" r="80%">
        <stop offset="0" stop-color="${claro}"/><stop offset=".45" stop-color="${p.hex}"/><stop offset="1" stop-color="${oscuro}"/>
      </radialGradient>
      <linearGradient id="v${i}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${mezcla(p.hex, "#ffffff", .15)}"/><stop offset="1" stop-color="${oscuro}"/>
      </linearGradient>
      <pattern id="r${i}" width="7" height="7" patternUnits="userSpaceOnUse">
        <rect width="7" height="7" fill="${p.hex}"/><circle cx="3.5" cy="3.5" r="2" fill="${sombra}"/>
      </pattern>
    </defs>
    <ellipse cx="185" cy="262" rx="160" ry="11" fill="#000" opacity=".13"/>
    <path d="M22 224C16 230 22 238 40 237C86 234 150 226 196 210L196 217C150 233 86 242 40 244C20 244 13 234 22 224Z" fill="${sombra}"/>
    <path d="M126 190C96 192 48 202 22 224C16 230 22 238 40 237C86 234 150 226 196 210C180 204 150 196 126 190Z" fill="url(#v${i})"/>
    <path d="M118 202C110 122 168 52 240 50C302 48 342 112 338 198C292 210 170 212 118 202Z" fill="url(#r${i})"/>
    <path d="M118 202C110 122 168 52 240 50C226 90 222 150 226 208C190 210 150 208 118 202Z" fill="url(#c${i})"/>
    <ellipse cx="240" cy="51" rx="11" ry="5" fill="${oscuro}"/>
    <image href="img/logo-${p.logo}.png" x="138" y="100" width="86" height="66" opacity=".95"/>
  </svg>`;
}

/* ---------- Galería del producto (fotos reales) ---------- */
const NOMBRES_VISTA = ["Frontal", "Lateral", "Rejilla", "Interior"];
const vistas = Object.fromEntries(PRODUCTOS.map((p) => [p.id, p.fotos.map((f, i) => ({
  nombre: NOMBRES_VISTA[i],
  html: `<img src="img/fotos/${f}.webp" width="1400" height="1400" alt="${p.nombre} ${p.color} — ${NOMBRES_VISTA[i].toLowerCase()}" loading="lazy">`,
  mini: `<img src="img/fotos/mini/${f}.webp" width="240" height="240" alt="" loading="lazy">`,
}))]));
let vistaActiva = 0;

function pintarGaleria() {
  const lista = vistas[colorActivo];
  vistaActiva = Math.min(vistaActiva, lista.length - 1);
  $("#galeriaPrincipal").innerHTML = lista[vistaActiva].html;
  $("#galeriaMiniaturas").innerHTML = lista.length > 1 ? lista.map((v, i) =>
    `<button class="miniatura ${i === vistaActiva ? "activa" : ""}" data-i="${i}" aria-label="Vista ${v.nombre}" aria-pressed="${i === vistaActiva}">${v.mini}</button>`).join("") : "";
}

$("#galeriaMiniaturas").addEventListener("click", (e) => {
  const m = e.target.closest(".miniatura");
  if (!m) return;
  vistaActiva = +m.dataset.i;
  pintarGaleria();
  $("#galeriaMiniaturas").children[vistaActiva]?.focus();  // al repintar no se pierde el foco del teclado
});

// Zoom: con ratón, la foto se amplía siguiendo el cursor
const principal = $("#galeriaPrincipal");
principal.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse") return;
  const r = principal.getBoundingClientRect();
  principal.style.setProperty("--zx", `${((e.clientX - r.left) / r.width) * 100}%`);
  principal.style.setProperty("--zy", `${((e.clientY - r.top) / r.height) * 100}%`);
  principal.classList.add("zoom");
});
principal.addEventListener("pointerleave", () => principal.classList.remove("zoom"));

// Deslizar: en el móvil se pasa de foto arrastrando a los lados
let toqueX = null;
principal.addEventListener("touchstart", (e) => { toqueX = e.touches[0].clientX; }, { passive: true });
principal.addEventListener("touchend", (e) => {
  if (toqueX === null) return;
  const dx = e.changedTouches[0].clientX - toqueX;
  toqueX = null;
  if (Math.abs(dx) < 40) return;
  const total = vistas[colorActivo].length;
  vistaActiva = (vistaActiva + (dx < 0 ? 1 : -1) + total) % total;
  pintarGaleria();
});

/* ---------- Color ---------- */
// Lo usan los selectores de la intro y de la ficha; intro3d.js escucha "colorpardo" para pintar la gorra 3D.
function elegirColor(id) {
  colorActivo = id;
  const p = porId(id);
  // Fondo de la intro: lila con la rosa, gris claro con la negra
  $("#intro").classList.toggle("intro--claro", id === "negro");
  $("#colorNombre").textContent = p.color;
  document.querySelectorAll("[data-color]").forEach((b) => {
    b.classList.toggle("activo", b.dataset.color === id);
    b.setAttribute("aria-pressed", b.dataset.color === id);
  });
  pintarGaleria();
  dispatchEvent(new CustomEvent("colorpardo", { detail: p }));
}

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-color]");
  if (b) elegirColor(b.dataset.color);
});

/* ---------- Compra ---------- */
const MAX_CARRITO = 15;  // gorras por pedido, sumando los dos colores
const MAX_SELECTOR = 99; // en la ficha se puede elegir hasta 99, pero al carrito solo entran MAX_CARRITO
let cantidad = 1;
function pintarCantidad() { $("#cantidad").textContent = cantidad; }
$("#menos").addEventListener("click", () => { cantidad = Math.max(1, cantidad - 1); pintarCantidad(); });
$("#mas").addEventListener("click", () => { cantidad = Math.min(MAX_SELECTOR, cantidad + 1); pintarCantidad(); });
$("#anadir").addEventListener("click", () => {
  anadir(colorActivo, cantidad);
  cantidad = 1; pintarCantidad();
  abrirCarrito();
});

/* ---------- Vender la segunda gorra ---------- */
// Envío: 4,95 € con una gorra y gratis desde 2. Con un solo color en el carrito se ofrece el otro al precio de pack.
const ENVIO = 4.95, ENVIO_GRATIS_DESDE = 2;
const FEMENINO = { rosa: "rosa", negro: "negra" };  // "la rosa", "la negra"
const otroColor = (id) => PRODUCTOS.find((p) => p.id !== id);

/* ---------- Carrito ---------- */
let carrito = {};
try { 
  // Solo valen colores que existen, cantidades enteras y, entre todos, el máximo por pedido
  const guardado = JSON.parse(localStorage.getItem("pardoht-carrito")) || {};
  let hueco = MAX_CARRITO;
  for (const { id } of PRODUCTOS) {
    const n = Math.min(hueco, Math.floor(guardado[id]));
    if (n > 0) { carrito[id] = n; hueco -= n; }
  }
} catch (e) { carrito = {}; }

function guardar() {
  try { localStorage.setItem("pardoht-carrito", JSON.stringify(carrito)); } catch (e) { /* sin almacenamiento */ }
}

const enCarrito = () => Object.keys(carrito).filter(porId).reduce((s, id) => s + carrito[id], 0);
const avisoMaximo = () => aviso(`Máximo ${MAX_CARRITO} gorras por pedido`);

function anadir(id, n = 1) {
  const cabe = Math.min(n, MAX_CARRITO - enCarrito());
  if (cabe <= 0) return avisoMaximo();
  carrito[id] = (carrito[id] || 0) + cabe;
  guardar(); pintarCarrito();
  cabe < n ? avisoMaximo() : aviso("Añadida al carrito");
}

function cambiar(id, d) {
  if (d > 0 && enCarrito() >= MAX_CARRITO) return avisoMaximo();
  carrito[id] = (carrito[id] || 0) + d;
  if (carrito[id] <= 0) delete carrito[id];
  guardar(); pintarCarrito();
}

/* ---------- Packs: cuantas más gorras, menos cuesta cada una ---------- */
// Precio total según el número de gorras del carrito (cuentan las de los dos colores).
// Por gorra: 34,99 → 31,70 → 29,90 → 28,35. A partir de 4, cada gorra extra a 28,33 € (importes nunca redondos).
const PACKS = { 2: 63.40, 3: 89.70, 4: 113.40 };
const EXTRA_DESDE_4 = 28.33;
function precioPack(n, normal) {
  if (n < 2) return normal;
  if (n <= 4) return PACKS[n];
  return PACKS[4] + (n - 4) * EXTRA_DESDE_4;
}

const envioDe = (unidades) => unidades > 0 && unidades < ENVIO_GRATIS_DESDE ? ENVIO : 0;

// Lo que sube el total al añadir una gorra más: precio de pack y, al llegar a 2, el envío que deja de pagarse
function precioDeLaSiguiente(unidades) {
  const u = PRODUCTOS[0].precio, pagar = (n) => precioPack(n, n * u) + envioDe(n);
  return Math.round((pagar(unidades + 1) - pagar(unidades)) * 100) / 100;
}
let ofertaRechazada = false;
try { ofertaRechazada = sessionStorage.getItem("pardoht-oferta-no") === "si"; } catch (e) { /* sin almacenamiento */ }

function pintarCarrito() {
  const ids = Object.keys(carrito).filter(porId);
  const unidades = ids.reduce((s, id) => s + carrito[id], 0);
  const normal = ids.reduce((s, id) => s + carrito[id] * porId(id).precio, 0);
  const total = precioPack(unidades, normal);
  // Envío: 4,95 € con una gorra, gratis desde 2
  const envio = envioDe(unidades);
  // En los packs el ahorro cuenta también el envío gratis
  const ahorro = unidades >= 2 ? Math.round((normal + ENVIO - total - envio) * 100) / 100 : 0;
  $("#carritoEnvio").hidden = unidades === 0;
  $("#carritoEnvio").innerHTML = `<span>Envío</span>${envio ? `<span>${euros(envio)}</span>` : "<b>GRATIS</b>"}`;
  // Empujón al siguiente pack: lo que saldría cada gorra con una más
  const siguiente = unidades + 1;
  const cadaUna = euros(precioPack(siguiente, siguiente * porId(colorActivo).precio) / siguiente);
  // Con una gorra, el precio del pack y el envío gratis van en una sola frase, encima de la barra
  $("#avisoEnvio").hidden = unidades === 0;
  $("#avisoEnvio").innerHTML = unidades >= ENVIO_GRATIS_DESDE
    ? `<span>Envío gratis desbloqueado</span><i style="--p:100%"></i>`
    : `<span>Añade 1 más: <b>${cadaUna}</b> cada una y envío <b>gratis</b></span><i style="--p:${100 * unidades / ENVIO_GRATIS_DESDE}%"></i>`;
  const contador = $("#contador");
  contador.textContent = unidades;
  contador.classList.toggle("vacio", unidades === 0);
  $("#carritoTotal").textContent = euros(total + envio);
  // Con 2 o más gorras: precio normal tachado, precio del pack y lo que se ahorra
  $("#carritoAntes").hidden = ahorro <= 0;
  $("#carritoAntes").textContent = euros(total + envio + ahorro);
  $("#carritoOferta").hidden = ahorro <= 0;
  $("#carritoOferta").textContent = `PACK DE ${unidades} · AHORRAS ${euros(ahorro)}`;
  $("#carritoSiguiente").hidden = unidades < ENVIO_GRATIS_DESDE || unidades >= MAX_CARRITO;
  $("#carritoSiguiente").innerHTML = `Añade 1 más y te sale a <b>${cadaUna}</b> cada una`;
  $("#btnPagar").disabled = unidades === 0;
  $("#carritoLista").innerHTML = ids.length ? ids.map((id) => {
    const p = porId(id);
    return `<div class="linea">
      <div class="linea__img">${vistas[id][0].mini}</div>
      <div>
        <h4>${p.nombre}</h4>
        <p>${p.color} · ${euros(p.precio)}</p>
        <div class="cantidad">
          <button data-menos="${id}" aria-label="Quitar una">−</button><span>${carrito[id]}</span><button data-mas="${id}" aria-label="Añadir una">+</button>
        </div>
      </div>
      <button class="linea__quitar" data-quitar="${id}">Quitar</button>
    </div>`;
  }).join("") + tarjetaOferta(ids, unidades) : `<p class="carrito__vacio">Tu carrito está vacío.</p>`;
}

// Con un solo color en el carrito, ofrece el otro al precio de pack (un botón; si dice que no, no se insiste)
function tarjetaOferta(ids, unidades) {
  if (ids.length !== 1 || ofertaRechazada || unidades >= MAX_CARRITO) return "";
  const otro = otroColor(ids[0]), extra = precioDeLaSiguiente(unidades), la = FEMENINO[otro.id];
  return `<div class="upsell">
    <div class="upsell__img">${vistas[otro.id][0].mini}</div>
    <div class="upsell__texto">
      <p class="upsell__titulo">¿Y la ${la}?</p>
      <p>${unidades === 1 ? `Por <b>${euros(extra)}</b> más te llevas las dos` : `Añádela por solo <b>${euros(extra)}</b>`} · <em>Ahorras ${euros(otro.precio - extra)}</em></p>
      <button type="button" class="upsell__boton" data-upsell="${otro.id}">+ AÑADIR LA ${la.toUpperCase()}</button>
      <button type="button" class="upsell__no" data-upsell-no>No, gracias</button>
    </div>
  </div>`;
}

$("#carritoLista").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.mas) cambiar(b.dataset.mas, 1);
  if (b.dataset.menos) cambiar(b.dataset.menos, -1);
  if (b.dataset.quitar) cambiar(b.dataset.quitar, -Infinity);
  if (b.dataset.upsell) anadir(b.dataset.upsell, 1);
  if (b.hasAttribute("data-upsell-no")) {
    ofertaRechazada = true;
    try { sessionStorage.setItem("pardoht-oferta-no", "si"); } catch (e) { /* sin almacenamiento */ }
    pintarCarrito();
  }
});

// Cerrado queda "inert": fuera de la pantalla no se puede llegar a sus botones con el tabulador
let focoAntes = null;
function abrirCarrito() {
  focoAntes = document.activeElement;
  $("#carrito").inert = false;
  $("#carrito").classList.add("abierto"); mostrarCapa(true);
  $("#cerrarCarrito").focus({ preventScroll: true });
}
function cerrarCarrito() {
  if (!$("#carrito").classList.contains("abierto")) return;
  $("#carrito").classList.remove("abierto"); mostrarCapa(false);
  $("#carrito").inert = true;
  focoAntes?.focus({ preventScroll: true });
}
function mostrarCapa(si) {
  $("#capa").classList.toggle("visible", si);
  document.body.classList.toggle("bloqueado", si);
}

$("#btnCarrito").addEventListener("click", abrirCarrito);
$("#cerrarCarrito").addEventListener("click", cerrarCarrito);
$("#capa").addEventListener("click", cerrarCarrito);
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("#bienvenida").hidden) cerrarBienvenida(); else cerrarCarrito();
});
$("#btnPagar").addEventListener("click", () => aviso("Todavía no se puede comprar. Abrimos pronto: síguenos en @pardoht"));

/* ---------- Avisos y formulario ---------- */
let temporizador;
function aviso(texto) {
  const t = $("#toast");
  t.textContent = texto;
  t.classList.add("visible");
  clearTimeout(temporizador);
  temporizador = setTimeout(() => t.classList.remove("visible"), Math.max(2200, texto.length * 65));
}

const abiertaEn = Date.now();
// Devuelve true solo si el servicio confirma que ha guardado el email
async function guardarEmail(email, origen) {
  try {
    const r = await fetch(EMAILS_URL, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, origen }),
    });
    return r.ok;
  } catch (e) { return false; }
}
$(".acceso").hidden = !EMAILS_URL;

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
$("#formAcceso").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target, email = $("#accesoEmail").value.trim();
  const error = (texto) => { $("#accesoError").textContent = texto; form.classList.toggle("error", !!texto); };

  // Antispam: un bot rellena el campo trampa o envía en menos de 3 segundos. Se le da por bueno sin guardar nada.
  if (form.web.value || Date.now() - abiertaEn < 3000) { form.hidden = true; $("#accesoOk").hidden = false; return; }

  if (!email) return error("Escribe tu email.");
  if (!EMAIL_VALIDO.test(email)) return error("Ese email no parece correcto. Revisa que tenga @ y dominio.");
  if (!$("#accesoAcepto").checked) return error("Tienes que aceptar la política de privacidad.");
  error("");
  if (!await guardarEmail(email, "acceso")) return error("No hemos podido apuntarte. Prueba otra vez.");
  form.hidden = true;
  $("#accesoOk").hidden = false;
});
$("#accesoEmail").addEventListener("input", () => { $("#accesoError").textContent = ""; $("#formAcceso").classList.remove("error"); });

/* ---------- Apariciones al hacer scroll ---------- */
const observador = new IntersectionObserver((entradas) => {
  for (const e of entradas) if (e.isIntersecting) { e.target.classList.add("visto"); observador.unobserve(e.target); }
}, { threshold: 0.15 });
document.querySelectorAll("[data-aparece]").forEach((el) => observador.observe(el));

// El lema del manifiesto crece y aparece a medida que entra en pantalla (en caligrafía no se separan letras)
const lema = $(".manifiesto__lema");
addEventListener("scroll", () => {
  const r = lema.getBoundingClientRect();
  const t = Math.min(1, Math.max(0, 1 - r.top / innerHeight));
  lema.style.transform = `scale(${0.88 + t * 0.12})`;
  lema.style.opacity = 0.25 + t * 0.75;
}, { passive: true });

/* ---------- Cookies y analítica ---------- */
// La analítica está apagada hasta tener cuenta: pon aquí el dominio de Plausible o el ID de GA4 (G-XXXX).
const ANALITICA = { plausible: "", ga4: "" };

function cargarAnalitica() {
  if (ANALITICA.plausible) {
    const s = document.createElement("script");
    s.defer = true; s.dataset.domain = ANALITICA.plausible; s.src = "https://plausible.io/js/script.js";
    document.head.appendChild(s);
  } else if (ANALITICA.ga4) {
    const s = document.createElement("script");
    s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${ANALITICA.ga4}`;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag("js", new Date()); gtag("config", ANALITICA.ga4, { anonymize_ip: true });
  }
}

const leerCookies = () => { try { return localStorage.getItem("pardoht-cookies"); } catch (e) { return null; } };
function decidirCookies(decision) {
  try { localStorage.setItem("pardoht-cookies", decision); } catch (e) { /* sin almacenamiento */ }
  $("#avisoCookies").hidden = true;
  if (decision === "aceptar") cargarAnalitica();
  ponerFlotante();
}
// El aviso de cookies espera a que se cierre la bienvenida para no amontonar ventanas
function avisoCookiesSiFalta() {
  if (!leerCookies() && $("#bienvenida").hidden) { $("#avisoCookies").hidden = false; ponerFlotante(); }
}
document.querySelectorAll("[data-cookies]").forEach((b) => b.addEventListener("click", () => decidirCookies(b.dataset.cookies)));
$("#configCookies").addEventListener("click", () => { $("#avisoCookies").hidden = false; ponerFlotante(); });
if (leerCookies() === "aceptar") cargarAnalitica();

/* ---------- Bienvenida: email a cambio del 10% (el descuento se envía por correo) ---------- */
const leerDescuento = () => { try { return localStorage.getItem("pardoht-descuento"); } catch (e) { return null; } };
const guardarDescuento = (v) => { try { localStorage.setItem("pardoht-descuento", v); } catch (e) { /* sin almacenamiento */ } };

// El botón "-10%" se queda abajo a la izquierda si se rechaza; se esconde mientras está el aviso de cookies
function ponerFlotante() {
  $("#descuentoFlotante").hidden = !EMAILS_URL || leerDescuento() !== "cerrado" || !$("#bienvenida").hidden || !$("#avisoCookies").hidden;
}
function abrirBienvenida() {
  $("#bienvenida").hidden = false;
  document.body.classList.add("bloqueado");
  ponerFlotante();
  setTimeout(() => $("#descuentoEmail").focus(), 60);
}
function cerrarBienvenida() {
  $("#bienvenida").hidden = true;
  document.body.classList.remove("bloqueado");
  if (leerDescuento() !== "suscrito") guardarDescuento("cerrado");
  ponerFlotante();
  avisoCookiesSiFalta();
}
$("#cerrarBienvenida").addEventListener("click", cerrarBienvenida);
$("#bienvenida").addEventListener("click", (e) => { if (e.target === e.currentTarget) cerrarBienvenida(); });
$("#descuentoFlotante").addEventListener("click", abrirBienvenida);

$("#formDescuento").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target, email = $("#descuentoEmail").value.trim();
  const error = (texto) => { $("#descuentoError").textContent = texto; };
  const exito = () => {
    guardarDescuento("suscrito");
    $("#bienvenidaPaso1").hidden = true;
    $("#bienvenidaPaso2").hidden = false;
  };
  // Antispam: campo trampa o envío instantáneo → se le da por bueno sin guardar nada
  if (form.web.value || Date.now() - abiertaEn < 3000) return exito();
  if (!email) return error("Please enter your email.");
  if (!EMAIL_VALIDO.test(email)) return error("That email doesn't look right.");
  error("");
  // El servicio guarda la lista y envía el 10% por correo
  if (!await guardarEmail(email, "descuento")) return error("Something went wrong. Please try again.");
  exito();
});
$("#descuentoEmail").addEventListener("input", () => { $("#descuentoError").textContent = ""; });
$("#seguirViendo").addEventListener("click", cerrarBienvenida);

/* ---------- Cuenta atrás ---------- */
function cuentaAtras() {
  const resto = FECHA_DROP - new Date();
  $("#introCuenta").hidden = !(resto > 0);
  if (!(resto > 0)) return;
  const v = { d: resto / 864e5, h: (resto / 36e5) % 24, m: (resto / 6e4) % 60, s: (resto / 1e3) % 60 };
  document.querySelectorAll("#cuenta b").forEach((b) => {
    b.textContent = String(Math.floor(v[b.dataset.u])).padStart(2, "0");
  });
}

/* ---------- Inicio ---------- */
$("#precio").textContent = euros(PRODUCTOS[0].precio);
$("#nombreModelo").textContent = NOMBRE_MODELO;
$("#anio").textContent = new Date().getFullYear();
elegirColor(colorActivo);
pintarCantidad();
pintarCarrito();
cuentaAtras();
setInterval(cuentaAtras, 1000);
// La bienvenida sale nada más entrar en cada visita (salvo si ya se apuntó);
// si se cierra, durante esa visita queda solo el círculo "-10%" para volver a abrirla
let vistaEnEstaVisita = false;
try { vistaEnEstaVisita = sessionStorage.getItem("pardoht-bienvenida") === "vista"; } catch (e) { /* sin almacenamiento */ }
if (EMAILS_URL && leerDescuento() !== "suscrito" && !vistaEnEstaVisita) {
  try { sessionStorage.setItem("pardoht-bienvenida", "vista"); } catch (e) { /* sin almacenamiento */ }
  setTimeout(abrirBienvenida, 600);
} else avisoCookiesSiFalta();
ponerFlotante();
