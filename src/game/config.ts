export type WaveSize = 'pequena' | 'media' | 'gigante';
export type BoardId = 'porDoSol' | 'oceano';
export type Quality = 'auto' | 'baixa' | 'alta';

export interface WaveSpec {
  label: string;
  hint: string;
  height: number;
  /** Velocidade com que a quebra corre ao longo da onda (m/s). */
  breakSpeed: number;
  /** 0 = só espuma; 1 = tubo completo. */
  barrel: number;
  surferScale: number;
}

export const WAVES: Record<WaveSize, WaveSpec> = {
  pequena: { label: 'Pequena', hint: '2 m · tranquila', height: 2.2, breakSpeed: 7, barrel: 0, surferScale: 1 },
  media: { label: 'Média', hint: '6 m · com tubo', height: 6, breakSpeed: 11, barrel: 1, surferScale: 1.15 },
  gigante: { label: 'Gigante', hint: '20 m · épica', height: 20, breakSpeed: 19, barrel: 1, surferScale: 1.6 },
};

export interface Settings {
  wave: WaveSize;
  board: BoardId;
  quality: Quality;
}

const KEY = 'surf-ondas-gigantes';
const DEFAULTS: Settings = { wave: 'media', board: 'porDoSol', quality: 'auto' };

export function parseSettings(raw: string | null): Settings {
  try {
    const p = JSON.parse(raw ?? '{}') ?? {};
    return {
      wave: Object.hasOwn(WAVES, p.wave) ? p.wave : DEFAULTS.wave,
      board: ['porDoSol', 'oceano'].includes(p.board) ? p.board : DEFAULTS.board,
      quality: ['auto', 'baixa', 'alta'].includes(p.quality) ? p.quality : DEFAULTS.quality,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

// O armazenamento pode estar bloqueado (navegação privada): o jogo segue sem salvar.
export function loadSettings(): Settings {
  try { return parseSettings(localStorage.getItem(KEY)); } catch { return { ...DEFAULTS }; }
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* sem armazenamento */ }
}
