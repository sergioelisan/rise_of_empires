//! Grades do mapa em texto compacto, para o save. Num mapa de 1024 tiles de lado, uma palavra por tile
//! passaria de 140 MB. Os saves antigos, com listas por extenso, continuam sendo lidos.

use std::fmt;
use std::marker::PhantomData;

use serde::de::{Error, SeqAccess, Visitor};
use serde::{Deserialize, Deserializer, Serializer};

use crate::command::PlayerId;
use crate::map::TerrainType;
use crate::math::Fx;
use crate::territory::FogState;

const DIGITS: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/// Escreve um número com sinal, 5 bits por letra; o sexto diz se o número continua.
fn write(out: &mut String, value: i64) {
    let mut rest = ((value << 1) ^ (value >> 63)) as u64;
    loop {
        let more = rest >= 32;
        out.push(char::from(DIGITS[(rest & 31) as usize | usize::from(more) << 5]));
        rest >>= 5;
        if !more {
            return;
        }
    }
}

fn read(letters: &mut impl Iterator<Item = u8>) -> Option<Result<i64, String>> {
    let (mut value, mut shift) = (0u64, 0);
    loop {
        let letter = match letters.next() {
            Some(letter) => letter,
            None if shift == 0 => return None,
            None => return Some(Err("grade cortada".into())),
        };
        let Some(digit) = DIGITS.iter().position(|&d| d == letter).filter(|_| shift < 64) else {
            return Some(Err("grade ilegível".into()));
        };
        value |= (digit as u64 & 31) << shift;
        shift += 5;
        if digit < 32 {
            return Some(Ok((value >> 1) as i64 ^ -((value & 1) as i64)));
        }
    }
}

/// Aceita o texto compacto, lido por `parse`, ou a lista por extenso dos saves antigos.
fn eitherWay<'de, D: Deserializer<'de>, T, Old: Deserialize<'de> + Into<T>>(
    deserializer: D,
    parse: impl Fn(&str) -> Result<Vec<T>, String>,
) -> Result<Vec<T>, D::Error> {
    struct Either<T, Old, P>(P, PhantomData<(T, Old)>);
    impl<'de, T, Old: Deserialize<'de> + Into<T>, P: Fn(&str) -> Result<Vec<T>, String>> Visitor<'de> for Either<T, Old, P> {
        type Value = Vec<T>;

        fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
            f.write_str("uma grade do mapa")
        }

        fn visit_str<E: Error>(self, text: &str) -> Result<Vec<T>, E> {
            (self.0)(text).map_err(E::custom)
        }

        fn visit_seq<A: SeqAccess<'de>>(self, mut items: A) -> Result<Vec<T>, A::Error> {
            let mut out = Vec::new();
            while let Some(item) = items.next_element::<Old>()? {
                out.push(item.into());
            }
            Ok(out)
        }
    }
    deserializer.deserialize_any(Either(parse, PhantomData::<(T, Old)>))
}

/// Valor de uma grade que se escreve como um número pequeno.
trait Tile: Copy + PartialEq {
    fn code(self) -> i64;
    fn fromCode(code: i64) -> Option<Self>;
}

impl Tile for TerrainType {
    fn code(self) -> i64 {
        self as i64
    }
    fn fromCode(code: i64) -> Option<Self> {
        [Self::Water, Self::Sand, Self::Grass, Self::Forest, Self::Hill, Self::Mountain, Self::River].into_iter().find(|t| t.code() == code)
    }
}

impl Tile for FogState {
    fn code(self) -> i64 {
        self as i64
    }
    fn fromCode(code: i64) -> Option<Self> {
        [Self::Unexplored, Self::Explored, Self::Visible].into_iter().find(|s| s.code() == code)
    }
}

impl Tile for Option<PlayerId> {
    fn code(self) -> i64 {
        self.map_or(0, |p| i64::from(p.0) + 1)
    }
    fn fromCode(code: i64) -> Option<Self> {
        if code == 0 { Some(None) } else { u8::try_from(code - 1).ok().map(|id| Some(PlayerId(id))) }
    }
}

/// Sequências de tiles iguais: o valor e quantos são.
pub mod tiles {
    use super::*;

    #[expect(private_bounds, reason = "só esta crate salva grades")]
    pub fn serialize<S: Serializer, T: Tile>(tiles: &[T], serializer: S) -> Result<S::Ok, S::Error> {
        let mut out = String::new();
        for run in tiles.chunk_by(|a, b| a == b) {
            write(&mut out, run[0].code());
            write(&mut out, run.len() as i64);
        }
        serializer.serialize_str(&out)
    }

    #[expect(private_bounds, reason = "só esta crate salva grades")]
    pub fn deserialize<'de, D: Deserializer<'de>, T: Tile + Deserialize<'de>>(deserializer: D) -> Result<Vec<T>, D::Error> {
        eitherWay::<D, T, T>(deserializer, |text| {
            let mut letters = text.bytes();
            let mut out = Vec::new();
            while let Some(code) = read(&mut letters) {
                let tile = T::fromCode(code?).ok_or("tile desconhecido na grade")?;
                let count = read(&mut letters).ok_or("grade cortada")??;
                // Mais que o maior mapa: o arquivo está estragado.
                let count = usize::try_from(count).ok().filter(|&n| out.len() + n <= 1 << 24).ok_or("grade grande demais")?;
                out.resize(out.len() + count, tile);
            }
            Ok(out)
        })
    }
}

/// Alturas, sem perda: a diferença de cada uma para a anterior, sem os bits finais que são zero em todas.
pub mod heights {
    use super::*;

    pub struct Bits(i64);

    impl<'de> Deserialize<'de> for Bits {
        fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
            i64::deserialize(deserializer).map(Self)
        }
    }

    impl From<Bits> for Fx {
        fn from(Bits(bits): Bits) -> Self {
            Self::from_bits(bits)
        }
    }

    pub fn serialize<S: Serializer>(heights: &[Fx], serializer: S) -> Result<S::Ok, S::Error> {
        let zeros = heights.iter().fold(0, |bits, h| bits | h.to_bits()).trailing_zeros().min(63);
        let mut out = String::new();
        write(&mut out, i64::from(zeros));
        let mut last = 0i64;
        for height in heights {
            let bits = height.to_bits() >> zeros;
            write(&mut out, bits.wrapping_sub(last));
            last = bits;
        }
        serializer.serialize_str(&out)
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Vec<Fx>, D::Error> {
        eitherWay::<D, Fx, Bits>(deserializer, |text| {
            let mut letters = text.bytes();
            let zeros = read(&mut letters).ok_or("grade vazia")??;
            let zeros = u32::try_from(zeros).ok().filter(|&z| z < 64).ok_or("grade ilegível")?;
            let mut last = 0i64;
            std::iter::from_fn(|| read(&mut letters))
                .map(|step| {
                    last = last.wrapping_add(step?);
                    Ok(Fx::from_bits(last << zeros))
                })
                .collect()
        })
    }
}

/// Tiles de uma estrada: o passo a partir do anterior e se já foi aberto.
pub mod road {
    use super::*;
    use crate::roads::RoadTile;

    pub fn serialize<S: Serializer>(tiles: &[RoadTile], serializer: S) -> Result<S::Ok, S::Error> {
        let mut out = String::new();
        let mut last = (0i64, 0i64);
        for tile in tiles {
            let at = (i64::from(tile.at.0), i64::from(tile.at.1));
            write(&mut out, at.0 - last.0);
            write(&mut out, at.1 - last.1);
            write(&mut out, i64::from(tile.built));
            last = at;
        }
        serializer.serialize_str(&out)
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Vec<RoadTile>, D::Error> {
        let text = String::deserialize(deserializer)?;
        let mut letters = text.bytes();
        let mut last = (0i64, 0i64);
        let mut tiles = Vec::new();
        while let Some(dx) = read(&mut letters) {
            let mut more = || read(&mut letters).unwrap_or_else(|| Err("estrada cortada".into()));
            let (dx, dy, built) = (dx.map_err(Error::custom)?, more().map_err(Error::custom)?, more().map_err(Error::custom)?);
            last = (last.0.wrapping_add(dx), last.1.wrapping_add(dy));
            let coordinate = |v: i64| u32::try_from(v).map_err(|_| Error::custom("estrada fora do mapa"));
            tiles.push(RoadTile { at: (coordinate(last.0)?, coordinate(last.1)?), built: built != 0 });
        }
        Ok(tiles)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numbersOfAnySizeSurvive() {
        let numbers = [0, 1, -1, 15, 16, -16, -17, 1 << 40, i64::MAX, i64::MIN];
        let mut text = String::new();
        numbers.iter().for_each(|&n| write(&mut text, n));
        let mut letters = text.bytes();
        let back: Vec<i64> = std::iter::from_fn(|| read(&mut letters)).map(Result::unwrap).collect();
        assert_eq!(back, numbers);
        assert!(read(&mut "g".bytes()).unwrap().is_err(), "número cortado no meio");
        assert!(read(&mut "!".bytes()).unwrap().is_err());
    }

    #[derive(serde::Serialize, Deserialize, PartialEq, Debug)]
    struct Grids {
        #[serde(with = "tiles")]
        ground: Vec<TerrainType>,
        #[serde(with = "tiles")]
        fog: Vec<FogState>,
        #[serde(with = "tiles")]
        owners: Vec<Option<PlayerId>>,
        #[serde(with = "heights")]
        heights: Vec<Fx>,
    }

    /// O formato antigo, por extenso, dá as mesmas grades que o compacto.
    #[test]
    fn oldAndNewSavesReadTheSame() {
        let old = "(ground: [Water, Mountain, Mountain, Sand], fog: [Unexplored, Visible, Explored],
            owners: [None, Some((1)), Some((1))], heights: [-5583457484, 1, 4294967296])";
        let grids: Grids = ron::from_str(old).unwrap();
        assert_eq!(grids.owners, [None, Some(PlayerId(1)), Some(PlayerId(1))]);
        assert_eq!(grids.heights[2], Fx::ONE);
        let new = ron::to_string(&grids).unwrap();
        assert_eq!(ron::from_str::<Grids>(&new).unwrap(), grids);
        assert!(ron::from_str::<Grids>(&new.replace("ground:\"", "ground:\"OC")).is_err(), "tile que não existe");
    }
}
