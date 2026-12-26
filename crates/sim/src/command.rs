use serde::{Deserialize, Serialize};

use crate::combat::Stance;
use crate::data::{FormationKind, ResourceKind};
use crate::math::Vec2Fx;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub struct PlayerId(pub u8);

impl PlayerId {
    /// Dono da guarda das cidades independentes. Não está em `SimWorld::players`.
    pub const NATIVE: Self = Self(255);
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub struct UnitId(pub u32);

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub struct BuildingId(pub u32);

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub struct CityId(pub u32);

/// Um recurso exclusivo ou uma cidade independente (ver `sites.rs`).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub struct SiteId(pub u32);

/// Única forma de alterar a simulação de fora. No multiplayer, é isto que trafega na rede.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Command {
    /// Comando simples herdado da fase 0 (spawna unidade genérica do jogador 0).
    SpawnUnit { pos: Vec2Fx },
    /// Spawna uma unidade tipada de qualquer jogador.
    SpawnTypedUnit { owner: PlayerId, kind: String, pos: Vec2Fx },
    /// Movimento simples de uma unidade (compatível com testes da fase 0/1).
    MoveUnit { unit: UnitId, target: Vec2Fx },
    /// Movimento em grupo. A formação só vale com um General entre as unidades; sem ele, vão soltas.
    MoveUnits {
        owner: PlayerId,
        units: Vec<UnitId>,
        target: Vec2Fx,
        formation: FormationKind,
    },
    /// Ordena ataque a uma unidade inimiga.
    AttackUnit { owner: PlayerId, units: Vec<UnitId>, target: UnitId },
    /// Ordena ataque/cerco a uma construção ou cidade inimiga.
    AttackBuilding { owner: PlayerId, units: Vec<UnitId>, target: BuildingId },
    /// Envia cidadãos para coletar recurso num tile ou construção de coleta.
    GatherAt { owner: PlayerId, units: Vec<UnitId>, tile: (u32, u32) },
    /// Inicia a construção de um edifício ou maravilha e envia cidadãos para construir.
    ConstructBuilding {
        owner: PlayerId,
        builders: Vec<UnitId>,
        kind: String,
        tile: (u32, u32),
        wonderId: Option<String>,
    },
    /// Envia cidadãos para reformar/reparar uma construção aliada danificada.
    RepairBuilding {
        owner: PlayerId,
        builders: Vec<UnitId>,
        target: BuildingId,
    },
    /// Manda unidades militares explorarem sozinhas o que ainda não foi visto do mapa ou, com
    /// `start: false`, pararem onde estão. Qualquer outra ordem também encerra a exploração.
    Explore { owner: PlayerId, units: Vec<UnitId>, start: bool },
    /// Muda o modo de combate das tropas, sem mexer nas ordens que elas já têm. A luta que começaram
    /// sozinhas é revista pelo modo novo, a partir de onde estão.
    SetStance { owner: PlayerId, units: Vec<UnitId>, stance: Stance },
    /// Põe a ordem no fim da fila de tarefas das unidades, em vez de trocar a atual. Uma construção
    /// é fundada e paga na hora; só a obra espera a vez.
    Queue { command: Box<Command> },
    /// Adiciona uma unidade à fila de treino de uma construção.
    TrainUnit { owner: PlayerId, building: BuildingId, unitKind: String },
    /// Tira uma unidade da fila de treino e devolve o custo. `unitKind` confere a posição: se a fila
    /// andou entre o clique e o turno, não cancela uma unidade de outro tipo.
    CancelTraining { owner: PlayerId, building: BuildingId, index: usize, unitKind: String },
    /// Começa a demolir uma construção própria ou, com `start: false`, cancela a demolição em curso.
    Demolish { owner: PlayerId, building: BuildingId, start: bool },
    /// Mata na hora unidades próprias, sem devolver o custo.
    Disband { owner: PlayerId, units: Vec<UnitId> },
    /// Põe de novo em funcionamento uma construção principal que veio desativada de uma conquista. Só se
    /// o império não tiver outra igual, e pela metade do custo dela.
    Reactivate { owner: PlayerId, building: BuildingId },
    /// Define (ou remove, com `None`) para onde vão as unidades treinadas numa construção.
    /// Substitui o ponto automático, se houver um.
    SetRallyPoint { owner: PlayerId, building: BuildingId, target: Option<Vec2Fx> },
    /// Liga (ou desliga, com `None`) o ponto de encontro automático de um Centro Urbano: cada cidadão
    /// treinado vai ocupar uma vaga livre nas construções do tipo `kind`. Substitui o ponto manual.
    SetAutoRally { owner: PlayerId, building: BuildingId, kind: Option<String> },
    /// Põe uma tecnologia na fila de pesquisa de uma Biblioteca.
    ResearchTech { owner: PlayerId, building: BuildingId, techId: String },
    /// Tira uma pesquisa ou era da fila, mesmo já em andamento, e devolve o que foi pago. As pesquisas
    /// da mesma fila que dependem dela saem junto. `id` basta: nada entra duas vezes na fila.
    CancelResearch { owner: PlayerId, building: BuildingId, id: String },
    /// Avança o império para a próxima era histórica.
    AdvanceAge { owner: PlayerId, building: BuildingId },
    /// Põe as tropas de `units` sob o comando dos Generais que estão entre elas. O grupo anterior de
    /// cada um desses Generais é desfeito. Não muda as ordens de ninguém.
    AssignCommand { owner: PlayerId, units: Vec<UnitId> },
    /// Altera a formação de um grupo com General e o rearranja. Sem um, não faz nada.
    SetFormation { owner: PlayerId, units: Vec<UnitId>, formation: FormationKind },
    /// Põe carruagens de comércio de volta na rota ou, com `target`, manda-as a esse mercado agora; depois
    /// elas seguem para os outros. Qualquer ordem de marcha as tira da rota.
    Trade { owner: PlayerId, units: Vec<UnitId>, target: Option<BuildingId> },
    /// Compra (ou vende, com `buy: false`) um lote de Alimento, Madeira ou Ferro por Riqueza, num Mercado ou no
    /// Fórum. Sem o bastante para pagar o preço da hora, não faz nada.
    Exchange { owner: PlayerId, building: BuildingId, resource: ResourceKind, buy: bool },
    /// Manda os Mercadores de `units` explorarem um recurso exclusivo ou se assentarem numa cidade
    /// independente. As tropas do grupo vão junto e, se a cidade tiver defensores, os atacam.
    Settle { owner: PlayerId, units: Vec<UnitId>, site: SiteId },
}
