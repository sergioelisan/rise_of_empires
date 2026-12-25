# Rise of Empires

RTS histórico original com simulação em **Rust (WebAssembly)** e apresentação em **Three.js**, inspirado nos clássicos do gênero (fronteiras nacionais, cidades como âncora da economia, eras históricas, atrito em território inimigo e maravilhas). Toda a arte (texturas procedurais, modelos low-poly, ícones em gravura SVG e efeitos sonoros WAV) é gerada em código, exceto as fontes tipográficas (Old Standard, Playfair Display SC e UnifrakturCook, licença OFL), e a simulação é 100% determinística em ponto fixo (`I32F32`).

## Funcionalidades implementadas

- **Mapas grandes e sempre jogáveis:** seis tipos (`Grandes Planícies`, `Vale dos Rios`, `Passos da Cordilheira`, `Costa do Canal`, `Mar Interior`, `Terras Altas`) em 96, 128 ou 160 tiles de lado, com prévia no menu. Todo tile passável é alcançável a pé, as capitais se ligam por passagens largas, há espaço para várias cidades de cada lado, e nenhuma construção pode fechar uma passagem.
- **Terreno procedural determinístico:** relevo, lagos com margem/espuma, praias, planícies, florestas low-poly, colinas e montanhas com iluminação direcional e sombras.
- **Unidades, *flow fields* e formações:** seleção por clique e caixa de arrasto, pathfinding por *flow fields* com cache, formações (`Caixa`, `Linha`, `Cunha`), modelos low-poly por classe e animações procedurais de marcha/trabalho/combate.
- **Economia e dados em RON (`data/`):** Alimento, Madeira, Ferro, Riqueza e Conhecimento; fazendeiros trabalham dentro das fazendas (1 trabalhador, 5 fazendas/cidade), lenhadores espaçados cortam na floresta e entregam toras na madeireira (1 a 5 vagas conforme a mata próxima), **Moinho**, **Serraria** e **Fundição** (1 por cidade) que dão +20% às fazendas, madeireiras e minas da cidade, ampliam o limite de coleta do recurso e pesquisam uma técnica por era para o império todo, minas e madeireiras em qualquer lugar fora do território inimigo (−15% de rendimento fora do alcance das cidades, −33% fora do império), cada império começa com Centro Urbano, Fazenda e Biblioteca, mercadores trabalham dentro do pátio do mercado (1/cidade), mineradores quebram cada um a sua pedra ao redor da mina, Templo (1/cidade) e Universidade (1/cidade na Era Clássica, com sala de aula aberta onde um cidadão leciona e os outros estudam), com limite global de coleta por cidade (*Commerce Cap*) e reparo/reforma de construções.
- **Território e combate:** cidades que projetam fronteiras nacionais 25% além do próprio alcance, mais largas na capital e ampliadas a cada pesquisa militar; novos Centros Urbanos só dentro das próprias fronteiras; nomes históricos para as cidades (`data/cities.ron`: a capital é fixa por civilização, as demais são sorteadas sem repetir) escritos sob cada Centro Urbano, que ao ser selecionado colore no terreno o alcance da cidade; atrito em solo inimigo, triângulo de *counters* (`Infantaria` > `Cavalaria` > `Arqueiros` > `Infantaria`; `Cerco` 250% contra prédios), captura de cidades ao zerar o HP (as construções conquistadas mantêm a arquitetura do povo de origem, nas cores do novo dono) e névoa de guerra.
- **Progressão e conteúdo:** 4 eras (`Antiguidade`, `Era Clássica`, `Idade Média`, `Era da Pólvora`) com troca visual automática de unidades e construções, **Biblioteca** onde se pesquisa, com tempo e fila, 12 tecnologias em 4 categorias (militares, civis, econômicas e científicas) e o avanço de era, 5 civilizações históricas (`Roma`, `Egito`, `Grécia`, `Pérsia`, `China`) com bônus e unidades únicas, e 5 Maravilhas globais.
- **Arquitetura por civilização:** cada povo tem construções próprias, que evoluem a cada era: Roma (panteão, templo sobre pódio, castro), Grécia (ágora, Partenon, palestra), Egito (pilonos, obeliscos, Casa da Vida), Pérsia/Mesopotâmia (Porta de Ishtar, zigurate, apadana) e China (salão de beiral duplo, Templo do Céu, pagode).
- **Exércitos por civilização:** soldados, cavaleiros, cidadãos, máquinas de cerco, navios e aeronaves têm trajes, armas e símbolos de cada povo, que mudam por era: do legionário de lorica segmentada ao hoplita de aspis, do mameluco ao catafractário persa e ao junco chinês com proa de dragão.
- **IA e acabamento:** oponente IA determinístico (`Passiva`, `Fácil`, `Normal`, `Difícil`), menu principal e pausa, minimapa interativo, HUD em tema vitoriano (mogno, latão e papel impresso) com ícones e dicas, som procedural e save/load determinístico bit-a-bit em RON.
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

# Escolher o mapa: plains, rivers, passes, coast, inlandsea, highlands; medium, large, huge
ROE_QUICKSTART=1 ROE_MAP=rivers ROE_SIZE=huge npm run app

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
| Clique duplo em uma unidade | Selecionar todas as do mesmo tipo visíveis na tela (`Shift` soma à seleção) |
| `Ctrl` + `0` a `9` / `0` a `9` | Formar um agrupamento com a seleção / selecionar o agrupamento (os formados aparecem como ícones sob a barra superior) |
| Ícone acima do painel inferior | Mostra quantos cidadãos estão ociosos; clicar vai ao próximo |
| `.` / `,` | Selecionar o próximo cidadão ocioso / a próxima unidade militar ociosa |
| `,` duas vezes | Selecionar todas as unidades militares visíveis na tela |
| Clique direito | Ordem contextual (mover, atacar, coletar, construir/reformar) |
| Clique direito com uma construção que treina selecionada | Definir o ponto de encontro das novas unidades (na própria construção, remove) |
| Selecionar uma construção que treina | Mostra a fila de unidades, com ícones e o progresso da atual; clicar em um ícone cancela a unidade e devolve o custo |
| `Shift` + clique em uma unidade para treinar | Enfileirar 5 de uma vez (a fila aceita até 10) |
| Clique no minimapa | Mover câmera (esquerdo) / enviar tropas ou definir o ponto de encontro (direito) |
| `T` / `W` | Ir à Biblioteca (pesquisas e eras) / abrir Maravilhas |
| `Delete` | Demolir a construção selecionada (leva um tempo; clicar no ícone da demolição na fila cancela) |
| `Shift` + ordem, com cidadãos selecionados | Enfileirar tarefas (construir, coletar, reformar, mover, atacar), feitas na ordem dos cliques |
| `G` | Alternar formação (`Caixa` / `Linha` / `Cunha`) |
| `F` / `M` | Alternar Névoa de Guerra / Som |
| `H` / `E` | Focar Capital aliada / Capital inimiga |
| `F5` / `F9` / `F10` | Salvar rápido / Carregar rápido / Menu de pausa |

## Arquitetura do workspace

- `crates/sim` (`roeSim`) — núcleo 100% determinístico (sem `f32`/`f64`, sem iteração de `HashMap`), guiado exclusivamente por `Command`s com `checksum()` para validação de determinismo e save/load bit-a-bit.
- `crates/wasm` (`roeWasm`) — ponte WebAssembly: recebe `Command`s e pedidos em JSON, devolve o estado para desenhar e conduz o lockstep sem saber de rede.
- `web/src` — cliente TypeScript. `game.ts` guarda o estado e fala com a simulação; `terrain`, `units` e `buildings` desenham; `architecture/` modela as construções (um arquivo por civilização, `common.ts` com as construções de trabalho e `wonders.ts` com as maravilhas); `army/` modela as unidades (`nations.ts` define os trajes por civilização e era; `gear.ts`, os elmos, escudos e armas; `mounts.ts` e `machines.ts`, montarias, cerco, navios e aeronaves); `input`, `hud`, `menu` e `minimap` são a interface.
- `web/electron` — janela, saves em disco e conexão TCP do multiplayer.
- `data/` — definições de unidades, construções, tecnologias, eras, civilizações e maravilhas em RON.

## Licença

Distribuído sob a licença **MIT**. Veja [LICENSE](LICENSE).
