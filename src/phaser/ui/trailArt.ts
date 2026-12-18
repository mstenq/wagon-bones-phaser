// Common painting primitives for the run HUD. All coordinates are local to the caller.
import type { GameObjects, Scene } from 'phaser';
import { FONTS, TRAIL, UI } from '../../game/Constants';
import type { BackgroundCoverRegion } from './SceneLayout';

const FRAMES = {
  wagon: 0,
  post: 1,
  sun: 2,
  reroll: 3,
  coins: 4,
  book: 5,
  settings: 6,
  sort: 7,
  star: 8,
  skull: 9,
  lantern: 10,
  arrow: 11,
  lock: 12,
  pouch: 16,
  coin: 17,
  clover: 18,
  retrigger: 19,
  medal: 20,
  cards: 21,
  sound: 22,
  watch: 23,
  save: 24,
  load: 25,
} as const;

export type TrailIcon = keyof typeof FRAMES;

export function trailIcon(scene: Scene, name: TrailIcon, x: number, y: number, size: number): GameObjects.Image {
  return scene.add.image(x, y, 'trail_icons', FRAMES[name]).setDisplaySize(size, size);
}

export function fitText(label: GameObjects.Text, width: number): GameObjects.Text {
  return label.setScale(Math.min(1, Math.max(0, width) / Math.max(1, label.width)));
}

type Lettering = {
  font?: string;
  color?: string;
  align?: number;
  tracking?: number;
  stroke?: number;
  maxWidth?: number;
};

export function trailText(
  scene: Scene,
  x: number,
  y: number,
  copy: string,
  size: number,
  options: Lettering = {},
): GameObjects.Text {
  const label = scene.add
    .text(Math.round(x), Math.round(y), copy, {
      fontFamily: options.font ?? FONTS.TITLE,
      fontSize: Math.round(size) + 'px',
      color: options.color ?? TRAIL.TEXT,
      align: 'center',
      letterSpacing: options.tracking ?? 0,
      stroke: TRAIL.DARK,
      strokeThickness: options.stroke ?? 0,
      shadow: { offsetX: 0, offsetY: 2, color: '#120a0d', fill: true },
      resolution: 2,
    })
    .setOrigin(options.align ?? 0.5, 0.5);
  if (options.maxWidth) fitText(label, options.maxWidth);
  return label;
}

/** Stepped corners stay crisp even on a one-pixel-wide rim. */
export function cutRect(g: GameObjects.Graphics, x: number, y: number, w: number, h: number, cut: number): void {
  const d = Math.min(cut, w / 2, h / 2);
  const step = Math.ceil(d / 2);
  g.fillRect(x + d, y, w - 2 * d, h);
  for (const side of [x, x + w - d]) {
    g.fillRect(side, y + d, d, h - d * 2);
    const inset = side === x ? step : 0;
    g.fillRect(side + inset, y + step, d - step, d - step);
    g.fillRect(side + inset, y + h - d, d - step, d - step);
  }
}

/** Profession art includes a frame. The square cutouts from the Showdown paintings need their own rim. */
export function fitPortrait(image: GameObjects.Image, plate: GameObjects.Graphics, size: number): void {
  if (image.texture.key === 'bosses') {
    const rim = UI.FRONTIER.RIM;
    const x = Math.round(image.x - size / 2);
    const y = Math.round(image.y - size / 2);
    cutRect(plate.fillStyle(TRAIL.SHADE), x, y, size, size, rim);
    cutRect(plate.fillStyle(TRAIL.BRASS), x + 1, y + 1, size - 2, size - 2, rim - 1);
    plate.fillStyle(TRAIL.INK).fillRect(x + 2, y + 2, size - 4, size - 4);
    size -= rim * 2;
  }
  image.setScale(size / Math.max(image.width, image.height));
}

export function rivet(g: GameObjects.Graphics, x: number, y: number, unit = 1): void {
  g.fillStyle(TRAIL.SHADE).fillRect(x - 2 * unit, y - 2 * unit, 5 * unit, 6 * unit);
  g.fillStyle(TRAIL.BRASS).fillRect(x - 2 * unit, y - 2 * unit, 5 * unit, 4 * unit);
  g.fillStyle(TRAIL.LIGHT).fillRect(x - unit, y - 2 * unit, 2 * unit, 2 * unit);
}

export function diamond(g: GameObjects.Graphics, x: number, y: number, r: number): void {
  g.fillTriangle(x - r, y, x, y - r, x + r, y);
  g.fillTriangle(x - r, y, x, y + r, x + r, y);
}

/** A pair of hairlines with diamond ends bracketing a heading. */
export function flourish(g: GameObjects.Graphics, cx: number, cy: number, width: number, labelWidth: number): void {
  const outer = Math.floor(width / 2);
  const inner = Math.ceil(labelWidth / 2) + 12;
  if (outer - inner < 8) return;
  g.fillStyle(TRAIL.BRASS);
  g.fillRect(cx - outer, cy, outer - inner, 1);
  g.fillRect(cx + inner, cy, outer - inner, 1);
  diamond(g, cx - inner, cy, 3);
  diamond(g, cx + inner, cy, 3);
}

/** Inset panel with a recessed lip and a thin, burnished edge. */
export function inset(
  g: GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: number = TRAIL.INK,
  edge: number = TRAIL.EDGE,
): void {
  g.fillStyle(edge);
  cutRect(g, x, y + 1, w, h, 6);
  g.fillStyle(TRAIL.SHADE);
  cutRect(g, x, y - 1, w, h, 6);
  g.fillStyle(fill);
  cutRect(g, x + 2, y + 2, w - 4, h - 4, 4);
}

/** A raised, bevelled sign. Also baked at 2x for animated button faces. */
export function plank(
  g: GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  paint: { face: number; light: number; base: number },
  scale = 1,
): void {
  const s = scale;
  g.fillStyle(TRAIL.SHADE);
  cutRect(g, x, y, w, h, 7 * s);
  g.fillStyle(paint.base);
  cutRect(g, x + 2 * s, y + 2 * s, w - 4 * s, h - 4 * s, 5 * s);
  g.fillStyle(paint.light);
  cutRect(g, x + 2 * s, y + 2 * s, w - 4 * s, h - 7 * s, 5 * s);
  g.fillStyle(paint.face);
  cutRect(g, x + 3 * s, y + 4 * s, w - 6 * s, h - 10 * s, 4 * s);
  g.fillStyle(paint.base, 0.28);
  g.fillRect(x + 4 * s, y + h - 11 * s, w - 8 * s, 5 * s);
  g.fillStyle(paint.light, 0.45);
  g.fillRect(x + 9 * s, y + 5 * s, w * 0.23, s);
  g.fillRect(x + w * 0.66, y + 5 * s, w * 0.21, s);
  if (w >= 116 * s && h >= 40 * s) {
    rivet(g, x + 10 * s, y + h / 2 - s, s);
    rivet(g, x + w - 11 * s, y + h / 2 - s, s);
  }
}

type Veil = 'vista' | 'store' | 'caption' | 'hearth';

/** Cached small alpha ramps keep large, responsive gradients cheap on the canvas and WebGL renderers. */
export function trailShade(scene: Scene, kind: Veil, region: BackgroundCoverRegion): GameObjects.Image {
  const key = 'trail_shade_' + kind;
  if (!scene.textures.exists(key)) {
    const size = UI.RUN.VIGNETTE_SCALE;
    const texture = scene.textures.createCanvas(key, size, size)!;
    const ctx = texture.getContext();
    const center = size / 2;
    const wash =
      kind === 'hearth' || kind === 'store'
        ? ctx.createRadialGradient(center, center, 0, center, center, size * 0.7)
        : ctx.createLinearGradient(0, 0, 0, size);
    if (kind === 'vista') {
      wash.addColorStop(0, 'rgba(23,12,25,.86)');
      wash.addColorStop(0.27, 'rgba(27,13,31,.22)');
      wash.addColorStop(0.44, 'rgba(27,13,31,0)');
      wash.addColorStop(0.62, 'rgba(27,13,31,.08)');
      wash.addColorStop(0.86, 'rgba(20,10,20,.86)');
      wash.addColorStop(1, '#170e15');
    } else if (kind === 'store') {
      wash.addColorStop(0, 'rgba(35,16,20,.24)');
      wash.addColorStop(0.75, 'rgba(28,13,17,.64)');
      wash.addColorStop(1, 'rgba(14,8,13,.96)');
    } else if (kind === 'hearth') {
      wash.addColorStop(0, 'rgba(255,191,68,.5)');
      wash.addColorStop(0.45, 'rgba(255,130,40,.14)');
      wash.addColorStop(1, 'rgba(255,113,20,0)');
    } else {
      wash.addColorStop(0, 'rgba(20,10,16,0)');
      wash.addColorStop(0.48, 'rgba(20,10,16,.15)');
      wash.addColorStop(1, '#180f15');
    }
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, size, size);
    texture.refresh();
  }
  return scene.add.image(region.x, region.y, key).setOrigin(0).setDisplaySize(region.w, region.h);
}
