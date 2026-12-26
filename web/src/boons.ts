// O que os recursos exclusivos e as cidades independentes dão, em palavras. Os números vêm de `data/sites.ron`.

import type { Boon, UnitClass } from "./types";

const RESOURCE: Record<string, string> = { Food: "Alimento", Wood: "Madeira", Metal: "Ferro", Wealth: "Riqueza", Knowledge: "Conhecimento" };
const TROOPS: Partial<Record<UnitClass, string>> = {
  Infantry: "Infantaria", Archer: "Arqueiros", Cavalry: "Cavalaria", Siege: "Cerco", Naval: "Navios", Air: "Aeronaves",
};

/** Uma vantagem por item, na ordem em que interessa ao jogador. */
export function boonLines(boon: Boon): string[] {
  return [
    ...boon.income.map(([r, n]) => `${RESOURCE[r]} +${n}/min`),
    ...boon.gather.map(([r, n]) => `coleta de ${RESOURCE[r]} +${n}%`),
    ...boon.beyondCap.map(([r, n]) => `${RESOURCE[r]} até ${n}% acima do limite`),
    ...boon.troops.map((t) => `${TROOPS[t.class] ?? t.class}: ${[
      t.hpPct && `vida +${t.hpPct}%`, t.attackPct && `ataque +${t.attackPct}%`, t.armor && `armadura +${t.armor}`, t.speedPct && `velocidade +${t.speedPct}%`,
    ].filter(Boolean).join(" e ")}`),
    ...(boon.buildSpeedPct ? [`obras ${boon.buildSpeedPct}% mais rápidas`] : []),
    ...(boon.techDiscountPct ? [`pesquisas e eras ${boon.techDiscountPct}% mais baratas`] : []),
    ...(boon.attritionReductionPct ? [`atrito em solo inimigo −${boon.attritionReductionPct}%`] : []),
  ];
}
