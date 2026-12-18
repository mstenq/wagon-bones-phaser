// Shared text layout for the small equipment plaque and full inspection panel.
import type { GameObjects, Scene } from 'phaser';
import { CARD_INK, FONTS, TRAIL, UI } from '../../../game/Constants';
import type { HintSegment } from '../../../game/ItemsSystem';
import { trailIcon } from '../trailArt';
import { HINT_COLORS } from './itemCardHintStyles';
import { segmentGap, styleDescriptionValues, wrapSegmentRow } from './itemCardTooltipFlow';

const T = UI.CARD_TIP;
const H = UI.CARD_HINT;
export type TextRole = 'body' | 'bonus' | 'hint';

function fontSize(seg: HintSegment, role: TextRole): number {
  if (role === 'bonus') return T.BONUS_TEXT;
  if (role === 'body') return seg.size === 'xs' ? T.DETAIL : T.BODY;
  if (seg.style === 'condition' || seg.style === 'text' || seg.style === 'inactive' || seg.style === 'active') {
    return seg.size === 'xs' ? H.SMALL : H.LABEL;
  }
  if (seg.size === 'xs') return H.LABEL;
  return seg.size === 'sm' ? H.VALUE - 1 : H.VALUE;
}

/** Measure without allocating and uploading a Phaser texture for every candidate word. */
let measureContext: CanvasRenderingContext2D | undefined;

function spanMetrics(seg: HintSegment, role: TextRole, compact: boolean) {
  const ink = HINT_COLORS[seg.style];
  const hint = role === 'hint';
  const baseSize = fontSize(seg, role);
  const size = compact ? Math.max(H.SMALL, baseSize - 1) : baseSize;
  const icon = ink.icon ? (compact ? H.SMALL : hint ? H.ICON : T.ICON_SIZE) : 0;
  const indent = icon ? icon + T.ICON_GAP : 0;
  const pad = ink.bg ? (hint ? H.CHIP_PAD : T.CHIP_PAD) : 0;
  const font = seg.style === 'money' ? FONTS.NUMBER : FONTS.TITLE;
  const text = ink.bg ? seg.text.replace(/\bx(?=\d)/g, '×') : seg.text;
  const context = (measureContext ??= document.createElement('canvas').getContext('2d')!);
  context.font = size + 'px "' + font + '"';
  const w = Math.ceil(context.measureText(text).width) + indent + 2 * pad;
  const h = size + (ink.bg ? T.CHIP_LEADING : T.LEADING);
  return { text, ink, font, icon, indent, pad, size, w, h };
}

export interface CardCopy {
  width: number;
  height: number;
  draw: (parent: GameObjects.Container, x: number, y: number) => void;
}

/** Width-limited lines with inline symbols sharing the text baseline. */
export function cardCopy(scene: Scene, row: HintSegment[], room: number, role: TextRole): CardCopy {
  const hint = role === 'hint';
  const compact = hint && room <= H.COMPACT_W;
  const gap = compact ? H.COMPACT_GAP : hint ? H.GAP_X : T.WORD_GAP;
  const lineGap = hint ? H.GAP_Y : T.LINE_GAP;
  const measure = (seg: HintSegment) => spanMetrics(seg, role, compact).w;
  const lines = wrapSegmentRow(hint ? row : row.flatMap(styleDescriptionValues), room, gap, measure);
  let width = 0;
  let height = 0;
  const layout = lines.map((line) => {
    let lineW = 0;
    let lineH = 0;
    const spans = line.map((seg, i) => {
      const span = spanMetrics(seg, role, compact);
      const x = lineW + segmentGap(line[i - 1], seg, gap);
      lineW = x + span.w;
      lineH = Math.max(lineH, span.h);
      return { ...span, x };
    });
    // A single long, unbroken value (for example scientific notation) must still fit.
    const scale = Math.min(1, room / Math.max(1, lineW));
    const y = height + (lineH * scale) / 2;
    width = Math.max(width, lineW * scale);
    height += Math.ceil(lineH * scale) + lineGap;
    return { spans, y, lineW, scale };
  });
  return {
    width,
    height: Math.max(0, height - lineGap),
    draw(parent, x, y) {
      for (const line of layout) {
        const left = hint ? x - (line.lineW * line.scale) / 2 : x;
        const target = scene.add.container(Math.round(left), Math.round(y + line.y)).setScale(line.scale);
        parent.add(target);
        for (const span of line.spans) {
          if (span.ink.bg) {
            const bg = scene.add.graphics();
            const top = -Math.round(span.h / 2);
            bg.fillStyle(TRAIL.SHADE).fillRoundedRect(span.x, top + 1, span.w, span.h, T.CHIP_R);
            bg.fillStyle(span.ink.bg).fillRoundedRect(span.x, top, span.w, span.h, T.CHIP_R);
            bg.fillStyle(CARD_INK.MULT_LIGHT, 0.8).fillRect(span.x + T.CHIP_R, top, span.w - 2 * T.CHIP_R, 1);
            target.add(bg);
          }
          if (span.ink.icon) {
            target.add(trailIcon(scene, span.ink.icon, span.x + span.icon / 2, 0, span.icon));
          }
          const text = scene.add
            .text(span.x + span.indent + span.pad, 0, span.text, {
              fontFamily: span.font,
              fontSize: span.size + 'px',
              color: span.ink.text,
              resolution: 2,
            })
            .setOrigin(0, 0.5);
          target.add(text);
        }
      }
    },
  };
}
