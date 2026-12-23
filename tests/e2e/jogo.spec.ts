import { expect, test, type Page } from '@playwright/test';

interface State { screen: string; points: number; phase: string; gap: number; q: number; mode: string; tube: number; heading: number; wave: string; board: string }
interface Hook { estado: State; avancar(s: number, c?: object): void; congelar(): void }
const state = (p: Page) => p.evaluate(() => (window as unknown as { surf: Hook }).surf.estado);
const advance = (p: Page, s: number, c = {}) => p.evaluate(([t, i]) => (window as unknown as { surf: Hook }).surf.avancar(t as number, i as object), [s, c]);

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => {
    if (!localStorage.getItem('surf-ondas-gigantes')) localStorage.setItem('surf-ondas-gigantes', '{"quality":"baixa"}');
  });
  await page.goto('/?teste');
});
test.afterEach(() => expect(errors).toEqual([]));

test('configura, joga, pausa, sai e joga de novo', async ({ page }) => {
  await page.locator('input[value=gigante]').check();
  await page.locator('input[value=oceano]').check();
  // Tudo cabe na largura da tela.
  expect(await page.evaluate(() => document.querySelector('#menu')!.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Surfar' }).click();
  expect(await state(page)).toMatchObject({ screen: 'jogo', wave: 'gigante', board: 'oceano' });
  await advance(page, 8);
  await advance(page, 12, { y: -1 });
  const s = await state(page);
  expect(s.tube).toBe(1);
  expect(s.points).toBeGreaterThan(200);

  await page.getByRole('button', { name: 'Pausar' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const paused = await state(page);
  await page.waitForTimeout(400);
  expect((await state(page)).gap).toBe(paused.gap);
  await page.getByRole('button', { name: 'Continuar' }).click();
  expect((await state(page)).screen).toBe('jogo');
  await page.getByRole('button', { name: 'Pausar' }).click();
  await page.getByRole('button', { name: 'Sair do jogo' }).click();
  await expect(page.locator('#resultado')).toContainText('pontos');

  // A escolha fica salva ao recarregar.
  await page.reload();
  await expect(page.locator('input[value=gigante]')).toBeChecked();
  await expect(page.locator('input[value=oceano]')).toBeChecked();
  await page.getByRole('button', { name: 'Surfar' }).click();
  expect((await state(page)).points).toBe(0);
});

test('comandos guiam o surfista', async ({ page }, info) => {
  await page.getByRole('button', { name: 'Surfar' }).click();
  await advance(page, 8);
  if (info.project.name === 'computador') {
    await page.keyboard.down('ArrowLeft');
    await expect.poll(async () => (await state(page)).heading, { timeout: 20_000 }).toBeGreaterThan(0.4);
    await page.keyboard.up('ArrowLeft');
    await page.keyboard.press('Space');
    await expect.poll(async () => (await state(page)).mode, { timeout: 30_000 }).toBe('aereo');
    await page.keyboard.press('Escape');
    expect((await state(page)).screen).toBe('pausa');
  } else {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: string, pts: object[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts } as never);
    await touch('touchStart', [{ x: 150, y: 250, id: 1 }]);
    await touch('touchMove', [{ x: 90, y: 250, id: 1 }]);
    await expect(page.locator('#direcional')).toHaveClass('on');
    await expect.poll(async () => (await state(page)).heading, { timeout: 20_000 }).toBeGreaterThan(0.4);
    // Segundo dedo no botão enquanto o primeiro guia.
    const b = (await page.locator('#acao').boundingBox())!;
    await touch('touchStart', [{ x: 90, y: 250, id: 1 }, { x: b.x + 40, y: b.y + 40, id: 2 }]);
    await touch('touchEnd', []);
    await expect.poll(async () => (await state(page)).mode, { timeout: 30_000 }).toBe('aereo');
  }
});

test('ciclos seguem sem fim', async ({ page }) => {
  await page.getByRole('button', { name: 'Surfar' }).click();
  // Aqui só importa a simulação: sem desenhar cada quadro, o teste fica mais rápido.
  await page.evaluate(() => (window as unknown as { surf: Hook }).surf.congelar());
  await advance(page, 130, { x: 0.3 });
  await expect(page.locator('#onda')).toHaveText('Onda 3');
  expect((await state(page)).screen).toBe('jogo');
});
