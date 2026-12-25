//! Conversão do estado da simulação para o cliente. Floats aparecem só aqui, na saída.

use roeSim::{
    AiDifficulty, BuildingId, CampaignState, Command, FogState, Fx, GameData, MapGrid, MapKind, MapSize, PlayerId,
    SimWorld, TerrainType, UnitOrder, capitalAnchors,
};
use serde_json::{Value, json};

fn f(v: Fx) -> f64 {
    v.to_num::<f64>()
}

pub fn gameData(data: &GameData) -> Value {
    let ai = [AiDifficulty::Passive, AiDifficulty::Easy, AiDifficulty::Normal, AiDifficulty::Hard];
    json!({
        "units": data.units,
        "buildings": data.buildings,
        "ages": data.ages,
        "techs": data.techs,
        "nations": data.nations,
        "wonders": data.wonders,
        "difficulties": ai.map(|d| json!({ "id": d, "label": d.label() })),
        "maps": MapKind::ALL.map(|m| json!({ "id": m, "label": m.label(), "summary": m.summary() })),
        "mapSizes": MapSize::ALL.map(|s| json!({ "id": s, "label": s.label(), "tiles": s.tiles() })),
    })
}

fn orderLabel(order: &UnitOrder) -> &'static str {
    match order {
        UnitOrder::Idle => "Parado",
        UnitOrder::Move { .. } => "Em marcha",
        UnitOrder::AttackUnit(_) => "Atacando unidade",
        UnitOrder::AttackBuilding(_) => "Atacando construção",
        UnitOrder::Gather { .. } => "Coletando",
        UnitOrder::Build(_) => "Construindo",
        UnitOrder::Repair(_) => "Reformando",
    }
}

/// Id do ícone que representa uma tarefa na fila de um cidadão.
fn taskIcon(w: &SimWorld, task: &Command) -> String {
    let id = match task {
        Command::RepairBuilding { target, .. } => w.building(*target).map_or("build", |b| b.kind.as_str()),
        Command::GatherAt { tile, .. } => match w.buildingAtTile(tile.0, tile.1) {
            Some(b) => b.kind.as_str(),
            None if w.map.tile(tile.0, tile.1) == Some(TerrainType::Forest) => "wood",
            None => "metal",
        },
        Command::AttackUnit { .. } | Command::AttackBuilding { .. } => "attack",
        _ => "move",
    };
    id.into()
}

pub fn snapshot(w: &SimWorld) -> Value {
    json!({
        "tick": w.tick,
        "width": w.map.width,
        "height": w.map.height,
        "seed": w.map.seed,
        "winner": w.winner,
        "territoryVersion": w.territory.version,
        "players": w.players.iter().map(|p| json!({
            "id": p.id,
            "nation": p.nationId,
            "age": p.age,
            "resources": p.resources,
            "rates": p.gatherRates,
            "commerceCap": p.commerceCap,
            "caps": p.resourceCaps,
            "libraryTechs": p.libraryTechs(&w.data),
            "techs": p.researchedTechs,
            "wonders": p.wondersBuilt,
            "fogVersion": p.fogVersion,
            "ai": p.aiDifficulty.map(AiDifficulty::label),
        })).collect::<Vec<_>>(),
        "units": w.units.iter().map(|u| json!({
            "id": u.id,
            "owner": u.owner,
            "kind": u.kind,
            "class": u.class,
            "domain": u.domain,
            "x": f(u.pos.x), "y": f(u.pos.y),
            "px": f(u.prevPos.x), "py": f(u.prevPos.y),
            "fx": f(u.facing.x), "fy": f(u.facing.y),
            "hp": u.hp, "maxHp": u.maxHp, "attack": u.attack, "armor": u.armor,
            "lunging": u.attackCooldownMax > 0
                && u.attackCooldown > u.attackCooldownMax.saturating_sub(5),
            "tier": u.eraTier,
            "order": orderLabel(&u.order),
            "idle": u.order == UnitOrder::Idle,
            "tasks": u.tasks.iter().map(|t| taskIcon(w, t)).collect::<Vec<_>>(),
            "attrition": u.inEnemyTerritory,
            "work": u.workAnim,
            "carrying": u.returningToDropoff,
        })).collect::<Vec<_>>(),
        "buildings": w.buildings.iter().map(|b| json!({
            "id": b.id,
            "owner": b.owner,
            "founder": b.founder.unwrap_or(b.owner),
            "kind": b.kind,
            "wonder": b.wonderId,
            "tile": b.tile,
            "footprint": b.footprint,
            "hp": b.hp, "maxHp": b.maxHp,
            "progress": b.buildProgress, "required": b.buildRequired,
            "complete": b.isComplete(),
            "slots": b.workerSlots,
            "efficiency": w.efficiencyPct(b.owner, &b.kind, b.centerTile()),
            "workers": if b.workerSlots > 0 { w.buildingAssignedWorkers(b.id) } else { 0 },
            "queue": b.trainQueue.iter().map(|t| json!({
                "kind": t.unitKind, "left": t.remainingTicks, "total": t.totalTicks,
            })).collect::<Vec<_>>(),
            "research": b.researchQueue.iter().map(|r| json!({
                "kind": r.id, "left": r.remainingTicks, "total": r.totalTicks,
            })).collect::<Vec<_>>(),
            "demolition": b.demolition.map(|d| json!({
                "kind": "demolish", "left": d.remainingTicks, "total": d.totalTicks,
            })),
            "rally": b.rallyPoint.map(|p| [f(p.x), f(p.y)]),
            "city": b.cityId,
        })).collect::<Vec<_>>(),
        "cities": w.cities.iter().map(|c| json!({
            "id": c.id, "owner": c.owner, "name": c.name, "tile": c.centerTile,
            "building": c.buildingId, "capital": SimWorld::isCapital(c), "range": w.cityRange(c),
        })).collect::<Vec<_>>(),
        "combat": w.combatEvents.iter().map(|e| json!({
            "tick": e.tick,
            "from": [f(e.from.x), f(e.from.y)],
            "to": [f(e.to.x), f(e.to.y)],
            "ranged": e.isRanged,
            "siege": e.isSiege,
        })).collect::<Vec<_>>(),
    })
}

/// `library` é a Biblioteca selecionada: as permissões de pesquisa valem para a fila dela.
pub fn hud(w: &SimWorld, player: PlayerId, library: Option<BuildingId>) -> Value {
    json!({
        "ageCost": w.effectiveAgeCost(player),
        "canAdvance": library.is_some_and(|b| w.canAdvanceAge(player, b)),
        "buildings": w.data.buildings.iter().map(|b| (b.id.clone(), json!({
            "owned": w.buildingCountOfKind(player, &b.id),
            "limit": w.buildingLimitFor(player, &b.id),
        }))).collect::<serde_json::Map<_, _>>(),
        "techs": w.data.techs.iter().map(|t| (t.id.clone(), json!({
            "can": library.is_some_and(|b| w.canResearchTech(player, b, &t.id)),
            "cost": w.effectiveTechCost(player, &t.id),
        }))).collect::<serde_json::Map<_, _>>(),
        "wonders": w.data.wonders.iter().map(|x| (x.id.clone(), json!({
            "claimed": w.isWonderClaimed(&x.id),
            "cost": w.effectiveBuildingCost(player, "wonder", Some(&x.id)),
        }))).collect::<serde_json::Map<_, _>>(),
    })
}

pub fn campaign(c: &CampaignState) -> Value {
    let (res, infantry, cavalry, citizens) = c.accumulatedBonuses();
    json!({
        "nation": c.playerNation,
        "turn": c.turn,
        "owned": c.ownedCount(),
        "complete": c.isComplete(),
        "battle": c.activeBattleProvince,
        "bonuses": {
            "resources": res, "infantry": infantry, "cavalry": cavalry, "citizens": citizens,
        },
        "provinces": c.provinces.iter().map(|p| json!({
            "id": p.id,
            "name": p.name,
            "pos": p.posNorm,
            "owned": p.playerOwned,
            "invadable": c.canInvade(p.id),
            "nation": p.nationId,
            "ai": p.difficulty.label(),
            "bonus": p.bonus.label(),
            "map": p.mapKind.label(),
            "neighbors": p.neighbors,
        })).collect::<Vec<_>>(),
    })
}

/// Número de cada terreno nas grades enviadas ao cliente (`TERRAIN` em `game.ts`).
fn terrainCode(tile: TerrainType) -> u8 {
    match tile {
        TerrainType::Water => 0,
        TerrainType::Sand => 1,
        TerrainType::Grass => 2,
        TerrainType::Forest => 3,
        TerrainType::Hill => 4,
        TerrainType::Mountain => 5,
    }
}

/// Um dígito por tile, linha a linha, e o lugar das duas capitais.
pub fn mapPreview(map: &MapGrid) -> Value {
    json!({
        "width": map.width,
        "height": map.height,
        "tiles": map.tiles().iter().map(|&t| char::from(b'0' + terrainCode(t))).collect::<String>(),
        "capitals": capitalAnchors(map.width, map.height),
    })
}

pub fn grid(w: &SimWorld, kind: u32, player: PlayerId) -> Vec<u8> {
    let (width, height) = (w.map.width, w.map.height);
    let tiles = move || (0..height).flat_map(move |y| (0..width).map(move |x| (x, y)));
    match kind {
        0 => (0..=height)
            .flat_map(|y| (0..=width).map(move |x| (x, y)))
            .flat_map(|(x, y)| w.map.vertexHeight(x, y).to_num::<f32>().to_le_bytes())
            .collect(),
        1 => tiles()
            .map(|(x, y)| w.map.tile(x, y).map_or(2, terrainCode))
            .collect(),
        2 => tiles().map(|(x, y)| w.territory.ownerAtTile(x, y).map_or(255, |p| p.0)).collect(),
        _ => tiles()
            .map(|(x, y)| match w.fogAtTile(player, x, y) {
                FogState::Unexplored => 0,
                FogState::Explored => 1,
                FogState::Visible => 2,
            })
            .collect(),
    }
}
