// ─── TrailTagBadge ───
// Brass-edged trail tags shared by the map, inventory and reward animation.

import type { Scene } from 'phaser';
import { TRAIL } from '../../game/Constants';
import { cutRect } from './trailArt';
import type { TagCategory } from '../../game/types';

export const TRAIL_TAGS_ATLAS_KEY = 'trail_tags';

const ICON_SCALE = 0.78;

export function trailTagAtlasFrame(tagId: string): string {
  return `${tagId}.png`;
}

export function trailTagBadgeRadius(size: number): number {
  return Math.max(4, Math.round((size * 4) / 36));
}

export function drawTrailTagBadgeBackground(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  category: TagCategory,
  opts?: { hover?: boolean },
): void {
  const radius = trailTagBadgeRadius(size);
  g.clear().fillStyle(TRAIL.SHADE);
  cutRect(g, x, y + 2, size, size, radius);
  g.fillStyle(opts?.hover ? TRAIL.PAPER : TRAIL.BRASS);
  cutRect(g, x, y, size, size, radius);
  g.fillStyle(TRAIL.SHADE);
  cutRect(g, x + 1, y + 1, size - 2, size - 2, radius - 1);
  g.fillStyle(TRAIL.TAG[category]);
  cutRect(g, x + 2, y + 2, size - 4, size - 4, radius - 2);
  g.fillStyle(TRAIL.PAPER, opts?.hover ? 0.75 : 0.48).fillRect(x + radius, y + 2, size - radius * 2, 2);
  g.fillStyle(TRAIL.SHADE, 0.25).fillRect(x + radius, y + size - 4, size - radius * 2, 2);
}

export function addTrailTagBadgeIcon(
  scene: Scene,
  parent: Phaser.GameObjects.Container,
  x: number,
  y: number,
  size: number,
  tagId: string,
): Phaser.GameObjects.Image | null {
  const frame = trailTagAtlasFrame(tagId);
  const texture = scene.textures.get(TRAIL_TAGS_ATLAS_KEY);
  if (!scene.textures.exists(TRAIL_TAGS_ATLAS_KEY) || !texture.has(frame)) {
    return null;
  }

  const cx = x + size / 2;
  const cy = y + size / 2;
  const img = scene.add.image(cx, cy, TRAIL_TAGS_ATLAS_KEY, frame);
  const displaySize = size * ICON_SCALE;
  img.setDisplaySize(displaySize, displaySize);
  parent.add(img);
  return img;
}

/** Build a badge container with dual-tone background and atlas icon (center-anchored at cx, cy). */
export function createTrailTagBadgeContainer(
  scene: Scene,
  cx: number,
  cy: number,
  size: number,
  tagId: string,
  category: TagCategory,
): Phaser.GameObjects.Container {
  const container = scene.add.container(cx, cy);
  const half = size / 2;

  const bg = scene.add.graphics();
  drawTrailTagBadgeBackground(bg, -half, -half, size, category);
  container.add(bg);

  addTrailTagBadgeIcon(scene, container, -half, -half, size, tagId);
  return container;
}
