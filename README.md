# Rise of Empires

RTS histórico original com simulação em **Rust (WebAssembly)** e apresentação em **Three.js**, inspirado nos clássicos do gênero (fronteiras nacionais, cidades como âncora da economia, eras históricas, atrito em território inimigo e maravilhas). Toda a arte (texturas procedurais, modelos low-poly, ícones pixel-art 24×24 e efeitos sonoros WAV) é gerada em código, e a simulação é 100% determinística em ponto fixo (`I32F32`).

## Funcionalidades implementadas

- **Mapa procedural determinístico:** relevo, lagos com margem/espuma, praias, planícies, florestas low-poly, colinas e montanhas com iluminação direcional e sombras.
- **Unidades, *flow fields* e formações:** seleção por clique e caixa de arrasto, pathfinding por *flow fields* com cache, formações (`Caixa`, `Linha`, `Cunha`), modelos low-poly por classe e animações procedurais de marcha/trabalho/combate.
- **Economia e dados em RON (`data/`):** Alimento, Madeira, Ferro, Riqueza e Conhecimento; fazendeiros trabalham dentro das fazendas (1 trabalhador, 3 fazendas/cidade), lenhadores espaçados cortam na floresta e entregam toras na madeireira (1 a 5 vagas conforme a mata próxima), mercadores trabalham dentro do pátio do mercado (1/cidade), Templo (1/cidade) e Universidade (1/cidade na Era Clássica), com limite global de coleta por cidade (*Commerce Cap*) e reparo/reforma de construções.
- **Território e combate:** cidades que projetam e expandem fronteiras nacionais, atrito em solo inimigo, triângulo de *counters* (`Infantaria` > `Cavalaria` > `Arqueiros` > `Infantaria`; `Cerco` 250% contra prédios), captura de cidades ao zerar o HP e névoa de guerra.
- **Progressão e conteúdo:** 4 eras (`Antiguidade`, `Era Clássica`, `Idade Média`, `Era da Pólvora`) com troca visual automática de unidades e construções, árvore de 12 pesquisas (4 ramos), 5 civilizações históricas (`Roma`, `Egito`, `Grécia`, `Pérsia`, `China`) com bônus e unidades únicas, e 5 Maravilhas globais.
- **IA e acabamento:** oponente IA determinístico (`Passiva`, `Fácil`, `Normal`, `Difícil`), menu principal e pausa, minimapa interativo, HUD com ícones e tooltips, som procedural e save/load determinístico bit-a-bit em RON.
- **Unidades navais e aéreas:** `Estaleiro` costeiro que treina `Galera` e `Galeão` com navegação determinística em água; `Aeródromo` (Idade Média+) que treina `Dirigível` / `Biplano` (Era da Pólvora) com voo livre sobre qualquer terreno, sombra projetada no chão e *counters* próprios.
- **Multiplayer Lockstep (TCP 1v1):** hospede (`HOSPEDAR LAN :7878`) ou conecte (`CONECTAR` / `ROE_JOIN=IP:7878`) com troca de `Command`s por turno e validação contínua de `checksum()`.
- **Campanha de Conquista:** mapa estratégico por turnos com 8 províncias interligadas (`Itália` até `Oriente`) que lançam batalhas em tempo real com bônus acumulados de recursos e tropas extras, salvando o progresso em RON.

## Como executar

Requisitos: Rust (edition 2024) com o alvo WebAssembly (`rustup target add wasm32-unknown-unknown`) e Node.js 22+.

```bash
./run.sh            # modo dev, com hot reload
./run.sh release    # build de produção
```

O script instala as dependências do npm quando preciso. Os comandos por trás dele, e os demais:

```bash
cd web
npm install

npm run app        # janela do Electron com hot reload
npm run dev        # o mesmo no navegador, em http://localhost:5173 (sem multiplayer)
npm start          # build de produção na janela do Electron
npm run package    # gera web/release/rise-of-empires_<versão>_amd64.deb
```

Com o jogo aberto, salve qualquer arquivo e a partida continua de onde estava:

| O que mudou | O que acontece |
|-------------|----------------|
| `web/src/**` (visual, HUD, menus) | O Vite troca os módulos na hora |
| `crates/sim`, `crates/wasm`, `data/*.ron` (regras) | O cargo recompila, e a partida é salva e recarregada nas regras novas |

Se uma regra nova for incompatível com a partida em andamento, o jogo avisa e começa outra. Uma sessão multiplayer é encerrada quando as regras mudam. No console de desenvolvimento, `game` dá acesso ao estado do cliente.

As variáveis de ambiente valem no Electron. No navegador, passe as mesmas chaves na URL (`?ROE_QUICKSTART=1&ROE_SEED=42`):

```bash
# Entrar direto em uma partida
ROE_QUICKSTART=1 ROE_NATION=roma ROE_ENEMY=grecia ROE_AI=normal ROE_SEED=42 npm run app

# Entrar direto na campanha
ROE_CAMPAIGN=1 npm run app

# Preencher o endereço do anfitrião no menu
ROE_JOIN=192.168.1.10:7878 npm run app
```

Testes:

```bash
cargo test -p roeSim -p roeWasm    # simulação e ponte, em Rust nativo
cd web && npm test                 # checksums do WebAssembly iguais aos nativos
cd web && npm run typecheck
```

## Controles principais

| Comando | Ação |
|---------|------|
| `WASD` / Setas / borda da tela | Mover câmera |
| Roda do mouse | Zoom |
| Clique esquerdo / arrastar | Selecionar unidade, grupo (caixa) ou construção |
| Clique direito | Ordem contextual (mover, atacar, coletar, construir/reformar) |
| Clique no minimapa | Mover câmera (esquerdo) / enviar tropas (direito) |
| `T` / `W` | Abrir Pesquisas & Eras / Maravilhas |
| `G` | Alternar formação (`Caixa` / `Linha` / `Cunha`) |
| `F` / `M` | Alternar Névoa de Guerra / Som |
| `H` / `E` | Focar Capital aliada / Capital inimiga |
| `F5` / `F9` / `F10` | Salvar rápido / Carregar rápido / Menu de pausa |

## Arquitetura do workspace

- `crates/sim` (`roeSim`) — núcleo 100% determinístico (sem `f32`/`f64`, sem iteração de `HashMap`), guiado exclusivamente por `Command`s com `checksum()` para validação de determinismo e save/load bit-a-bit.
- `crates/wasm` (`roeWasm`) — ponte WebAssembly: recebe `Command`s e pedidos em JSON, devolve o estado para desenhar e conduz o lockstep sem saber de rede.
- `web/src` — cliente TypeScript. `game.ts` guarda o estado e fala com a simulação; `terrain`, `units`, `buildings` e `models` desenham; `input`, `hud`, `menu` e `minimap` são a interface.
- `web/electron` — janela, saves em disco e conexão TCP do multiplayer.
- `data/` — definições de unidades, construções, tecnologias, eras, civilizações e maravilhas em RON.

## Licença

Distribuído sob a licença **MIT**. Veja [LICENSE](LICENSE).
