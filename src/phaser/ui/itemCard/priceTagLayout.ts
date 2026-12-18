import { UI } from '../../../game/Constants';

/** Shop tags keep readable type as the card row shrinks. */
export function computePriceTagMetrics(cardScale: number) {
  const M = UI.MARKET;
  const scale = Math.min(1, cardScale);
  const tagH = Math.max(M.PRICE_MIN_H, Math.round(M.PRICE_H * scale));
  const tagW = Math.max(M.PRICE_MIN_W, Math.round(M.PRICE_W * scale));
  const gap = Math.round(M.PRICE_GAP * scale);
  const fontSize = Math.max(M.PRICE_MIN_FONT, Math.round(M.PRICE_FONT * scale));
  return { tagW, tagH, gap, fontSize, spaceAbove: tagH + gap };
}
