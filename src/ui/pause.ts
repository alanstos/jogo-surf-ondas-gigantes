import { el } from './dom';

export class PauseScreen {
  private root = el('pausa');
  constructor(onResume: () => void, onExit: () => void) {
    el('continuar').addEventListener('click', onResume);
    el('sair').addEventListener('click', onExit);
  }
  show(visible: boolean): void {
    this.root.hidden = !visible;
    if (visible) el('continuar').focus();
  }
}
