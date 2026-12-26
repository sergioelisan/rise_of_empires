//! Ponte WebAssembly da simulação. O JavaScript escreve um pedido JSON na memória, chama `roeCall`
//! e lê a resposta em `roeOutPtr`. O estado do mundo só muda por `Command`s, como no resto do jogo.

// Os objetos de `view.rs` têm muitos campos, e `json!` gasta uma recursão com cada um.
#![recursion_limit = "256"]

mod lockstep;
mod view;

use std::cell::RefCell;

use roeSim::{
    AiDifficulty, BuildingId, CampaignState, Command, GameData, MapGrid, MapKind, MapOptions, MapPlan, MapSize, MatchHandshake,
    PlayerId, ResourceBundle, SimWorld, TerrainType, Vec2Fx, deserializeWorld, serializeWorld,
};
use serde::Deserialize;
use serde_json::{Value, json};

use lockstep::Lockstep;

fn setUpDemo(world: &mut SimWorld) {
    let Some((cx, cy)) =
        world.cities.iter().find(|c| c.owner == PlayerId(0)).map(|c| c.centerTile)
    else {
        return;
    };
    for dy in 2..=9 {
        for dx in 2..=10 {
            let x = (cx + dx).min(world.map.width - 2);
            let y = (cy + dy).min(world.map.height - 2);
            let sand = dx <= 4 || dy <= 3;
            world.map.setTile(x, y, if sand { TerrainType::Sand } else { TerrainType::Water });
        }
    }
    if let Some(player) = world.playerMut(PlayerId(0)) {
        player.age = 3;
        player.resources =
            ResourceBundle { food: 1500, wood: 1500, metal: 1500, wealth: 1500, knowledge: 1500 };
    }
    let spawn = |kind: &str, dx, dy| Command::SpawnTypedUnit {
        owner: PlayerId(0),
        kind: kind.into(),
        pos: Vec2Fx::tileCenter(cx + dx, cy + dy),
    };
    world.step(&[spawn("galley", 6, 6), spawn("warship", 8, 7), spawn("airship", 4, 4)]);
}

#[derive(Default)]
pub struct Game {
    world: Option<SimWorld>,
    campaign: Option<CampaignState>,
    net: Option<Lockstep>,
    /// O último mapa gerado: a partida costuma começar no que a prévia do menu acabou de mostrar.
    lastMap: Option<(MapKey, Vec<(u32, u32)>, MapGrid)>,
}

/// O que define um mapa: o plano dele e quantos impérios nascem ali.
type MapKey = (MapPlan, usize);

/// O mapa pedido pelo cliente.
#[derive(Clone, Copy, Deserialize)]
struct MapChoice {
    seed: u64,
    #[serde(default)]
    map: MapKind,
    #[serde(default)]
    size: MapSize,
    #[serde(default)]
    options: MapOptions,
}

impl MapChoice {
    fn plan(self) -> MapPlan {
        MapPlan { kind: self.map, side: self.size.tiles(), seed: self.seed, options: self.options }
    }
}

/// Recusa mais impérios do que o tamanho do mapa comporta.
fn checkPlayers(size: MapSize, players: usize) -> Result<(), String> {
    let most = size.maxOpponents() + 1;
    if (2..=most).contains(&players) { Ok(()) } else { Err(format!("este mapa comporta de 2 a {most} imperios")) }
}

fn two() -> usize {
    2
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase")]
enum Request {
    /// Catálogo completo de `data/*.ron`.
    Data,
    NewMatch {
        #[serde(flatten)]
        choice: MapChoice,
        /// A do jogador e a de cada oponente.
        nations: Vec<String>,
        ai: AiDifficulty,
        /// Cena de conferência visual com navios e aeronave perto da capital.
        #[serde(default)]
        demo: bool,
    },
    /// Uma partida preparada do tutorial; devolve os lugares e as tropas que os objetivos dela citam.
    Tutorial { lesson: String },
    /// Terreno e capitais de um mapa ainda não jogado, para a prévia do menu.
    MapPreview {
        #[serde(flatten)]
        choice: MapChoice,
        #[serde(default = "two")]
        players: usize,
    },
    /// Aplica os comandos e avança `ticks` passos (os comandos entram só no primeiro).
    Step { commands: Vec<Command>, ticks: u32 },
    Snapshot,
    /// Custos efetivos, limites e permissões do jogador para a HUD.
    Hud {
        player: PlayerId,
        #[serde(default)]
        building: Option<BuildingId>,
    },
    CanPlace { player: PlayerId, kind: String, tile: (u32, u32), wonder: Option<String> },
    Placement { player: PlayerId, kind: String, tile: (u32, u32), wonder: Option<String> },
    WorkerSlots { kind: String, tile: (u32, u32), footprint: u32 },
    Efficiency { player: PlayerId, kind: String, center: (u32, u32) },
    Streets,
    Roads,
    Quota { player: PlayerId, kind: String, center: (u32, u32) },
    Checksum,
    Save,
    Load { ron: String },

    CampaignNew { nation: String },
    CampaignLoad { ron: String },
    CampaignSave,
    CampaignView,
    CampaignInvade { province: usize },
    /// Sai da batalha sem consequências (voltar ao menu, iniciar partida avulsa).
    CampaignAbandon,
    CampaignFinish,

    NetHost { handshake: MatchHandshake },
    NetJoin,
    NetReceive { line: String },
    /// Cria o mundo a partir do handshake recebido.
    NetStart,
    /// Tenta avançar um tick; devolve as linhas que devem ser enviadas ao par remoto.
    NetTick { commands: Vec<Command> },
    NetClose,
}

impl Game {
    fn world(&mut self) -> Result<&mut SimWorld, String> {
        self.world.as_mut().ok_or_else(|| "nenhuma partida carregada".into())
    }

    fn campaign(&mut self) -> Result<&mut CampaignState, String> {
        self.campaign.as_mut().ok_or_else(|| "nenhuma campanha aberta".into())
    }

    /// O mapa e os lugares das capitais nele.
    fn map(&mut self, key: MapKey) -> (&MapGrid, &[(u32, u32)]) {
        if self.lastMap.as_ref().is_none_or(|(last, ..)| *last != key) {
            let (plan, players) = key;
            let sites = plan.startSites(players);
            let map = plan.generate(&sites);
            self.lastMap = Some((key, sites, map));
        }
        let (_, sites, map) = self.lastMap.as_ref().expect("gerado acima");
        (map, sites)
    }

    fn startMatch(
        &mut self,
        choice: MapChoice,
        nations: &[&str],
        ai: AiDifficulty,
    ) -> Result<(), String> {
        let data = GameData::loadDefault();
        for (i, id) in nations.iter().enumerate() {
            data.nation(id).ok_or_else(|| format!("civilizacao desconhecida: {id}"))?;
            if nations[..i].contains(id) {
                return Err(format!("civilizacao repetida: {id}"));
            }
        }
        checkPlayers(choice.size, nations.len())?;
        let key = (choice.plan(), nations.len());
        let (map, sites) = self.map(key);
        self.world = Some(SimWorld::newMatchAmong(map.clone(), data, nations, sites, ai));
        Ok(())
    }

    pub fn handle(&mut self, request: &str) -> Result<Value, String> {
        let request: Request =
            serde_json::from_str(request).map_err(|e| format!("pedido invalido: {e}"))?;
        Ok(match request {
            Request::Data => view::gameData(&GameData::loadDefault()),
            Request::NewMatch { choice, nations, ai, demo } => {
                self.net = None;
                let ai = if demo { AiDifficulty::Passive } else { ai };
                let nations: Vec<&str> = nations.iter().map(String::as_str).collect();
                self.startMatch(choice, &nations, ai)?;
                if demo {
                    setUpDemo(self.world()?);
                }
                Value::Null
            }
            Request::Tutorial { lesson } => {
                let lesson = roeSim::tutorial::prepare(&lesson, GameData::loadDefault())?;
                self.net = None;
                self.world = Some(lesson.world);
                json!({ "spots": lesson.spots, "squads": lesson.squads })
            }
            Request::MapPreview { choice, players } => {
                checkPlayers(choice.size, players)?;
                let key = (choice.plan(), players);
                let (map, sites) = self.map(key);
                view::mapPreview(map, sites)
            }
            Request::Step { commands, ticks } => {
                let world = self.world()?;
                for i in 0..ticks {
                    world.step(if i == 0 { &commands } else { &[] });
                }
                Value::Null
            }
            Request::Snapshot => view::snapshot(self.world()?),
            Request::Hud { player, building } => view::hud(self.world()?, player, building),
            Request::CanPlace { player, kind, tile, wonder } => {
                json!(self.world()?.canPlaceBuilding(player, &kind, tile, wonder.as_deref()))
            }
            Request::Placement { player, kind, tile, wonder } => {
                view::placement(self.world()?, player, &kind, tile, wonder.as_deref())
            }
            Request::WorkerSlots { kind, tile, footprint } => {
                json!(self.world()?.computeWorkerSlots(&kind, tile, footprint))
            }
            Request::Efficiency { player, kind, center } => {
                json!(self.world()?.efficiencyPct(player, &kind, center))
            }
            Request::Streets => view::streets(self.world()?),
            Request::Roads => view::roads(self.world()?),
            Request::Quota { player, kind, center } => view::quota(self.world()?, player, &kind, center),
            Request::Checksum => json!(format!("{:016x}", self.world()?.checksum())),
            Request::Save => json!(serializeWorld(self.world()?)?),
            Request::Load { ron } => {
                let loaded = deserializeWorld(&ron, GameData::loadDefault())?;
                self.net = None;
                self.world = Some(loaded);
                Value::Null
            }

            Request::CampaignNew { nation } => {
                self.campaign = Some(CampaignState::new(nation));
                Value::Null
            }
            Request::CampaignLoad { ron } => {
                self.campaign =
                    Some(ron::from_str(&ron).map_err(|e| format!("parse campanha: {e}"))?);
                Value::Null
            }
            Request::CampaignSave => {
                let config = ron::ser::PrettyConfig::default();
                json!(
                    ron::ser::to_string_pretty(self.campaign()?, config)
                        .map_err(|e| format!("serializar campanha: {e}"))?
                )
            }
            Request::CampaignView => self.campaign.as_ref().map_or(Value::Null, view::campaign),
            Request::CampaignInvade { province } => {
                let camp = self.campaign()?;
                if !camp.canInvade(province) {
                    return Err("provincia fora de alcance".into());
                }
                camp.activeBattleProvince = Some(province);
                let camp = camp.clone();
                let target = &camp.provinces[province];
                self.net = None;
                self.startMatch(
                    MapChoice { map: target.mapKind, size: MapSize::Small, seed: target.mapSeed, options: MapOptions::default() },
                    &[&camp.playerNation, &target.nationId],
                    target.difficulty,
                )?;
                self.world()?.applyCampaignBonuses(PlayerId(0), &camp);
                Value::Null
            }
            Request::CampaignAbandon => {
                if let Some(camp) = &mut self.campaign {
                    camp.activeBattleProvince = None;
                }
                Value::Null
            }
            Request::CampaignFinish => {
                let won = self.world()?.winner == Some(PlayerId(0));
                let camp = self.campaign()?;
                let Some(id) = camp.activeBattleProvince.take() else { return Ok(Value::Null) };
                if won {
                    camp.conquerProvince(id);
                } else {
                    camp.turn += 1;
                }
                json!({ "won": won, "province": camp.provinces.get(id).map(|p| &p.name) })
            }

            Request::NetHost { handshake } => {
                self.net = Some(Lockstep::host(handshake)?);
                Value::Null
            }
            Request::NetJoin => {
                self.net = Some(Lockstep::client());
                Value::Null
            }
            Request::NetReceive { line } => {
                let net = self.net.as_mut().ok_or("sem sessao de rede")?;
                net.receive(&line)?;
                json!(net.handshake.is_some())
            }
            Request::NetStart => {
                let net = self.net.as_mut().ok_or("sem sessao de rede")?;
                let hs = net.handshake.clone().ok_or("handshake ausente")?;
                let result = json!({
                    "send": net.takeOutbox(),
                    "player": net.localPlayer(),
                    "nations": [hs.hostNation, hs.clientNation],
                });
                self.startMatch(
                    MapChoice { map: hs.mapKind, size: hs.mapSize, seed: hs.mapSeed, options: hs.mapOptions },
                    &[&hs.hostNation, &hs.clientNation],
                    AiDifficulty::Passive,
                )?;
                result
            }
            Request::NetTick { mut commands } => {
                let net = self.net.as_mut().ok_or("sem sessao de rede")?;
                let world = self.world.as_mut().ok_or("nenhuma partida carregada")?;
                let stepped = net.tick(world, &mut commands)?;
                json!({
                    "stepped": stepped,
                    "send": net.takeOutbox(),
                    // Comandos ainda não aceitos voltam para a fila do cliente.
                    "requeue": commands,
                    "turn": net.currentTurn,
                    "desync": net.desyncDetected,
                })
            }
            Request::NetClose => {
                self.net = None;
                Value::Null
            }
        })
    }
}

// --- ABI do WebAssembly ---

thread_local! {
    static GAME: RefCell<Game> = RefCell::new(Game::default());
    static OUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

/// Reserva `len` bytes para o pedido; `roeCall` devolve essa memória.
#[unsafe(no_mangle)]
pub extern "C" fn roeAlloc(len: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; len].into_boxed_slice()).cast()
}

/// Executa o pedido JSON e devolve o tamanho da resposta `{"ok":...}` ou `{"err":"..."}`.
///
/// # Safety
/// `ptr` deve vir de `roeAlloc(len)` e não pode ser usado de novo depois da chamada.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn roeCall(ptr: *mut u8, len: usize) -> usize {
    let bytes = unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)) };
    let result = std::str::from_utf8(&bytes)
        .map_err(|e| e.to_string())
        .and_then(|request| GAME.with_borrow_mut(|game| game.handle(request)));
    let response = match result {
        Ok(value) => json!({ "ok": value }),
        Err(message) => json!({ "err": message }),
    };
    respond(response.to_string().into_bytes())
}

/// Grades do mapa em binário: `0` alturas (f32), `1` terreno, `2` donos (255 = ninguém),
/// `3` névoa do jogador `arg`.
#[unsafe(no_mangle)]
pub extern "C" fn roeGrid(kind: u32, arg: u32) -> usize {
    respond(GAME.with_borrow(|game| {
        game.world.as_ref().map_or(Vec::new(), |world| view::grid(world, kind, PlayerId(arg as u8)))
    }))
}

fn respond(bytes: Vec<u8>) -> usize {
    OUT.with_borrow_mut(|out| {
        *out = bytes;
        out.len()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn roeOutPtr() -> *const u8 {
    OUT.with_borrow(|out| out.as_ptr())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ok(game: &mut Game, request: Value) -> Value {
        game.handle(&request.to_string()).unwrap_or_else(|e| panic!("{request}: {e}"))
    }

    fn newGame() -> Game {
        let mut game = Game::default();
        ok(&mut game, json!({"op":"newMatch","seed":42,"nations":["roma","grecia"],"ai":"Hard"}));
        game
    }

    #[test]
    fn commandsFromJsonMoveUnits() {
        let mut game = newGame();
        let snap = ok(&mut game, json!({"op":"snapshot"}));
        let unit = snap["units"].as_array().unwrap().iter().find(|u| u["owner"] == 0).unwrap();
        let (id, x) = (unit["id"].clone(), unit["x"].as_f64().unwrap());
        let bits = |v: f64| (v * 100.0).round() as i64 * (1i64 << 32) / 100;
        let target = [bits(x + 3.0), bits(unit["y"].as_f64().unwrap())];
        ok(&mut game, json!({"op":"step","ticks":10,"commands":[
            {"MoveUnits":{"owner":0,"units":[id],"target":target,"formation":"Line"}}]}));
        let snap = ok(&mut game, json!({"op":"snapshot"}));
        assert_eq!(snap["tick"], 10);
        let moved = snap["units"].as_array().unwrap().iter().find(|u| u["id"] == id).unwrap();
        assert_ne!(moved["x"].as_f64().unwrap(), x);
    }

    #[test]
    fn everyMapSizeStartsAndMatchesItsPreview() {
        for (size, tiles) in [("Small", 128), ("Medium", 256), ("Large", 512), ("Huge", 1024)] {
            let map = json!({"seed": 9, "map": "InlandSea", "size": size});
            let mut request = map.clone();
            request["op"] = json!("mapPreview");
            let mut game = Game::default();
            let preview = ok(&mut game, request);
            assert_eq!(preview["width"], tiles);
            let mut request = map;
            request["op"] = json!("newMatch");
            request["nations"] = json!(["roma", "grecia"]);
            request["ai"] = json!("Easy");
            ok(&mut game, request);
            let world = game.world().unwrap();
            let played: String =
                view::grid(world, 1, PlayerId(0)).iter().map(|t| char::from(b'0' + t)).collect();
            assert_eq!(preview["tiles"], played);
            // Cada capital nasce no lugar marcado na prévia.
            for (city, spot) in world.cities.iter().zip(preview["capitals"].as_array().unwrap()) {
                let away = |tile: u32, i: usize| tile.abs_diff(spot[i].as_u64().unwrap() as u32);
                assert!(away(city.centerTile.0, 0) <= 4 && away(city.centerTile.1, 1) <= 4);
            }
        }
    }

    #[test]
    fn eachMapSizeHasItsOwnLimitOfOpponents() {
        let mut game = Game::default();
        let data = ok(&mut game, json!({"op":"data"}));
        let ids: Vec<&Value> = data["nations"].as_array().unwrap().iter().map(|n| &n["id"]).collect();
        for size in data["mapSizes"].as_array().unwrap() {
            let most = size["maxOpponents"].as_u64().unwrap() as usize + 1;
            let map = json!({"seed": 3, "map": "Coast", "size": size["id"], "ai": "Easy"});
            let start = |players: usize| {
                let mut request = map.clone();
                request["op"] = json!("newMatch");
                request["nations"] = json!(ids[..players]);
                request.to_string()
            };
            game.handle(&start(most)).unwrap();
            assert_eq!(game.world().unwrap().players.len(), most);
            let mut request = map.clone();
            request["op"] = json!("mapPreview");
            request["players"] = json!(most);
            let preview = ok(&mut game, request);
            for (city, spot) in game.world().unwrap().cities.iter().zip(preview["capitals"].as_array().unwrap()) {
                let away = |tile: u32, i: usize| tile.abs_diff(spot[i].as_u64().unwrap() as u32);
                assert!(away(city.centerTile.0, 0) <= 4 && away(city.centerTile.1, 1) <= 4);
            }
            assert!(game.handle(&start(most + 1)).is_err());
            assert!(game.handle(&start(1)).is_err());
        }
        let twice = json!({"op":"newMatch","seed":1,"nations":["roma","roma"],"ai":"Easy"});
        assert!(game.handle(&twice.to_string()).is_err());
    }

    #[test]
    fn saveAndLoadKeepChecksum() {
        let mut game = newGame();
        ok(&mut game, json!({"op":"step","ticks":300,"commands":[]}));
        let before = ok(&mut game, json!({"op":"checksum"}));
        let ron = ok(&mut game, json!({"op":"save"}));
        let mut other = Game::default();
        ok(&mut other, json!({"op":"load","ron":ron}));
        assert_eq!(ok(&mut other, json!({"op":"checksum"})), before);
        for g in [&mut game, &mut other] {
            ok(g, json!({"op":"step","ticks":200,"commands":[]}));
        }
        let after = ok(&mut game, json!({"op":"checksum"}));
        assert_eq!(ok(&mut other, json!({"op":"checksum"})), after);
    }

    #[test]
    fn campaignInvasionAppliesBonusesAndRetreatAdvancesTurn() {
        let mut game = Game::default();
        ok(&mut game, json!({"op":"campaignNew","nation":"roma"}));
        assert!(game.handle(r#"{"op":"campaignInvade","province":7}"#).is_err());
        ok(&mut game, json!({"op":"campaignInvade","province":1}));
        assert_eq!(game.world().unwrap().player(PlayerId(0)).unwrap().resources.food, 260 + 80);
        assert_eq!(ok(&mut game, json!({"op":"campaignFinish"}))["won"], false);
        assert_eq!(ok(&mut game, json!({"op":"campaignView"}))["turn"], 2);
    }

    /// Escreve checksums de referência para `web/test` comparar com o WebAssembly.
    #[test]
    fn nativeChecksumsForWasmComparison() {
        let mut game = newGame();
        let mut sums = Vec::new();
        for _ in 0..12 {
            ok(&mut game, json!({"op":"step","ticks":250,"commands":[]}));
            sums.push(ok(&mut game, json!({"op":"checksum"})));
        }
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../web/test/checksums.json");
        let expected: Vec<Value> =
            serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
        assert_eq!(sums, expected, "se a regra mudou de proposito, atualize web/test/checksums.json");
    }
}
