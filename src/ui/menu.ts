import * as THREE from 'three';
import { saveSettings, WAVES, type BoardId, type Settings } from '../game/config';
import { BOARDS, createBoard } from '../surfer/boards';
import { el } from './dom';

export class Menu {
  private root = el('menu');
  private previews: { id: BoardId; group: THREE.Group; ctx: CanvasRenderingContext2D }[] = [];
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(28, 2, 0.1, 20);
  private target = new THREE.WebGLRenderTarget(320, 160, { samples: 4 });
  private pixels = new Uint8Array(320 * 160 * 4);
  private image = new ImageData(320, 160);
  private turn = 0;

  constructor(readonly settings: Settings, onChange: () => void, onPlay: () => void) {
    this.options('op-onda', 'wave', Object.entries(WAVES).map(([v, w]) => [v, w.label, w.hint]), onChange);
    this.options('op-prancha', 'board', Object.entries(BOARDS).map(([v, b]) => [v, b.label, '']), onChange);
    this.options('op-qualidade', 'quality', [['auto', 'Automática', ''], ['baixa', 'Baixa', ''], ['alta', 'Alta', '']], onChange);
    this.root.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); onPlay(); });
    for (const input of this.root.querySelectorAll<HTMLInputElement>('input[name=board]')) {
      const c = document.createElement('canvas');
      c.width = 320; c.height = 160;
      input.nextElementSibling!.prepend(c);
      const id = input.value as BoardId, group = createBoard(id);
      this.scene.add(group);
      this.previews.push({ id, group, ctx: c.getContext('2d')! });
    }
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#c9b79b', 2.6));
    const sun = new THREE.DirectionalLight('#fff', 2.2); sun.position.set(1, 3, 2); this.scene.add(sun);
    this.camera.position.set(0, 0, 3.1);
    this.scene.background = null;
  }

  private options(host: string, key: keyof Settings, items: string[][], onChange: () => void): void {
    for (const [value, label, hint] of items) {
      const l = document.createElement('label'), i = document.createElement('input'), card = document.createElement('span');
      i.type = 'radio'; i.name = key; i.value = value; i.checked = this.settings[key] === value;
      card.className = 'cartao'; card.append(label);
      if (hint) { const s = document.createElement('small'); s.textContent = hint; card.append(s); }
      i.addEventListener('change', () => { Object.assign(this.settings, { [key]: value }); saveSettings(this.settings); onChange(); });
      l.append(i, card); el(host).append(l);
    }
  }

  show(visible: boolean, result?: string): void {
    this.root.hidden = !visible;
    if (result !== undefined) { el('resultado').textContent = result; el('resultado').hidden = !result; }
    if (visible) el('jogar').focus({ preventScroll: true });
  }

  /** Desenha uma prancha por quadro, usando o mesmo renderizador do jogo. */
  render(renderer: THREE.WebGLRenderer, time: number): void {
    const cur = this.previews[this.turn++ % this.previews.length];
    for (const p of this.previews) p.group.visible = p === cur;
    cur.group.rotation.set(1.15 + Math.sin(time * 0.7) * 0.25, 0, 0.12);
    cur.group.rotation.x += Math.sin(time * 0.45) > 0.93 ? 0.3 : 0;
    cur.group.rotation.y = Math.sin(time * 0.6) * 0.65;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.readRenderTargetPixels(this.target, 0, 0, 320, 160, this.pixels);
    renderer.setRenderTarget(null);
    // O alvo guarda cor linear e de baixo para cima.
    const out = this.image.data;
    for (let y = 0; y < 160; y++) for (let x = 0; x < 320; x++) {
      const a = ((159 - y) * 320 + x) * 4, b = (y * 320 + x) * 4;
      for (let c = 0; c < 3; c++) out[b + c] = GAMMA[this.pixels[a + c]];
      out[b + 3] = this.pixels[a + 3];
    }
    cur.ctx.putImageData(this.image, 0, 0);
  }
}
const GAMMA = Uint8Array.from({ length: 256 }, (_, i) => 255 * (i / 255) ** (1 / 2.2));
