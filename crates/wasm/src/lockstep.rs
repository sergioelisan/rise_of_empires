//! Lockstep sem transporte: mesma lógica de turnos e o mesmo formato de linha (RON) de
//! `roeSim::LockstepSession`, mas quem envia e recebe as linhas TCP é o Electron.

use std::collections::BTreeMap;

use roeSim::{
    Command, LOCKSTEP_INPUT_DELAY, LOCKSTEP_TICKS_PER_TURN, MatchHandshake, NetMessage, NetRole,
    PlayerId, SimWorld,
};

type TurnData = (Vec<Command>, u64);

pub struct Lockstep {
    pub role: NetRole,
    pub currentTurn: u64,
    pub desyncDetected: bool,
    pub handshake: Option<MatchHandshake>,
    outbox: Vec<String>,
    pending: Vec<Command>,
    ticksRemaining: u32,
    localQueue: BTreeMap<u64, TurnData>,
    remoteQueue: BTreeMap<u64, TurnData>,
}

impl Lockstep {
    fn new(role: NetRole, handshake: Option<MatchHandshake>) -> Self {
        let mut session = Self {
            role,
            currentTurn: 0,
            desyncDetected: false,
            handshake,
            outbox: Vec::new(),
            pending: Vec::new(),
            ticksRemaining: 0,
            localQueue: BTreeMap::new(),
            remoteQueue: BTreeMap::new(),
        };
        for turn in 0..LOCKSTEP_INPUT_DELAY {
            session.localQueue.insert(turn, (Vec::new(), 0));
            session.remoteQueue.insert(turn, (Vec::new(), 0));
        }
        session
    }

    /// Host: deixa o handshake pronto para envio assim que o oponente conectar.
    pub fn host(handshake: MatchHandshake) -> Result<Self, String> {
        let handshake = handshake.signed();
        let mut session = Self::new(NetRole::Host, Some(handshake.clone()));
        session.send(&NetMessage::Handshake(handshake))?;
        Ok(session)
    }

    pub fn client() -> Self {
        Self::new(NetRole::Client, None)
    }

    pub fn localPlayer(&self) -> PlayerId {
        if self.role == NetRole::Host { PlayerId(0) } else { PlayerId(1) }
    }

    pub fn takeOutbox(&mut self) -> Vec<String> {
        std::mem::take(&mut self.outbox)
    }

    fn send(&mut self, msg: &NetMessage) -> Result<(), String> {
        self.outbox
            .push(ron::to_string(msg).map_err(|e| format!("erro ao serializar pacote: {e}"))?);
        Ok(())
    }

    pub fn receive(&mut self, line: &str) -> Result<(), String> {
        let line = line.trim();
        if line.is_empty() {
            return Ok(());
        }
        match ron::from_str(line).map_err(|e| format!("pacote invalido: {e}"))? {
            NetMessage::Handshake(hs) => {
                hs.check()?;
                self.handshake = Some(hs);
            }
            NetMessage::Turn { turn, commands, checksum, .. } => {
                self.remoteQueue.insert(turn, (commands, checksum));
            }
        }
        Ok(())
    }

    /// Avança no máximo um tick. Devolve `false` enquanto espera o turno do par remoto; nesse caso
    /// os comandos locais ficam na fila até o próximo turno que puder ser enviado.
    pub fn tick(&mut self, world: &mut SimWorld, queue: &mut Vec<Command>) -> Result<bool, String> {
        if self.ticksRemaining == 0 {
            let target = self.currentTurn + LOCKSTEP_INPUT_DELAY;
            if !self.localQueue.contains_key(&target) {
                let commands = std::mem::take(queue);
                let checksum = world.checksum();
                self.localQueue.insert(target, (commands.clone(), checksum));
                let player = self.localPlayer();
                self.send(&NetMessage::Turn { turn: target, player, commands, checksum })?;
            }
            let Some(merged) = self.consumeReadyTurn() else { return Ok(false) };
            self.pending = merged;
            self.ticksRemaining = LOCKSTEP_TICKS_PER_TURN;
        }
        world.step(&std::mem::take(&mut self.pending));
        self.ticksRemaining -= 1;
        Ok(true)
    }

    fn consumeReadyTurn(&mut self) -> Option<Vec<Command>> {
        let turn = self.currentTurn;
        if !self.localQueue.contains_key(&turn) || !self.remoteQueue.contains_key(&turn) {
            return None;
        }
        let (local, localSum) = self.localQueue.remove(&turn)?;
        let (remote, remoteSum) = self.remoteQueue.remove(&turn)?;
        if localSum != 0 && remoteSum != 0 && localSum != remoteSum {
            self.desyncDetected = true;
        }
        let (mut merged, second) =
            if self.role == NetRole::Host { (local, remote) } else { (remote, local) };
        merged.extend(second);
        self.currentTurn += 1;
        Some(merged)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Um anfitrião de antes dos tamanhos atuais chamava 128 tiles de `Large`.
    #[test]
    fn refusesHostsThatWouldPlayAnotherMap() {
        let line = r#"Handshake((mapSeed:1,mapKind:Plains,mapSize:Large,hostNation:"roma",clientNation:"grecia"))"#;
        let mut client = Lockstep::client();
        assert!(client.receive(line).unwrap_err().contains("outra versão"));
        assert!(client.handshake.is_none());
    }

    use roeSim::{AiDifficulty, FormationKind, GameData, LockstepSession, MapGrid, MapKind, MapSize, Vec2Fx};
    use std::io::{BufRead, BufReader, Write};
    use std::net::TcpStream;
    use std::time::{Duration, Instant};

    /// O cliente novo joga contra a sessão TCP existente do jogo sem dessincronizar.
    #[test]
    fn interoperatesWithNativeTcpSession() {
        let hs = MatchHandshake {
            mapSeed: 77,
            mapKind: MapKind::Plains,
            mapSize: MapSize::Small,
            mapOptions: Default::default(),
            mapTiles: 0,
            hostNation: "roma".into(),
            clientNation: "grecia".into(),
        };
        let mut host = LockstepSession::host("127.0.0.1:0", hs).unwrap();
        let mut socket = TcpStream::connect(host.localAddr().unwrap()).unwrap();
        socket.set_read_timeout(Some(Duration::from_millis(2))).unwrap();
        let mut reader = BufReader::new(socket.try_clone().unwrap());
        let mut client = Lockstep::client();
        let mut line = String::new();
        let mut readLine = |client: &mut Lockstep| {
            if reader.read_line(&mut line).is_ok() && line.ends_with('\n') {
                client.receive(&line).unwrap();
                line.clear();
            }
        };

        let start = Instant::now();
        while client.handshake.is_none() {
            host.pollNetwork().unwrap();
            readLine(&mut client);
            assert!(start.elapsed() < Duration::from_secs(10), "handshake nao chegou");
        }
        let got = client.handshake.clone().unwrap();
        let build = |h: &MatchHandshake| {
            SimWorld::newMatchWithAi(
                MapGrid::generate(MapKind::Plains, 48, 48, h.mapSeed),
                GameData::loadDefault(),
                &h.hostNation,
                &h.clientNation,
                AiDifficulty::Passive,
            )
        };
        let (mut worldH, mut worldC) = (build(&got), build(&got));

        for turn in 0..10u64 {
            let order = |world: &SimWorld, owner: PlayerId| Command::MoveUnits {
                owner,
                units: world.units.iter().filter(|u| u.owner == owner).map(|u| u.id).collect(),
                target: Vec2Fx::fromInts(24, 24),
                formation: FormationKind::Wedge,
            };
            let hostCmds = if turn == 1 { vec![order(&worldH, PlayerId(0))] } else { vec![] };
            let mut queue = if turn == 2 { vec![order(&worldC, PlayerId(1))] } else { vec![] };

            host.submitLocalTurn(hostCmds, worldH.checksum()).unwrap();
            let mut stepped = 0;
            let mut merged = None;
            while stepped < LOCKSTEP_TICKS_PER_TURN || merged.is_none() {
                if stepped < LOCKSTEP_TICKS_PER_TURN && client.tick(&mut worldC, &mut queue).unwrap() {
                    stepped += 1;
                }
                for out in client.takeOutbox() {
                    socket.write_all(format!("{out}\n").as_bytes()).unwrap();
                }
                host.pollNetwork().unwrap();
                merged = merged.or_else(|| host.tryConsumeReadyTurn());
                readLine(&mut client);
                assert!(start.elapsed() < Duration::from_secs(30), "turno {turn} travou");
            }
            worldH.step(&merged.unwrap());
            for _ in 1..LOCKSTEP_TICKS_PER_TURN {
                worldH.step(&[]);
            }
            assert_eq!(worldH.checksum(), worldC.checksum(), "turno {turn}");
        }
        assert!(!host.desyncDetected && !client.desyncDetected);
    }
}
