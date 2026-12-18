import type { Scene } from 'phaser';
import { ANIM, FONTS, GAMEPLAY, TRAIL, UI } from '../../game/Constants';
import { formatScore } from '../../game/formatScore';
import type { PayoutData } from './PayoutScene';
import type { LayoutResult } from '../ui/SceneLayout';
import { createScrollableViewport } from '../ui/ScrollableViewport';
import { prefersReducedMotion } from '../ui/buttonTheme';
import { arrive, heading, section, sign, type Area } from '../ui/frontier';
import { cutRect, diamond, trailIcon, trailText } from '../ui/trailArt';

const L = UI.RESULTS;
const R = UI.RUN;
const F = UI.FRONTIER;
export interface ReceiptRow {
  label: string;
  amount: string;
  highlight?: boolean;
  amountColor?: string;
}

function ink(
  scene: Scene,
  x: number,
  y: number,
  label: string,
  size: number,
  maxWidth: number,
  align: number,
  color: string,
  font: string = FONTS.TITLE,
) {
  const text = scene.add
    .text(Math.round(x), Math.round(y), label, { fontFamily: font, fontSize: size + 'px', color, resolution: 2 })
    .setOrigin(align, 0.5);
  return text.setScale(Math.min(1, maxWidth / text.width));
}

/** A punched pay slip. The sum stays fixed if the list of bonuses needs to scroll. */
function receipt(
  scene: Scene,
  area: Area,
  rows: ReceiptRow[],
  total: number,
  rowH: number,
  totalH: number,
  pad: number,
) {
  const { w, h } = area;
  const paper = scene.add.container(area.x, area.y);
  const g = scene.add.graphics();
  const notch = L.NOTCH;
  g.fillStyle(TRAIL.SHADE, 0.7);
  cutRect(g, 0, R.PLANK_DEPTH, w, h, notch);
  g.fillStyle(TRAIL.TIMBER);
  cutRect(g, 0, 0, w, h, notch);
  g.fillStyle(TRAIL.TAN);
  cutRect(g, 1, 1, w - 2, h - 2, notch);
  g.fillStyle(TRAIL.PAPER);
  cutRect(g, 3, 3, w - 6, h - 6, notch);
  const ruleY = h - totalH;
  g.fillStyle(TRAIL.EDGE);
  g.fillRect(pad, ruleY, w - 2 * pad, 1).fillRect(pad, ruleY + F.RIM, w - 2 * pad, 1);
  for (const x of [0, w]) {
    g.fillStyle(TRAIL.SHADE);
    diamond(g, x, ruleY, notch);
  }
  paper.add(g);
  const listH = ruleY - pad * 2;
  const contentH = rows.length * rowH;
  const width = w - 2 * pad;
  const scroll = contentH > listH;
  const viewport = scroll
    ? createScrollableViewport({
        scene,
        x: area.x + pad,
        y: area.y + pad,
        width,
        height: listH,
        contentCenterX: area.x + pad,
        indicator: true,
      })
    : null;
  if (viewport) {
    viewport.setContentHeight(contentH);
    scene.events.once('shutdown', viewport.destroy);
  }
  const list = viewport?.content ?? scene.add.container(pad, pad);
  if (!viewport) paper.add(list);
  const right = width - (scroll ? R.GAP : 0);
  const size = Math.min(L.EARNING, rowH - F.RIM);
  for (const [i, row] of rows.entries()) {
    const line = scene.add.container(0, (i + 0.5) * rowH);
    const amount = ink(
      scene,
      right,
      0,
      row.amount,
      size,
      Math.min(R.SUMMARY_LABEL_W, right * 0.36),
      1,
      row.amountColor ?? TRAIL.DARK,
      FONTS.NUMBER,
    );
    const label = ink(
      scene,
      0,
      0,
      row.label,
      size,
      right - amount.displayWidth - R.GAP,
      0,
      row.highlight ? TRAIL.DARK : TRAIL.SEPIA,
    );
    const dots = scene.add.graphics().fillStyle(TRAIL.OAK, 0.55);
    for (let x = Math.ceil(label.displayWidth) + L.LEADER; x < right - amount.displayWidth - L.LEADER; x += L.LEADER)
      dots.fillRect(x, size * 0.3, 1, 1);
    line.add([dots, label, amount]);
    list.add(line);
    if (!prefersReducedMotion())
      scene.tweens.add({
        targets: line.setAlpha(0),
        alpha: 1,
        delay: i * ANIM.RECEIPT_STAGGER,
        duration: ANIM.PANEL_FADE,
      });
  }
  const y = ruleY + totalH / 2;
  const big = totalH === L.TOTAL_H;
  const coin = big ? R.METER_ICON : R.ICON;
  const money = ink(
    scene,
    w - pad,
    y,
    '$' + total,
    big ? L.GRAND_TOTAL : F.SUBHEAD,
    width * 0.47,
    1,
    TRAIL.INK_GREEN,
    FONTS.NUMBER,
  );
  const label = ink(
    scene,
    pad + coin + R.MOBILE_GAP,
    y,
    'Earnings',
    big ? F.SUBHEAD : F.BODY,
    width - money.displayWidth - coin - R.GAP,
    0,
    TRAIL.DARK,
    FONTS.WESTERN,
  );
  paper.add([trailIcon(scene, 'coins', pad + coin / 2, y, coin), money, label]);
  if (!scroll) arrive(scene, paper);
}

export function showPayout(
  scene: Scene,
  layout: LayoutResult,
  data: PayoutData,
  rows: ReceiptRow[],
  total: number,
  collect: () => void,
) {
  const { contentW, contentTop, contentBottom, contentCX } = layout;
  const room = contentBottom - contentTop;
  const split = room < L.SHORT_LIMIT && contentW >= L.SPLIT_LIMIT;
  const tight = room < R.SUMMARY_SPLIT_H;
  const pad = tight ? R.COMPACT_PAD : R.OUTER_PAD;
  const gap = tight ? R.MOBILE_GAP : R.GAP;
  const headingH = tight ? L.SMALL_HEADER_H : L.HEADER_H;
  const btnH = tight ? R.TOUCH : F.BAR_HEIGHT;
  const totalH = tight ? L.SMALL_TOTAL : L.TOTAL_H;
  const space = room - (split ? 0 : headingH + btnH + gap * 2);
  const maxH = space - totalH - 2 * pad;
  const rowH = Math.min(tight ? L.SHORT_ITEM_H : L.ITEM_H, Math.max(L.MIN_ITEM_H, Math.floor(maxH / rows.length)));
  const paperH = Math.min(maxH, rows.length * rowH) + totalH + 2 * pad;
  const w = Math.min(split ? L.SPLIT_W : L.PAGE_W, contentW);
  const x = contentCX - w / 2;
  const groupH = headingH + btnH + gap + (split ? 0 : gap + paperH);
  const top = Math.round(contentTop + (room - groupH) / 2);
  const labelW = split ? Math.floor(w * L.SHORT_WIDTH) : w;
  const cx = x + labelW / 2;
  const title = data.round === GAMEPLAY.ROUNDS_PER_LEG ? 'Boss Defeated' : 'Round Complete';
  section(scene, cx, top + headingH * 0.13, labelW, 'Leg ' + data.leg + '  ·  Round ' + data.round);
  heading(scene, cx, top + headingH * 0.46, labelW, title, tight ? F.MOBILE_HEADER : F.HEADER, TRAIL.GOLD);
  const score = formatScore(data.totalMiles) + ' / ' + formatScore(data.targetMiles) + ' mi';
  trailText(scene, cx, top + headingH * 0.83, score, tight ? F.SMALL : F.SUBHEAD, { stroke: 2, maxWidth: labelW });
  const paperX = split ? x + labelW + gap : x;
  const paperY = split ? contentTop + (room - paperH) / 2 : top + headingH + gap;
  receipt(scene, { x: paperX, y: Math.round(paperY), w: w + x - paperX, h: paperH }, rows, total, rowH, totalH, pad);
  const buttonW = Math.min(L.BUTTON_W, labelW);
  const button = sign(
    scene,
    { x: cx - buttonW / 2, y: top + groupH - btnH, w: buttonW, h: btnH },
    split ? 'Collect' : 'Collect & Continue',
    'primary',
    collect,
    split ? undefined : 'arrow',
    tight ? F.BODY : F.SUBHEAD,
  );
  arrive(scene, button, 1);
}
