use std::collections::BTreeMap;
use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::sites::SiteCatalog;

const DEFAULT_UNITS_RON: &str = include_str!("../../../data/units.ron");
const DEFAULT_BUILDINGS_RON: &str = include_str!("../../../data/buildings.ron");
const DEFAULT_TECHS_RON: &str = include_str!("../../../data/techs.ron");
const DEFAULT_NATIONS_RON: &str = include_str!("../../../data/nations.ron");
const DEFAULT_CITIES_RON: &str = include_str!("../../../data/cities.ron");
const DEFAULT_LEADERS_RON: &str = include_str!("../../../data/leaders.ron");
const DEFAULT_SITES_RON: &str = include_str!("../../../data/sites.ron");

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub enum ResourceKind {
    Food,
    Wood,
    Metal,
    Wealth,
    Knowledge,
}

impl ResourceKind {
    pub const ALL: [Self; 5] = [
        Self::Food,
        Self::Wood,
        Self::Metal,
        Self::Wealth,
        Self::Knowledge,
    ];
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct ResourceBundle {
    pub food: i32,
    pub wood: i32,
    pub metal: i32,
    pub wealth: i32,
    pub knowledge: i32,
}

impl ResourceBundle {
    pub const ZERO: Self = Self { food: 0, wood: 0, metal: 0, wealth: 0, knowledge: 0 };

    pub fn get(&self, kind: ResourceKind) -> i32 {
        match kind {
            ResourceKind::Food => self.food,
            ResourceKind::Wood => self.wood,
            ResourceKind::Metal => self.metal,
            ResourceKind::Wealth => self.wealth,
            ResourceKind::Knowledge => self.knowledge,
        }
    }

    pub fn addOne(&mut self, kind: ResourceKind, amount: i32) {
        match kind {
            ResourceKind::Food => self.food += amount,
            ResourceKind::Wood => self.wood += amount,
            ResourceKind::Metal => self.metal += amount,
            ResourceKind::Wealth => self.wealth += amount,
            ResourceKind::Knowledge => self.knowledge += amount,
        }
    }

    pub fn canAfford(&self, cost: &Self) -> bool {
        self.food >= cost.food
            && self.wood >= cost.wood
            && self.metal >= cost.metal
            && self.wealth >= cost.wealth
            && self.knowledge >= cost.knowledge
    }

    pub fn subtract(&mut self, cost: &Self) {
        self.food -= cost.food;
        self.wood -= cost.wood;
        self.metal -= cost.metal;
        self.wealth -= cost.wealth;
        self.knowledge -= cost.knowledge;
    }

    pub fn add(&mut self, other: &Self) {
        self.food += other.food;
        self.wood += other.wood;
        self.metal += other.metal;
        self.wealth += other.wealth;
        self.knowledge += other.knowledge;
    }

    /// Aplica um desconto percentual inteiro (ex.: 20 -> paga 80%).
    pub fn discounted(&self, discountPct: i32) -> Self {
        let factor = (100 - discountPct).clamp(25, 100);
        Self {
            food: (self.food * factor) / 100,
            wood: (self.wood * factor) / 100,
            metal: (self.metal * factor) / 100,
            wealth: (self.wealth * factor) / 100,
            knowledge: (self.knowledge * factor) / 100,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub enum UnitClass {
    Citizen,
    Infantry,
    Archer,
    Cavalry,
    Siege,
    Naval,
    Air,
    /// Carruagem de suprimentos: não luta, só protege as tropas do atrito.
    Supply,
    /// Carruagem de comércio: não luta, leva mercadorias entre dois mercados (ver `trade.rs`).
    Trade,
    /// Mercador: não luta, explora recursos exclusivos e se assenta em cidades independentes (ver `sites.rs`).
    Merchant,
}

impl UnitClass {
    /// Quem trabalha para a economia e não faz parte do exército.
    pub fn isCivilian(self) -> bool {
        matches!(self, Self::Citizen | Self::Trade | Self::Merchant)
    }
}

/// Domínio de deslocamento da unidade (terra, água ou voo livre).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub enum MovementDomain {
    #[default]
    Land,
    Naval,
    Air,
    /// Terra e mar: como andam as tropas de quem tem um Estaleiro. Nenhuma unidade é deste domínio (ver
    /// `SimWorld::travelDomain`).
    Amphibious,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum FormationKind {
    #[default]
    Box,
    Line,
    Wedge,
}

impl FormationKind {
    pub fn label(self) -> &'static str {
        match self {
            Self::Box => "Quadrado",
            Self::Line => "Linha",
            Self::Wedge => "Cunha",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub enum TechBranch {
    Military,
    Civic,
    Commerce,
    Science,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum TechEffect {
    MilitaryAttackPct(i32),
    MilitaryHpPct(i32),
    AttritionReductionPct(i32),
    BorderRadiusBonus(u32),
    EnemyAttritionPct(i32),
    /// Fé, pesquisada no Templo: vida de todas as unidades e atrito dos invasores, em %.
    Faith { hpPct: i32, attritionPct: i32 },
    /// Comando, pesquisado no Castelo: soma ao que os Generais dão às tropas deles.
    Command { troops: u32, hpPct: i32, attritionPct: i32, speedPct: i32 },
    /// Pesquisado onde a tropa é treinada: ataque, em %, e pontos de armadura de uma só classe.
    Troops { class: UnitClass, attackPct: i32, armor: i32 },
    CommerceCapBonus(i32),
    GatherRatePct(i32),
    /// Coleta de um só recurso; o limite de coleta dele sobe na mesma proporção.
    ResourceRatePct(ResourceKind, i32),
    TechDiscountPct(i32),
    VisionBonus(u32),
    RevealMap,
}

/// O que um General ou Imperador dá às tropas do grupo dele que estão por perto, e a ele mesmo.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct CommandAura {
    /// Alcance do comando, em tiles.
    pub radius: u32,
    /// Quantas unidades ele comanda.
    pub troops: u32,
    pub hpPct: i32,
    /// Quanto o atrito em solo inimigo diminui, em %.
    pub attritionPct: i32,
    pub speedPct: i32,
    #[serde(default)]
    pub armor: i32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct UnitDef {
    pub id: String,
    pub name: String,
    pub class: UnitClass,
    #[serde(default)]
    pub domain: MovementDomain,
    pub minAge: u8,
    pub nationOnly: Option<String>,
    pub trainedAt: String,
    pub hp: i32,
    pub attack: i32,
    pub armor: i32,
    pub rangeHundredths: i32,
    pub speedHundredths: i32,
    pub attackCooldownTicks: u32,
    pub visionTiles: u32,
    pub trainTicks: u32,
    /// Raio, em tiles, em que a unidade livra do atrito as tropas do mesmo império.
    #[serde(default)]
    pub supplyRadius: u32,
    /// Preenchido em quem comanda: General e Imperador.
    #[serde(default)]
    pub command: Option<CommandAura>,
    /// Quantas o império pode ter por construção que as treina; 0 é sem limite.
    #[serde(default)]
    pub maxPerTrainer: u32,
    /// Não se treina: a construção cria uma, de graça, sempre que o império não tiver nenhuma.
    #[serde(default)]
    pub automatic: bool,
    pub cost: ResourceBundle,
}

/// O que uma construção principal ativa dá ao império inteiro.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct EmpireBonus {
    /// Coleta de todos os recursos, em %.
    pub gatherPct: i32,
    /// Coleta do recurso que ela mesma produz, em %, além de `gatherPct`.
    pub resourcePct: i32,
    /// Limite de coleta de todos os recursos, por minuto.
    pub commerceCap: i32,
    /// Limite de coleta do recurso que ela mesma produz, por minuto, além de `commerceCap`.
    pub resourceCap: i32,
    /// Vida de todas as unidades, em %.
    pub hpPct: i32,
    /// Ataque das tropas, em %.
    pub attackPct: i32,
    /// Atrito dos invasores, em %.
    pub attritionPct: i32,
    /// Tiles somados ao alcance de todas as cidades.
    pub borderRadius: u32,
}

/// Tamanho de uma cidade, dado pela variedade de construções dela.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CitySize {
    pub name: String,
    /// Quantos tipos diferentes de construção pronta ela precisa ter, sem o Centro Urbano.
    pub minKinds: u32,
    /// Vida do Centro Urbano, em % da de base.
    pub hpPct: i32,
    /// Quantas construções de cada tipo ela sustenta; as que não estão aqui não dependem do tamanho.
    pub limits: BTreeMap<String, u32>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BuildingDef {
    pub id: String,
    pub name: String,
    pub description: String,
    pub minAge: u8,
    pub footprint: u32,
    pub hp: i32,
    pub armor: i32,
    pub buildTicks: u32,
    pub visionTiles: u32,
    pub borderRadius: u32,
    /// Tiles somados ao alcance da cidade a que pertence (Templo). Só vale uma por cidade.
    #[serde(default)]
    pub cityRadiusBonus: u32,
    /// Raio do Centro Urbano que é a capital do império.
    #[serde(default)]
    pub capitalBorderRadius: u32,
    pub isCityCenter: bool,
    /// Tamanhos por que o Centro Urbano passa, do menor ao maior.
    #[serde(default)]
    pub citySizes: Vec<CitySize>,
    pub isWonder: bool,
    /// Construção principal: só uma ativa por império. Conquistada, muda de mãos desativada.
    #[serde(default)]
    pub isPrincipal: bool,
    /// O Palácio Imperial: a cidade dele é a capital.
    #[serde(default)]
    pub isPalace: bool,
    /// O que ela dá ao império inteiro enquanto está ativa.
    #[serde(default)]
    pub empire: EmpireBonus,
    /// Quanto as construções da cidade dela sofrem a menos de dano, em %.
    #[serde(default)]
    pub protectionPct: i32,
    /// Alcance da cura, em tiles; 0 não cura.
    #[serde(default)]
    pub healRadius: u32,
    /// Vida que devolve às unidades a cada 2 segundos; às construções, o dobro.
    #[serde(default)]
    pub healAmount: i32,
    /// Construção comum cujo trabalho ela também faz: conta como um Mercado ou uma Universidade para o
    /// ponto de encontro automático e para quem procura vaga.
    #[serde(default)]
    pub worksAs: Option<String>,
    /// Construção comum cujo lugar ela ocupa na cidade: enquanto está lá, mesmo em obras, a cidade não aceita
    /// outra dessas, e a que já existe dá lugar a ela quando fica pronta.
    #[serde(default)]
    pub replaces: Option<String>,
    /// Só dentro do próprio império. Sem isso, vale qualquer lugar fora do território inimigo, com
    /// rendimento menor longe das cidades.
    pub requiresBorder: bool,
    /// Não se constrói: é um Mercador que a ergue, num recurso exclusivo.
    #[serde(default)]
    pub byMerchant: bool,
    /// Se verdadeiro (Estaleiro), deve ser posicionado próximo a um tile de água.
    #[serde(default)]
    pub requiresShore: bool,
    /// Se verdadeiro (Mina de Ferro), deve ser posicionado ao pé de uma montanha.
    #[serde(default)]
    pub requiresMountain: bool,
    /// Se verdadeiro (Madeireira), deve ser posicionado na borda de uma floresta.
    #[serde(default)]
    pub requiresForest: bool,
    /// Se verdadeiro, tem uma fila de pesquisas: as `TechDef` cujo `building` é este.
    #[serde(default)]
    pub researches: bool,
    /// Outras construções cujas pesquisas ela também faz; com a Biblioteca entre elas, avança de era.
    #[serde(default)]
    pub researchesFor: Vec<String>,
    /// Recurso que esta construção beneficia nos produtores da mesma cidade (ex.: Moinho e fazendas).
    #[serde(default)]
    pub boosts: Option<ResourceKind>,
    /// Quanto os produtores da cidade rendem a mais, em %.
    #[serde(default)]
    pub boostPct: i32,
    /// Quanto cada uma soma ao limite de coleta do recurso, por minuto.
    #[serde(default)]
    pub boostCap: i32,
    pub producesResource: Option<ResourceKind>,
    pub baseGatherRate: i32,
    pub maxWorkers: u32,
    /// Quantas cabem em cada cidade (ex.: 1 Mercado, 1 Templo, 1 Universidade). As que
    /// dependem do tamanho da cidade estão em `citySizes`.
    pub maxPerCity: Option<u32>,
    pub attack: i32,
    pub attackRangeHundredths: i32,
    pub attackCooldownTicks: u32,
    pub cost: ResourceBundle,
}

impl BuildingDef {
    /// Se aqui se fazem as pesquisas próprias da construção `building`.
    pub fn hosts(&self, building: &str) -> bool {
        self.id == building || self.researchesFor.iter().any(|b| b == building)
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AgeDef {
    pub index: u8,
    pub id: String,
    pub name: String,
    pub requiredTechs: usize,
    pub researchTicks: u32,
    pub unitHpBonusPct: i32,
    pub unitAttackBonusPct: i32,
    pub borderBonus: u32,
    pub cost: ResourceBundle,
    pub infantryTitle: String,
    pub archerTitle: String,
    pub cavalryTitle: String,
    pub siegeTitle: String,
}

/// Biblioteca: onde se avança de era e, salvo indicação, se pesquisa.
pub const LIBRARY: &str = "archive";

fn libraryId() -> String {
    LIBRARY.into()
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TechDef {
    pub id: String,
    pub name: String,
    /// Construção onde se pesquisa.
    #[serde(default = "libraryId")]
    pub building: String,
    pub branch: TechBranch,
    pub level: u8,
    pub minAge: u8,
    pub requires: Option<String>,
    pub cost: ResourceBundle,
    pub effect: TechEffect,
    pub researchTicks: u32,
    /// Tiles somados ao raio das fronteiras, além do efeito principal.
    #[serde(default)]
    pub borderBonus: u32,
}

/// O que um povo dá a uma classe de tropa, em %.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct NationTroops {
    pub class: UnitClass,
    #[serde(default)]
    pub hpPct: i32,
    #[serde(default)]
    pub attackPct: i32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct NationDef {
    pub id: String,
    pub name: String,
    pub summary: String,
    pub primaryColorRgb: (u8, u8, u8),
    pub accentColorRgb: (u8, u8, u8),
    pub uniqueUnitId: String,
    /// Nome do General neste povo.
    pub generalTitle: String,
    /// Título do Imperador neste povo.
    pub emperorTitle: String,
    /// Como este povo chama certas construções, pelo id; as outras usam o nome comum.
    #[serde(default)]
    pub buildingNames: BTreeMap<String, String>,
    pub borderRadiusBonus: u32,
    pub foodGatherBonusPct: i32,
    pub knowledgeGatherBonusPct: i32,
    pub commerceCapBonus: i32,
    pub techCostDiscountPct: i32,
    pub wonderCostDiscountPct: i32,
    pub infantryHpBonusPct: i32,
    pub attritionReductionPct: i32,
    pub citizenTrainSpeedBonusPct: i32,
    pub extraStartingCitizens: u32,
    #[serde(default)]
    pub woodGatherBonusPct: i32,
    #[serde(default)]
    pub metalGatherBonusPct: i32,
    #[serde(default)]
    pub wealthGatherBonusPct: i32,
    /// Vida e ataque de classes de tropa, além de `infantryHpBonusPct`.
    #[serde(default)]
    pub troops: Vec<NationTroops>,
    /// Treino mais rápido de tudo o que não é cidadão.
    #[serde(default)]
    pub militaryTrainSpeedBonusPct: i32,
    #[serde(default)]
    pub buildSpeedBonusPct: i32,
}

impl NationDef {
    /// Vida e ataque, em %, que o povo soma a uma classe de tropa.
    pub fn troopBonus(&self, class: UnitClass) -> (i32, i32) {
        let infantryHp = if class == UnitClass::Infantry { self.infantryHpBonusPct } else { 0 };
        self.troops
            .iter()
            .filter(|t| t.class == class)
            .fold((infantryHp, 0), |(hp, attack), t| (hp + t.hpPct, attack + t.attackPct))
    }

    pub fn gatherBonusPct(&self, resource: ResourceKind) -> i32 {
        match resource {
            ResourceKind::Food => self.foodGatherBonusPct,
            ResourceKind::Wood => self.woodGatherBonusPct,
            ResourceKind::Metal => self.metalGatherBonusPct,
            ResourceKind::Wealth => self.wealthGatherBonusPct,
            ResourceKind::Knowledge => self.knowledgeGatherBonusPct,
        }
    }
}

/// Nomes que as cidades de uma civilização podem receber.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CityNames {
    pub nation: String,
    pub capital: String,
    pub cities: Vec<String>,
    pub villages: Vec<String>,
}

/// Personagem histórico que pode assumir como Imperador.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Leader {
    pub name: String,
    /// O feito que o tornou marcante.
    pub deed: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct NationLeaders {
    pub nation: String,
    pub leaders: Vec<Leader>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct WonderDef {
    pub id: String,
    pub name: String,
    pub minAge: u8,
    pub summary: String,
    pub cost: ResourceBundle,
    pub borderBonus: u32,
    pub foodGatherBonusPct: i32,
    pub wealthGatherBonusPct: i32,
    pub commerceCapBonus: i32,
    pub techDiscountPct: i32,
    pub passiveKnowledgePerMin: i32,
    pub enemyAttritionBonusPct: i32,
    pub militaryAttackBonusPct: i32,
}

#[derive(Clone, Debug, Deserialize)]
struct TechFile {
    ages: Vec<AgeDef>,
    techs: Vec<TechDef>,
}

#[derive(Clone, Debug, Deserialize)]
struct NationsFile {
    nations: Vec<NationDef>,
    wonders: Vec<WonderDef>,
}

/// Catálogo completo carregado dos arquivos RON em `data/`.
#[derive(Clone, Debug)]
pub struct GameData {
    pub units: Vec<UnitDef>,
    pub buildings: Vec<BuildingDef>,
    pub ages: Vec<AgeDef>,
    pub techs: Vec<TechDef>,
    pub nations: Vec<NationDef>,
    pub wonders: Vec<WonderDef>,
    pub cityNames: Vec<CityNames>,
    pub leaders: Vec<NationLeaders>,
    pub sites: SiteCatalog,
}

impl GameData {
    /// Carrega de `data/*.ron` local (ou `/usr/share/rise-of-empires/data` quando executado de `/usr/`)
    /// e usa os dados embutidos na compilação como fallback garantido.
    pub fn loadDefault() -> Self {
        let localDir = Path::new("data");
        if localDir.join("units.ron").exists() {
            if let Ok(loaded) = Self::loadFromDir(localDir) {
                return loaded;
            }
        }
        let installedExe = std::env::current_exe()
            .ok()
            .is_some_and(|p| p.starts_with("/usr/"));
        if installedExe {
            let sysDir = Path::new("/usr/share/rise-of-empires/data");
            if sysDir.join("units.ron").exists() {
                if let Ok(loaded) = Self::loadFromDir(sysDir) {
                    return loaded;
                }
            }
        }
        Self::parseStrings(
            DEFAULT_UNITS_RON,
            DEFAULT_BUILDINGS_RON,
            DEFAULT_TECHS_RON,
            DEFAULT_NATIONS_RON,
            DEFAULT_CITIES_RON,
            DEFAULT_LEADERS_RON,
            DEFAULT_SITES_RON,
        )
        .expect("dados RON embutidos devem ser válidos")
    }

    pub fn loadFromDir(dir: &Path) -> Result<Self, String> {
        let read = |file: &str| {
            std::fs::read_to_string(dir.join(file))
                .map_err(|e| format!("falha ao ler {file}: {e}"))
        };
        Self::parseStrings(
            &read("units.ron")?,
            &read("buildings.ron")?,
            &read("techs.ron")?,
            &read("nations.ron")?,
            &read("cities.ron")?,
            &read("leaders.ron")?,
            &read("sites.ron")?,
        )
    }

    fn parseStrings(
        unitsRon: &str,
        buildingsRon: &str,
        techsRon: &str,
        nationsRon: &str,
        citiesRon: &str,
        leadersRon: &str,
        sitesRon: &str,
    ) -> Result<Self, String> {
        let units: Vec<UnitDef> =
            ron::from_str(unitsRon).map_err(|e| format!("erro em units.ron: {e}"))?;
        let buildings: Vec<BuildingDef> =
            ron::from_str(buildingsRon).map_err(|e| format!("erro em buildings.ron: {e}"))?;
        let techFile: TechFile =
            ron::from_str(techsRon).map_err(|e| format!("erro em techs.ron: {e}"))?;
        let nationsFile: NationsFile =
            ron::from_str(nationsRon).map_err(|e| format!("erro em nations.ron: {e}"))?;
        let cityNames =
            ron::from_str(citiesRon).map_err(|e| format!("erro em cities.ron: {e}"))?;
        let leaders =
            ron::from_str(leadersRon).map_err(|e| format!("erro em leaders.ron: {e}"))?;
        let sites = ron::from_str(sitesRon).map_err(|e| format!("erro em sites.ron: {e}"))?;
        Ok(Self {
            units,
            buildings,
            ages: techFile.ages,
            techs: techFile.techs,
            nations: nationsFile.nations,
            wonders: nationsFile.wonders,
            cityNames,
            leaders,
            sites,
        })
    }

    pub fn unit(&self, id: &str) -> Option<&UnitDef> {
        self.units.iter().find(|u| u.id == id)
    }

    pub fn building(&self, id: &str) -> Option<&BuildingDef> {
        self.buildings.iter().find(|b| b.id == id)
    }

    /// Tipo de trabalho de uma construção: o Fórum emprega mercadores como um Mercado.
    pub fn jobOf<'a>(&'a self, kind: &'a str) -> &'a str {
        self.building(kind).and_then(|b| b.worksAs.as_deref()).unwrap_or(kind)
    }

    pub fn age(&self, index: u8) -> Option<&AgeDef> {
        self.ages.iter().find(|a| a.index == index)
    }

    pub fn tech(&self, id: &str) -> Option<&TechDef> {
        self.techs.iter().find(|t| t.id == id)
    }

    pub fn nation(&self, id: &str) -> Option<&NationDef> {
        self.nations.iter().find(|n| n.id == id)
    }

    pub fn wonder(&self, id: &str) -> Option<&WonderDef> {
        self.wonders.iter().find(|w| w.id == id)
    }

    /// Nome da unidade adaptado à era atual (para unidades genéricas) ou nome próprio da unidade única.
    pub fn unitDisplayName<'a>(&'a self, unitId: &'a str, nationId: &str, age: u8) -> &'a str {
        let Some(def) = self.unit(unitId) else { return unitId };
        if def.command.is_some() {
            return self.nation(nationId).map_or(&def.name, |n| if def.automatic { &n.emperorTitle } else { &n.generalTitle });
        }
        if def.nationOnly.is_some() || def.class == UnitClass::Citizen {
            return &def.name;
        }
        let Some(ageDef) = self.age(age) else { return &def.name };
        match def.class {
            UnitClass::Infantry => &ageDef.infantryTitle,
            UnitClass::Archer => &ageDef.archerTitle,
            UnitClass::Cavalry => &ageDef.cavalryTitle,
            UnitClass::Siege => &ageDef.siegeTitle,
            UnitClass::Air if age >= 3 => "Biplano",
            UnitClass::Citizen | UnitClass::Naval | UnitClass::Air | UnitClass::Supply | UnitClass::Trade | UnitClass::Merchant => &def.name,
        }
    }

    /// Lista unidades treináveis numa construção para a nação e era do jogador.
    pub fn trainableUnitsFor(&self, buildingId: &str, nationId: &str, age: u8) -> Vec<&UnitDef> {
        self.units
            .iter()
            .filter(|u| {
                u.trainedAt == buildingId
                    && !u.automatic
                    && u.minAge <= age
                    && u.nationOnly.as_deref().is_none_or(|n| n == nationId)
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn loadsAllRonDataDeterministically() {
        let data = GameData::loadDefault();
        assert!(data.units.len() >= 10);
        assert!(data.buildings.len() >= 10);
        assert_eq!(data.ages.len(), 4);
        assert_eq!(data.techs.iter().filter(|t| t.building == LIBRARY).count(), 12);
        // Cada construção que beneficia um recurso tem uma técnica por era para ele.
        for b in data.buildings.iter().filter(|b| b.boosts.is_some()) {
            let techs: Vec<_> = data.techs.iter().filter(|t| t.building == b.id).collect();
            assert!(b.researches && b.maxPerCity == Some(1), "{}", b.id);
            assert_eq!(techs.iter().map(|t| t.minAge).collect::<Vec<_>>(), [0, 1, 2, 3], "{}", b.id);
            for t in techs {
                assert!(matches!(t.effect, TechEffect::ResourceRatePct(r, _) if Some(r) == b.boosts), "{}", t.id);
            }
        }
        for tech in &data.techs {
            assert!(data.building(&tech.building).is_some_and(|b| b.researches), "{}", tech.id);
        }
        // As principais: a Grande Biblioteca faz todas as pesquisas, e o Templo Supremo, as do Templo.
        let principals: Vec<_> = data.buildings.iter().filter(|b| b.isPrincipal).map(|b| b.id.as_str()).collect();
        assert_eq!(principals, ["palace", "forum", "grand_library", "supreme_temple", "academy"]);
        assert!(data.techs.iter().all(|t| data.building("grand_library").unwrap().hosts(&t.building)));
        assert!(data.building("supreme_temple").unwrap().hosts("temple"));
        for b in &data.buildings {
            assert!(b.researchesFor.iter().chain(&b.worksAs).chain(&b.replaces).all(|id| data.building(id).is_some()), "{}", b.id);
            assert!(b.isPrincipal || b.empire == EmpireBonus::default(), "{}", b.id);
            assert!(b.replaces.is_none() || b.isPrincipal, "{}", b.id);
        }
        for nation in &data.nations {
            assert!(nation.buildingNames.keys().all(|id| data.building(id).is_some()), "{}", nation.id);
            assert!(nation.buildingNames.contains_key("forum"), "{}", nation.id);
        }
        // O Templo tem um nível de fé por era.
        let faith: Vec<_> = data.techs.iter().filter(|t| t.building == "temple").collect();
        assert_eq!(faith.iter().map(|t| t.minAge).collect::<Vec<_>>(), [0, 1, 2, 3]);
        assert!(faith.iter().all(|t| matches!(t.effect, TechEffect::Faith { .. })));
        // O Castelo tem um nível de comando por era, a partir da Clássica.
        let command: Vec<_> = data.techs.iter().filter(|t| t.building == "castle").collect();
        assert_eq!(command.iter().map(|t| t.minAge).collect::<Vec<_>>(), [1, 2, 3]);
        assert!(command.iter().all(|t| matches!(t.effect, TechEffect::Command { .. })));
        // Cada construção militar melhora só tropas que ela mesma treina, uma vez por era a partir da em que aparece.
        // O Aeródromo só existe na última, e tem as duas melhorias nela.
        assert_eq!(data.building("airfield").unwrap().minAge, 3);
        assert_eq!(data.unit("airship").unwrap().minAge, 3);
        for id in ["barracks", "stable", "siege_workshop", "dock", "airfield"] {
            let techs: Vec<_> = data.techs.iter().filter(|t| t.building == id).collect();
            for u in data.units.iter().filter(|u| u.trainedAt == id && u.attack > 0) {
                let ages: Vec<_> = techs
                    .iter()
                    .filter(|t| matches!(t.effect, TechEffect::Troops { class, .. } if class == u.class))
                    .map(|t| t.minAge)
                    .collect();
                let expected = if id == "airfield" { vec![3, 3] } else { (data.building(id).unwrap().minAge..4).collect() };
                assert_eq!(ages, expected, "{}", u.id);
            }
            for t in techs {
                let TechEffect::Troops { class, .. } = t.effect else { panic!("{}", t.id) };
                assert!(data.units.iter().any(|u| u.trainedAt == id && u.class == class), "{}", t.id);
            }
        }
        let titles: std::collections::BTreeSet<_> =
            data.nations.iter().map(|n| data.unitDisplayName("general", &n.id, 1)).collect();
        assert_eq!(titles.len(), data.nations.len());
        assert_eq!(data.unitDisplayName("general", "roma", 1), "Centurião");
        assert_eq!(data.unitDisplayName("emperor", "egito", 1), "Faraó");
        for nation in &data.nations {
            let leaders = &data.leaders.iter().find(|l| l.nation == nation.id).expect("sem líderes").leaders;
            let names: std::collections::BTreeSet<_> = leaders.iter().map(|l| &l.name).collect();
            assert!(names.len() >= 20 && names.len() == leaders.len(), "líderes repetidos em {}", nation.id);
        }
        assert_eq!(data.nations.len(), 15);
        assert_eq!(data.wonders.len(), 5);

        // Toda nação referencia uma unidade única existente.
        for nation in &data.nations {
            let unique = data.unit(&nation.uniqueUnitId).expect("unidade única ausente");
            assert_eq!(unique.nationOnly.as_deref(), Some(nation.id.as_str()));
            // E tem um banco de nomes de cidade sem repetições.
            let names = data.cityNames.iter().find(|c| c.nation == nation.id).expect("sem nomes de cidade");
            let all: Vec<_> =
                names.cities.iter().chain(&names.villages).chain([&names.capital]).collect();
            let unique: std::collections::BTreeSet<_> = all.iter().collect();
            assert!(all.len() > 40 && unique.len() == all.len(), "nomes repetidos em {}", nation.id);
        }

        // Antes da criação de Universidades (Era Clássica), pesquisas e avanço para Era 1 não cobram Conhecimento.
        assert_eq!(data.building("library").unwrap().minAge, 1);
        assert_eq!(data.age(1).unwrap().cost.knowledge, 0);
        for tech in data.techs.iter().filter(|t| t.minAge == 0) {
            assert_eq!(tech.cost.knowledge, 0, "pesquisa inicial {} não deve cobrar conhecimento", tech.id);
        }

        // Regras anti-travamento da economia: Madeireira custa Comida (nunca Madeira);
        // Fazenda e Mina custam apenas Madeira; limites de trabalhadores e por cidade.
        let lumber = &data.building("lumber_camp").unwrap().cost;
        assert_eq!(lumber.wood, 0);
        assert!(lumber.food > 0);
        for id in ["farm", "mine"] {
            let c = &data.building(id).unwrap().cost;
            assert!(c.wood > 0 && c.food == 0 && c.metal == 0 && c.wealth == 0 && c.knowledge == 0);
        }
        assert_eq!(data.building("farm").unwrap().maxWorkers, 1);
        // Quanto maior a cidade, mais vida e mais lugares; o tamanho menor é o de base.
        let sizes = &data.building("city_center").unwrap().citySizes;
        let rows: Vec<_> = sizes
            .iter()
            .map(|s| (s.minKinds, s.hpPct, ["farm", "lumber_camp", "mine"].map(|k| s.limits[k])))
            .collect();
        assert_eq!(rows, [(0, 100, [3, 1, 1]), (5, 150, [5, 2, 2]), (8, 200, [6, 3, 3])]);
        for id in sizes.iter().flat_map(|s| s.limits.keys()) {
            assert!(data.building(id).is_some_and(|b| b.maxPerCity.is_none()), "{id}");
        }
        // Só se repetem numa cidade as que dependem do tamanho dela e as militares; as principais são únicas no império.
        let repeatable: Vec<_> = data
            .buildings
            .iter()
            .filter(|b| b.maxPerCity.is_none() && !b.isPrincipal && !b.isCityCenter && !b.byMerchant && !b.isWonder)
            .map(|b| b.id.as_str())
            .collect();
        assert_eq!(repeatable, ["farm", "lumber_camp", "mine", "barracks", "stable", "siege_workshop", "dock", "tower"]);
        assert!(data.buildings.iter().all(|b| b.maxPerCity.is_none_or(|n| n == 1)));
    }
}
