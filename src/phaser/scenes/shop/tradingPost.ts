import type { GameObjects, Scene } from 'phaser';
import { ANIM, FONTS, TRAIL, UI } from '../../../game/Constants';
import type { LayoutResult } from '../../ui/SceneLayout';
import { prefersReducedMotion } from '../../ui/buttonTheme';
import { cutRect, fitText, flourish, plank, rivet, trailIcon, trailShade, trailText } from '../../ui/trailArt';
import type { ItemCard } from '../../ui/ItemCard';
import type { Shelf, ShopLayout } from './shopLayout';

const M = UI.MARKET;
const R = UI.RUN;

function lantern(scene: Scene, x: number, y: number, size: number, side: number) {
  const w = (size * M.LAMP_GLOW) / M.DECOR_SIZE;
  const light = trailShade(scene, 'hearth', { x: -w / 2, y: (size - w) / 2, w, h: w });
  const lamp = trailIcon(scene, 'lantern', 0, size / 2, size);
  const hook = scene.add.container(x, y - size / 2, [light, lamp]).setDepth(M.SECTION_DEPTH);
  if (prefersReducedMotion()) return;
  const pulse = scene.tweens.add({
    targets: light,
    alpha: 0.55,
    duration: ANIM.LANTERN_GLOW_MS,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });
  const sway = scene.tweens.add({
    targets: hook,
    angle: { from: -3 * side, to: 3 * side },
    duration: ANIM.LANTERN_SWAY_MS,
    repeat: -1,
    yoyo: true,
    ease: 'Sine.easeInOut',
  });
  hook.once('destroy', () => {
    pulse.stop();
    sway.stop();
  });
}

function drawSign(scene: Scene, metrics: LayoutResult, shop: ShopLayout) {
  const { signH: h, signY: y } = shop;
  if (!h) return;
  const cx = metrics.contentCX;
  const lampSize = Math.min(M.DECOR_SIZE, h);
  const w = Math.min(M.SIGN_W, metrics.contentW - 2 * lampSize);
  const g = scene.add.graphics().setDepth(M.SECTION_DEPTH);
  const x = cx - w / 2;
  const top = y - h / 2;
  g.fillStyle(TRAIL.SHADE, 0.65);
  cutRect(g, x, top + R.PLANK_DEPTH, w, h, R.GAP);
  plank(g, x, top, w, h, TRAIL.BUTTON.secondary);
  g.fillStyle(TRAIL.WALNUT);
  cutRect(g, x + R.OUTER_PAD, top + R.MOBILE_GAP, w - R.OUTER_PAD * 2, h - R.OUTER_PAD, R.MOBILE_GAP);
  const size = h === M.SIGN_H ? M.SIGN_TEXT : M.SIGN_TEXT_SMALL;
  trailText(scene, cx, y - 2, 'Trading Post', size, {
    color: TRAIL.TEXT,
    font: FONTS.WESTERN,
    tracking: 1.2,
    maxWidth: w - R.HEADER_PAD * 3,
  }).setDepth(M.SECTION_DEPTH);
  for (const side of [-1, 1]) {
    lantern(scene, cx + (side * (w + lampSize)) / 2, y, lampSize, side);
    if (w >= M.SIGN_W) {
      trailIcon(scene, 'star', cx + side * (w / 2 - R.ICON * 1.4), y - 2, R.MINI_ICON).setDepth(M.SECTION_DEPTH);
    }
  }
}

function drawShelf(scene: Scene, shelf: Shelf) {
  const { top, width, centerX, height, shelfH, headingH } = shelf;
  const x = Math.round(centerX - width / 2);
  const w = Math.round(width);
  const bottom = top + height;
  const g = scene.add.graphics().setDepth(UI.SHOP_PANEL_DEPTH);
  // Recessed shadow and a projecting shelf front, leaving the old store visible through the glass.
  g.fillStyle(TRAIL.SHADE, 0.74);
  cutRect(g, x, top, w, height, R.COMPACT_PAD);
  g.fillStyle(TRAIL.BRASS, 0.48).fillRect(x + R.COMPACT_PAD, top, w - 2 * R.COMPACT_PAD, 1);
  const y = bottom - shelfH;
  g.fillStyle(TRAIL.SHADE, 0.7).fillRect(x, y + 3, w, shelfH + 3);
  g.fillStyle(TRAIL.TIMBER).fillRect(x, y, w, shelfH);
  g.fillStyle(TRAIL.OAK).fillRect(x, y, w, 5);
  g.fillStyle(TRAIL.BRASS).fillRect(x, y, w, 2);
  g.fillStyle(TRAIL.INK).fillRect(x + 2, bottom - 3, w - 4, 3);
  g.fillStyle(TRAIL.EDGE).fillRect(x + R.OUTER_PAD, y + shelfH / 2, w / 3, 1);
  if (shelfH === M.SHELF_H) {
    rivet(g, x + R.GAP, y + shelfH / 2);
    rivet(g, x + w - R.GAP, y + shelfH / 2);
  }
  const font = headingH === M.HEADING_H ? R.FONT_BODY : R.FONT_SMALL;
  const title = trailText(scene, centerX, top + headingH / 2, shelf.title.toUpperCase(), font, {
    color: TRAIL.GOLD,
    tracking: headingH === M.HEADING_H ? 2.2 : 1,
    maxWidth: w - R.GAP,
  }).setDepth(M.SECTION_DEPTH);
  flourish(g, centerX, Math.round(title.y), w - 2 * R.GAP, title.displayWidth);
}

export function drawTradingPost(scene: Scene, metrics: LayoutResult, layout: ShopLayout) {
  // Hang the sign over the faded lettering in the shop painting. The rack above is timber.
  const art = metrics.background;
  if (art) {
    const scale = Math.max(
      metrics.feltW / art.width,
      (metrics.height - layout.signY) / (art.height * (1 - M.SIGN_ART_Y)),
    );
    const halfW = (art.width * scale) / 2;
    const center = metrics.contentCX - (M.SIGN_ART_X - 0.5) * 2 * halfW;
    const x = Math.max(metrics.width - halfW, center);
    art
      .setScale(scale)
      .setOrigin(0.5, 0)
      .setPosition(x, layout.signY - M.SIGN_ART_Y * art.height * scale);
    const fade = layout.signY - art.y;
    if (!layout.signH) art.y += fade;
    trailShade(scene, 'caption', { x: metrics.feltX, y: art.y - fade, w: metrics.feltW, h: fade });
    trailShade(scene, 'caption', { x: metrics.feltX, y: art.y, w: metrics.feltW, h: fade }).setFlipY(true);
  }
  drawSign(scene, metrics, layout);
  for (const shelf of Object.values(layout.shelves)) drawShelf(scene, shelf);
}

export function shopCaption(scene: Scene, shelf: Shelf, index: number, name: string): GameObjects.Text {
  const size = shelf.captionH === M.CAPTION_H ? R.FONT_BODY : R.FONT_SMALL;
  const label = trailText(scene, shelf.positions[index], shelf.captionY, name, size).setDepth(M.SECTION_DEPTH);
  if (label.width > shelf.captionW && shelf.captionH >= M.CAPTION_PHONE_H) label.setWordWrapWidth(shelf.captionW);
  fitText(label, shelf.captionW);
  label.setScale(Math.min(label.scale, shelf.captionH / label.height));
  return label;
}

/** A deal only animates entrance properties. Hover scale and the purchase lift stay independent. */
export function dealCard(scene: Scene, card: ItemCard, index: number): void {
  if (prefersReducedMotion() || card.sold) return;
  const x = card.x;
  card.alpha = 0;
  card.x = x + ANIM.RACK_DEAL_OFFSET;
  card.angle = index % 2 === 0 ? -5 : 5;
  const deal = scene.tweens.add({
    targets: card,
    alpha: 1,
    x,
    angle: 0,
    duration: ANIM.RACK_DEAL_MS,
    delay: index * ANIM.RACK_DEAL_STAGGER,
    ease: 'Cubic.easeOut',
  });
  card.once('destroy', () => deal.stop());
}

export function soldPermit(scene: Scene, shelf: Shelf): void {
  const w = shelf.scale * UI.CARD_W;
  const h = shelf.cardH;
  const g = scene.add.graphics().setPosition(shelf.centerX, shelf.cardY).setDepth(M.SECTION_DEPTH);
  g.fillStyle(TRAIL.INK, 0.7);
  cutRect(g, -w / 2, -h / 2, w, h, R.MOBILE_GAP);
  const label = trailText(scene, shelf.centerX, shelf.cardY, 'SOLD', M.SOLD_FONT, {
    font: FONTS.WESTERN,
    color: TRAIL.DANGER,
    maxWidth: w - R.GAP,
  });
  label.setAngle(-10).setDepth(M.STOCK_DEPTH);
}
