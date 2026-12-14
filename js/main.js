import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { THEMES } from './themes.js';

// ---------- Configuração da versão ----------
const CFG = window.APP_CONFIG || { autor: 'Autor', tema: 'industria' };
const QP = new URLSearchParams(location.search);
if (QP.get('tema')) CFG.tema = QP.get('tema');
if (QP.get('estilo')) CFG.estilo = QP.get('estilo');
const T = THEMES[CFG.tema] || THEMES.industria;
const $ = (id) => document.getElementById(id);
if (CFG.cor) T.cor = CFG.cor;
if (CFG.estilo) document.body.classList.add('estilo-' + CFG.estilo);
document.documentElement.style.setProperty('--acento', T.cor);
document.title = `${T.titulo} · WebAR`;
$('i-area').textContent = T.area; $('t-area').textContent = T.area;
$('i-titulo').textContent = T.titulo; $('t-titulo').textContent = T.titulo;
$('i-sub').textContent = T.subtitulo; $('i-ctx').textContent = T.contexto;
$('i-autor').textContent = CFG.autor;

// ---------- Renderizador, cena, câmera ----------
const canvas = $('cena');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.xr.enabled = true;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.01, 50);
camera.position.set(0.45, 0.45, 0.7);

scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
const sol = new THREE.DirectionalLight(0xffffff, 2.2);
sol.position.set(0.6, 1.2, 0.8); sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024);
Object.assign(sol.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6, near: 0.1, far: 4 });
scene.add(sol);

// "world" é o ponto de ancoragem: no AR ele é colocado sobre a superfície real
const world = new THREE.Group(); scene.add(world);
const sombra = new THREE.Mesh(new THREE.CircleGeometry(0.4, 48), new THREE.ShadowMaterial({ opacity: 0.3 }));
sombra.rotation.x = -Math.PI / 2; sombra.receiveShadow = true; world.add(sombra);

// Ambiente do modo 3D (piso e grade)
const ambiente3D = new THREE.Group();
const grade = new THREE.GridHelper(2, 20, 0x334155, 0x1e293b); grade.position.y = -0.001; ambiente3D.add(grade);
scene.add(ambiente3D); ambiente3D.visible = false;

// Retícula para posicionamento em WebXR (hit-test)
const reticula = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.08, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: T.cor }));
reticula.matrixAutoUpdate = false; reticula.visible = false; scene.add(reticula);

// Brilhos estelares ao redor do modelo (estilo "stargirl")
let brilhos = null;
if (CFG.estilo === 'stargirl') {
  const n = 160, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r = 0.25 + Math.random() * 0.25; pos.set([Math.cos(a) * r, Math.random() * 0.4, Math.sin(a) * r], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  brilhos = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffb8e0, size: 0.008, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
  world.add(brilhos);
}

// ---------- Carregamento dos modelos .glb ----------
const loader = new GLTFLoader();
const carregar = (url) => new Promise((ok, erro) => loader.load(url, (g) => ok(g.scene), undefined, erro));

let montagem, seta, placaAlerta;
const pecas = {};     // nome -> { obj, final, topo, mats }
let fantasma = null;  // contorno do destino da peça atual

async function carregarModelos() {
  const [m, s, a] = await Promise.all([carregar(T.modelo), carregar('models/seta.glb'), carregar('models/alerta.glb')]);
  montagem = m.getObjectByName('Assembly') || m;
  world.add(montagem);
  montagem.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.material = o.material.clone(); } });
  montagem.updateMatrixWorld(true);
  const nomes = new Set(T.passos.filter((p) => p.peca).map((p) => p.peca));
  for (const nome of nomes) {
    const obj = montagem.getObjectByName(nome);
    if (!obj) { console.warn('Peça não encontrada no .glb:', nome); continue; }
    const caixa = new THREE.Box3().setFromObject(obj);
    const mats = []; obj.traverse((o) => o.isMesh && mats.push(o.material));
    pecas[nome] = { obj, final: obj.position.clone(), topo: new THREE.Vector3((caixa.min.x + caixa.max.x) / 2, caixa.max.y, (caixa.min.z + caixa.max.z) / 2), mats };
  }
  seta = s; const corSeta = CFG.corSeta || (CFG.estilo === 'stargirl' ? '#fde047' : null);
  seta.traverse((o) => { if (o.isMesh) { o.material.emissiveIntensity = 0.8; if (corSeta) { o.material.color.set(corSeta); o.material.emissive.set(corSeta).multiplyScalar(0.5); } } }); world.add(seta);
  placaAlerta = a; placaAlerta.scale.setScalar(0.9); world.add(placaAlerta);
}

// ---------- Lógica do procedimento ----------
let passo = 0, inicioAnim = 0, explodido = false, inicioTempo = 0;
const DUR = 1400;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const indicePasso = (nome) => T.passos.findIndex((p) => p.peca === nome);

function criarFantasma(nome) {
  if (fantasma) { fantasma.parent.remove(fantasma); fantasma = null; }
  if (!nome || !pecas[nome]) return;
  const p = pecas[nome];
  fantasma = p.obj.clone(true);
  const mat = new THREE.MeshBasicMaterial({ color: T.cor, wireframe: true, transparent: true, opacity: 0.35, depthWrite: false });
  fantasma.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; } });
  fantasma.position.copy(p.final);
  p.obj.parent.add(fantasma);
}

function irPara(n) {
  passo = THREE.MathUtils.clamp(n, 0, T.passos.length - 1);
  const p = T.passos[passo];
  inicioAnim = performance.now();
  explodido = false; $('btn-exp').textContent = '⇱ Explodir';
  for (const [nome, info] of Object.entries(pecas)) {
    const idx = indicePasso(nome);
    info.obj.visible = idx <= passo;
    if (idx < passo) info.obj.position.copy(info.final);
    info.mats.forEach((m) => { m.emissive.setHex(0x000000); });
  }
  criarFantasma(p.peca);
  // Painel
  $('p-num').textContent = `Passo ${passo + 1} de ${T.passos.length}`;
  $('p-peca').textContent = p.rotulo || '';
  $('p-titulo').textContent = p.titulo;
  $('p-texto').textContent = p.texto;
  $('barra').style.width = `${((passo + 1) / T.passos.length) * 100}%`;
  $('btn-ant').disabled = passo === 0;
  $('btn-prox').textContent = passo === T.passos.length - 1 ? 'Concluir ✓' : 'Próximo ▶';
  // Alerta
  const al = $('alerta');
  if (p.alerta) {
    al.className = p.alerta.nivel;
    $('alerta-icone').textContent = { perigo: '⛔', atencao: '⚠️', info: 'ℹ️' }[p.alerta.nivel];
    $('alerta-texto').textContent = p.alerta.texto;
    if (p.alerta.nivel === 'perigo' && navigator.vibrate) navigator.vibrate([120, 80, 120]);
    bip(p.alerta.nivel === 'perigo' ? 320 : 660);
  } else al.className = 'oculto';
}

function alternarExplodido() {
  explodido = !explodido; inicioAnim = performance.now();
  $('btn-exp').textContent = explodido ? '⇲ Montar' : '⇱ Explodir';
}

let audio;
function bip(freq) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = freq; g.gain.setValueAtTime(0.08, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.25);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.25);
  } catch (e) { /* áudio opcional */ }
}

function atualizarCena(agora) {
  if (!montagem) return;
  if (brilhos) { brilhos.rotation.y = agora / 9000; brilhos.material.opacity = 0.6 + 0.35 * Math.sin(agora / 400); }
  const t = easeOut(Math.min((agora - inicioAnim) / DUR, 1));
  const p = T.passos[passo];
  for (const [nome, info] of Object.entries(pecas)) {
    const idx = indicePasso(nome); const de = T.passos[idx].de || [0, 0.15, 0];
    if (!info.obj.visible) continue;
    let k; // fração do deslocamento ("explodido") aplicada
    if (explodido) k = t;
    else if (idx === passo) k = 1 - t;
    else k = (inicioAnim && idx < passo && agora - inicioAnim < DUR && info.obj.position.distanceToSquared(info.final) > 1e-6) ? 1 - t : 0;
    info.obj.position.set(info.final.x + de[0] * k, info.final.y + de[1] * k, info.final.z + de[2] * k);
  }
  // Destaque pulsante da peça atual
  const atual = p.peca && pecas[p.peca];
  if (atual) { const pulso = 0.25 + 0.25 * Math.sin(agora / 180); atual.mats.forEach((m) => m.emissive.set(T.cor).multiplyScalar(pulso)); }
  if (fantasma) fantasma.visible = !explodido && t < 1;
  // Seta direcional sobre o ponto de encaixe
  if (atual) {
    seta.visible = true;
    seta.position.set(atual.topo.x, atual.topo.y + 0.02 + 0.02 * (1 + Math.sin(agora / 250)), atual.topo.z);
    seta.rotation.y = agora / 600;
  } else seta.visible = false;
  // Placa de alerta 3D flutuando ao lado
  const nivel = p.alerta && p.alerta.nivel;
  placaAlerta.visible = nivel === 'perigo' || nivel === 'atencao';
  if (placaAlerta.visible) {
    const base = atual ? atual.topo : new THREE.Vector3(0, 0.15, 0);
    placaAlerta.position.set(base.x, base.y + 0.16 + 0.01 * Math.sin(agora / 300), base.z);
    const cam = new THREE.Vector3(); camera.getWorldPosition(cam); world.worldToLocal(cam);
    placaAlerta.rotation.y = Math.atan2(cam.x - placaAlerta.position.x, cam.z - placaAlerta.position.z);
    placaAlerta.scale.setScalar(nivel === 'perigo' ? 0.9 + 0.12 * Math.sin(agora / 120) : 0.9);
  }
}

// ---------- Modos de visualização ----------
let modo = null, controles = null, fluxo = null, xrSessao = null, hitSource = null, posicionado = false;

function mostrarHUD(on) {
  ['topo', 'painel'].forEach((id) => $(id).classList.toggle('oculto', !on));
  $('inicio').classList.toggle('oculto', on);
}
function dica(txt) { $('dica').textContent = txt || ''; $('dica').classList.toggle('oculto', !txt); }

function iniciarProcedimento() { inicioTempo = performance.now(); irPara(0); }

// Modo 3D (qualquer navegador, inclusive desktop)
function modo3D() {
  modo = '3d'; mostrarHUD(true); $('btn-repos').classList.add('oculto');
  scene.background = new THREE.Color(CFG.estilo === 'stargirl' ? 0x0a0410 : 0x0b1020); ambiente3D.visible = true;
  world.position.set(0, 0, 0); world.scale.setScalar(1); world.visible = true;
  const longe = camera.aspect < 1 ? 1.35 : 1;
  camera.position.set(0.45 * longe, 0.42 * longe, 0.65 * longe);
  controles = new OrbitControls(camera, canvas); controles.target.set(0, 0.1, 0); controles.enableDamping = true;
  controles.minDistance = 0.2; controles.maxDistance = 2.5; controles.update();
  iniciarProcedimento();
}

// Modo câmera: vídeo da câmera traseira ao fundo + giroscópio (funciona em Android e iOS)
let orientacao = null, alfaInicial = null;
async function modoCamera() {
  try {
    fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  } catch (e) {
    alert('Não foi possível acessar a câmera. Verifique a permissão e se a página está em HTTPS.\n\n' + e.message);
    return;
  }
  const v = $('bgvideo'); v.srcObject = fluxo; v.style.display = 'block'; await v.play().catch(() => {});
  if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try { await DeviceOrientationEvent.requestPermission(); } catch (e) { /* segue sem giroscópio */ }
  }
  window.addEventListener('deviceorientation', aoOrientar);
  modo = 'camera'; mostrarHUD(true); $('btn-repos').classList.remove('oculto');
  scene.background = null; ambiente3D.visible = false;
  camera.position.set(0, 0, 0); camera.rotation.set(-0.45, 0, 0);
  posicionarNaFrente();
  dica('Arraste para girar · pinça para escalar · mova o celular para olhar ao redor');
  setTimeout(() => dica(''), 4500);
  iniciarProcedimento();
}
function posicionarNaFrente() {
  const frente = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); frente.y = 0; frente.normalize();
  const dist = camera.aspect < 1 ? 1.25 : 0.9;
  world.position.copy(frente.multiplyScalar(dist)).add(new THREE.Vector3(0, -dist * 0.5, 0));
  world.rotation.y = Math.atan2(-world.position.x, -world.position.z);
  world.visible = true;
}
function aoOrientar(e) { if (e.alpha != null) orientacao = e; }
const zee = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
function aplicarGiroscopio() {
  if (modo !== 'camera' || !orientacao) return;
  const d2r = THREE.MathUtils.degToRad;
  if (alfaInicial === null) alfaInicial = orientacao.alpha;
  const alfa = d2r(orientacao.alpha - alfaInicial), beta = d2r(orientacao.beta), gama = d2r(orientacao.gamma);
  const orient = d2r(screen.orientation ? screen.orientation.angle : window.orientation || 0);
  const euler = new THREE.Euler(beta, alfa, -gama, 'YXZ');
  camera.quaternion.setFromEuler(euler).multiply(q1).multiply(new THREE.Quaternion().setFromAxisAngle(zee, -orient));
}

// Modo WebXR (Android com Chrome + ARCore): ancoragem em superfície real via hit-test
async function modoXR() {
  try {
    xrSessao = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay', 'light-estimation'], domOverlay: { root: $('hud') }
    });
  } catch (e) { alert('Não foi possível iniciar a sessão WebXR: ' + e.message); return; }
  renderer.xr.setReferenceSpaceType('local');
  await renderer.xr.setSession(xrSessao);
  const viewer = await xrSessao.requestReferenceSpace('viewer');
  hitSource = await xrSessao.requestHitTestSource({ space: viewer });
  modo = 'xr'; posicionado = false; world.visible = false; scene.background = null; ambiente3D.visible = false;
  mostrarHUD(true); $('btn-repos').classList.remove('oculto');
  dica('Aponte para uma superfície plana e toque para posicionar');
  xrSessao.addEventListener('select', () => {
    if (!posicionado && reticula.visible) {
      world.position.setFromMatrixPosition(reticula.matrix);
      const cam = new THREE.Vector3(); camera.getWorldPosition(cam);
      world.rotation.y = Math.atan2(cam.x - world.position.x, cam.z - world.position.z);
      world.visible = true; posicionado = true; reticula.visible = false; dica('');
      iniciarProcedimento();
    }
  });
  xrSessao.addEventListener('end', () => { hitSource = null; xrSessao = null; sair(); });
}
// Toques nos botões do HUD não devem disparar "select" no AR
$('hud').addEventListener('beforexrselect', (e) => e.preventDefault());

function sair() {
  if (xrSessao) { xrSessao.end(); return; }
  if (fluxo) { fluxo.getTracks().forEach((t) => t.stop()); fluxo = null; }
  window.removeEventListener('deviceorientation', aoOrientar); orientacao = null; alfaInicial = null;
  $('bgvideo').style.display = 'none';
  if (controles) { controles.dispose(); controles = null; }
  modo = null; mostrarHUD(false); $('alerta').className = 'oculto'; $('fim').classList.add('oculto'); dica('');
  world.visible = false; scene.background = null; ambiente3D.visible = false;
}

// ---------- Gestos (modo câmera) ----------
const toques = new Map(); let distInicial = 0, escalaInicial = 1;
canvas.addEventListener('pointerdown', (e) => { toques.set(e.pointerId, e); if (toques.size === 2) { const [a, b] = [...toques.values()]; distInicial = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); escalaInicial = world.scale.x; } });
canvas.addEventListener('pointermove', (e) => {
  if (modo !== 'camera' || !toques.has(e.pointerId)) return;
  const ant = toques.get(e.pointerId); toques.set(e.pointerId, e);
  if (toques.size === 1) world.rotation.y += (e.clientX - ant.clientX) * 0.01;
  else if (toques.size === 2) { const [a, b] = [...toques.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); world.scale.setScalar(THREE.MathUtils.clamp(escalaInicial * d / distInicial, 0.3, 4)); }
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => canvas.addEventListener(ev, (e) => toques.delete(e.pointerId)));

// ---------- Botões ----------
$('btn-3d').onclick = modo3D;
$('btn-cam').onclick = modoCamera;
$('btn-xr').onclick = modoXR;
$('btn-prox').onclick = () => {
  if (passo === T.passos.length - 1) {
    const s = Math.round((performance.now() - inicioTempo) / 1000);
    $('fim-resumo').textContent = `${T.passos.length} passos concluídos em ${Math.floor(s / 60)} min ${s % 60} s. ${CFG.autor} · ${T.area}`;
    $('fim').classList.remove('oculto'); bip(880);
  } else { irPara(passo + 1); }
};
$('btn-ant').onclick = () => irPara(passo - 1);
$('btn-rep').onclick = () => { inicioAnim = performance.now(); explodido = false; $('btn-exp').textContent = '⇱ Explodir'; };
$('btn-exp').onclick = alternarExplodido;
$('btn-mais').onclick = () => world.scale.multiplyScalar(1.2);
$('btn-menos').onclick = () => world.scale.multiplyScalar(1 / 1.2);
$('btn-repos').onclick = () => {
  if (modo === 'xr') { posicionado = false; world.visible = false; dica('Toque em uma superfície para reposicionar'); }
  else if (modo === 'camera') { alfaInicial = null; camera.quaternion.identity(); camera.rotation.set(-0.45, 0, 0); posicionarNaFrente(); }
};
$('btn-sair').onclick = sair;
$('btn-fim-sair').onclick = sair;
$('btn-reiniciar').onclick = () => { $('fim').classList.add('oculto'); iniciarProcedimento(); };
window.addEventListener('keydown', (e) => {
  if (!modo) return;
  if (e.key === 'ArrowRight') $('btn-prox').click();
  if (e.key === 'ArrowLeft' && passo > 0) $('btn-ant').click();
  if (e.key.toLowerCase() === 'e') alternarExplodido();
});

// ---------- Suporte a WebXR ----------
(async () => {
  let ok = false;
  if (navigator.xr && navigator.xr.isSessionSupported) { try { ok = await navigator.xr.isSessionSupported('immersive-ar'); } catch (e) { ok = false; } }
  $('btn-xr').disabled = !ok;
  $('xr-status').textContent = ok
    ? 'WebXR disponível: o modelo será ancorado em superfícies reais.'
    : 'WebXR AR indisponível neste aparelho (ex.: iPhone/desktop). Use "AR pela câmera" ou "Visualizar em 3D".';
  if (!window.isSecureContext) $('xr-status').textContent += ' ⚠ Abra por HTTPS para liberar câmera e AR.';
})();

// ---------- Loop ----------
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
renderer.setAnimationLoop((tempo, frame) => {
  const agora = performance.now();
  if (frame && hitSource && !posicionado) {
    const res = frame.getHitTestResults(hitSource);
    if (res.length) { const pose = res[0].getPose(renderer.xr.getReferenceSpace()); reticula.visible = true; reticula.matrix.fromArray(pose.transform.matrix); }
    else reticula.visible = false;
  }
  aplicarGiroscopio();
  if (controles) controles.update();
  atualizarCena(agora);
  renderer.render(scene, camera);
});

world.visible = false;
carregarModelos().then(() => { window.__pronto = true; }).catch((e) => { console.error(e); alert('Erro ao carregar modelos 3D: ' + e.message); });

// Auto-iniciar modo 3D com ?modo=3d (útil para demonstração no computador)
if (QP.get('modo') === '3d') { const esperar = () => (window.__pronto ? modo3D() : setTimeout(esperar, 100)); esperar(); }
