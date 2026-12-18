import type { GameObjects, Scene } from 'phaser';
import { UI } from '../../game/Constants';
import type { DifficultyDef } from '../../game/types';
import type { HintSegment } from '../../game/ItemsSystem';
import { buildCardTooltip } from './itemCard/itemCardTooltipRender';
import { installClickAwayDismiss } from './clickAwayDismiss';

export interface DifficultyTooltipClampBounds {
  minX: number;
  maxX: number;
  minY: number;
}

export class DifficultyTooltip {
  private container: GameObjects.Container | null = null;
  private stopDismiss?: () => void;

  show(scene: Scene, def: DifficultyDef, anchorX: number, anchorY: number, clamp: DifficultyTooltipClampBounds) {
    this.hide();
    const rows: HintSegment[][] = [[{ text: def.description, style: 'text' }]];
    for (const effect of def.effects) rows.push([{ text: '◆  ' + effect, style: 'condition', size: 'xs' }]);
    if (!def.effects.length) rows.push([{ text: 'No extra penalties', style: 'active' }]);
    const tip = buildCardTooltip(
      scene,
      { id: def.id, name: def.level + '. ' + def.name },
      { hint: [], tooltip: rows },
      null,
      null,
    );
    const { width, height } = scene.scale;
    const pad = UI.RUN.COMPACT_PAD;
    const left = Math.min(
      anchorX - tip.displayWidth / 2,
      clamp.maxX - tip.displayWidth,
      width - pad - tip.displayWidth,
    );
    const top = Math.min(Math.max(clamp.minY, anchorY + pad), height - tip.displayHeight - pad);
    this.container = tip
      .setPosition(Math.round(Math.max(clamp.minX, left)), Math.round(top))
      .setDepth(UI.CARD_TOOLTIP_DEPTH);
    if (scene.input.activePointer.wasTouch) {
      this.stopDismiss = installClickAwayDismiss(scene, { isInside: () => false, onDismiss: () => this.hide() });
    }
  }

  hide() {
    this.stopDismiss?.();
    this.stopDismiss = undefined;
    this.container?.destroy();
    this.container = null;
  }
}
