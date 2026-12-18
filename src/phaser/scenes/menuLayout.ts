import { UI } from '../../game/Constants';
import { cell, type Area } from '../ui/frontier';

const M = UI.MENU;
const R = UI.RUN;
const F = UI.FRONTIER;

function menuButtons(w: number, h: number, tall: boolean) {
  const row = w > h && h <= F.MENU_GRID_H;
  const stacked = tall && h >= M.STACK_H;
  const large = w >= R.COMPACT_W && !row;
  const scale = large ? Math.min(M.CONTROLS_MAX_SCALE, Math.max(1, h / M.CONTROLS_BASE_H)) : 1;
  const gap = large || stacked ? R.GAP : R.MOBILE_GAP;
  const maxWidth = stacked ? Math.min(M.CONTROLS_W, w * M.STACK_WIDTH) : row ? M.ROW_W : M.CONTROLS_W * scale;
  const width = Math.round(Math.min(maxWidth, w - 2 * R.OUTER_PAD));
  const x = Math.round((w - width) / 2);
  const bottom = h - Math.max(R.COMPACT_PAD, Math.round(h * M.BOTTOM_PAD));

  if (row) {
    const side = Math.round((width * (1 - M.PRIMARY_SHARE)) / 2) - gap;
    const y = bottom - R.TOUCH;
    const honors = { x, y, w: side, h: R.TOUCH };
    const start = { ...honors, x: x + side + gap, w: width - 2 * (side + gap) };
    const options = { ...honors, x: x + width - side };
    return { row, stacked, large, scale, start, honors, options };
  }

  const primaryH = large || stacked ? Math.round(M.PRIMARY_H * scale) : F.BAR_HEIGHT;
  const secondaryH = Math.round(M.SECONDARY_H * scale);
  const lowerH = stacked ? secondaryH * 2 + gap : secondaryH;
  const lower = { x, y: bottom - lowerH, w: width, h: lowerH };
  const start = { x, y: lower.y - gap - primaryH, w: width, h: primaryH };
  return {
    row,
    stacked,
    large,
    scale,
    start,
    honors: cell(lower, 2, 0, gap, stacked),
    options: cell(lower, 2, 1, gap, stacked),
  };
}

export function menuLayout(w: number, h: number) {
  const aspect = w / h;
  const tall = aspect < M.TALL_ASPECT;
  const background: keyof typeof M.SCENERY = tall
    ? 'bg_main_menu_tall'
    : aspect < M.WIDE_ASPECT
      ? 'bg_main_menu_square'
      : 'bg_main_menu';
  const buttons = menuButtons(w, h, tall);
  const { titleLimit } = M.SCENERY[background];
  const width = Math.round(Math.min(w * M.TITLE_WIDTH, h * titleLimit, M.TITLE_MAX_WIDTH));
  const top = Math.round(h * (tall ? M.TALL_TITLE_TOP : M.TITLE_TOP));
  const title = { x: (w - width) / 2, y: top, w: width, h: width / 2 };
  const handTop = top + title.h + h * M.HAND_TOP_GAP;
  const handBottom = buttons.start.y - h * M.HAND_BOTTOM_GAP;
  const hand = { x: R.OUTER_PAD, y: handTop, w: w - R.OUTER_PAD * 2, h: handBottom - handTop };
  return { background, title, hand, buttons };
}

/** Place the faces tangent to a circle. Fit the rotated outer corners, including the drop of the arc. */
export function fanLayout(area: Area, count: number, screenHeight: number) {
  const middle = (count - 1) / 2;
  const step = (M.FAN_ANGLE * Math.PI) / 180;
  const edge = middle * step;
  const spacing = area.w < R.COMPACT_W ? M.PHONE_STEP : M.CARD_STEP;
  const radius = spacing / Math.sin(step);
  const ratio = UI.CARD_W / UI.CARD_H;
  // Work in units of one card height until we know which dimension limits the hand.
  const width = 2 * radius * Math.sin(edge) + ratio * Math.cos(edge) + Math.sin(edge);
  const below = radius * (1 - Math.cos(edge)) + (Math.cos(edge) + ratio * Math.sin(edge)) / 2;
  const cardH = Math.min(M.CARD_MAX_H, screenHeight * M.CARD_HEIGHT, area.w / width, area.h / (below + 0.5));
  const centerY = area.y + area.h - below * cardH;
  return Array.from({ length: count }, (_, i) => {
    const offset = i - middle;
    const radians = offset * step;
    return {
      x: area.x + area.w / 2 + radius * cardH * Math.sin(radians),
      y: centerY + radius * cardH * (1 - Math.cos(radians)),
      angle: offset * M.FAN_ANGLE,
      height: cardH,
      depth: middle + 1 - Math.abs(offset),
    };
  });
}
