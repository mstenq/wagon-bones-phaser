// Item detail sheet: name and rarity, effect, signature profession, then any modifiers.
import * as Phaser from 'phaser';
import type { GameObjects, Scene } from 'phaser';
import { CARD_INK, FONTS, TRAIL, UI } from '../../../game/Constants';
import type { EquipmentInstance, HintSegment, ItemDisplayResult } from '../../../game/ItemsSystem';
import { getModifierTooltipLines } from '../../../game/EquipmentModifierDisplay';
import { getDifficultyName } from '../../../game/DifficultyDisplay';
import professions from '../../../data/professions';
import { Button } from '../Button';
import { modifierTextureKey } from '../ModifierAssets';
import { cutRect, diamond, fitText, trailText } from '../trailArt';
import type { CardData, InventoryAction, ItemCardLayout } from './itemCardTypes';
import { RARITY_LABELS } from './itemCardTypes';
import { cardCopy, type CardCopy } from './cardLettering';

const T = UI.CARD_TIP;
export type TooltipPlacement = 'side' | 'above';
type TooltipSubject = Pick<CardData, 'id' | 'name' | 'rarity' | 'category' | 'aura'>;
type VerticalSpacing =
  | Pick<typeof T, 'HEADER_H' | 'PAD' | 'PORTRAIT' | 'ROW_GAP' | 'NOTE_PAD' | 'LINE_GAP'>
  | typeof T.SHORT;

function header(scene: Scene, def: TooltipSubject, maxWidth: number, spacing: VerticalSpacing): CardCopy {
  const kind = def.rarity ?? def.category;
  const name = trailText(scene, 0, 0, def.name, T.TITLE, { font: FONTS.WESTERN, align: 0 });
  const color = (kind && CARD_INK.RARITY[kind]) || TRAIL.GOLD;
  const badge = kind
    ? trailText(scene, 0, 0, (RARITY_LABELS[kind] ?? kind).toUpperCase(), T.TYPE_SIZE, {
        color,
        tracking: T.TYPE_TRACK,
        align: 1,
      })
    : null;
  const badgeW = badge ? badge.width + T.TYPE_GAP : 0;
  const available = maxWidth - badgeW;
  if (name.width > available) name.setFontSize(T.TITLE_MIN);
  if (name.width > available) name.setWordWrapWidth(available);
  fitText(name, available);
  const height = Math.max(spacing.HEADER_H, name.displayHeight + spacing.PAD);

  return {
    width: name.displayWidth + badgeW,
    height,
    draw(parent, x, y) {
      parent.add(name.setPosition(x, y + height / 2));
      if (!badge) return;
      const right = parent.width - x;
      parent.add(badge.setPosition(right, y + height / 2));
      const emblem = scene.add.graphics();
      emblem.fillStyle(Phaser.Display.Color.HexStringToColor(color).color);
      diamond(emblem, right - badge.width - T.NOTE_PAD, y + height / 2, T.CHIP_R);
      parent.add(emblem);
    },
  };
}

function professionNote(
  scene: Scene,
  def: TooltipSubject,
  bonus: HintSegment[],
  playerId: string | null,
  maxWidth: number,
  spacing: VerticalSpacing,
): CardCopy {
  const profession = professions.find((p) => p.specialEquipment?.id === def.id);
  if (!profession) return cardCopy(scene, bonus, maxWidth, 'bonus');
  const active = profession.id === playerId;
  const textX = spacing.PORTRAIT + T.NOTE_PAD;
  const inset = textX + T.NOTE_PAD;
  const label = trailText(scene, 0, 0, profession.title + '  ·  ' + profession.name, T.BONUS_LABEL, {
    color: active ? CARD_INK.ACTIVE : TRAIL.GOLD,
    align: 0,
    maxWidth: maxWidth - inset,
  });
  const note = cardCopy(scene, bonus, maxWidth - inset, 'bonus');
  const height = Math.max(spacing.PORTRAIT, label.displayHeight + spacing.LINE_GAP + note.height) + spacing.NOTE_PAD;
  return {
    width: inset + Math.max(label.displayWidth, note.width),
    height,
    draw(parent, x, y) {
      const bg = scene.add.graphics();
      bg.fillStyle(active ? TRAIL.TEAL : TRAIL.LEATHER);
      cutRect(bg, x - T.WORD_GAP, y, parent.width - x * 2 + T.WORD_GAP * 2, height, T.CHIP_R);
      bg.fillStyle(active ? CARD_INK.BONUS_ACTIVE : CARD_INK.BONUS);
      cutRect(bg, x - T.WORD_GAP + 1, y + 1, parent.width - x * 2 + T.WORD_GAP * 2 - 2, height - 2, T.CHIP_R);
      parent.add(bg);
      const portrait = scene.add.image(x + spacing.PORTRAIT / 2, y + height / 2, 'professions', profession.id + '.png');
      portrait.setScale(spacing.PORTRAIT / Math.max(portrait.width, portrait.height));
      parent.add(portrait);
      const top = y + (height - label.displayHeight - spacing.LINE_GAP - note.height) / 2;
      parent.add(label.setPosition(x + textX, top + label.displayHeight / 2));
      note.draw(parent, x + textX, top + label.displayHeight + spacing.LINE_GAP);
    },
  };
}

function detail(scene: Scene, text: string, color: string, maxWidth: number, icon?: string): CardCopy {
  const indent = icon ? T.ICON_SIZE + T.ROW_GAP : 0;
  const label = scene.add.text(0, 0, text, {
    fontFamily: FONTS.TITLE,
    fontSize: T.DETAIL + 'px',
    color,
    resolution: 2,
    wordWrap: { width: maxWidth - indent, useAdvancedWrap: true },
  });
  return {
    width: label.width + indent,
    height: label.height,
    draw(parent, x, y) {
      if (icon && scene.textures.exists(icon)) {
        const image = scene.add.image(x + T.ICON_SIZE / 2, y + T.ICON_SIZE / 2, icon);
        image.setScale(T.ICON_SIZE / Math.max(image.width, image.height));
        parent.add(image);
      }
      parent.add(label.setPosition(x + indent, y));
    },
  };
}

function packDetails(notes: CardCopy[], maxWidth: number): CardCopy[] {
  const rows: CardCopy[] = [];
  for (const note of notes) {
    const last = rows[rows.length - 1];
    const offset = last ? last.width + T.PAD : 0;
    if (!last || offset + note.width > maxWidth) {
      rows.push(note);
      continue;
    }
    rows[rows.length - 1] = {
      width: offset + note.width,
      height: Math.max(last.height, note.height),
      draw(parent, x, y) {
        last.draw(parent, x, y);
        note.draw(parent, x + offset, y);
      },
    };
  }
  return rows;
}

function background(scene: Scene, w: number, h: number, headerH: number): GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(TRAIL.SHADE, 0.6);
  cutRect(g, 0, T.SHADOW, w, h, T.CORNER);
  g.fillStyle(TRAIL.SHADE);
  cutRect(g, 0, 0, w, h, T.CORNER);
  g.fillStyle(CARD_INK.TRIM);
  cutRect(g, 1, 1, w - 2, h - 2, T.CORNER - 1);
  g.fillStyle(CARD_INK.PANEL);
  cutRect(g, 2, 2, w - 4, h - 4, T.CORNER - 2);
  g.fillStyle(CARD_INK.PANEL_HEADER);
  cutRect(g, 3, 3, w - 6, headerH - 3, T.CORNER - 2);
  g.fillStyle(CARD_INK.BRONZE).fillRect(T.NOTE_PAD, headerH, w - T.NOTE_PAD * 2, 1);
  g.fillStyle(CARD_INK.TRIM);
  diamond(g, w / 2, headerH, T.CHIP_R);
  return g;
}

export function buildCardTooltip(
  scene: Scene,
  def: TooltipSubject,
  display: ItemDisplayResult,
  equipment: EquipmentInstance | null,
  playerId: string | null,
  beatLevel?: number,
  actions: InventoryAction[] = [],
): GameObjects.Container {
  const margin = UI.ACTION_TAB_SCREEN_MARGIN;
  const shallow = scene.scale.height <= UI.RUN.SHORT_H;
  const maxWidth = Math.min(shallow ? T.LANDSCAPE_W : T.MAX_W, scene.scale.width - 2 * margin) - T.PAD * 2;
  const spacing = shallow ? T.SHORT : T;
  const title = header(scene, def, maxWidth, spacing);
  const body = display.tooltip.filter((row) => row.length).map((row) => cardCopy(scene, row, maxWidth, 'body'));
  const bonus =
    display.professionBonus && professionNote(scene, def, display.professionBonus, playerId, maxWidth, spacing);
  const notes: CardCopy[] = [];
  if (def.aura) notes.push(detail(scene, def.aura.name + '  ·  ' + def.aura.description, TRAIL.GOLD, maxWidth));
  if (equipment) {
    for (const { text, modifier } of getModifierTooltipLines(equipment)) {
      const color = modifier === 'leased' ? CARD_INK.MONEY : modifier === 'perishable' ? TRAIL.DANGER : CARD_INK.QUIET;
      notes.push(detail(scene, text, color, maxWidth, modifierTextureKey(modifier)));
    }
  }
  if (beatLevel) {
    const difficulty = getDifficultyName(beatLevel);
    if (difficulty)
      notes.push(
        detail(
          scene,
          'Best clear  ·  ' + difficulty + '  (Lv. ' + beatLevel + ')',
          CARD_INK.BODY,
          maxWidth,
          'difficulty_' + beatLevel,
        ),
      );
  }

  const blocks: { row: CardCopy; y: number }[] = [];
  let cursor = title.height + spacing.PAD;
  const add = (row: CardCopy, gap: number) => {
    if (blocks.length) cursor += gap;
    blocks.push({ row, y: cursor });
    cursor += row.height;
  };
  for (const row of body) add(row, spacing.ROW_GAP);
  if (bonus) add(bonus, spacing.PAD);
  const rule = cursor + spacing.NOTE_PAD;
  const details = shallow ? packDetails(notes, maxWidth) : notes;
  for (const [i, note] of details.entries()) add(note, i ? spacing.ROW_GAP : spacing.NOTE_PAD * 2);
  const content = Math.max(T.MIN_W - 2 * T.PAD, title.width, ...blocks.map((b) => b.row.width));
  const w = Math.ceil(Math.min(maxWidth, content)) + 2 * T.PAD;
  const actionTop = Math.ceil(cursor + spacing.NOTE_PAD);
  // A curse already explains why the card cannot be sold.
  const actionable = actions.some((action) => !action.disabled);
  const h = actionable ? actionTop + UI.RUN.TOUCH + spacing.PAD : Math.ceil(cursor + spacing.PAD);
  const root = scene.add.container().setSize(w, h);
  const bg = background(scene, w, h, title.height);
  if (notes.length) bg.fillStyle(TRAIL.EDGE).fillRect(T.PAD, rule, w - T.PAD * 2, 1);
  root.add(bg);
  if (actionable) attachActions(scene, root, actions, actionTop);
  title.draw(root, T.PAD, 0);
  for (const { row, y } of blocks) row.draw(root, T.PAD, y);
  return root.setScale(Math.min(1, (scene.scale.height - margin * 2 - T.SHADOW) / h));
}

/** The button row belongs to the inspection panel, never to the neighboring card. */
function attachActions(scene: Scene, root: GameObjects.Container, actions: InventoryAction[], top: number): void {
  const { width } = root;
  const gap = T.ACTION_GAP;
  const w = Math.min(
    T.ACTION_W,
    Math.floor((width - 2 * T.ACTION_INSET - (actions.length - 1) * gap) / actions.length),
  );
  for (const [index, action] of actions.entries()) {
    const x = width / 2 + (index - (actions.length - 1) / 2) * (w + gap);
    const button = new Button(scene, x, top + UI.RUN.TOUCH / 2, action.label, {
      width: w,
      height: UI.RUN.TOUCH,
      variant: action.variant ?? 'primary',
      trail: true,
    });
    button.setLabelFontSize(T.ACTION_FONT).setEnabled(!action.disabled).onClick(action.callback);
    root.add(button);
  }
}

/** Blackouts must still allow selling. Targeting a consumable must leave the dice uncovered. */
export function buildActionStrip(scene: Scene, actions: InventoryAction[]): GameObjects.Container {
  const width = actions.length * T.ACTION_W + (actions.length - 1) * T.ACTION_GAP + T.ACTION_INSET * 2;
  const root = scene.add
    .container()
    .setSize(Math.min(width, scene.scale.width - UI.ACTION_TAB_SCREEN_MARGIN * 2), UI.RUN.TOUCH);
  attachActions(scene, root, actions, 0);
  return root;
}

export function getCardWorldHalfExtents(card: GameObjects.Container, layout: ItemCardLayout) {
  const m = card.getWorldTransformMatrix();
  return {
    x: m.tx,
    y: m.ty,
    halfW: (Math.abs(m.a) * layout.cardW + Math.abs(m.c) * layout.cardH) / 2,
    halfH: (Math.abs(m.b) * layout.cardW + Math.abs(m.d) * layout.cardH) / 2,
  };
}

export function computeTooltipPosition(
  worldX: number,
  worldY: number,
  layout: ItemCardLayout,
  tooltipW: number,
  tooltipH: number,
  scale: Phaser.Scale.ScaleManager,
  placement: TooltipPlacement = 'side',
  worldHalfExtents?: { halfW: number; halfH: number },
  offerTicketH = 0,
  hasSideAction = false,
): { x: number; y: number } {
  const hw = worldHalfExtents?.halfW ?? layout.cardW / 2;
  const hh = worldHalfExtents?.halfH ?? layout.cardH / 2;
  const { width, height } = scale;
  const gap = UI.CARD_TOOLTIP_PAD + T.TIP_OFFSET;
  const margin = UI.ACTION_TAB_SCREEN_MARGIN;
  const above = worldY - hh - tooltipH - gap - offerTicketH;
  const below = worldY + hh + gap + (offerTicketH ? UI.ACTION_TAB_MIN_SIZE * UI.MARKET.OPEN_SCALE : 0);
  const sideGap = hasSideAction ? UI.ACTION_TAB_MIN_SIZE * UI.MARKET.OPEN_SCALE + gap : gap;
  const left = worldX - hw - sideGap - tooltipW;
  const right = worldX + hw + sideGap;
  const fitsSide = left >= margin || right + tooltipW <= width - margin;
  const preferSide = placement === 'side' || (above < margin && offerTicketH > 0);

  let tx = worldX - tooltipW / 2;
  let ty = above;
  if (preferSide && fitsSide) {
    tx = left >= margin ? left : right;
    ty = worldY - tooltipH / 2;
  } else if (above < margin && below + tooltipH + margin <= height) {
    ty = below;
  }
  // If space runs out, overlap the card itself before covering the Buy action.
  tx = Phaser.Math.Clamp(tx, margin, Math.max(margin, width - margin - tooltipW));
  ty = Phaser.Math.Clamp(ty, margin, Math.max(margin, height - tooltipH - margin));
  return { x: tx, y: ty };
}
