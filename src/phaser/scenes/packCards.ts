// Pack and shop previews use the same authored card data and die art.
import { type GameObjects, type Scene } from 'phaser';
import { ANIM, TRAIL, UI } from '../../game/Constants';
import type { PackItem } from '../../game/facade/pack';
import { getConsumableAtlasKey, getConsumableDefById, resolvePackItemDefId } from '../../game/facade/consumable';
import { getItemDisplayContext } from '../../game/displayContext';
import { buildShopDieDisplayDef } from '../../game/store/shopStock';
import { ItemCard } from '../ui/ItemCard';
import { addDiceCardVisual } from '../ui/DiceCardVisual';
import { prefersReducedMotion } from '../ui/buttonTheme';
import { cutRect, trailText } from '../ui/trailArt';
import type { PackLayout } from './packLayout';

const P = UI.PACK;
const R = UI.RUN;
export interface PackCard {
  container: ItemCard;
  marker: GameObjects.Graphics;
  caption?: GameObjects.Text;
  item: PackItem;
  index: number;
  used: boolean;
  useInProgress?: boolean;
}

export function dealPackCard(
  scene: Scene,
  layout: PackLayout,
  item: PackItem,
  index: number,
  animate: boolean,
): PackCard {
  const { x, y, angle } = layout.centers[index];
  const { cardW, cardH } = layout;
  const consumableId = resolvePackItemDefId(item);
  const consumable = consumableId ? getConsumableDefById(consumableId) : null;
  const def = item.equipmentDef ?? consumable ?? (item.die ? buildShopDieDisplayDef(item.die) : null);
  if (!def) throw new Error('No preview for ' + item.id);
  const card = new ItemCard(scene, x, y, def, {
    mode: 'inventory',
    cardScale: cardH / UI.CARD_H,
    equipment: item.equipmentPreview,
    textureKey: consumable ? getConsumableAtlasKey(consumable.category) : undefined,
  });
  scene.add.existing(card);
  card.setTooltipContext(null, getItemDisplayContext());
  const marker = scene.add.graphics();
  const pad = P.FOCUS_INSET;
  marker.fillStyle(TRAIL.SHADE, 0.7);
  cutRect(marker, -cardW / 2 - pad, -cardH / 2 - pad, cardW + 2 * pad, cardH + 2 * pad, UI.CARD_RADIUS);
  marker.fillStyle(TRAIL.LIGHT);
  cutRect(
    marker,
    -cardW / 2 - pad + 2,
    -cardH / 2 - pad + 2,
    cardW + (pad - 2) * 2,
    cardH + (pad - 2) * 2,
    UI.CARD_RADIUS,
  );
  card.addAt(marker.setVisible(false), 0);
  if (item.die) {
    const backing = scene.add.graphics().fillStyle(TRAIL.WALNUT);
    cutRect(backing, -cardW / 2, -cardH / 2, cardW, cardH, UI.CARD_RADIUS);
    card.add(backing);
    addDiceCardVisual(scene, card, item.die, {
      cardWidth: cardW,
      cardHeight: cardH,
      showAuraLabel: true,
      showStickerLabel: true,
      interactive: false,
    });
  }
  const caption = layout.caption
    ? trailText(scene, x, Math.round(layout.cardTop + cardH + layout.caption * 0.72 + P.CURVE), def.name, P.NAME, {
        maxWidth: Math.min(cardW + R.GAP, layout.pitch || cardW) - R.MOBILE_GAP,
        stroke: 2,
      })
    : undefined;
  card.setDepth(10).setAngle(angle);
  if (animate && !prefersReducedMotion()) {
    const delay = index * ANIM.PACK_DEAL_STAGGER;
    scene.tweens.add({
      targets: card
        .setY(y + ANIM.PACK_SLIDE)
        .setAlpha(0)
        .setAngle(angle * 2),
      alpha: 1,
      y,
      angle,
      delay,
      duration: ANIM.PACK_DEAL,
      ease: 'Cubic.easeOut',
    });
    if (caption) scene.tweens.add({ targets: caption.setAlpha(0), alpha: 1, delay, duration: ANIM.PACK_DEAL });
  }
  return { container: card, item, marker, caption, index, used: false };
}

export function posePackCard(scene: Scene, layout: PackLayout, sprite: PackCard, pose: 'hand' | 'hover' | 'chosen') {
  const { container: card, index, marker } = sprite;
  const base = layout.centers[index];
  const chosen = pose === 'chosen';
  const rest = pose === 'hand';
  marker.setVisible(chosen);
  const y = base.y - (rest ? 0 : layout.tight ? P.LIFT / 2 : P.LIFT);
  const scale = rest ? 1 : P.SELECTED_SCALE;
  const angle = rest ? base.angle : 0;
  scene.tweens.killTweensOf(card);
  card.setDepth(chosen ? 200 : rest ? 10 : 20).setAlpha(1);
  if (prefersReducedMotion()) {
    card.setAngle(angle).setY(y).setScale(scale);
    return;
  }
  scene.tweens.add({ targets: card, y, scale, angle, duration: ANIM.PACK_FOCUS, ease: 'Back.easeOut' });
}

export function markPackCardUsed(scene: Scene, layout: PackLayout, sprite: PackCard) {
  sprite.used = true;
  const { container: card } = sprite;
  card.prepareForRemoval();
  posePackCard(scene, layout, sprite, 'hand');
  sprite.caption?.setText('Taken').setColor(TRAIL.MUTED);
  const { cardW, cardH } = layout;
  const overlay = scene.add.graphics().fillStyle(TRAIL.SHADE, 0.72);
  cutRect(overlay, -cardW / 2, -cardH / 2, cardW, cardH, UI.CARD_RADIUS);
  const stamp = trailText(scene, 0, 0, 'TAKEN', P.NAME, {
    color: TRAIL.GOLD,
    maxWidth: cardW - R.MOBILE_GAP,
    stroke: 2,
    tracking: 1,
  });
  card.add([overlay, stamp.setAngle(P.USED_ANGLE)]);
}
