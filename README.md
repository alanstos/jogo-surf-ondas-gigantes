# Ondas Gigantes

Jogo de surf em 3D que roda no navegador, no computador e no celular. Escolha o tamanho da onda e a prancha e surfe uma onda atrás da outra. Não há quedas nem fim de jogo.

![Surfista descendo uma onda gigante ao pôr do sol](docs/onda-gigante.png)
![Surfista dentro do tubo](docs/tubo.png)

## Controles

A onda fica à esquerda da tela e a praia, à direita.

| Ação | Computador | Celular |
|---|---|---|
| Subir / descer a onda | ← → ou A D | Arrastar para os lados |
| Acelerar | ↑ ou W | Arrastar para cima |
| Frear e entrar no tubo | ↓ ou S | Arrastar para baixo |
| Cutback | ↓ com ← ou →, e soltar | Arrastar para baixo na diagonal, e soltar |
| Aéreo (e giro, já no ar) | Espaço | Botão Manobra |
| Pausar e sair | Esc | Botão Pausar |

Tubos existem nas ondas média e gigante. A pequena quebra em espuma.

## Rodar localmente

Requer Node.js 22 ou mais recente.

```bash
npm install
npm run dev
```

Para jogar no celular, abra o endereço "Network" mostrado no terminal, com o aparelho na mesma rede.

```bash
npm test                          # testes da lógica
npx playwright install chromium   # só na primeira vez
npm run test:e2e                  # testes no navegador
npm run build                     # gera o site em dist/
```

## Publicar

O arquivo `.github/workflows/deploy.yml` publica o jogo a cada push na branch `main`. No GitHub, abra **Settings → Pages** e escolha **GitHub Actions** em *Source*.

## Como funciona

Feito com [Three.js](https://threejs.org), TypeScript e Vite. Modelos e texturas são gerados por código.

- `src/wave/waveSurface.ts` define a forma da onda. A malha desenhada e o surfista usam a mesma função, por isso a prancha acompanha a água.
- `src/wave/waveCycle.ts` controla o ciclo: chegada, surf, saída e calmaria.
- `src/water/` contém o shader da água, a espuma e os respingos.
- `src/surfer/` contém o movimento, as manobras, o surfista e as pranchas.
- `src/scene/` contém o céu, a praia e a câmera.

## Licença

[MIT](LICENSE)
