import type { Input, Scene } from 'phaser';
import { ANIM, TRAIL, UI } from '../../game/Constants';
import { getEquipmentDefById } from '../../game/equipmentCatalog';
import { ItemCard } from '../ui/ItemCard';
import { prefersReducedMotion } from '../ui/buttonTheme';
import type { Area } from '../ui/frontier';
import { wireTapOnlySession } from '../ui/pointerDragSession';
import { fanLayout } from './menuLayout';

const CARDS = ['five_mile_marker', 'buffalo_stampede', 'ashfang', 'campfire_embers', 'guide_lantern'];
const M = UI.MENU;

/** One soft shadow texture for the whole fan, including the moving cards. */
function addCardShadow(scene: Scene, card: ItemCard) {
  const key = 'menu_card_shadow';
  if (!scene.textures.exists(key)) {
    const pad = M.CARD_SHADOW_BLUR * 2;
    const w = Math.ceil(card.cardWidth);
    const h = card.cardHeight;
    const texture = scene.textures.createCanvas(key, w + 2 * pad, h + 2 * pad)!;
    const ctx = texture.getContext();
    ctx.fillStyle = ctx.shadowColor = '#' + TRAIL.SHADE.toString(16);
    ctx.shadowBlur = M.CARD_SHADOW_BLUR;
    ctx.roundRect(pad, pad, w, h, UI.CARD_RADIUS);
    ctx.fill();
    texture.refresh();
  }
  card.addAt(scene.add.image(0, M.CARD_SHADOW_Y, key).setAlpha(0.78), 0);
}

/** A display hand only. Reading a card never samples the run RNG or grants equipment. */
export function createMenuHand(scene: Scene, area: Area, deal: boolean) {
  if (area.w <= 0 || area.h <= 0) return () => {};
  const slots = fanLayout(area, CARDS.length, scene.scale.height);
  const reduced = prefersReducedMotion();
  let raised: ItemCard | null = null;
  let lower: (() => void) | undefined;

  CARDS.forEach((id, i) => {
    const def = getEquipmentDefById(id);
    if (!def) return;
    const { x, y, height, angle, depth } = slots[i];
    // Bake the five faces once at atlas resolution, even when the canvas keeps resizing.
    const card = new ItemCard(scene, 0, 0, def, { mode: 'inventory', cardScale: M.CARD_TEXTURE_H / UI.CARD_H });
    card.disableInteractive().setAngle(angle);
    addCardShadow(scene, card);
    const anchor = scene.add
      .container(x, y)
      .setDepth(depth)
      .setScale(height / card.cardHeight);
    // Keep the hit area in the fan while the face lifts and straightens.
    const hit = scene.add
      .zone(0, 0, card.cardWidth, card.cardHeight)
      .setAngle(angle)
      .setInteractive({ useHandCursor: true });
    anchor.add([card, hit]);

    if (deal && !reduced) {
      card
        .setPosition((area.x + area.w / 2 - x) / anchor.scale, card.cardHeight / 2)
        .setScale(0.6)
        .setAngle(0)
        .setAlpha(0);
      scene.tweens.add({
        targets: card,
        x: 0,
        y: 0,
        scale: 1,
        angle,
        alpha: 1,
        duration: ANIM.MENU_DEAL,
        delay: ANIM.MENU_STAGGER * i,
        ease: 'Back.easeOut',
      });
    }

    function focus(active: boolean) {
      scene.tweens.killTweensOf(card);
      anchor.setDepth(active ? CARDS.length : depth);
      const pose = {
        x: 0,
        y: active ? -card.cardHeight * ANIM.MENU_LIFT : 0,
        angle: active ? 0 : angle,
        scale: active ? ANIM.MENU_ZOOM : 1,
        alpha: 1,
      };
      if (reduced) Object.assign(card, pose);
      else scene.tweens.add({ targets: card, ...pose, duration: ANIM.MENU_FOCUS, ease: 'Cubic.easeOut' });
    }

    function raise() {
      if (raised === card) return;
      lower?.();
      raised = card;
      focus(true);
      lower = () => {
        card.hideTooltip();
        focus(false);
        raised = null;
        lower = undefined;
      };
    }

    hit.on('pointerover', (pointer: Input.Pointer) => {
      if (!pointer.wasTouch) raise();
    });
    hit.on('pointerout', (pointer: Input.Pointer) => {
      if (!pointer.wasTouch && raised === card) lower?.();
    });
    hit.on('pointerdown', (pointer: Input.Pointer) => {
      wireTapOnlySession(scene, card, pointer, hit, {
        onTap: () => {
          if (pointer.wasTouch && raised === card) return lower?.();
          raise();
          card.showReference();
          scene.sound.play('sfx_card_slide2', { volume: 0.25 });
        },
      });
    });
  });

  const dismiss = (_pointer: Input.Pointer, over: unknown[]) => {
    if (!over.length) lower?.();
  };
  scene.input.on('pointerdown', dismiss);
  scene.events.once('shutdown', () => scene.input.off('pointerdown', dismiss));
  return () => lower?.();
}
