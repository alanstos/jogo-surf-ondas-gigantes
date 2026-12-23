import * as THREE from 'three';
import './ui/styles.css';
import { loadSettings, WAVES } from './game/config';
import { Score } from './game/scoring';
import { nextScreen, type Screen } from './game/state';
import { Input } from './input/input';
import { Beach } from './scene/beach';
import { ChaseCamera } from './scene/camera';
import { createSky, HAZE, SUN_DIR } from './scene/sky';
import { SurferController, type Controls } from './surfer/surferController';
import { SurferModel } from './surfer/surferModel';
import { el } from './ui/dom';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';
import { PauseScreen } from './ui/pause';
import { Wake } from './water/foam';
import { createNoiseTexture } from './water/noise';
import { Spray } from './water/spray';
import { createWaterMaterial } from './water/waterMaterial';
import { WaveMesh } from './wave/waveMesh';
import { surfacePoint } from './wave/waveSurface';

const STEP = 1 / 60;
const IDLE: Controls = { x: 0, y: 0, trick: false };

function start(): void {
  const settings = loadSettings();
  const renderer = new THREE.WebGLRenderer({ canvas: el<HTMLCanvasElement>('cena'), antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(HAZE, 0.0011);
  const sun = new THREE.DirectionalLight('#ffd09a', 2.9);
  sun.position.copy(SUN_DIR).multiplyScalar(100);
  scene.add(sun, new THREE.HemisphereLight('#bfe0ff', '#d8a878', 1.5));

  const noise = createNoiseTexture();
  const sky = createSky(noise), water = createWaterMaterial(noise);
  const mesh = new WaveMesh(water, 'alta');
  const beach = new Beach(), wake = new Wake(noise), spray = new Spray(noise);
  const surfer = new SurferModel(settings.board);
  const chase = new ChaseCamera();
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2).scale(1.25, 1, 0.42),
    new THREE.MeshBasicMaterial({ color: '#02222e', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }),
  );
  shadow.renderOrder = 1;
  scene.add(shadow, sky, mesh.mesh, beach.group, beach.birds, wake.mesh, spray.points, surfer.root);

  let screen: Screen = 'menu';
  let ctl = new SurferController(WAVES[settings.wave]);
  let score = new Score();
  let time = 0, elapsed = 0, anchorZ = ctl.frame.p.z;

  // ---------- Qualidade ----------
  let pixelRatio = 1, lowDetail = false, slow = 0;
  function applyQuality(): void {
    const max = Math.min(devicePixelRatio, 2);
    const q = settings.quality;
    pixelRatio = q === 'baixa' ? Math.min(max, 1) * 0.8 : q === 'alta' ? max : Math.min(max, 1.75);
    setDetail(q === 'baixa');
    slow = 0;
    resize();
  }
  function setDetail(low: boolean): void {
    lowDetail = low;
    mesh.setDetail(low ? 'baixa' : 'alta');
    spray.density = low ? 0.4 : 1;
  }
  /** Automático: reduz resolução e depois a malha se a taxa de quadros cair. */
  function adapt(dt: number): void {
    if (settings.quality !== 'auto') return;
    if (dt > 1 / 38) slow += dt; else slow = Math.max(slow - dt * 0.5, 0);
    if (slow > 1.5) {
      slow = 0;
      if (pixelRatio > 0.75) { pixelRatio = Math.max(pixelRatio * 0.8, 0.7); resize(); }
      else if (!lowDetail) setDetail(true);
    }
  }
  function resize(): void {
    const w = Math.max(innerWidth, 1), h = Math.max(innerHeight, 1);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    chase.resize(w / h);
    spray.points.material.uniforms.uScale.value = (h * pixelRatio) / (2 * Math.tan(THREE.MathUtils.degToRad(chase.camera.fov / 2)));
    // Pausado, o laço não redesenha: sem isto a tela ficaria vazia ao girar o celular.
    if (screen === 'pausa') draw(1);
  }
  addEventListener('resize', resize);

  // ---------- Telas ----------
  const input = new Input(el('toque'), el('direcional'), el('direcional').querySelector('i')!, el('acao'));
  function go(action: Parameters<typeof nextScreen>[1]): void {
    const from = screen;
    screen = nextScreen(screen, action);
    if (screen === from) return;
    if (from === 'menu') newSession();
    input.release();
    input.enabled = screen === 'jogo';
    hud.show(screen !== 'menu');
    pause.show(screen === 'pausa');
    if (screen === 'menu') {
      menu.show(true, `Última sessão: ${score.points.toLocaleString('pt-BR')} pontos`);
      resetWorld();
    } else menu.show(false);
    surfer.root.visible = shadow.visible = screen !== 'menu';
    if (screen === 'jogo') (document.activeElement as HTMLElement | null)?.blur();
  }
  function resetWorld(): void {
    ctl = new SurferController(WAVES[settings.wave]);
    anchorZ = ctl.frame.p.z;
    wake.clear(); spray.clear(); chase.reset();
  }
  function newSession(): void { score = new Score(); elapsed = 0; resetWorld(); hud.start(); }

  const menu = new Menu(settings, () => { surfer.setBoard(settings.board); applyQuality(); resetWorld(); }, () => go('jogar'));
  const hud = new Hud(() => go('pausar'));
  const pause = new PauseScreen(() => go('continuar'), () => go('sair'));
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !e.repeat) go(screen === 'pausa' ? 'continuar' : 'pausar');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) go('pausar'); });
  addEventListener('blur', () => go('pausar'));

  // ---------- Simulação ----------
  const at = new THREE.Vector3(), vel = new THREE.Vector3(), pt = { x: 0, y: 0, z: 0 };
  const scale = () => WAVES[settings.wave].surferScale;

  function simulate(controls: Controls): void {
    time += STEP; elapsed += STEP;
    const travel0 = ctl.travel, v0 = ctl.v, h0 = ctl.wave.height;
    ctl.step(STEP, controls);
    const { wave, frame } = ctl;
    if (ctl.zShift) {
      // Nova onda: tudo que estava na água acompanha a troca de referência.
      anchorZ += ctl.zShift;
      water.uniforms.uOffset.value.y += mesh.arcAt(v0, h0) - mesh.arcAt(ctl.v, wave.height);
      wake.clear(); spray.clear();
    }
    anchorZ += (frame.p.z - anchorZ) * (1 - Math.exp(-STEP * 0.8));
    water.uniforms.uOffset.value.x = ctl.travel;
    // A água sobe pela face conforme a onda avança.
    water.uniforms.uOffset.value.y += STEP * (0.6 + wave.amp * ctl.cycle.breakSpeed * 0.42);
    emitSpray();
    spray.update(STEP, ctl.travel - travel0);
    wake.update(STEP, wave, ctl.travel, ctl.v, ctl.mode === 'face', 0.42 * scale());
    if (ctl.event) { score.add(ctl.event); hud.trick(ctl.event); }
    if (ctl.tricks.inTube) score.tube(STEP);
    hud.update(score.points, ctl.cycle.count, elapsed);
    chase.follow(STEP, ctl, scale());
  }

  function emitSpray(): void {
    const { wave, frame, heading } = ctl, H = wave.height, s = scale(), U = H * 1.1;
    if (wave.amp > 0.5) {
      // Explosão do lábio na base e névoa soprada da crista.
      const back = wave.breakX - Math.random() * U * 4;
      surfacePoint(wave, back - U * 0.8, 15, pt); at.set(pt.x, H * 0.06, pt.z * 0.6);
      spray.emit(1.6 * wave.amp, at, H * 0.35, vel.set(2, H * 0.55 + 2, H * 0.3 + 1), H * 0.5 + 2, H * 0.11 + 0.25, 0.9 + H * 0.035);
      const cx = wave.breakX + (Math.random() - 0.3) * U * 3;
      surfacePoint(wave, cx, 6, pt); at.set(cx, pt.y, pt.z);
      spray.emit(1.1 * wave.amp, at, H * 0.12, vel.set(0, H * 0.14 + 1, -H * 0.5 - 2), H * 0.2 + 1, H * 0.06 + 0.18, 0.8 + H * 0.04, 3);
    }
    if (ctl.mode === 'face') {
      // Leque de água da borda da prancha nas curvas.
      const carve = Math.abs(ctl.lean) * (ctl.speed / ctl.cycle.breakSpeed) + (ctl.crouch > 0.4 ? 0.12 : 0.05);
      const f = frame, side = -Math.sign(ctl.lean || 1);
      at.set(-0.8 * s * Math.cos(heading), f.p.y + 0.1 * s, f.p.z);
      vel.set(f.tx.x * -1.5, f.tu.y * side * 3 + 2.2, f.tu.z * side * 3).addScaledVector(at.clone().normalize().set(f.n.x, f.n.y, f.n.z), 2.2);
      vel.multiplyScalar(0.6 + carve * 0.8 * Math.sqrt(s));
      spray.emit(carve * 5 * wave.amp, at, 0.45 * s, vel, 2.2 * s, 0.2 * s, 0.55);
    }
  }

  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
  const goalQ = new THREE.Quaternion(), roll = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
  function placeSurfer(dt: number): void {
    const { frame: f, heading, air, spin } = ctl, s = scale(), c = Math.cos(heading), n = Math.sin(heading);
    X.set(f.tx.x * c + f.tu.x * n, f.tx.y * c + f.tu.y * n, f.tx.z * c + f.tu.z * n);
    Y.set(f.n.x, f.n.y, f.n.z);
    if (air > 0) { Y.lerp(AY, 0.35); }
    X.addScaledVector(Y, -X.dot(Y) / Y.lengthSq()).normalize(); Y.normalize(); Z.crossVectors(X, Y);
    goalQ.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    goalQ.multiply(roll.setFromAxisAngle(AX, -ctl.lean * 0.55));
    const body = surfer.root;
    if (air > 0) body.quaternion.copy(goalQ).multiply(roll.setFromAxisAngle(AY, spin));
    else body.quaternion.slerp(goalQ, 1 - Math.exp(-dt * 16));
    body.position.set(f.p.x + f.n.x * 0.1 * s, f.p.y + f.n.y * 0.1 * s + air, f.p.z + f.n.z * 0.1 * s);
    body.scale.setScalar(s);
    // O corpo se inclina de volta para a vertical, sem deitar na parede.
    surfer.tilt = Math.asin(THREE.MathUtils.clamp(Z.y, -1, 1)) * 0.6;
    shadow.position.set(f.p.x + f.n.x * 0.04 * s, f.p.y + f.n.y * 0.04 * s, f.p.z + f.n.z * 0.04 * s);
    shadow.quaternion.copy(goalQ);
    shadow.scale.setScalar(s * (1 + air * 0.08));
    shadow.material.opacity = 0.34 / (1 + air * 0.35);
    surfer.pose(ctl.crouch, ctl.lean, air > 0 ? 1 : 0, time);
  }

  function draw(dt: number): void {
    const H = ctl.wave.height;
    const shore = screen === 'menu' ? 130 : anchorZ + 105 + H * 7;
    const wave = screen === 'menu' ? { ...ctl.wave, height: 2, amp: 0 } : ctl.wave;
    const travel = screen === 'menu' ? time * 1.2 : ctl.travel;
    if (screen === 'menu') { water.uniforms.uOffset.value.set(travel, time * 0.7); chase.menu(time, shore); }
    else placeSurfer(dt);
    wake.mesh.visible = spray.points.visible = screen !== 'menu';
    mesh.update(wave, shore, time, travel);
    water.uniforms.uTime.value = sky.material.uniforms.uTime.value = time;
    water.uniforms.uShore.value = shore;
    water.uniforms.uHeight.value = wave.height;
    beach.update(time, travel, shore);
    renderer.render(scene, chase.camera);
  }

  let last = performance.now(), acc = 0;
  function loop(now: number): void {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (screen === 'pausa') return;
    adapt(dt);
    if (screen === 'jogo') {
      acc = Math.min(acc + dt, 0.1);
      while (acc >= STEP) { simulate(input.read()); acc -= STEP; }
    } else {
      time += dt;
      menu.render(renderer, time);
    }
    draw(dt);
  }
  surfer.root.visible = shadow.visible = false;
  applyQuality();
  menu.show(true);
  renderer.setAnimationLoop(loop);

  // Gancho usado pelos testes de navegador: ?teste
  if (new URLSearchParams(location.search).has('teste')) {
    Object.assign(window, {
      surf: {
        get estado() {
          return { screen, points: score.points, phase: ctl.cycle.phase, gap: ctl.gap, q: ctl.q, mode: ctl.mode, tube: ctl.tubeDepth, heading: ctl.heading, wave: settings.wave, board: settings.board, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
        },
        /** Para o laço, para que as capturas não disputem a CPU. */
        congelar() { renderer.setAnimationLoop(null); },
        avancar(seconds: number, c: Partial<Controls> = {}) {
          for (let t = 0; t < seconds; t += STEP) simulate({ ...IDLE, ...c });
          draw(1);
        },
      },
    });
  }
}

try {
  start();
} catch (e) {
  console.error(e);
  const box = el('erro');
  box.textContent = 'Não foi possível iniciar o jogo. Verifique se o navegador está atualizado e se a aceleração gráfica (WebGL 2) está ativada.';
  box.hidden = false;
  el('menu').hidden = true;
}
