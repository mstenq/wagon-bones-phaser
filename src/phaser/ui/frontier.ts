// Shared scenery, layout and type for screens outside the dice table.
import type { GameObjects, Scene } from 'phaser';
import { ANIM, FONTS, TRAIL, UI } from '../../game/Constants';
import { gameRoundBackgroundTextureKey } from '../../game/roundBackgrounds';
import { Button, type ButtonVariant } from './Button';
import { prefersReducedMotion } from './buttonTheme';
import { cutRect, fitText, flourish, rivet, trailShade, trailText, type TrailIcon } from './trailArt';

const F = UI.FRONTIER;
export type Area = { x: number; y: number; w: number; h: number };
export const centerX = (a: Area) => Math.round(a.x + a.w / 2);
export const centerY = (a: Area) => Math.round(a.y + a.h / 2);
export const inside = (a: Area, pad: number, vertical = pad): Area => ({
  x: a.x + pad,
  y: a.y + vertical,
  w: a.w - pad * 2,
  h: a.h - vertical * 2,
});

/** Equal cells with rounded shared edges, including on fractional device widths. */
export function cell(a: Area, count: number, i: number, gap: number, vertical = false): Area {
  const unit = ((vertical ? a.h : a.w) + gap) / count;
  const offset = Math.round(unit * i);
  const size = Math.round(unit * (i + 1)) - offset - gap;
  return vertical ? { ...a, y: a.y + offset, h: size } : { ...a, x: a.x + offset, w: size };
}

export function sign(
  scene: Scene,
  box: Area,
  title: string,
  variant: ButtonVariant,
  action: () => void,
  icon?: TrailIcon,
  size: number = F.SUBHEAD,
) {
  const button = new Button(scene, centerX(box), centerY(box), title, {
    width: box.w,
    height: box.h,
    variant,
    trail: true,
  });
  button.setLabelFontSize(size).onClick(action);
  if (icon) button.setTrailIcon(icon, Math.min(UI.RUN.ICON, box.h * 0.56));
  return button;
}

export function arrive(
  scene: Scene,
  target: GameObjects.Container | GameObjects.Text | GameObjects.Image,
  order = 0,
  distance: number = ANIM.SIGN_OFFSET,
): void {
  if (prefersReducedMotion()) return;
  const y = target.y;
  const alpha = target.alpha;
  target.setY(y + distance).setAlpha(0);
  scene.tweens.add({
    targets: target,
    alpha,
    y,
    delay: order * ANIM.ENTRY_STAGGER,
    duration: ANIM.SIGN_IN,
    ease: 'Cubic.easeOut',
  });
}

/** An illustration can fill a slot without its cropped edges hiding adjacent controls. */
export function printImage(
  img: GameObjects.Image,
  box: Area,
  { x = 0.5, y = 0.5 }: { x?: number; y?: number } = {},
): GameObjects.Image {
  const s = Math.max(box.w / img.width, box.h / img.height);
  const dx = (img.width - box.w / s) * x;
  const dy = (img.height - box.h / s) * y;
  return img
    .setOrigin(0)
    .setScale(s)
    .setPosition(box.x - dx * s, box.y - dy * s)
    .setCrop(dx, dy, box.w / s, box.h / s);
}

export function vista(scene: Scene, index: number, box: Area, shade: number = F.ART_DIM): GameObjects.Image {
  const image = printImage(scene.add.image(0, 0, gameRoundBackgroundTextureKey(index)), box);
  scene.add.graphics().fillStyle(TRAIL.INK, shade).fillRect(box.x, box.y, box.w, box.h);
  trailShade(scene, 'vista', box);
  return image;
}

/** Raised wood frame. A null fill leaves a dark recess under an illustration. */
export function frame(
  g: GameObjects.Graphics,
  a: Area,
  fill: number | null = TRAIL.WALNUT,
  trim: number = TRAIL.BRASS,
  nails = true,
) {
  const { x, y, w, h } = a;
  g.fillStyle(TRAIL.SHADE, 0.68);
  cutRect(g, x, y + UI.RUN.PLANK_DEPTH, w, h, F.FRAME);
  g.fillStyle(TRAIL.SHADE);
  cutRect(g, x, y, w, h, F.FRAME);
  g.fillStyle(trim);
  cutRect(g, x + 1, y + 1, w - 2, h - 2, F.FRAME - 1);
  g.fillStyle(TRAIL.TIMBER);
  cutRect(g, x + 2, y + 2, w - 4, h - 4, F.FRAME - 2);
  g.fillStyle(TRAIL.SHADE);
  cutRect(g, x + F.RIM + 1, y + F.RIM + 1, w - 2 * F.RIM - 2, h - 2 * F.RIM - 2, F.RIM);
  if (fill !== null) {
    g.fillStyle(fill);
    cutRect(g, x + F.RIM + 2, y + F.RIM + 2, w - 2 * F.RIM - 4, h - 2 * F.RIM - 4, F.RIM);
  }
  if (nails)
    for (const edge of [x + F.NAIL, x + w - F.NAIL])
      for (const end of [y + F.NAIL, y + h - F.NAIL]) rivet(g, edge, end);
  return g;
}

export function section(scene: Scene, x: number, y: number, w: number, title: string, size: number = F.KICKER) {
  const root = scene.add.container(x, y);
  const label = trailText(scene, 0, 0, title.toUpperCase(), size, {
    color: TRAIL.GOLD,
    tracking: F.HEADER_TRACK,
    maxWidth: w,
  });
  const g = scene.add.graphics();
  flourish(g, 0, 0, w, label.displayWidth);
  return root.add([g, label]);
}

export function heading(
  scene: Scene,
  x: number,
  y: number,
  w: number,
  title: string,
  size: number = F.HEADER,
  color: string = TRAIL.TEXT,
) {
  return trailText(scene, x, y, title, size, { font: FONTS.WESTERN, color, stroke: 2, maxWidth: w });
}

export function paragraph(
  scene: Scene,
  x: number,
  y: number,
  w: number,
  text: string,
  size: number = F.BODY,
  color: string = TRAIL.TEXT,
  align: 'left' | 'center' = 'center',
) {
  const label = scene.add
    .text(x, y, text, {
      fontFamily: FONTS.TITLE,
      fontSize: size + 'px',
      color,
      align,
      wordWrap: { width: w, useAdvancedWrap: true },
      lineSpacing: 2,
      resolution: 2,
    })
    .setOrigin(align === 'left' ? 0 : 0.5, 0);
  return fitText(label, w);
}
