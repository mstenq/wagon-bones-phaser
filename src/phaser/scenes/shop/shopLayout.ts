import { UI } from '../../../game/Constants';
import { rowCenters, type LayoutMetrics } from '../../ui/runLayout';
import { computePriceTagMetrics } from '../../ui/itemCard/priceTagLayout';

const M = UI.MARKET;
const R = UI.RUN;
type Category = 'goods' | 'permits' | 'packs';
export type StockCounts = Record<Category, number>;
export interface Shelf {
  title: string;
  centerX: number;
  top: number;
  width: number;
  height: number;
  headingH: number;
  shelfH: number;
  cardY: number;
  cardH: number;
  scale: number;
  positions: number[];
  captionY: number;
  captionW: number;
  captionH: number;
}

const titles = { goods: 'Goods', permits: 'Permits', packs: 'Booster Packs' };
export type ShopLayout = ReturnType<typeof computeShopLayout>;

/** All categories share a baseline on a wide counter. Narrow shops stack goods above permits and packs. */
export function computeShopLayout(metrics: LayoutMetrics, counts: StockCounts) {
  const { contentW, contentCX, contentTop, contentBottom, height, pouchMargin } = metrics;
  const footGap = contentW < R.COMPACT_W ? R.MOBILE_GAP : M.SHELF_FOOTER_GAP;
  const availableH = contentBottom - contentTop - footGap;
  const short = height <= R.SHORT_H;
  const compact = contentW < R.COMPACT_W;
  const gap = compact || short ? R.MOBILE_GAP : M.ROW_GAP;
  const width = Math.min(M.MAX_WIDTH, contentW);
  const total = counts.goods + counts.permits + counts.packs;
  const stacked =
    (width / total < M.ROW_SHORT_SLOT_W && metrics.layoutMode === 'topbar') ||
    (!short && availableH >= M.MIN_ROW_H * 2 && width / total < M.ROW_SLOT_W);
  const rows = stacked ? 2 : 1;
  const signH =
    short || (stacked && availableH < M.TIGHT_MARKET_H)
      ? 0
      : availableH / rows < M.SHORT_ROW_H
        ? M.SIGN_H_SMALL
        : compact || availableH < M.MAX_ROW_H
          ? M.SIGN_H_PHONE
          : M.SIGN_H;
  const rowH = Math.min(M.MAX_ROW_H, Math.floor((availableH - signH - gap * rows) / rows));
  const tight = rowH <= M.SHORT_ROW_H;
  const large = rowH >= M.HIGH_ROW_H;
  const headingH = large ? M.HEADING_H : tight ? M.HEADING_SHORT_H : M.HEADING_PHONE_H;
  const shelfH = large ? M.SHELF_H : M.SHELF_H_SMALL;
  const captionH = rowH < M.MIN_ROW_H ? 0 : large ? M.CAPTION_H : tight ? M.CAPTION_SMALL_H : M.CAPTION_PHONE_H;
  const slotH = rowH - shelfH - headingH - captionH;
  const startY = contentTop + Math.floor((availableH - rows * (rowH + gap) - signH) / 2);
  const top = startY + signH + gap;
  const shelves = {} as Record<Category, Shelf>;

  function arrange(categories: Category[], y: number) {
    const slots = categories.reduce((sum, category) => sum + counts[category], 0);
    const pitch = Math.min(M.WIDE_SLOT_MAX, (width - gap * (categories.length - 1)) / slots);
    const rowW = pitch * slots + gap * (categories.length - 1);
    const widthLimit = (pitch * M.OVERSCAN * UI.CARD_H) / UI.CARD_W;
    let cardH = Math.min(widthLimit, slotH, M.MAX_CARD_H);
    // The ticket has a minimum size independent of the card. Fit both before centering the pair.
    while (cardH > R.TOUCH && cardH + computePriceTagMetrics(cardH / UI.CARD_H).spaceAbove > slotH) cardH--;
    cardH = Math.floor(cardH);
    const scale = cardH / UI.CARD_H;
    const ticket = computePriceTagMetrics(scale).spaceAbove;
    const cardY = Math.round(y + headingH + (rowH - headingH - shelfH - captionH + ticket) / 2);
    let x = contentCX - rowW / 2;
    for (const category of categories) {
      const count = counts[category];
      const w = count * pitch;
      const centerX = x + w / 2;
      shelves[category] = {
        title: titles[category],
        centerX,
        top: y,
        width: w,
        height: rowH,
        headingH,
        shelfH,
        cardY,
        cardH,
        scale,
        positions: rowCenters(count, centerX, pitch),
        captionY: y + rowH - shelfH - captionH / 2,
        captionW: pitch - R.MOBILE_GAP,
        captionH,
      };
      x += w + gap;
    }
  }

  if (stacked) {
    arrange(['goods'], top);
    arrange(['permits', 'packs'], top + rowH + gap);
  } else {
    arrange(['goods', 'permits', 'packs'], top);
  }
  const actionGap = compact ? R.MOBILE_GAP : M.ACTION_GAP;
  const availableW = contentW - UI.POUCH_SIZE - R.GAP;
  const btnW = Math.min(M.ACTION_W, Math.floor((availableW - actionGap) / 2));
  const btnH = short ? R.TOUCH : compact ? R.PLAY_ACTION_COMPACT_H : R.PLAY_ACTION_H;
  const btnCX = Math.min(contentCX, metrics.contentX + availableW - btnW - actionGap / 2);
  const btnY = height - pouchMargin - UI.POUCH_SIZE / 2;
  return {
    shelves,
    signH,
    signY: startY + signH / 2,
    btnW,
    btnH,
    btnY,
    rerollX: btnCX - (btnW + actionGap) / 2,
    leaveX: btnCX + (btnW + actionGap) / 2,
  };
}
