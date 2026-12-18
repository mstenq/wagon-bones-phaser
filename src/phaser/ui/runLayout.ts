// Run-scene geometry. The cabinet and rack reserve space once. Play and shop
// only subdivide the inner rectangle and footer, including on virtual-viewport resizes.
import { GAMEPLAY, UI, type LayoutMode } from '../../game/Constants';

const R = UI.RUN;
export type RunSurface = 'play' | 'shop' | 'other';
export type ModalRegion = { x: number; y: number; w: number; h: number };

export interface CardBarMetrics {
  cardScale: number;
  cardSpacing: number;
  barPadding: number;
  barHeight: number;
  cardCenterY: number;
  hideCardHints: boolean;
  headingH: number;
}

export interface LayoutMetrics {
  width: number;
  height: number;
  surface: RunSurface;
  layoutMode: LayoutMode;
  uiScale: number;
  sidebarW: number;
  topBarH: number;
  contentX: number;
  contentW: number;
  contentCX: number;
  contentTop: number;
  contentBottom: number;
  equipBarH: number;
  cardBar: CardBarMetrics;
  equipBarY: number;
  feltX: number;
  feltY: number;
  feltW: number;
  feltH: number;
  pouchMargin: number;
  modalRegion: ModalRegion;
}

export function isPortraitLayout(width: number, _height: number): boolean {
  return width <= R.TOP_BREAK;
}

export function computeUiScale(width: number, height: number): number {
  if (!isPortraitLayout(width, height)) return 1;
  return Math.max(UI.UI_SCALE_MIN, Math.min(1, width / UI.UI_SCALE_REF_WIDTH));
}

/** Even centers, overlapping only after the available width is exhausted. */
export function computeFittedRowSpacing(
  count: number,
  areaWidth: number,
  cardWidth: number,
  preferredSpacing: number,
): number {
  if (count <= 1) return 0;
  return Math.max(0, Math.min(preferredSpacing, (areaWidth - cardWidth) / (count - 1)));
}

export function rowCenters(count: number, centerX: number, spacing: number): number[] {
  return Array.from({ length: count }, (_, i) => centerX + (i - (count - 1) / 2) * spacing);
}

function cardBarMetrics(width: number, height: number, short: boolean, portrait: boolean): CardBarMetrics {
  const compact = width < UI.DICE_ROW_COMPACT_WIDTH;
  const headingH = compact || short ? R.RACK_TITLE_COMPACT : R.RACK_TITLE_H;
  const hideCardHints = compact || height < R.RAIL_COMPACT_H;
  // An eight-card roll and a full seven-slot inventory should still leave a scoring lane.
  const maxH = short
    ? R.RACK_SHORT_H
    : height <= R.RACK_SMALL_SCREEN && portrait
      ? R.TIGHT_RACK_H
      : compact
        ? R.RACK_PHONE_H
        : R.RACK_CARD_H;
  const fitWidth = (width * UI.CARD_H) / (UI.CARD_W * (GAMEPLAY.MAX_EQUIPMENT_SLOTS + GAMEPLAY.MAX_CONSUMABLE_SLOTS));
  const cardH = Math.round(Math.min(maxH, height * R.RACK_HEIGHT_RATIO, fitWidth * (compact ? R.RACK_FAN_RATIO : 1)));
  const cardScale = cardH / UI.CARD_H;
  const displayScale = cardScale / UI.CARD_BAR_BASE_SCALE;
  return {
    cardScale,
    headingH,
    hideCardHints,
    barPadding: compact ? R.MOBILE_GAP : R.GAP,
    barHeight: headingH + cardH + (hideCardHints ? R.RACK_BOTTOM : R.RACK_HINT_H),
    cardCenterY: headingH + cardH / 2,
    cardSpacing: UI.CARD_BAR_SPACING * displayScale,
  };
}

export function computeCardBarWidths(metrics: LayoutMetrics, reservedWidth = 0) {
  const compact = metrics.contentW < UI.DICE_ROW_COMPACT_WIDTH;
  const rackW = Math.min(metrics.contentW, R.RACK_MAX_W);
  const barGap = compact ? R.GAP : R.RACK_GAP;
  const innerW = rackW - barGap - reservedWidth;
  const equipRatio = GAMEPLAY.MAX_EQUIPMENT_SLOTS / (GAMEPLAY.MAX_EQUIPMENT_SLOTS + GAMEPLAY.MAX_CONSUMABLE_SLOTS);
  const equipW = Math.floor(innerW * (compact ? 1 - UI.CONSUMABLE_BAR_COMPACT_MAX_RATIO : equipRatio));
  return { x: Math.round(metrics.contentCX - rackW / 2), equipW, consumableW: innerW - equipW, barGap };
}

export function computeLayoutMetrics(width: number, height: number, surface: RunSurface = 'other'): LayoutMetrics {
  const landscape = width >= R.RAIL_START && width > height;
  const short = height <= R.SHORT_H && landscape;
  const portrait = !landscape && isPortraitLayout(width, height);
  const layoutMode: LayoutMode = portrait ? 'topbar' : 'sidebar';
  const uiScale = computeUiScale(width, height);
  const normalRail = Math.round(Math.max(R.RAIL_MIN, Math.min(UI.SIDEBAR_WIDTH, width * R.RAIL_RATIO)));
  const shortRail = Math.min(R.SHORT_RAIL_W, Math.floor(width * R.RAIL_SHORT_RATIO));
  const sidebarW = portrait ? 0 : short ? shortRail : Math.min(normalRail, width - R.PLAY_MIN_W);
  const topBarH = portrait ? (surface === 'play' ? R.TOP_H : R.TOP_COMPACT_H) : 0;
  const feltW = width - sidebarW;
  const feltH = height - topBarH;
  const pad = feltW < R.COMPACT_W || short ? R.COMPACT_PAD : R.OUTER_PAD;
  const contentW = feltW - pad * 2;
  const cardBar = cardBarMetrics(contentW, height, short, portrait);
  const equipBarY = topBarH + (short ? 0 : R.MOBILE_GAP);
  return {
    width,
    height,
    surface,
    layoutMode,
    uiScale,
    sidebarW,
    topBarH,
    feltX: sidebarW,
    feltY: topBarH,
    feltW,
    feltH,
    contentX: sidebarW + pad,
    contentW,
    contentCX: sidebarW + feltW / 2,
    contentTop: equipBarY + cardBar.barHeight + R.MOBILE_GAP,
    contentBottom: height - pad - UI.POUCH_SIZE - R.MOBILE_GAP,
    equipBarH: cardBar.barHeight,
    equipBarY,
    cardBar,
    pouchMargin: pad,
    modalRegion: { x: sidebarW, y: topBarH, w: feltW, h: feltH },
  };
}
