// Oscar en 3D para el lateral derecho de la partida. Se empaqueta con three.js en
// public/oscar3d.bundle.js con `npm run build:oscar` (no hace falta en Render: el paquete ya va hecho).
import {
  WebGLRenderer, Scene, PerspectiveCamera, HemisphereLight, DirectionalLight, Box3, Vector3, Group,
  SRGBColorSpace, ACESFilmicToneMapping, CircleGeometry, MeshBasicMaterial, Mesh,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export function montarOscar(raiz, { url = '/models/oscar.glb', alCargar, alPulsar } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'oscar-canvas';
  canvas.setAttribute('aria-label', 'Oscar posando');
  raiz.append(canvas);
  const aviso = document.createElement('div');
  aviso.className = 'oscar-loading';
  aviso.textContent = 'Cargando a Oscar…';
  raiz.append(aviso);

  let renderer;
  try {
    const dpr = window.devicePixelRatio || 1;
    // En pantallas de alta densidad el suavizado sobra (ya hay muchos píxeles) y cuesta mucho.
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: dpr < 1.5, powerPreference: 'low-power' });
  } catch {
    aviso.textContent = 'Tu navegador no puede mostrar 3D';
    return { hype() {} };
  }
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new Scene();
  const camera = new PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 0.95, 3.75);
  camera.lookAt(0, 0.88, 0);

  scene.add(new HemisphereLight(0xffffff, 0x3a2470, 1.5));
  const key = new DirectionalLight(0xfff1e0, 2.2);
  key.position.set(1.5, 2.5, 3);
  scene.add(key);
  const rim = new DirectionalLight(0x9e7bff, 2.5);
  rim.position.set(-2, 1.8, -2.5);
  scene.add(rim);

  // Sombra en el suelo
  const sombra = new Mesh(new CircleGeometry(0.42, 40), new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2;
  sombra.scale.set(1, 0.55, 1);
  scene.add(sombra);

  const pivote = new Group();
  scene.add(pivote);

  new GLTFLoader().load(url, gltf => {
    const modelo = gltf.scene;
    const caja = new Box3().setFromObject(modelo);
    const centro = caja.getCenter(new Vector3());
    modelo.position.set(-centro.x, -caja.min.y, -centro.z);
    const alto = caja.max.y - caja.min.y;
    if (alto > 0) pivote.scale.setScalar(1.7 / alto);
    pivote.add(modelo);
    aviso.remove();
    raiz.classList.add('loaded');
    alCargar?.();
  }, undefined, () => { aviso.textContent = 'No se ha podido cargar el modelo'; });

  // Tamaño
  const ajustar = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(ajustar).observe(canvas);
  ajustar();

  // Girarlo arrastrando
  let arrastre = null, giroUsuario = 0, inercia = 0;
  canvas.addEventListener('pointerdown', e => { e.preventDefault(); arrastre = { x: e.clientX, giro: giroUsuario, t: performance.now() }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!arrastre) return;
    const nuevo = arrastre.giro + (e.clientX - arrastre.x) * 0.012;
    inercia = (nuevo - giroUsuario) * 0.6;
    giroUsuario = nuevo;
  });
  let api;
  const soltar = e => {
    if (arrastre && e.type === 'pointerup' && Math.abs(e.clientX - arrastre.x) < 6 && performance.now() - arrastre.t < 400) {
      api.hype(true);
      alPulsar?.();
    }
    arrastre = null;
  };
  canvas.addEventListener('pointerup', soltar);
  canvas.addEventListener('pointercancel', soltar);

  // Pose: balanceo suave, respiración y algún giro de vez en cuando
  let hypeHasta = 0, hypeInicio = 0, fuerte = false;
  let t0 = performance.now();
  // Basta con 30 fotogramas por segundo para un balanceo suave, y gasta la mitad de batería.
  let ultimoFrame = 0;
  const frame = ahora => {
    requestAnimationFrame(frame);
    if (ahora - ultimoFrame < 32) return;
    ultimoFrame = ahora;
    if (document.hidden || !canvas.getClientRects().length) return; // no gasta CPU si no se ve
    const t = (ahora - t0) / 1000;
    if (!arrastre) { giroUsuario += inercia; inercia *= 0.92; giroUsuario *= 0.985; }
    let giro = Math.sin(t * 0.7) * 0.38 + giroUsuario;
    let salto = Math.abs(Math.sin(t * 1.6)) * 0.015;
    let inclinacion = Math.sin(t * 1.1) * 0.03;
    if (ahora < hypeHasta) {
      const k = (ahora - hypeInicio) / (hypeHasta - hypeInicio);
      const vueltas = fuerte ? 2 : 1;
      giro += (1 - (1 - k) ** 3) * Math.PI * 2 * vueltas;
      salto += Math.sin(k * Math.PI) * (fuerte ? 0.45 : 0.25);
      inclinacion += Math.sin(k * Math.PI * 4) * 0.08;
    }
    pivote.rotation.y = giro;
    pivote.rotation.z = inclinacion;
    pivote.position.y = salto;
    sombra.scale.set(1 - salto * 0.8, 0.55 * (1 - salto * 0.8), 1);
    sombra.material.opacity = 0.28 - salto * 0.3;
    renderer.render(scene, camera);
  };
  requestAnimationFrame(frame);

  api = {
    hype(f = false) {
      const ahora = performance.now();
      if (ahora < hypeHasta) return;
      fuerte = f;
      hypeInicio = ahora;
      hypeHasta = ahora + (f ? 1300 : 900);
    },
  };
  return api;
}
