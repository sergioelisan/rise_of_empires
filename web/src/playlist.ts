// A ordem das faixas de uma lista de músicas.

/** Sorteia uma ordem que não começa por `last`, a faixa tocada antes. */
export function shuffle(tracks: string[], last: string | null, random: () => number = Math.random): string[] {
  const order = [...tracks];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  // Trocar por uma posição sorteada, e não pela última, mantém as outras faixas com a mesma chance.
  if (order.length > 1 && order[0] === last) {
    const j = 1 + Math.floor(random() * (order.length - 1));
    [order[0], order[j]] = [order[j], order[0]];
  }
  return order;
}
