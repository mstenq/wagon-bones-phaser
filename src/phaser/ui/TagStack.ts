// ─── TagStack ───
// Renders pending trail tag icons in a reserved column beside the inventory.
// Each tag is a small colored badge with a tooltip on hover.

import { GameObjects, Scene, type Input } from 'phaser';
import { COLORS, UI, TAG_STACK } from '../../game/Constants';
import { getTagDisplayContext } from '../../game/displayContext';
import { getRunState, runStore } from '../../game/store/runStore';
import { selectTagStackModel } from '../../game/store/selectors/uiSelectors';
import { resolveTagDescription } from '../../data/trail_tags';
import { TrailTagInstance } from '../../game/types';
import { bindGameObject } from '../store/subscribe';
import { createCornerBadge, CORNER_COUNT_BADGE_LAYOUT, layoutCornerBadge } from './CornerBadge';
import { addTrailTagBadgeIcon, drawTrailTagBadgeBackground } from './TrailTagBadge';

import { TagTooltip } from './TagTooltip';

const { BADGE_SIZE, BADGE_GAP } = TAG_STACK;

function tagStackEquality(
  a: ReturnType<typeof selectTagStackModel>,
  b: ReturnType<typeof selectTagStackModel>,
): boolean {
  if (a.twinWagonCount !== b.twinWagonCount) return false;
  if (a.tags.length !== b.tags.length) return false;
  for (let i = 0; i < a.tags.length; i++) {
    if (a.tags[i]!.def.id !== b.tags[i]!.def.id || a.tags[i]!.copies !== b.tags[i]!.copies) return false;
  }
  return true;
}

export class TagStack extends GameObjects.Container {
  private badges: GameObjects.Container[] = [];
  private readonly tooltip = new TagTooltip();
  private readonly left: number;
  private readonly top: number;
  private readonly rackH: number;
  reservedWidth = 0;

  constructor(scene: Scene, right: number, top: number, rackH: number) {
    super(scene, 0, 0);
    this.left = right - BADGE_SIZE - BADGE_GAP;
    this.top = top;
    this.rackH = rackH;
    scene.add.existing(this);
    this.setDepth(UI.EQUIP_BAR_DEPTH + 1);
    this.once('destroy', () => this.hideTooltip());

    bindGameObject(this, runStore, selectTagStackModel, (model) => this.renderFromModel(model), {
      equalityFn: tagStackEquality,
    });
  }

  private renderFromModel(model: ReturnType<typeof selectTagStackModel>): void {
    if (!this.scene || !this.active) return;

    for (const badge of this.badges) badge.destroy();
    this.badges = [];
    this.hideTooltip();

    const { tags, twinWagonCount } = model;
    const count = tags.length + (twinWagonCount > 0 ? 1 : 0);
    const reserve = count ? BADGE_SIZE + UI.RUN.GAP : 0;
    if (this.reservedWidth !== reserve) {
      this.reservedWidth = reserve;
      this.emit('rack-width', reserve);
    }
    if (!count) return;
    const step = Math.min(BADGE_SIZE + BADGE_GAP, (this.rackH - BADGE_SIZE) / Math.max(1, count - 1));
    for (const [index, tag] of tags.entries()) {
      this.badges.push(this.createBadge(tag, this.left, this.top + index * step));
    }
    if (twinWagonCount > 0) {
      this.badges.push(this.createTwinWagonBadge(twinWagonCount, this.left, this.top + tags.length * step));
    }
  }

  getStackAnchor(): { x: number; y: number } {
    const last = this.badges[this.badges.length - 1];
    if (last) return { x: last.x, y: last.y };
    return { x: this.left + BADGE_SIZE / 2, y: this.top + BADGE_SIZE / 2 };
  }

  private createBadge(tag: TrailTagInstance, x: number, y: number): GameObjects.Container {
    const half = BADGE_SIZE / 2;
    const cx = x + half;
    const cy = y + half;
    const container = this.scene.add.container(cx, cy);

    const bg = this.scene.add.graphics();
    drawTrailTagBadgeBackground(bg, -half, -half, BADGE_SIZE, tag.def.category);
    container.add(bg);

    addTrailTagBadgeIcon(this.scene, container, -half, -half, BADGE_SIZE, tag.def.id);

    if (tag.copies > 1) {
      this.addCountBadge(container, tag.copies);
    }

    const hit = this.scene.add.zone(0, 0, BADGE_SIZE, BADGE_SIZE).setInteractive({ useHandCursor: true });
    container.add(hit);

    hit.on('pointerover', () => {
      drawTrailTagBadgeBackground(bg, -half, -half, BADGE_SIZE, tag.def.category, { hover: true });
      this.showTooltip(tag, cx, cy);
    });
    hit.on('pointerout', (p: Input.Pointer) => {
      drawTrailTagBadgeBackground(bg, -half, -half, BADGE_SIZE, tag.def.category);
      if (!p.wasTouch) this.hideTooltip();
    });

    container.setDepth(UI.POUCH_DEPTH);
    this.add(container);
    return container;
  }

  private createTwinWagonBadge(count: number, x: number, y: number): GameObjects.Container {
    const half = BADGE_SIZE / 2;
    const cx = x + half;
    const cy = y + half;
    const container = this.scene.add.container(cx, cy);

    const bg = this.scene.add.graphics();
    drawTrailTagBadgeBackground(bg, -half, -half, BADGE_SIZE, 'meta');
    container.add(bg);

    addTrailTagBadgeIcon(this.scene, container, -half, -half, BADGE_SIZE, 'tag_twin_wagon');

    this.addCountBadge(container, count);

    const hit = this.scene.add.zone(0, 0, BADGE_SIZE, BADGE_SIZE).setInteractive({ useHandCursor: true });
    container.add(hit);

    hit.on('pointerover', () => this.showTwinWagonTooltip(count, cx, cy));
    hit.on('pointerout', (p: Input.Pointer) => {
      if (!p.wasTouch) this.hideTooltip();
    });

    container.setDepth(UI.POUCH_DEPTH);
    this.add(container);
    return container;
  }

  private addCountBadge(container: GameObjects.Container, count: number): void {
    const copyBadge = createCornerBadge(this.scene, CORNER_COUNT_BADGE_LAYOUT);
    layoutCornerBadge(copyBadge, count, BADGE_SIZE, BADGE_SIZE, COLORS.ERROR_RED, CORNER_COUNT_BADGE_LAYOUT);
    copyBadge.container.setDepth(10);
    container.add(copyBadge.container);
    container.bringToTop(copyBadge.container);
  }

  private showTooltip(tag: TrailTagInstance, x: number, y: number) {
    const context = getTagDisplayContext(getRunState(), { surveyorHand: tag.surveyorHand, copies: tag.copies });
    this.tooltip.show(this.scene, tag.def, resolveTagDescription(tag.def, context), x, y);
  }

  private showTwinWagonTooltip(count: number, x: number, y: number) {
    const amount = count === 1 ? '1 Twin Wagon' : count + ' Twin Wagons';
    this.tooltip.show(
      this.scene,
      { id: 'tag_twin_wagon', name: 'Twin Wagon' },
      amount + ' stacked. Your next tag is duplicated ×' + (count + 1) + '.',
      x,
      y,
    );
  }

  private hideTooltip() {
    this.tooltip.hide();
  }
}
