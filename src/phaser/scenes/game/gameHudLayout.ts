import { DICE, UI } from '../../../game/Constants';
import type { LayoutMetrics } from '../../ui/runLayout';
import { computeDiceDisplayScale, diceLift } from './diceRowGeometry';

const R = UI.RUN;
export type GameHudLayout = ReturnType<typeof computeGameHudLayout>;

/** Work up from the controls. The tray, lifted dice and scoring line share the remaining height. */
export function computeGameHudLayout(layout: LayoutMetrics) {
  const { height, contentW, contentCX, contentX, contentTop, pouchMargin } = layout;
  const short = height <= R.SHORT_H;
  const stacked = layout.layoutMode === 'topbar';
  const space = height - contentTop;
  const compact = contentW < UI.DICE_ROW_COMPACT_WIDTH || short;
  const gap = compact ? R.MOBILE_GAP : R.GAP;
  const btnH = short ? R.TOUCH : compact ? R.PLAY_ACTION_COMPACT_H : R.PLAY_ACTION_H;
  const footerY = height - pouchMargin - UI.POUCH_SIZE / 2;
  const btnY = stacked ? footerY - UI.POUCH_SIZE / 2 - R.GAP - btnH / 2 : footerY;
  const btnTop = btnY - btnH / 2;
  const stepper = stacked || contentW >= UI.DICE_ROW_COMPACT_WIDTH;
  const leftInset = stacked ? 0 : (stepper ? R.LOADED_CONTROL_W : UI.POUCH_SIZE) + gap;
  const rightInset = stacked ? 0 : UI.POUCH_SIZE + gap;
  const availW = contentW - leftInset - rightInset;
  const sortBtnW = compact ? R.TOUCH : R.PLAY_ACTION_COMPACT_H;
  const actionW = Math.min(R.PLAY_ACTION_W, Math.floor((availW - sortBtnW - 2 * gap) / 2));
  const groupW = 2 * actionW + sortBtnW + 2 * gap;
  const btnCenterX = Math.max(contentCX, contentX + leftInset + groupW / 2);
  const scoreBtnX = btnCenterX - (actionW + sortBtnW) / 2 - gap;
  const rerollBtnX = btnCenterX + (actionW + sortBtnW) / 2 + gap;
  const soloW = Math.min(R.PLAY_ROLL_W, groupW);
  const showInstruction =
    !short &&
    height >= R.PLAY_MOBILE_MIN_H &&
    btnTop - contentTop > R.PLAY_MIN_INSTRUCTION_GAP + DICE.SIZE * 2 + UI.DICE_LOCKED_LIFT_Y;
  const scaleLimit =
    (btnTop - contentTop - R.PLAY_SHORT_SPACING - R.TRAY_TIGHT_MARKER_GAP - 2 * R.TRAY_LOWER_PHONE_PAD) /
    (DICE.SIZE * (1 + R.PLAY_LIFT_RATIO) + UI.DICE_ARC_HEIGHT);
  const diceScale = Math.min(
    computeDiceDisplayScale(contentW),
    short ? R.TRAY_SHORT_SCALE : R.TRAY_BIG_SCALE,
    scaleLimit,
  );
  const instructionY = btnTop - R.PLAY_INSTRUCTION_H;
  const dotGap = diceScale < 1 ? R.TRAY_TIGHT_MARKER_GAP : R.TRAY_MARKER_GAP;
  const dotY = showInstruction ? instructionY - R.PLAY_ROW_BREATHING : btnTop - R.PLAY_SHORT_SPACING;
  const dieH = DICE.SIZE * diceScale;
  const trayPad = diceScale < 1 ? R.TRAY_LOWER_PHONE_PAD : R.TRAY_LOWER_PAD;
  const rollY = Math.floor(dotY - dotGap - trayPad - dieH / 2);
  const minScoreY = contentTop + dieH / 2;
  const scoreGap = UI.DICE_SCORE_FILLER_DROP_Y + dieH + UI.DICE_ARC_HEIGHT * diceScale + R.TRAY_MIN_GAP;
  const scoreY = Math.round(Math.max(minScoreY, rollY - Math.max(space * R.PLAY_DICE_GAP, scoreGap)));
  const warningY = Math.max(contentTop, rollY - diceLift(diceScale) - dieH / 2 - trayPad - R.PLAY_INSTRUCTION_H);
  return {
    btnY,
    btnH,
    btnCenterX,
    scoreBtnX,
    sortBtnW,
    rerollBtnX,
    soloW,
    actionW,
    groupW,
    showInstruction,
    instructionY: showInstruction ? instructionY : warningY,
    warningY,
    rollY,
    scoreY,
    bottomReserve: height - btnTop + gap,
    diceScale,
    stepper,
    footerY,
    compact,
    stacked,
  };
}
