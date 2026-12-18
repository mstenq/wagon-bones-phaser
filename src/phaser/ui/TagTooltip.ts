import type { GameObjects, Scene } from 'phaser';
import { UI } from '../../game/Constants';
import type { TrailTagDef } from '../../game/types';
import { buildCardTooltip } from './itemCard/itemCardTooltipRender';
import { installClickAwayDismiss } from './clickAwayDismiss';

export interface TagTooltipClampBounds {
  minX: number;
  maxX: number;
  minY: number;
}

export class TagTooltip {
  private container: GameObjects.Container | null = null;
  private detach?: () => void;

  show(
    scene: Scene,
    tag: Pick<TrailTagDef, 'id' | 'name'>,
    description: string,
    anchorX: number,
    anchorY: number,
    clamp?: TagTooltipClampBounds,
    depth = 400,
  ) {
    this.hide();
    const tip = buildCardTooltip(
      scene,
      { id: tag.id, name: tag.name, rarity: 'Trail tag' },
      { hint: [], tooltip: [[{ text: description, style: 'text' }]] },
      null,
      null,
    );
    const margin = UI.ACTION_TAB_SCREEN_MARGIN;
    const { width, height } = scene.scale;
    const { minX, maxX, minY } = clamp ?? { minX: margin, maxX: width - margin, minY: margin };
    const gap = UI.ROUTE.BADGE / 2 + UI.CARD_TOOLTIP_PAD;
    const left = Math.max(margin, Math.min(minX, width - margin - tip.displayWidth));
    const x = Math.max(left, Math.min(maxX - tip.displayWidth, anchorX - tip.displayWidth / 2));
    const above = anchorY - gap - tip.displayHeight;
    const below = anchorY + gap;
    const fitsAbove = above >= minY || (clamp && above >= margin);
    const y = fitsAbove ? above : below + tip.displayHeight <= height - margin ? below : Math.max(margin, above);
    this.container = tip.setPosition(Math.round(x), Math.round(y)).setDepth(depth);
    if (scene.input.activePointer.wasTouch) {
      tip.add(scene.add.zone(tip.width / 2, tip.height / 2, tip.width, tip.height).setInteractive());
      const dismiss = installClickAwayDismiss(scene, { isInside: () => false, onDismiss: () => this.hide() });
      const timeout = scene.time.delayedCall(UI.ROUTE.TAG_HINT_MS, () => this.hide());
      this.detach = () => {
        dismiss();
        timeout.remove();
      };
    }
  }

  hide() {
    this.detach?.();
    this.detach = undefined;
    this.container?.destroy();
    this.container = null;
  }
}
