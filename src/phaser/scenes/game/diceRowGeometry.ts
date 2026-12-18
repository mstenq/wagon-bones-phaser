// ─── Shared dice row layout math (arc fan + centered X positions) ───

import { DICE, GAMEPLAY, UI } from '../../../game/Constants';

const R = UI.RUN;

/** Side inset for centering a dice row within the content area. */
export function computeDiceRowEdgePad(contentWidth: number): number {
  return contentWidth < UI.DICE_ROW_COMPACT_WIDTH ? R.TRAY_MOBILE_PAD : R.TRAY_PAD;
}

/** Keep standard rolls edge-to-edge on phones and let unusually large hands fan. */
export function computeDiceDisplayScale(contentWidth: number): number {
  const available = contentWidth - computeDiceRowEdgePad(contentWidth) * 2;
  const fit = available / (DICE.SIZE * GAMEPLAY.ROLL_SIZE);
  const max = contentWidth >= R.TRAY_WIDE_W ? R.TRAY_BIG_SCALE : 1;
  return Math.min(max, Math.max(UI.DICE_ROW_SCALE_MIN, fit));
}

export interface DiceRowLayout {
  spacing: number;
  scale: number;
  edgePad: number;
  dieSize: number;
}

export function computeDiceRowLayout(
  diceCount: number,
  contentWidth: number,
  scale = computeDiceDisplayScale(contentWidth),
): DiceRowLayout {
  const edgePad = computeDiceRowEdgePad(contentWidth);
  const dieSize = DICE.SIZE * scale;
  const spacing =
    diceCount <= 1
      ? UI.DICE_SPACING * scale
      : Math.floor(
          Math.min(UI.DICE_SPACING * scale, Math.max(0, (contentWidth - edgePad * 2 - dieSize) / (diceCount - 1))),
        );
  return { spacing, scale, edgePad, dieSize };
}

/** Fit center-to-center spacing for `diceCount` dice within `contentWidth`. */
export function computeDiceSpacing(diceCount: number, contentWidth: number, scale?: number): number {
  return computeDiceRowLayout(diceCount, contentWidth, scale).spacing;
}

/** Get X positions for a row of count dice centered on contentCX. */
export function getRowXPositions(count: number, contentCenterX: number, diceSpacing: number): number[] {
  if (count === 0) return [];
  const totalWidth = (count - 1) * diceSpacing;
  const startX = contentCenterX - totalWidth / 2;
  return Array.from({ length: count }, (_, i) => startX + i * diceSpacing);
}

export function diceLift(scale: number): number {
  return Math.min(UI.DICE_LOCKED_LIFT_Y, Math.round(DICE.SIZE * scale * R.PLAY_LIFT_RATIO));
}

/** On short screens, keep the non-scoring dice inside the space above the held row. */
export function scoreFillerDrop(scoreY: number, rollY: number, scale: number): number {
  const clearance = (DICE.SIZE + UI.DICE_ARC_HEIGHT) * scale + R.PLAY_SHORT_KICKER_GAP;
  return Math.max(0, Math.floor(Math.min(UI.DICE_SCORE_FILLER_DROP_Y, rollY - scoreY - clearance)));
}

export interface DiceRowBackdropLayout {
  rowY: number;
  diceCount: number;
  diceSpacing: number;
  diceScale: number;
  contentCenterX: number;
  /** When true, reserve top inset for lifted/selected dice */
  hasLiftedDice: boolean;
  scoreRowY?: number;
}

export interface DiceRowBackdropBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Dice-driven backdrop box: width follows row span; height fits lift without overlapping score row. */
export function computeDiceRowBackdropBounds(config: DiceRowBackdropLayout): DiceRowBackdropBounds {
  const { rowY, diceCount, diceSpacing, diceScale, contentCenterX, hasLiftedDice, scoreRowY } = config;
  const dieSize = DICE.SIZE * diceScale;
  const dieHalf = dieSize / 2;
  const padX = diceScale < 1 ? R.TRAY_MOBILE_PAD : R.TRAY_PAD;
  const padY = diceScale < 1 ? R.TRAY_LOWER_PHONE_PAD : R.TRAY_LOWER_PAD;
  const arcLift = UI.DICE_ARC_HEIGHT * diceScale;

  let upExtent = dieHalf + arcLift + padY;
  if (hasLiftedDice) {
    upExtent += diceLift(diceScale);
  }
  let downExtent = dieHalf + padY;

  if (scoreRowY !== undefined) {
    const scoreDiceBottom =
      scoreRowY + scoreFillerDrop(scoreRowY, rowY, diceScale) + dieHalf + UI.DICE_ROW_BACKDROP_SCORE_CLEARANCE;
    const maxUp = rowY - scoreDiceBottom;
    upExtent = Math.min(upExtent, Math.max(dieHalf + padY, maxUp));
  }

  const rowWidth = diceCount <= 1 ? dieSize : (diceCount - 1) * diceSpacing + dieSize;
  const width = rowWidth + padX * 2;
  const height = upExtent + downExtent;
  const centerY = rowY + (downExtent - upExtent) / 2;

  return {
    x: contentCenterX - width / 2,
    y: centerY - height / 2,
    width,
    height,
  };
}

/** Balatro-style arc Y offset and rotation for die at index i in a row of count. */
export function getArcOffset(i: number, count: number, scale = 1): { y: number; rotation: number } {
  if (count <= 1) return { y: 0, rotation: 0 };
  const t = i / (count - 1) - 0.5;
  const y = -UI.DICE_ARC_HEIGHT * scale * (1 - 4 * t * t);
  const rotation = t * UI.DICE_ARC_ROTATION * 2;
  return { y, rotation };
}
