/* ===== PardoHT · Intro 3D ===== */
// Un único vuelo de cámara, sin cortes, controlado por el scroll:
// "Faith in me" → la gorra sale de la oscuridad → la rodea → entra por el snapback,
// la recorre por dentro, sale por debajo → visera → elige color (arrastrar para girar).

const intro = document.querySelector("#intro");
const pegajoso = document.querySelector("#introPegajoso");
const lienzo = document.querySelector("#lienzo3d");
const frase = document.querySelector("#introFrase");
const foco = document.querySelector("#introFoco");
const sombra = document.querySelector("#introSombra");
const final = document.querySelector("#introFinal");
const desliza = document.querySelector("#introDesliza");
const cuenta = document.querySelector("#introCuenta");
const barra = document.querySelector("#introBarra");
const btnGiro = document.querySelector("#btnGiro");
const svgLineas = document.querySelector("#introLineas");

// Ruta de la cámara: [progreso, posición de la cámara, punto al que mira] (coordenadas de la escena)
const RUTA = [
  [0.000, [ 0.0,  2.2, 17.0], [0,  0.00,  0.00]],
  [0.060, [-1.0,  1.8, 14.0], [0,  0.00,  0.00]],
  [0.240, [ 3.2,  1.4,  4.6], [0,  0.00,  0.00]],  // llega al centro
  [0.310, [ 2.4,  1.0,  4.4], [0,  0.05,  0.00]],
  [0.400, [ 0.0,  0.55, 4.4], [0,  0.10,  0.00]],  // 01 frontal
  [0.460, [-0.4,  0.6,  4.4], [0,  0.10,  0.00]],
  [0.540, [-4.6,  1.6,  0.2], [0,  0.10, -0.35]],  // 02 rejilla
  [0.590, [-4.4,  1.3, -1.4], [0,  0.05, -0.40]],
  [0.650, [-0.5,  0.15,-4.4], [0, -0.10, -1.40]],  // 03 snapback
  [0.690, [ 0.0,  0.0, -3.4], [0, -0.10, -1.40]],
  [0.740, [ 0.0, -0.1, -1.6], [0, -0.05,  0.00]],  // entra por la apertura
  [0.785, [ 0.0, -0.30,-0.45], [0,  0.60, -0.10]],  // 04 por dentro: mira arriba, a las cintas "faith in me"
  [0.810, [ 0.0, -0.28,-0.40], [0,  0.60, -0.05]],
  [0.840, [ 0.0, -0.75,-0.1], [0, -0.20,  0.60]],  // baja y sale por debajo
  [0.860, [ 2.6, -0.2,  0.8], [0, -0.20,  0.60]],  // se abre hacia un lado
  [0.885, [ 2.8,  1.2,  3.4], [0.2, -0.30, 0.90]], // 04 visera
  [0.920, [ 2.2,  1.4,  3.8], [0.2, -0.30, 0.90]],
  [0.970, [ 0.0,  0.8,  7.4], [0, -0.70,  0.00]],  // elige la tuya
  [1.000, [ 0.0,  0.8,  7.4], [0, -0.70,  0.00]],
];

const suave = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

function progreso() {
  const r = intro.getBoundingClientRect();
  const arriba = parseFloat(getComputedStyle(pegajoso).top) || 0;
  const recorrido = r.height - pegajoso.offsetHeight;
  return Math.min(1, Math.max(0, (arriba - r.top) / recorrido));
}

function modoSimple() {
  intro.classList.add("intro--simple");
  document.querySelector("#introSimple").innerHTML = gorraSVG(porId(colorActivo));
}

let THREE, RoomEnvironment, GLTFLoader, MeshoptDecoder, POST;
try {
  THREE = await import("three");
  ({ RoomEnvironment } = await import("three/addons/environments/RoomEnvironment.js"));
  ({ GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js"));
  ({ MeshoptDecoder } = await import("three/addons/libs/meshopt_decoder.module.js"));
  // Postproceso (oclusión ambiental); si no carga, la intro funciona igual sin él
  POST = await Promise.all([
    import("three/addons/postprocessing/EffectComposer.js"),
    import("three/addons/postprocessing/RenderPass.js"),
    import("three/addons/postprocessing/GTAOPass.js"),
    import("three/addons/postprocessing/OutputPass.js"),
  ]).catch(() => null);
  await iniciar();
} catch (e) {
  console.warn("Intro 3D no disponible:", e);
  modoSimple();
}

async function iniciar() {
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const escena = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camara = new THREE.PerspectiveCamera(30, 1, 0.05, 60);

  const luz = new THREE.DirectionalLight(0xffffff, 2.2);
  luz.position.set(-3, 4, 5);
  luz.castShadow = true;
  luz.shadow.mapSize.set(2048, 2048);
  Object.assign(luz.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 0.5, far: 16 });
  luz.shadow.bias = -0.0004;
  luz.shadow.normalBias = 0.03;
  luz.shadow.radius = 5;
  const contraluz = new THREE.DirectionalLight(0xf3d2e2, 2.2);
  contraluz.position.set(3, 2, -4);
  // Linterna: sigue al ratón y saca el brillo del terciopelo (y alumbra el interior)
  const linterna = new THREE.PointLight(0xffe3f0, 0, 7, 1.6);
  // Luz interior: solo se enciende cuando la cámara vuela por dentro de la gorra
  const luzInterior = new THREE.PointLight(0xffd6e8, 0, 2.5, 1.5);
  luzInterior.position.set(0, 0.0, -0.3);
  escena.add(luz, contraluz, linterna, luzInterior, new THREE.HemisphereLight(0xffffff, 0x4a2a3a, 0.7));

  // Recortes suaves (pelo, rejilla, bordados): el borde se reparte entre las muestras y el alfa nunca baja donde hay algo detrás
  const BORDE = {
    alphaToCoverage: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor,
    blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  };

  /* ---------- Texturas dibujadas en canvas ---------- */
  const textura = (w, h, dibuja) => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    dibuja(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  };

  // Grano del terciopelo
  const grano = (x, w, h) => {
    const img = x.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = 0.88 + Math.random() * 0.12;
      img.data[i] *= n; img.data[i + 1] *= n; img.data[i + 2] *= n;
    }
    x.putImageData(img, 0, 0);
  };

  const linea = (x, x1, y1, x2, y2) => { x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke(); };

  // Modelo hecho en Blender (herramientas/gorra_blender.py): ya viene en las medidas de la escena, con la copa de radio 1
  const modelo = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("3d/gorra.glb");
  const pieza = {};
  modelo.scene.updateMatrixWorld(true);
  modelo.scene.traverse((o) => {
    if (!o.isMesh) return;
    // El archivo va comprimido: aquí se deshace la escala y todo queda en coordenadas de la gorra
    const g = o.geometry, pos = g.attributes.position;
    const nueva = new Float32Array(pos.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).toArray(nueva, i * 3);
    g.setAttribute("position", new THREE.BufferAttribute(nueva, 3));
    g.computeBoundingSphere(); g.computeBoundingBox();
    pieza[o.name] = g;
  });

  // Fuentes del bordado "PARDO" y de la cinta interior
  if (document.fonts) {
    await Promise.all([
      document.fonts.load("140px Sacramento", "PARDO"),
      document.fonts.load('600 24px "Dancing Script"'),
    ]).catch(() => {});
  }

  // Rejilla: punto de red con agujeros en tresbolillo. La loseta mide PASO de ancho y se repite por toda la copa.
  const PASO = 0.035;
  const hilosRed = (x, w, h, color, grosor) => {
    x.strokeStyle = color; x.lineWidth = grosor; x.lineJoin = "round";
    // Cada fila es un hilo en zigzag; entre fila y fila se tocan en los nudos y dejan el agujero
    for (let f = -1; f < 4; f++) {
      const y0 = f * h / 2, s = f & 1 ? 1 : -1;
      x.beginPath();
      for (let k = -1; k <= 5; k++) {
        const y = y0 + (k & 1 ? s : -s) * h * 0.125;
        x.lineTo(k * w / 2 - w * 0.13, y); x.lineTo(k * w / 2 + w * 0.13, y);
      }
      x.stroke();
    }
  };
  const repetida = (t, rx, ry = rx) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
  const alfaRed = repetida(textura(256, 256, (x, w, h) => { x.fillStyle = "#000"; x.fillRect(0, 0, w, h); hilosRed(x, w, h, "#fff", 50); }), 1 / PASO);
  const relieveRed = repetida(textura(256, 256, (x, w, h) => {
    x.fillStyle = "#000"; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 10; k++) hilosRed(x, w, h, `rgb(${40 + 21 * k},${40 + 21 * k},${40 + 21 * k})`, 50 - 4.6 * k);
  }), 1 / PASO);
  // Donde la rejilla va doblada (costuras) se ve el mismo punto, tupido
  const mapaTupido = repetida(textura(256, 256, (x, w, h) => { x.fillStyle = "#a8a8a8"; x.fillRect(0, 0, w, h); hilosRed(x, w, h, "#fff", 66); }), 1 / PASO, 0.09 / PASO);
  mapaTupido.colorSpace = THREE.SRGBColorSpace;

  // Tejido de sarga para el forro, la badana, las cintas y el bajo de la visera
  const sarga = textura(128, 128, (x, w, h) => {
    x.fillStyle = "#9a9a9a"; x.fillRect(0, 0, w, h);
    x.lineWidth = 7;
    for (let k = -8; k < 16; k++) { x.strokeStyle = "#fff"; linea(x, k * 16, h + 4, k * 16 + h + 8, -4); }
    grano(x, w, h);
  });
  const tejido = (rx, ry) => { const t = repetida(sarga.clone(), rx, ry); t.needsUpdate = true; return t; };

  // Cinta interior: «faith in me» repetido a lo largo
  const texCinta = (fondo, tinta) => {
    const t = textura(1024, 200, (x, w, h) => {
      x.fillStyle = fondo; x.fillRect(0, 0, w, h);
      grano(x, w, h);
      x.fillStyle = tinta;
      x.font = '600 150px "Dancing Script", cursive';
      x.textAlign = "center"; x.textBaseline = "middle";
      const ancho = x.measureText("faith in me").width;
      x.translate(w / 2, h / 2 - 4); x.scale(740 / ancho, 0.92);
      x.fillText("faith in me", 0, 0);
    });
    t.wrapS = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const cintas = Object.fromEntries(PRODUCTOS.map((p) => [p.id, texCinta(p.cinta, p.tinta)]));

  // Logo bordado centrado en el frontal (se tiñe en el tono de la gorra)
  const cargar = (src) => new Promise((ok, mal) => {
    const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src;
  });
  const imgLogo = await cargar("img/logo-blanco.png");

  // Bordado en relieve: silueta (recorte), altura suavizada (relieve) y puntadas satinadas (hilo)
  const engordar = (x, dibuja, grosor) => {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) { x.save(); x.translate(Math.cos(a) * grosor, Math.sin(a) * grosor); dibuja(x); x.restore(); }
    dibuja(x);
  };
  function texturasBordado(w, h, dibuja, grosor, rizado = false) {
    const fondo = (x) => { x.fillStyle = "#000"; x.fillRect(0, 0, w, h); x.fillStyle = x.strokeStyle = "#fff"; };
    const silueta = textura(w, h, (x) => { fondo(x); engordar(x, dibuja, grosor); });
    const altura = textura(w, h, (x) => { fondo(x); x.filter = `blur(${grosor + 1}px)`; engordar(x, dibuja, grosor); });
    // Ribete: un anillo alrededor de la silueta, más oscuro, como el borde de un bordado satinado
    const anillo = document.createElement("canvas");
    anillo.width = w; anillo.height = h;
    const a = anillo.getContext("2d");
    a.fillStyle = a.strokeStyle = "#fff";
    engordar(a, dibuja, grosor + 4);
    a.globalCompositeOperation = "destination-out";
    engordar(a, dibuja, Math.max(0, grosor - 1));
    const puntadas = textura(w, h, (x) => {
      x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
      x.strokeStyle = "rgba(0,0,0,.3)"; x.lineWidth = 1.5;
      if (rizado) {
        // Hilo rizado: filas de bucles pequeños que se montan unos sobre otros
        for (let y = 0; y < h + 6; y += 5) for (let k = (y / 5) % 2 * 3; k < w; k += 6) {
          x.beginPath(); x.arc(k, y, 3.2, 0, Math.PI * 1.6); x.stroke();
        }
      } else {
        for (let k = -h; k < w; k += 5) linea(x, k, h, k + h, 0);  // hilos en diagonal, como un satinado
      }
      grano(x, w, h);
      x.globalCompositeOperation = "multiply";
      x.filter = "brightness(0.55)";
      x.drawImage(anillo, 0, 0);
    });
    puntadas.colorSpace = THREE.SRGBColorSpace;
    return { silueta, altura, puntadas };
  }
  const materialBordado = (t, relieve) => new THREE.MeshPhysicalMaterial({
    map: t.puntadas, bumpMap: t.altura, bumpScale: 4,  // el relieve sombrea los bordes de cada letra
    alphaMap: t.silueta, alphaTest: 0.5, ...BORDE,
    displacementMap: t.altura, displacementScale: relieve,
    roughness: 0.5, specularIntensity: 0.6, sheen: 0.5, sheenRoughness: 0.3,
    anisotropy: 0.8, anisotropyRotation: Math.PI / 4,  // brillo alargado del hilo satinado
  });

  // "PARDO" en la rejilla del lateral derecho, como en la gorra real: mayúsculas manuscritas de un solo trazo
  // (P, R y D con lazo, O redonda), bordadas con un hilo grueso, separadas y siguiendo el borde de abajo.
  // El parche cubre 60° × 36° de copa: en el lienzo (2048 × 1024) un grado de vuelta ocupa 1,28 veces uno de altura.
  const texPardo = texturasBordado(2048, 1024, (x) => {
    x.save();
    x.translate(1150, 720); x.scale(1.28, 1); x.rotate(-0.12);
    // Tamaño de letra para que la palabra mida 1350 px (1730 en el lienzo); el hilo, en proporción
    const fuente = (tam) => { x.font = `${tam}px Sacramento, "Brush Script MT", cursive`; x.letterSpacing = `${tam * 0.12}px`; };
    fuente(200);
    const tam = 200 * 1350 / x.measureText("PARDO").width;
    fuente(tam);
    x.textAlign = "center"; x.textBaseline = "middle";
    x.lineWidth = tam * 0.065; x.lineJoin = x.lineCap = "round";
    x.fillText("PARDO", 0, 0); x.strokeText("PARDO", 0, 0);
    x.restore();
  }, 2);

  // Logo hundido y bordado: el monograma está prensado en el pelo y bordado en el fondo. Alrededor de las letras,
  // un surco donde el pelo se abre casi hasta la base; en las letras no queda pelo, solo el hilo. Blanco = pelo entero.
  const siluetaLogo = (grosor, color) => {
    const c = document.createElement("canvas");
    c.width = 2048; c.height = 1024;
    const x = c.getContext("2d");
    const logo = (dx, dy) => x.drawImage(imgLogo, 684 + dx, 566 + dy, 680, 371);
    for (let d = 2; d <= grosor; d += 2) for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) logo(Math.cos(a) * d, Math.sin(a) * d);
    logo(0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = color; x.fillRect(0, 0, 2048, 1024);
    return c;
  };
  const relieveLogo = textura(2048, 1024, (x, w, h) => {
    x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
    x.filter = "blur(4px)"; x.drawImage(siluetaLogo(16, "#0c0c0c"), 0, 0);  // surco: el pelo se abre alrededor
    x.filter = "none"; x.drawImage(siluetaLogo(2, "#000"), 0, 0);           // letras: sin pelo, solo el hilo, tan finas como el logo
  });
  // El hilo del logo: misma silueta que las letras del relieve (el parche frontal mide 1024 × 768), con el trazo fino del logo
  const texLogoBordado = texturasBordado(1024, 768, (x) => x.drawImage(imgLogo, 57, 56, 911, 659), 1, true);

  /* ---------- Materiales ---------- */
  const blanco = new THREE.Color("#ffffff");
  const mate = (o) => new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true, ...o });  // vertexColors: sombras de contacto de Blender
  const tela = mate();  // la piel de debajo del pelo
  const forro = mate({ bumpMap: tejido(26, 26), bumpScale: 0.6 });
  const badana = mate({ bumpMap: tejido(8, 5), bumpScale: 0.8 });
  const bajoVisera = mate({ bumpMap: tejido(10, 10), bumpScale: 0.6 });
  const ribete = mate({ bumpMap: tejido(20, 2), bumpScale: 0.8, side: THREE.DoubleSide });
  const cinta = mate({ roughness: 0.8 });
  const rejilla = new THREE.MeshStandardMaterial({
    alphaMap: alfaRed, alphaTest: 0.5, bumpMap: relieveRed, bumpScale: 2.5, roughness: 0.55, side: THREE.DoubleSide, ...BORDE,
  });
  const costura = new THREE.MeshStandardMaterial({ map: mapaTupido, bumpMap: mapaTupido, bumpScale: 2, roughness: 0.65, side: THREE.DoubleSide });
  const hilo = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const plastico = new THREE.MeshPhysicalMaterial({ roughness: 0.32, clearcoat: 0.35, clearcoatRoughness: 0.3 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xe4e4ea, metalness: 0.8, roughness: 0.28, envMapIntensity: 1.6 });
  const bordadoPardo = materialBordado(texPardo, 0.012);
  const bordadoLogo = materialBordado(texLogoBordado, 0.002);

  /* ---------- Pelo: hebras de verdad ---------- */
  // Cada hebra es una tira fina que nace en la piel, se curva hacia donde marca el peinado hecho en Blender (_COMB)
  // y mira siempre a la cámara. Se dibujan todas de una vez (instancias).
  const LARGO_PELO = 0.12;
  const movilPelo = matchMedia("(pointer: coarse)").matches || Math.min(innerWidth, innerHeight) < 600;
  const HEBRAS = movilPelo ? 80000 : 220000;
  const TRAMOS = 3;
  const hebraUni = {
    tiempo: { value: 0 }, ojoLocal: { value: new THREE.Vector3() }, grosor: { value: movilPelo ? 0.0068 : 0.0043 }, pixel: { value: 0.001 },
    raiz: { value: new THREE.Color() }, punta: { value: new THREE.Color() }, brillo: { value: new THREE.Color() },
    luzPelo: { value: new THREE.Vector3() }, luzPelo2: { value: new THREE.Vector3() },
  };

  // Altura del pelo en el logo: 0 = letra, 1 = pelo entero
  const lienzoLogo = relieveLogo.image, datosLogo = lienzoLogo.getContext("2d").getImageData(0, 0, 2048, 1024).data;
  const alturaLogo = (u, v) => {
    const i = Math.min(2047, Math.max(0, Math.round(u * 2047))), j = Math.min(1023, Math.max(0, Math.round((1 - v) * 1023)));
    return datosLogo[(j * 2048 + i) * 4] / 255;
  };

  // Azar repetible: la gorra sale igual en cada visita
  let semilla = 7;
  const azar = () => { semilla = (semilla * 1664525 + 1013904223) >>> 0; return semilla / 4294967296; };
  const picado = (a, b, c) => { const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return n - Math.floor(n); };
  const oleaje = (p, k) => Math.sin(p.x * 5.1 + k) * Math.cos(p.y * 4.3 - k * 1.7) + 0.6 * Math.sin(p.z * 9.7 + p.x * 7.3 + k * 2.1);

  async function plantar(lista) {
    // Reparto por superficie: cuántas hebras le tocan a cada triángulo
    const areas = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    let total = 0;
    for (const { g, densidad } of lista) {
      const ix = g.index.array, pos = g.attributes.position;
      for (let t = 0; t < ix.length; t += 3) {
        a.fromBufferAttribute(pos, ix[t]); b.fromBufferAttribute(pos, ix[t + 1]); c.fromBufferAttribute(pos, ix[t + 2]);
        total += b.sub(a).cross(c.sub(a)).length() * densidad;
        areas.push(total);
      }
    }
    const raices = new Float32Array(HEBRAS * 3), normales = new Float32Array(HEBRAS * 3), puntas = new Float32Array(HEBRAS * 3), datos = new Float32Array(HEBRAS * 4);
    const desde = []; let acum = 0;
    for (const l of lista) { desde.push(acum); acum += l.g.index.count / 3; }
    const P = new THREE.Vector3(), N = new THREE.Vector3(), D = new THREE.Vector3(), Q = new THREE.Vector3(), M = new THREE.Vector3();
    const GRUPO = 0.052, centros = new Map();
    const centro = (i, j, k) => {
      const clave = (i + 64) * 16384 + (j + 64) * 128 + k + 64;
      let c = centros.get(clave);
      if (!c) centros.set(clave, c = new THREE.Vector3((i + picado(i, j, k)) * GRUPO, (j + picado(j, k, i)) * GRUPO, (k + picado(k, i, j)) * GRUPO));
      return c;
    };
    let n = 0, pausa = performance.now();
    for (let intento = 0; n < HEBRAS && intento < HEBRAS * 1.6; intento++) {
      // Por tandas, para no congelar la página mientras se prepara
      if (intento % 2000 === 0 && performance.now() - pausa > 12) { await new Promise((ok) => setTimeout(ok)); pausa = performance.now(); }
      const x = azar() * total;
      let lo = 0, hi = areas.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (areas[m] < x) lo = m + 1; else hi = m; }
      let k = lista.length - 1; while (lo < desde[k]) k--;
      const { g, logo } = lista[k], at = g.attributes, ix = g.index.array, t = (lo - desde[k]) * 3;
      let p = azar(), q = azar(); if (p + q > 1) { p = 1 - p; q = 1 - q; }
      const w = [1 - p - q, p, q], mezclar = (atr, fn) => w[0] * atr[fn](ix[t]) + w[1] * atr[fn](ix[t + 1]) + w[2] * atr[fn](ix[t + 2]);
      P.set(mezclar(at.position, "getX"), mezclar(at.position, "getY"), mezclar(at.position, "getZ"));
      N.set(mezclar(at.normal, "getX"), mezclar(at.normal, "getY"), mezclar(at.normal, "getZ")).normalize();
      D.set(mezclar(at._comb, "getX"), mezclar(at._comb, "getY"), mezclar(at._comb, "getZ")).normalize();
      let largo = mezclar(at._largo, "getX") * LARGO_PELO * (0.72 + 0.4 * azar());
      let hueco = 1;
      if (logo) {
        const u = mezclar(at.uv, "getX"), v = mezclar(at.uv, "getY");
        hueco = alturaLogo(u, v);
        if (hueco < 0.03) continue;                         // sobre las letras no nace pelo
        // Ni cae encima: la hebra se queda corta si más abajo hay una letra
        for (let s = 1; s <= 6; s++) if (alturaLogo(u, v - s * 0.011) < 0.03) { largo *= 0.24 + 0.12 * s; break; }
        largo *= 0.35 + 0.65 * hueco;
      }
      // Mechones: las puntas se juntan hacia el centro de su grupo
      let mejor = 1e9;
      const ci = Math.floor(P.x / GRUPO), cj = Math.floor(P.y / GRUPO), ck = Math.floor(P.z / GRUPO);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) {
        const c = centro(ci + i, cj + j, ck + l), d = c.distanceToSquared(P); if (d < mejor) { mejor = d; M.copy(c); }
      }
      M.sub(P); M.addScaledVector(N, -M.dot(N));
      const lado = Q.crossVectors(N, D);
      D.addScaledVector(lado, 0.16 * oleaje(P, 1.3) + 0.34 * (azar() - 0.5)).normalize();
      const alza = 0.40 + 0.10 * oleaje(P, 4.2) + 0.22 * (azar() - 0.5);
      // Punta de la hebra respecto a la raíz
      D.multiplyScalar(largo * 0.88).addScaledVector(N, largo * alza).addScaledVector(M, 0.28 * largo / LARGO_PELO);
      P.toArray(raices, n * 3); N.toArray(normales, n * 3); D.toArray(puntas, n * 3);
      const sombra = at.color ? mezclar(at.color, "getX") : 1;
      datos.set([azar(), 0.5 + 0.5 * Math.max(-1, Math.min(1, oleaje(P, 2.6))), sombra * (0.3 + 0.7 * hueco), largo], n * 4);
      n++;
    }
    const tira = new THREE.InstancedBufferGeometry();
    const vert = [], idx = [];
    for (let i = 0; i < TRAMOS; i++) vert.push(-1, i / TRAMOS, 0, 1, i / TRAMOS, 0);
    vert.push(0, 1, 0);
    for (let i = 0; i < TRAMOS - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const u = (TRAMOS - 1) * 2; idx.push(u, u + 1, u + 2);
    tira.setAttribute("position", new THREE.Float32BufferAttribute(vert, 3));
    tira.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(vert.length).fill(0.577), 3));
    tira.setIndex(idx);
    const inst = (nombre, arr, t) => tira.setAttribute(nombre, new THREE.InstancedBufferAttribute(arr.subarray(0, n * t), t));
    inst("raizPos", raices, 3); inst("raizNor", normales, 3); inst("puntaDir", puntas, 3); inst("hebra", datos, 4);
    tira.instanceCount = n;
    return tira;
  }

  const materialHebra = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.55, side: THREE.DoubleSide });
  materialHebra.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, hebraUni);
    sh.vertexShader = `
      attribute vec3 raizPos, raizNor, puntaDir; attribute vec4 hebra;
      uniform float tiempo, grosor, pixel; uniform vec3 ojoLocal;
      varying float vT; varying vec4 vHebra; varying vec3 vTang;
      ` + sh.vertexShader
      .replace("#include <beginnormal_vertex>", `
      float t = position.y;
      float alto = dot(puntaDir, raizNor);
      vec3 caida = puntaDir - raizNor * alto;
      // Sube primero y se tumba después
      vec3 eje = raizPos + raizNor * alto * (1.7 * t - 0.7 * t * t) + caida * (0.35 * t + 0.65 * t * t);
      vec3 tang = normalize(raizNor * alto * (1.7 - 1.4 * t) + caida * (0.35 + 1.3 * t));
      eje.x += sin(tiempo * 1.4 + raizPos.y * 5.0 + hebra.x * 1.5) * 0.0045 * t * t;
      vec3 ojo = ojoLocal - eje;
      float lejos = length(ojo); ojo /= lejos;
      vec3 costado = normalize(cross(tang, ojo));
      // Nunca más fina que un píxel: así no parpadea
      float ancho = max(grosor * (0.7 + 0.6 * hebra.x), pixel * lejos) * (1.0 - 0.75 * t * t) * 0.5;
      vec3 redonda = normalize(cross(costado, tang));
      vec3 objectNormal = normalize(raizNor * 1.0 + redonda * 0.55 + costado * (position.x * 0.35 + (hebra.x - 0.5) * 0.5));
      vT = t; vHebra = hebra; vTang = normalize(normalMatrix * tang);`)
      .replace("#include <begin_vertex>", "vec3 transformed = eje + costado * position.x * ancho;\n      // Las hebras de la cara de atrás no se ven: se quitan antes de dibujarlas\n      if (dot(raizNor, normalize(ojoLocal - raizPos)) < -0.45) transformed = raizPos;");
    sh.fragmentShader = `
      uniform vec3 raiz, punta, brillo, luzPelo, luzPelo2;
      varying float vT; varying vec4 vHebra; varying vec3 vTang;
      ` + sh.fragmentShader
      .replace("#include <color_fragment>", `
      float tono = 0.62 + 0.66 * vHebra.x * vHebra.x + 0.22 * (vHebra.y - 0.5);
      diffuseColor.rgb = mix(raiz, punta, smoothstep(0.0, 0.85, vT)) * tono * mix(vHebra.z, 1.0, 0.35 * vT);`)
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal = normalize(vNormal);")
      .replace("#include <opaque_fragment>", `
      // Brillo de pelo: una banda a lo largo de la hebra, no un punto
      vec3 T = normalize(vTang + normalize(vNormal) * (vHebra.x - 0.5) * 0.35), V = normalize(vViewPosition);
      float b1 = dot(T, normalize(luzPelo + V)), b2 = dot(T, normalize(luzPelo2 + V));
      float banda = pow(max(0.0, 1.0 - b1 * b1), 18.0) * max(0.0, dot(normal, luzPelo) + 0.25) + 0.7 * pow(max(0.0, 1.0 - b2 * b2), 18.0) * max(0.0, dot(normal, luzPelo2) + 0.1);
      outgoingLight += brillo * banda * vT * vHebra.z * (0.4 + 0.9 * vHebra.x);
      #include <opaque_fragment>`);
  };

  function pintar(p) {
    const pelo = new THREE.Color(p.hex), negra = p.id === "negro";
    tela.color.copy(pelo).multiplyScalar(negra ? 0.3 : 0.25);
    hebraUni.raiz.value.copy(pelo).multiplyScalar(negra ? 0.25 : 0.2);
    hebraUni.punta.value.copy(pelo).multiplyScalar(negra ? 0.9 : 0.74);
    hebraUni.brillo.value.copy(negra ? new THREE.Color("#5c595b") : pelo.clone().lerp(blanco, 0.45)).multiplyScalar(negra ? 0.7 : 0.2);
    // Logo bordado en el tono de la gorra; en la negra, un hilo negro con brillo para que se lea
    bordadoLogo.color.copy(negra ? new THREE.Color("#2b2a2b") : pelo.clone().multiplyScalar(0.5));
    bordadoLogo.sheenColor.copy(negra ? new THREE.Color("#8f8c8e") : pelo.clone().lerp(blanco, 0.2));
    bordadoLogo.sheen = negra ? 1 : 0.3;
    bordadoLogo.roughness = negra ? 0.42 : 0.6;
    bordadoPardo.color.set(p.hilo).lerp(new THREE.Color("#ffd3de"), negra ? 0 : 0.45); bordadoPardo.sheenColor.copy(bordadoPardo.color);
    rejilla.color.set(p.rejilla);
    costura.color.set(p.rejilla);
    ribete.color.set(p.rejilla).multiplyScalar(0.95);
    hilo.color.set(p.rejilla).multiplyScalar(negra ? 1.6 : 1.05);
    plastico.color.set(p.rejilla).multiplyScalar(0.95);
    forro.color.set(p.forro);
    badana.color.set(p.forro).multiplyScalar(0.92);
    bajoVisera.color.set(p.forro).multiplyScalar(0.95);
    cinta.map = cintas[p.id];
    cinta.needsUpdate = true;
  }

  /* ---------- Modelo de la gorra ---------- */
  const gorra = new THREE.Group();
  const poner = (nombre, mat, proyecta = true) => {
    const m = new THREE.Mesh(pieza[nombre], mat);
    m.castShadow = proyecta; m.receiveShadow = true;
    gorra.add(m);
    return m;
  };
  poner("frente", tela); poner("visera", tela); poner("boton", tela);
  poner("forro", forro, false); poner("visera_bajo", bajoVisera); poner("badana", badana, false); poner("cintas", cinta, false);
  poner("rejilla", rejilla); poner("rejilla_doble", rejilla, false); poner("costuras", costura); poner("ribetes", ribete);
  poner("puntadas", hilo, false); poner("cierre", plastico); poner("remache", metal, false);
  poner("bordado_pardo", bordadoPardo); poner("bordado_logo", bordadoLogo, false);

  const pelaje = new THREE.Mesh(await plantar([
    { g: pieza.frente, densidad: 1, logo: true }, { g: pieza.visera, densidad: 1 }, { g: pieza.boton, densidad: 1.5 },
  ]), materialHebra);
  pelaje.receiveShadow = true; pelaje.frustumCulled = false; pelaje.userData.pelo = true;
  gorra.add(pelaje);

  // Punto de la copa a partir de la vuelta y la altura, en grados (para colocar las notas)
  const enCopa = (phi, theta, r = 1) => {
    const f = phi * Math.PI / 180, t = theta * Math.PI / 180;
    const x = -Math.cos(f) * Math.sin(t), y = Math.cos(t), z = Math.sin(f) * Math.sin(t), medio = y * (1 - y);
    return new THREE.Vector3(x * (1 + 0.12 * medio) * r * 0.97, Math.pow(y, 0.8) * (1 + 0.1 * z) * r * 1.12, z * (1 + 0.4 * Math.max(0, z) * medio) * r * 1.08);
  };

  // Jerarquía: flotación → inclinación → giro → gorra centrada
  gorra.position.set(0, -0.42, -0.35);
  const giro = new THREE.Group(); giro.add(gorra);
  const inclinacion = new THREE.Group(); inclinacion.add(giro);
  const pivote = new THREE.Group(); pivote.add(inclinacion);
  escena.add(pivote);

  /* ---------- Puntos de anclaje de las notas (coordenadas de la gorra) ---------- */
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const anclas = {
    logo:    { pos: enCopa(90, 60, 1.08), normal: V(0, 0.5, 0.87).normalize() },
    rejilla: { pos: enCopa(-8, 72),         normal: V(-0.9, 0.3, 0.2).normalize() },
    cierre:  { pos: V(-0.03, 0.09, -1.1), normal: V(0, 0, -1) },
    dentro:  { pos: enCopa(90, 40, 0.99),   normal: V(0, -0.7, -0.7).normalize() },
    visera:  { pos: V(0.32, -0.02, 1.68), normal: V(0, 1, 0.15).normalize() },
  };

  const NS = "http://www.w3.org/2000/svg";
  const notas = [...document.querySelectorAll(".nota")].map((el) => {
    const g = document.createElementNS(NS, "g");
    g.innerHTML = `<path/><circle class="onda" r="10"/><circle class="punto" r="3.5"/>`;
    svgLineas.appendChild(g);
    return {
      el, g, path: g.querySelector("path"), circulos: g.querySelectorAll("circle"),
      ancla: anclas[el.dataset.ancla], desde: +el.dataset.desde, hasta: +el.dataset.hasta,
    };
  });

  const enMundo = new THREE.Vector3(), normalMundo = new THREE.Vector3(), haciaCamara = new THREE.Vector3();
  const giroMundo = new THREE.Quaternion();

  // Dónde va cada nota para no pisar la gorra: se mira qué ancho ocupa la gorra mientras la nota está a la vista
  // y se elige el lado con hueco. Si no cabe en ninguno (primeros planos), la nota lleva un fondo para que se lea.
  const puntosGorra = ["frente", "visera", "rejilla", "boton"].flatMap((nombre) => {
    const pos = pieza[nombre].attributes.position, paso = Math.ceil(pos.count / 260);
    return Array.from({ length: Math.floor(pos.count / paso) }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i * paso).multiplyScalar(1.05));
  });
  let sitios = null;
  function buscarSitios(w, h) {
    const cam = camara.clone(), v = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3();
    cam.fov = 30; cam.updateProjectionMatrix();
    const enPantalla = (q) => { v.copy(q).add(gorra.position).project(cam); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h, v.z]; };
    const margen = Math.max(24, w * 0.05);
    sitios = notas.map((n) => {
      if (n.el.dataset.ancla === "dentro") return { lado: 1, encima: true };
      const ancho = n.el.offsetWidth, alto = n.el.offsetHeight;
      let izq = w, der = w, abajo = h, cerca = 0;
      for (const k of [0.25, 0.5, 0.75]) {
        encuadre(n.desde + (n.hasta - n.desde) * k, c, m);
        cam.position.copy(c); cam.lookAt(m); cam.updateMatrixWorld();
        const [sx, sy] = enPantalla(n.ancla.pos);
        const ly = Math.min(h - 170, Math.max(24, sy - 90));
        cerca += sx - w / 2;
        for (const q of puntosGorra) {
          const [x, y, z] = enPantalla(q);
          if (z > 1) continue;
          abajo = Math.min(abajo, h - y);
          if (y > ly - 20 && y < ly + alto + 20) { izq = Math.min(izq, x); der = Math.min(der, w - x); }
        }
      }
      if (estrecho) return { encima: abajo < alto + 40 };
      const cabe = (libre) => libre > margen + ancho + 20;
      const prefiere = cerca >= 0 ? 1 : -1, libre = { 1: der, [-1]: izq };
      const lado = cabe(libre[prefiere]) ? prefiere : libre[1] > libre[-1] ? 1 : -1;
      return { lado, encima: !cabe(libre[lado]) };
    });
  }

  function pintarNotas(p, w, h) {
    if (!sitios) buscarSitios(w, h);
    gorra.getWorldQuaternion(giroMundo);
    for (const [i, n] of notas.entries()) {
      enMundo.copy(n.ancla.pos);
      gorra.localToWorld(enMundo);
      normalMundo.copy(n.ancla.normal).applyQuaternion(giroMundo);
      haciaCamara.copy(camara.position).sub(enMundo).normalize();
      const deCara = n.ancla === anclas.dentro ? 1 : suave((normalMundo.dot(haciaCamara) - 0.05) / 0.25);
      const o = Math.min(suave((p - n.desde) / 0.03), 1 - suave((p - n.hasta + 0.03) / 0.03)) * deCara;

      n.el.style.opacity = o;
      n.g.style.opacity = o;
      if (o < 0.01) continue;

      const v = enMundo.clone().project(camara);
      const sx = (v.x + 1) / 2 * w, sy = (1 - v.y) / 2 * h;
      let d, lx, ly, largo;
      n.el.classList.toggle("encima", !movil && sitios[i].encima);

      if (movil) {
        // Nota abajo, línea vertical desde el punto; deja sitio al círculo "-10%" si está a la vista
        const reserva = document.querySelector("#descuentoFlotante")?.hidden === false ? 66 : 0;
        n.el.style.width = `${w - 32 - reserva}px`;
        n.el.classList.remove("derecha");  // puede venir de la vista ancha al girar el móvil
        lx = 16 + reserva;
        ly = h - 30 - n.el.offsetHeight;
        d = `M${sx} ${sy} L${sx} ${ly - 14}`;
        largo = Math.abs(ly - 14 - sy);
      } else if (estrecho) {
        // Ventana estrecha: a los lados no hay sitio, la nota va debajo de la gorra, a la altura del punto
        n.el.style.width = "";
        n.el.classList.remove("derecha");
        const ancho = n.el.offsetWidth;
        lx = n.ancla === anclas.dentro ? w - ancho - 48 : Math.min(w - ancho - 24, Math.max(24, sx - ancho / 2));  // dentro, a un lado de la cinta central
        ly = h - 30 - n.el.offsetHeight;
        d = `M${sx} ${sy} L${sx} ${ly - 14}`;
        largo = Math.abs(ly - 14 - sy);
      } else {
        // Nota en la columna del lado donde hay hueco, fuera de la gorra
        n.el.style.width = "";
        const lado = sitios[i].lado;
        const ancho = n.el.offsetWidth, margen = Math.max(24, w * 0.05);
        n.el.classList.toggle("derecha", lado < 0);
        lx = lado > 0 ? w - margen - ancho : margen;
        ly = Math.min(h - 170, Math.max(24, sy - 90));
        const lineaY = ly + 30, codoX = sx + lado * 40;
        const finX = lado > 0 ? lx - 18 : lx + ancho + 18;
        d = `M${sx} ${sy} L${codoX} ${lineaY} L${finX} ${lineaY}`;
        largo = Math.hypot(40, lineaY - sy) + Math.abs(finX - codoX);
      }

      n.path.setAttribute("d", d);
      n.path.style.strokeDasharray = largo;
      n.path.style.strokeDashoffset = largo * (1 - o);
      for (const c of n.circulos) { c.setAttribute("cx", sx); c.setAttribute("cy", sy); }
      n.el.style.transform = `translate(${lx}px, ${ly + (1 - o) * 14}px)`;
    }
  }

  // Con la gorra negra, el fondo se oscurece detrás del «PARDO» mientras se enseña la rejilla, y sigue a la gorra
  function pintarSombra(p, w, h) {
    const o = suave((p - 0.45) / 0.05) * (1 - suave((p - 0.585) / 0.035));
    sombra.style.opacity = o;
    if (!o) return;
    const v = gorra.localToWorld(tmp.copy(anclas.rejilla.pos));
    const unidad = h / (2 * Math.tan(camara.fov * Math.PI / 360) * camara.position.distanceTo(v));  // píxeles que mide 1 en la gorra
    v.project(camara);
    sombra.style.setProperty("--x", `${(v.x + 1) / 2 * w}px`);
    sombra.style.setProperty("--y", `${(1 - v.y) / 2 * h}px`);
    sombra.style.setProperty("--rx", `${unidad * 1.12}px`);
    sombra.style.setProperty("--ry", `${unidad * 0.85}px`);
  }

  /* ---------- Oclusión ambiental: sombras de contacto en uniones y pliegues ---------- */
  let composer = null;
  if (POST) {
    const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { OutputPass }] = POST;
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));  // 4 muestras: bordes suaves
    composer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    composer.addPass(new RenderPass(escena, camara));
    const ao = new GTAOPass(escena, camara, 1, 1);
    ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1, scale: 1.2, samples: 16 });
    ao.blendIntensity = 0.85;
    // El pelo no entra en el cálculo de sombras de contacto: ya trae las suyas y dibujarlo dos veces es caro
    const ver = ao.overrideVisibility.bind(ao), dejar = ao.restoreVisibility.bind(ao);
    ao.overrideVisibility = () => { ver(); escena.traverse((o) => { if (o.userData.pelo) { o.userData.v = o.visible; o.visible = false; } }); };
    ao.restoreVisibility = () => { dejar(); escena.traverse((o) => { if (o.userData.pelo) o.visible = o.userData.v; }); };
    composer.addPass(ao);
    const salida = new OutputPass();
    // El lienzo es transparente: en los bordes suavizados hay que corregir el tono sin el alfa y volver a aplicarlo;
    // si no, el contorno queda más claro que la gorra y se ve dentado.
    const sh = salida.material;
    const antes = "gl_FragColor = texture2D( tDiffuse, vUv );", alfa = "float alfa = max(gl_FragColor.a, 1e-4);";
    if (!sh.fragmentShader.includes(antes)) console.warn("OutputPass ha cambiado");
    sh.fragmentShader = sh.fragmentShader.replace(antes, `${antes} ${alfa} gl_FragColor.rgb /= alfa;`)
      .replace(/}\s*$/, "gl_FragColor.rgb *= min(alfa, 1.0); }");
    composer.addPass(salida);
  }

  /* ---------- Tamaño ---------- */
  let movil = false, estrecho = false;
  function ajustar() {
    const w = lienzo.clientWidth, h = lienzo.clientHeight;
    if (!w || !h) return;  // aún sin medidas (pestaña oculta o en carga)
    renderer.setSize(w, h, false);
    if (composer) composer.setSize(w, h);
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
    movil = w / h < 0.8;
    estrecho = !movil && w / h < 1.5;
    sitios = null;
  }
  addEventListener("resize", ajustar);
  new ResizeObserver(ajustar).observe(lienzo);

  pintar(porId(colorActivo));
  ajustar();

  /* ---------- Interacción ---------- */
  const raton = { x: 0, y: 0 };
  addEventListener("pointermove", (e) => {
    raton.x = (e.clientX / innerWidth) * 2 - 1;
    raton.y = (e.clientY / innerHeight) * 2 - 1;
  });

  // Arrastrar para girar la gorra, con inercia
  let girado = 0, velGiro = 0, arrastrando = false, ultimoX = 0, giroAuto = true;
  // Al final gira sola; el botón lo para o lo reanuda
  btnGiro.addEventListener("click", () => {
    giroAuto = !giroAuto;
    btnGiro.classList.toggle("activo", giroAuto);
    btnGiro.textContent = giroAuto ? "Parar giro" : "Girar sola";
  });
  pegajoso.addEventListener("pointerdown", (e) => {
    if (e.target.closest("a, button")) return;
    arrastrando = true; ultimoX = e.clientX;
    lienzo.classList.add("arrastrando");
  });
  addEventListener("pointermove", (e) => {
    if (!arrastrando) return;
    velGiro = (e.clientX - ultimoX) * 0.009;
    girado += velGiro;
    ultimoX = e.clientX;
  });
  const soltar = () => { arrastrando = false; lienzo.classList.remove("arrastrando"); };
  addEventListener("pointerup", soltar);
  addEventListener("pointercancel", soltar);

  // Al cambiar de color, la gorra da un giro
  addEventListener("colorpardo", (e) => { pintar(e.detail); velGiro += 0.32; });

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(intro);

  /* ---------- Vuelo ---------- */
  const V3 = (a) => new THREE.Vector3(...a);
  const curvaCamara = new THREE.CatmullRomCurve3(RUTA.map((k) => V3(k[1])), false, "centripetal");
  const curvaMira = new THREE.CatmullRomCurve3(RUTA.map((k) => V3(k[2])), false, "centripetal");

  function enRuta(p) {
    let i = 0;
    while (i < RUTA.length - 2 && p > RUTA[i + 1][0]) i++;
    const f = suave((p - RUTA[i][0]) / (RUTA[i + 1][0] - RUTA[i][0]));
    return (i + f) / (RUTA.length - 1);
  }

  // Posición de la cámara y punto al que mira, ya ajustados a la forma de la ventana.
  // Devuelve cuánto se aleja de la gorra: 0 dentro o pegado, 1 fuera.
  const brazo = new THREE.Vector3();
  function encuadre(p, cam, mira) {
    const u = enRuta(p);
    curvaCamara.getPoint(u, cam);
    curvaMira.getPoint(u, mira);
    const lejos = suave((cam.distanceTo(mira) - 1.6) / 1.5);
    // En ventanas estrechas la cámara se aparta, y si las notas van debajo, la gorra sube para dejarles sitio
    const aparta = movil ? 0.6 : Math.max(0, 1.8 - camara.aspect) * 0.9;
    const baja = movil ? 0.4 : estrecho ? 0.4 * (1 - suave((p - 0.935) / 0.03)) * suave((p - 0.24) / 0.08) : 0;
    brazo.subVectors(cam, mira).multiplyScalar(1 + aparta * lejos);
    mira.y -= baja * lejos;
    cam.copy(mira).add(brazo);
    return lejos;
  }

  const posCam = curvaCamara.getPoint(0), mira = curvaMira.getPoint(0);
  const objCam = new THREE.Vector3(), objMira = new THREE.Vector3(), tmp = new THREE.Vector3();
  const reloj = new THREE.Clock();

  // Si el aparato va justo, menos hebras pero más gruesas: se ve casi igual y va fluido.
  // Si quitar hebras no lo acelera, el freno no era el pelo (otro programa, ahorro de batería): se devuelven y no se toca más.
  let antes = 0, suma = 0, medidos = 0, rebajas = 0, previa = 0, fijo = false;
  const densidad = (k) => {
    pelaje.geometry.instanceCount = Math.round(pelaje.geometry.instanceCount * k);
    hebraUni.grosor.value /= Math.sqrt(k);
  };
  function aligerar(ahora) {
    const dt = ahora - antes; antes = ahora;
    if (fijo || dt > 250) return;
    medidos++; suma += dt;
    if (medidos < 50) return;
    const media = suma / medidos;
    medidos = suma = 0;
    if (previa && media > previa * 0.88) { densidad(1 / 0.6); fijo = true; return; }
    previa = 0;
    if (media > 26 && rebajas < 3) { previa = media; rebajas++; densidad(0.6); }
  }
  let tAnterior = 0, pAnterior = 0, inclina = 0;

  function bucle() {
    requestAnimationFrame(bucle);
    if (!visible) return;
    const p = progreso();
    if (p > 0.08) aligerar(performance.now());
    const t = reloj.getElapsedTime();

    // Cámara sobre la ruta, suavizada
    const lejos = encuadre(p, objCam, objMira);
    // Por tiempo y no por fotograma: en un aparato lento la cámara llega igual de rápido
    const cuadros = Math.min(0.25, t - tAnterior) * 60;  // cuántos fotogramas de 1/60 s han pasado
    const sigue = 1 - Math.pow(0.91, cuadros);
    tAnterior = t;
    posCam.lerp(objCam, sigue);
    mira.lerp(objMira, sigue);
    camara.position.copy(posCam);
    camara.lookAt(mira);

    // Giro: arrastre con inercia; al final gira solo, durante el vuelo vuelve a su sitio
    if (!arrastrando) {
      girado += velGiro * cuadros;
      velGiro *= Math.pow(0.94, cuadros);
      if (p > 0.95 && giroAuto) girado += 0.004 * cuadros;
      else girado += (Math.round(girado / (Math.PI * 2)) * Math.PI * 2 - girado) * (1 - Math.pow(0.97, cuadros));
    }
    giro.rotation.y = girado;

    // La gorra se inclina con la velocidad del scroll
    const vel = p - pAnterior;
    pAnterior = p;
    inclina += (Math.max(-0.3, Math.min(0.3, vel * 40)) * lejos - inclina) * 0.1;
    inclinacion.rotation.x = inclina;
    pivote.position.y = Math.sin(t * 1.1) * 0.03 * lejos;
    // El pelo se mece un poco: las puntas más que la raíz
    hebraUni.tiempo.value = t;
    pivote.updateMatrixWorld();
    gorra.worldToLocal(hebraUni.ojoLocal.value.copy(camara.position));
    hebraUni.pixel.value = 2 * Math.tan(camara.fov * Math.PI / 360) / (lienzo.clientHeight * (composer ? Math.min(devicePixelRatio, 1.5) : renderer.getPixelRatio()));
    hebraUni.luzPelo.value.copy(luz.position).transformDirection(camara.matrixWorldInverse);
    hebraUni.luzPelo2.value.copy(contraluz.position).transformDirection(camara.matrixWorldInverse);

    // ¿Está la cámara dentro de la copa? (elipsoide con centro en la base)
    const r = Math.hypot(posCam.x, (posCam.y + 0.35) / 0.9, (posCam.z + 0.35) / 1.08);
    const dentroF = (1 - suave((r - 0.8) / 0.3)) * suave((posCam.y + 0.4) / 0.1);
    luzInterior.intensity = 2.5 * dentroF;

    // Dentro de la gorra se abre el ángulo para ver todas las cintas
    const fov = 30 + (movil ? 50 : 40) * dentroF;
    if (Math.abs(camara.fov - fov) > 0.05) { camara.fov = fov; camara.updateProjectionMatrix(); }

    // Linterna: delante de la cámara, desplazada hacia el ratón
    const entrada = suave((p - 0.06) / 0.08);
    linterna.intensity = 6 * entrada * (1 - 0.9 * dentroF);
    linterna.position.copy(camara.localToWorld(tmp.set(
      movil ? 0.6 : raton.x * 1.6, movil ? 0.4 : -raton.y * 1.1, -1.2,
    )));


    // Frase → foco → gorra
    const fraseO = 1 - suave((p - 0.025) / 0.06);
    frase.style.opacity = fraseO;
    frase.style.transform = `scale(${1 + (1 - fraseO) * 0.12})`;
    frase.style.filter = `blur(${(1 - fraseO) * 10}px)`;
    foco.style.opacity = suave((p - 0.06) / 0.1) * (0.35 + 0.65 * lejos);
    lienzo.style.opacity = entrada;
    desliza.style.opacity = 1 - suave(p / 0.04);
    cuenta.style.opacity = fraseO;
    const finalO = suave((p - 0.94) / 0.03);
    final.style.opacity = finalO;
    final.style.transform = `translateY(${(1 - finalO) * 20}px)`;
    final.classList.toggle("activo", finalO > 0.5);
    barra.style.height = `${p * 100}%`;

    if (!lienzo.clientWidth || !lienzo.clientHeight) return;
    if (composer) composer.render(); else renderer.render(escena, camara);
    pintarNotas(p, lienzo.clientWidth, lienzo.clientHeight);
    pintarSombra(p, lienzo.clientWidth, lienzo.clientHeight);
  }

  bucle();
}
