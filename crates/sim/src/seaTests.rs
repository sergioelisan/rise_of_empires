//! Rios, travessias e cidades do outro lado do mar.

use crate::data::ResourceBundle;
use crate::*;

const ME: PlayerId = PlayerId(0);
const FOE: PlayerId = PlayerId(1);
const RICH: ResourceBundle = ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };

/// Dois impérios num mapa plano, separados por uma faixa de `terrain` de x = `from` a `to`.
fn divided(terrain: TerrainType, from: u32, to: u32) -> SimWorld {
    let mut map = MapGrid::new(96, 96);
    for (x, y) in (from..to).flat_map(|x| (0..96).map(move |y| (x, y))) {
        map.setTile(x, y, terrain);
    }
    let mut world = SimWorld::newMatchAmong(map, GameData::loadDefault(), &["roma", "grecia"], &[(20, 48), (76, 48)], AiDifficulty::Passive);
    world.playerMut(ME).unwrap().resources = RICH;
    world
}

fn march(world: &mut SimWorld, id: UnitId, to: (u32, u32), ticks: u32) {
    let target = Vec2Fx::tileCenter(to.0, to.1);
    world.step(&[Command::MoveUnits { owner: ME, units: vec![id], target, formation: FormationKind::Box }]);
    for _ in 1..ticks {
        world.step(&[]);
    }
}

fn dock(world: &mut SimWorld) -> BuildingId {
    world.spawnCompletedBuilding(ME, "dock", (32, 60), None).unwrap()
}

#[test]
fn riversSlowTroopsAndTakeNoBuildings() {
    // Mesma viagem, com e sem rio no caminho.
    let time = |terrain: TerrainType| {
        let mut world = divided(terrain, 36, 44);
        let id = world.spawnUnitInternal(ME, "infantry", Vec2Fx::tileCenter(34, 70));
        march(&mut world, id, (48, 70), 1);
        (0..1000).find(|_| {
            world.step(&[]);
            world.unit(id).unwrap().order == UnitOrder::Idle
        }).expect("não chegou")
    };
    let (dry, wet) = (time(TerrainType::Grass), time(TerrainType::River));
    // Oito dos catorze tiles são de rio, na metade da velocidade.
    assert!((135..175).contains(&(wet * 100 / dry)), "{dry} e {wet} ticks");

    let mut world = divided(TerrainType::River, 30, 34);
    assert!(world.territory.ownerAtTile(31, 48) == Some(ME));
    assert!(!world.canPlaceBuilding(ME, "tower", (31, 52), None), "dentro do rio");
    assert!(world.canPlaceBuilding(ME, "tower", (28, 52), None), "na margem");
    // Navios não passam por ele.
    let ship = world.spawnUnitInternal(ME, "galley", Vec2Fx::tileCenter(31, 48));
    let before = world.unit(ship).unwrap().pos;
    march(&mut world, ship, (32, 60), 40);
    assert!(world.unit(ship).unwrap().pos.distance(before) < Fx::ONE);
}

#[test]
fn troopsCrossTheSeaOnlyWithADock() {
    let mut world = divided(TerrainType::Water, 36, 52);
    let id = world.spawnUnitInternal(ME, "infantry", Vec2Fx::tileCenter(30, 80));
    march(&mut world, id, (58, 80), 600);
    assert!(world.unit(id).unwrap().pos.x < Fx::from_num(36), "sem Estaleiro ninguém embarca");

    let port = dock(&mut world);
    march(&mut world, id, (58, 80), 90);
    assert!(world.isAfloat(world.unit(id).unwrap()));
    // Quem já embarcou termina a viagem mesmo sem o Estaleiro, e a partida salva continua igual.
    world.buildings.retain(|b| b.id != port);
    let mut loaded = deserializeWorld(&serializeWorld(&world).unwrap(), GameData::loadDefault()).unwrap();
    for w in [&mut world, &mut loaded] {
        for _ in 0..500 {
            w.step(&[]);
        }
    }
    assert_eq!(world.checksum(), loaded.checksum());
    assert_eq!(world.unit(id).unwrap().pos, Vec2Fx::tileCenter(58, 80));
}

#[test]
fn embarkedTroopsDoNotFightUntilTheyLand() {
    let mut world = divided(TerrainType::Water, 36, 52);
    dock(&mut world);
    let target = world.spawnCompletedBuilding(FOE, "farm", (54, 80), None).unwrap();
    let archer = world.spawnUnitInternal(ME, "archer", Vec2Fx::tileCenter(34, 80));
    world.step(&[Command::AttackBuilding { owner: ME, units: vec![archer], target }]);
    let full = world.building(target).unwrap().hp;
    let mut landed = false;
    for _ in 0..900 {
        world.step(&[]);
        let Some(farm) = world.building(target) else { break };
        landed |= !world.isAfloat(world.unit(archer).unwrap()) && world.unit(archer).unwrap().pos.x > Fx::from_num(50);
        assert!(landed || farm.hp == full, "atirou do barco");
    }
    assert!(landed && world.building(target).is_none_or(|b| b.hp < full), "desembarcou e atacou");

    // Quem está em terra não entra no mar atrás de um navio.
    let ship = world.spawnUnitInternal(FOE, "galley", Vec2Fx::tileCenter(44, 20));
    let soldier = world.spawnUnitInternal(ME, "infantry", Vec2Fx::tileCenter(33, 20));
    world.step(&[Command::AttackUnit { owner: ME, units: vec![soldier], target: ship }]);
    for _ in 0..200 {
        world.step(&[]);
        assert!(world.unit(soldier).is_none_or(|u| !world.isAfloat(u)));
    }
}

#[test]
fn aCityCanBeFoundedOverseasNearTheCoast() {
    let mut world = divided(TerrainType::Water, 36, 52);
    let free = |world: &SimWorld, x: u32| world.canPlaceBuilding(ME, "city_center", (x, 80), None);
    assert!(!free(&world, 30), "na própria terra, só dentro das fronteiras");
    assert!(free(&world, 54), "do outro lado do mar, na costa");
    assert!(!free(&world, 66), "longe da costa");
    assert!(!world.canPlaceBuilding(ME, "city_center", (60, 48), None), "em solo inimigo");
    // Com a primeira de pé, as próximas ali seguem a regra de sempre.
    let citizen = world.units.iter().find(|u| u.owner == ME && u.class == UnitClass::Citizen).unwrap().id;
    dock(&mut world);
    world.step(&[Command::ConstructBuilding { owner: ME, builders: vec![citizen], kind: "city_center".into(), tile: (54, 80), wonderId: None }]);
    for _ in 0..1500 {
        world.step(&[]);
    }
    let city = world.cities.iter().find(|c| c.owner == ME && c.centerTile.0 > 50).expect("o cidadão atravessou e construiu");
    assert!(world.building(city.buildingId).unwrap().isComplete());
    assert!(!world.canPlaceBuilding(ME, "city_center", (54, 10), None), "longe das fronteiras de novo");
}

#[test]
fn wagonsNeverTradeAcrossTheSea() {
    let mut world = divided(TerrainType::Water, 36, 52);
    dock(&mut world);
    let home = world.spawnCompletedBuilding(ME, "market", (24, 56), None).unwrap();
    world.spawnCompletedBuilding(ME, "market", (56, 80), None).unwrap();
    assert_eq!(world.tradeSlots(home), (0, 0));
    world.spawnCompletedBuilding(ME, "market", (12, 40), None).unwrap();
    assert_eq!(world.tradeSlots(home).1, 1);
}

/// Com Estaleiro, quem explora vê a própria terra e depois as outras.
#[test]
fn explorersGoOverseas() {
    let mut world = divided(TerrainType::Water, 40, 48);
    dock(&mut world);
    let scout = world.spawnUnitInternal(ME, "cavalry", Vec2Fx::tileCenter(30, 70));
    world.step(&[Command::Explore { owner: ME, units: vec![scout], start: true }]);
    let landed = (0..6000).any(|_| {
        world.step(&[]);
        world.unit(scout).is_some_and(|u| u.pos.x > Fx::from_num(48))
    });
    assert!(landed);
}

/// Uma partida só de IAs num mapa planejado. Devolve o mundo e quantas tropas desembarcaram em outra terra.
fn playAlone(plan: MapPlan, players: usize, ticks: u64) -> (SimWorld, usize, usize) {
    let data = GameData::loadDefault();
    let nations: Vec<String> = data.nations.iter().take(players).map(|n| n.id.clone()).collect();
    let nations: Vec<&str> = nations.iter().map(String::as_str).collect();
    let sites = plan.startSites(players);
    let mut world = SimWorld::newMatchAmong(plan.generate(&sites), data, &nations, &sites, AiDifficulty::Hard);
    world.players[0].aiDifficulty = Some(AiDifficulty::Hard);
    let homes: Vec<Option<u16>> = world.cities.iter().map(|c| world.map.landAt(c.centerTile.0, c.centerTile.1)).collect();
    let mut landed = std::collections::BTreeSet::new();
    while world.tick < ticks && world.winner.is_none() {
        world.step(&[]);
        if world.tick % 100 == 0 {
            for u in world.units.iter().filter(|u| u.owner != PlayerId::NATIVE && u.domain == MovementDomain::Land && !u.class.isCivilian()) {
                let at = (u.pos.x.to_num(), u.pos.y.to_num());
                if world.map.landAt(at.0, at.1).is_some_and(|land| Some(land) != homes[usize::from(u.owner.0)]) {
                    landed.insert(u.id);
                }
            }
        }
    }
    let abroad = |c: &City| world.map.landAt(c.centerTile.0, c.centerTile.1) != homes[usize::from(c.owner.0)];
    let founded = world.cities.iter().filter(|c| abroad(c)).count();
    (world, landed.len(), founded)
}

/// `ROE_SOAK=1 cargo test --release -p roeSim soak -- --nocapture` joga todos os pré-definidos e resume cada partida.
#[test]
fn soakPresets() {
    if std::env::var_os("ROE_SOAK").is_none() {
        return;
    }
    std::thread::scope(|scope| {
        for size in [MapSize::Small, MapSize::Medium] {
            for kind in MapKind::PRESETS {
                scope.spawn(move || {
                    let players = size.maxOpponents() + 1;
                    let started = std::time::Instant::now();
                    let (world, landed, founded) = playAlone(MapPlan { kind, side: size.tiles(), ..Default::default() }, players, 72_000);
                    let mut out = format!("{kind:?} {size:?}: {} ticks, vencedor {:?}, {landed} desembarques, {founded} cidades fora, {:?}\n", world.tick, world.winner, started.elapsed());
                    for p in &world.players {
                        let count = |kind: &str| world.buildings.iter().filter(|b| b.owner == p.id && b.kind == kind).count();
                        let cities = world.cityCount(p.id);
                        out += &format!(
                            "   {} era {} cidades {cities} estaleiros {} madeireiras {} minas {} obras {} unidades {} no mar {} madeira {} (+{}) ferro {} (+{})\n",
                            p.nationId, p.age, count("dock"), count("lumber_camp"), count("mine"),
                            world.buildings.iter().filter(|b| b.owner == p.id).count(),
                            world.units.iter().filter(|u| u.owner == p.id).count(),
                            world.units.iter().filter(|u| u.owner == p.id && world.isAfloat(u)).count(),
                            p.resources.wood, p.gatherRates.wood, p.resources.metal, p.gatherRates.metal,
                        );
                    }
                    println!("{out}");
                });
            }
        }
    });
}

/// A IA sai da própria ilha: constrói Estaleiro e desembarca nas dos outros.
#[test]
fn aiFightsAcrossTheSea() {
    let (world, landed, _) = playAlone(MapPlan { kind: MapKind::Archipelago, side: 128, ..Default::default() }, 3, 40_000);
    assert!(landed >= 10, "{landed} desembarques");
    assert!(world.buildings.iter().any(|b| b.kind == "dock"));
}

/// Mesmo com pouca madeira, no Deserto a IA ergue a cidade dela.
#[test]
fn aiGrowsInTheDesert() {
    let (world, ..) = playAlone(MapPlan { kind: MapKind::Desert, side: 128, ..Default::default() }, 2, 16_000);
    for p in &world.players {
        let has = |kind: &str| world.buildings.iter().any(|b| b.owner == p.id && b.kind == kind);
        assert!(["lumber_camp", "barracks", "mine", "market"].into_iter().all(has), "{}", p.nationId);
    }
}
