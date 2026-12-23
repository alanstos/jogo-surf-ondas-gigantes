export type Screen = 'menu' | 'jogo' | 'pausa';
type Action = 'jogar' | 'pausar' | 'continuar' | 'sair';

const TRANSITIONS: Record<Screen, Partial<Record<Action, Screen>>> = {
  menu: { jogar: 'jogo' },
  jogo: { pausar: 'pausa', sair: 'menu' },
  pausa: { continuar: 'jogo', sair: 'menu' },
};

/** Próxima tela; ações que não valem na tela atual são ignoradas. */
export function nextScreen(screen: Screen, action: Action): Screen {
  return TRANSITIONS[screen][action] ?? screen;
}
