import { DICE, UI } from '../../game/Constants';
import { computeFittedRowSpacing, type LayoutMetrics } from '../ui/runLayout';
import { computeDiceDisplayScale, computeDiceRowBackdropBounds, computeDiceRowLayout } from './game/diceRowGeometry';

const R = UI.RUN;
const P = UI.PACK;

/** The title, selectable dice, card fan and fixed actions all draw from one height budget. */
export function packLayout(layout: LayoutMetrics, count: number, lineup: number) {
  const { contentX, contentCX, contentTop, contentW, height, pouchMargin } = layout;
  const usable = height - contentTop - pouchMargin;
  const low = usable < P.LOW;
  const tight = usable < P.TIGHT;
  const gap = low ? P.SHORT_GAP : tight ? R.MOBILE_GAP : R.GAP;
  const small = contentW < R.COMPACT_W;
  const buttonH = tight ? R.TOUCH : UI.FRONTIER.BAR_HEIGHT;
  const buttonsW = Math.min(contentW - UI.POUCH_SIZE - R.GAP, P.BAR_W);
  const left = Math.min(contentCX - buttonsW / 2, contentX + contentW - UI.POUCH_SIZE - R.GAP - buttonsW);
  const buttonY = height - pouchMargin - buttonH;
  const skipW = Math.min(P.SKIP_W, Math.max(P.COMPACT_SKIP_W, Math.floor(buttonsW * 0.32)));
  const skip = { x: left, y: buttonY, w: skipW, h: buttonH };
  const confirm = { x: left + skipW + gap, y: buttonY, w: buttonsW - skipW - gap, h: buttonH };
  const headerH = low ? P.SHORT_HEADER : tight || small ? P.MOBILE_HEADER : P.HEADER;
  const cardsPad = small ? R.MOBILE_GAP : R.OUTER_PAD;
  const lineupGap = lineup && !low ? P.PROMPT : 0;
  const caption = low || tight || contentW / count < P.SMALL_CARD_W ? 0 : P.CAPTION;
  const freeH = buttonY - contentTop - headerH - caption - lineupGap - gap * 2;
  // A full-size tray has thicker rails. Reserve the card row first, then
  // choose the largest die scale whose padding fits both dimensions.
  const reserve = Math.max(P.MIN_CARD, Math.round(freeH * P.CARD_SHARE));
  const trayRoom = freeH - reserve - gap;
  const heightScale = (pad: number) => (trayRoom - 2 * pad) / (DICE.SIZE + UI.DICE_ARC_HEIGHT);
  const regular = heightScale(R.TRAY_LOWER_PAD);
  const maxScale =
    regular >= 1 && contentW >= UI.DICE_ROW_COMPACT_WIDTH
      ? regular
      : Math.min(P.SMALL_TRAY_MAX, heightScale(R.TRAY_LOWER_PHONE_PAD));
  const diceScale = Math.min(computeDiceDisplayScale(contentW), Math.max(P.MIN_TRAY_SCALE, maxScale));
  const dice = computeDiceRowLayout(Math.max(1, lineup), contentW, diceScale);
  const tray = computeDiceRowBackdropBounds({
    diceCount: lineup,
    diceScale,
    diceSpacing: dice.spacing,
    rowY: 0,
    contentCenterX: contentCX,
    hasLiftedDice: false,
  });
  const trayH = lineup ? Math.ceil(tray.height) + gap : 0;
  const roomH = freeH - trayH;
  const wideGap = small ? R.MOBILE_GAP : P.GAP;
  // A five-card fan becomes two rows on tall phones. Keep the same reading order.
  const rows = count > 3 && roomH >= P.DOUBLE_ROW_H && contentW < P.DOUBLE_ROW_W ? 2 : 1;
  const cols = Math.ceil(count / rows);
  const widthLimit = Math.floor((contentW - 2 * cardsPad + wideGap) / Math.max(1, cols) - wideGap);
  const cap = Math.min(P.LARGE_H, Math.floor((widthLimit * UI.CARD_H) / UI.CARD_W));
  const between = gap * 2;
  const perRow = Math.floor((roomH - (rows - 1) * between) / rows);
  const cardH = Math.max(P.MIN_CARD, Math.min(cap, perRow - (low ? 0 : gap)));
  const cardW = (cardH * UI.CARD_W) / UI.CARD_H;
  const pitch = computeFittedRowSpacing(
    cols,
    contentW - cardsPad * 2,
    cardW,
    Math.min(P.MAX_PITCH, rows === 2 ? cardW * P.DOUBLE_ROW_PITCH : cardW + wideGap * 1.65),
  );
  const spare = Math.max(0, roomH - cardH * rows - (rows - 1) * between);
  const trayTop = contentTop + headerH + (lineup ? Math.floor(spare * 0.2) : 0);
  const lineupY = Math.round(trayTop - tray.y);
  const cardTop = contentTop + headerH + trayH + lineupGap + gap + Math.floor(spare * (lineup ? 0.65 : 0.5));
  const centers = Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / cols);
    const n = Math.min(cols, count - row * cols);
    const col = index % cols;
    const t = n === 1 ? 0 : (2 * col) / (n - 1) - 1;
    const y = cardTop + cardH / 2 + row * (cardH + between) + (tight ? 0 : Math.round(t * t * P.CURVE));
    return {
      x: Math.round(contentCX + (col - (n - 1) / 2) * pitch),
      y: Math.round(y),
      angle: t * (tight ? 0 : P.FAN_ANGLE),
    };
  });
  return {
    headerH,
    small,
    tight,
    low,
    centers,
    pitch,
    cardH,
    cardW,
    cardTop,
    caption,
    skip,
    confirm,
    diceScale,
    lineupY,
    trayTop,
    instructionY: low ? contentTop + headerH / 2 : trayTop + trayH + lineupGap / 2,
    footerGap: gap,
  };
}
export type PackLayout = ReturnType<typeof packLayout>;
