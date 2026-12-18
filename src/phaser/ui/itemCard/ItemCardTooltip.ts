// ─── ItemCard hover tooltip ───

import { GameObjects, Scene } from 'phaser';
import type { ItemCard } from '../ItemCard';
import type { ItemDisplayResult } from '../../../game/ItemsSystem';
import { getItemDisplayContext, type RoundHintContext, type ItemDisplayContext } from '../../../game/displayContext';
import { ANIM, CARD_INK, TRAIL, UI } from '../../../game/Constants';
import { prefersReducedMotion } from '../buttonTheme';
import { computePriceTagMetrics } from './priceTagLayout';
import type { InventoryAction, ItemCardLayout } from './itemCardTypes';
import {
  buildActionStrip,
  buildCardTooltip,
  computeTooltipPosition,
  getCardWorldHalfExtents,
  type TooltipPlacement,
} from './itemCardTooltipRender';
import { hasPinnedCardTooltip, trackCardTooltip } from './cardTooltipRegistry';

type DisplayResolver = (round: RoundHintContext | null, player: ItemDisplayContext) => ItemDisplayResult;

export class ItemCardTooltip {
  private tooltip: GameObjects.Container | null = null;
  private pointer?: GameObjects.Graphics;
  private tooltipRound: RoundHintContext | null = null;
  private tooltipPlayer: ItemDisplayContext | null = null;
  private equipmentBeatLevel: number | undefined;
  private suppressTooltip = false;
  private interactionTooltipSuppressed = false;
  private faceDown = false;
  private pinned = false;
  private actions: InventoryAction[] = [];
  private hintClearance = 0;
  private packPreview?: { x: number; bottom: number };

  private pinnedFollowHandler: (() => void) | null = null;
  private readonly untrack: () => void;

  constructor(
    private readonly scene: Scene,
    private readonly card: ItemCard,
    private readonly layout: ItemCardLayout,
  ) {
    this.untrack = trackCardTooltip(scene, this);
  }

  get isPinned(): boolean {
    return this.pinned;
  }

  get inspector(): GameObjects.Container | null {
    return this.actions.length ? this.tooltip : null;
  }

  setContext(round: RoundHintContext | null, player: ItemDisplayContext | null = null): void {
    this.tooltipRound = round;
    this.tooltipPlayer = player;
  }

  setEquipmentBeatLevel(level: number | undefined): void {
    this.equipmentBeatLevel = level;
  }

  setSuppressTooltip(suppress: boolean): void {
    if (this.suppressTooltip === suppress) return;
    this.suppressTooltip = suppress;
    if (suppress) this.hide();
  }

  setInteractionTooltipSuppressed(suppressed: boolean): void {
    this.interactionTooltipSuppressed = suppressed;
    if (suppressed) this.hide();
  }

  setFaceDown(faceDown: boolean): void {
    if (this.faceDown === faceDown) return;
    this.faceDown = faceDown;
    if (faceDown) this.hide();
  }

  /** Side tooltip for mouse hover — hidden on pointerout unless pinned. */
  showHover(resolveDisplay: DisplayResolver): void {
    if (hasPinnedCardTooltip(this.scene)) return;
    this.showInternal('side', false, resolveDisplay);
  }

  /** Pin the details and, for an inventory card, its controls until dismissed. */
  showActive(
    resolveDisplay: DisplayResolver,
    actions: InventoryAction[] = [],
    instant = false,
    hintClearance = 0,
  ): void {
    const opening = !this.pinned;
    this.hide();
    this.actions = actions;
    this.hintClearance = hintClearance;
    this.showInternal('above', true, resolveDisplay, !instant && opening);
    if (actions.length && opening && !instant) this.scene.sound.play('sfx_whoosh', { volume: 0.3 });
  }

  /** Keep the lineup clear while a player chooses which dice the card affects. */
  showPackPreview(resolveDisplay: DisplayResolver, x: number, bottom: number) {
    this.hide();
    this.packPreview = { x, bottom };
    this.showInternal('above', true, resolveDisplay);
  }

  /** Hide hover tooltip only; pinned active tooltip stays visible. */
  hideHover(): void {
    if (this.pinned) return;
    this.destroyTooltip();
  }

  hide(): void {
    this.pinned = false;
    this.packPreview = undefined;
    this.actions = [];
    this.destroyTooltip();
  }

  /** Rebuild visible tooltip after display context changes (e.g. second_helpings clone target). */
  refreshIfVisible(resolveDisplay: DisplayResolver): void {
    if (!this.tooltip) return;
    const placement: TooltipPlacement = this.pinned ? 'above' : 'side';
    const pinned = this.pinned;
    this.destroyTooltip();
    this.showInternal(placement, pinned, resolveDisplay, false);
  }

  destroy(): void {
    this.untrack();
    this.hide();
  }

  private showInternal(
    placement: TooltipPlacement,
    pinned: boolean,
    resolveDisplay: DisplayResolver,
    animate = true,
  ): void {
    if (this.tooltip || this.interactionTooltipSuppressed) return;
    const controlsOnly = this.suppressTooltip || this.faceDown || this.actions.some((action) => action.targeting);
    if (controlsOnly && !this.actions.length) return;
    const player = this.tooltipPlayer ?? getItemDisplayContext();
    const depth = pinned ? UI.CARD_TOOLTIP_ACTIVE_DEPTH : UI.CARD_TOOLTIP_DEPTH;
    const tip = controlsOnly
      ? buildActionStrip(this.scene, this.actions)
      : buildCardTooltip(
          this.scene,
          this.card.def,
          resolveDisplay(this.tooltipRound, player),
          this.card.equipment,
          player.professionId,
          this.equipmentBeatLevel,
          this.actions,
        );
    this.tooltip = tip.setDepth(depth);
    if (!controlsOnly) {
      // A pinned panel can overlap another card. Absorb the press before it reaches that card.
      if (pinned) {
        const blocker = this.scene.add.zone(tip.width / 2, tip.height / 2, tip.width, tip.height).setInteractive();
        tip.add(blocker);
        tip.sendToBack(blocker);
      }
      const r = UI.CARD_TIP.POINTER;
      this.pointer = this.scene.add.graphics();
      this.pointer.fillStyle(TRAIL.SHADE).fillTriangle(-1, -r - 2, r + 2, 0, -1, r + 2);
      this.pointer.fillStyle(CARD_INK.TRIM).fillTriangle(-1, -r, r, 0, -1, r);
      tip.add(this.pointer);
    }
    this.pinned = pinned;
    if (animate && !prefersReducedMotion()) {
      this.scene.tweens.add({
        targets: tip.setAlpha(0),
        alpha: 1,
        duration: ANIM.TOOLTIP_IN_MS,
        ease: 'Cubic.easeOut',
      });
    }
    this.positionTooltip(placement);

    if (pinned) {
      this.startPinnedFollow();
    }
  }

  /** Scene-root positioning so tooltips aren't clipped by low-depth card bar containers. */
  private positionTooltip(placement: TooltipPlacement): void {
    if (!this.tooltip) return;

    const { x: worldX, y: worldY, halfW, halfH } = getCardWorldHalfExtents(this.card, this.layout);
    if (this.packPreview) {
      const margin = UI.ACTION_TAB_SCREEN_MARGIN;
      const bottom = this.packPreview.bottom - UI.CARD_TIP.POINTER;
      const tip = this.tooltip;
      tip.setScale(Math.min(1, (bottom - margin) / tip.height));
      const x = Math.max(
        margin,
        Math.min(this.scene.scale.width - margin - tip.displayWidth, this.packPreview.x - tip.displayWidth / 2),
      );
      tip.setPosition(Math.round(x), Math.round(bottom - tip.displayHeight));
      this.pointer?.setVisible(false);
      return;
    }
    if (this.actions.length) {
      const { width, height } = this.scene.scale;
      const margin = UI.ACTION_TAB_SCREEN_MARGIN;
      const top = worldY + halfH + this.hintClearance + margin;
      // Use the space above the anchor on short screens before shrinking body text or controls.
      const w = this.tooltip.displayWidth;
      const x = Math.max(margin, Math.min(width - margin - w, worldX - w / 2));
      const y = Math.min(top, height - margin - this.tooltip.displayHeight - UI.CARD_TIP.SHADOW);
      this.anchor(x, y, worldX, worldY);
      return;
    }
    const shopOffer = this.pinned && this.scene.scene.key === 'Shop' && !this.card.parentContainer;
    const { x, y } = computeTooltipPosition(
      worldX,
      worldY,
      this.layout,
      this.tooltip.displayWidth,
      this.tooltip.displayHeight,
      this.scene.scale,
      placement,
      { halfW, halfH },
      shopOffer ? computePriceTagMetrics(this.layout.cardScale).spaceAbove * UI.MARKET.OPEN_SCALE : 0,
      shopOffer && this.card.getActionTabContainers().length > 1,
    );
    this.anchor(x, y, worldX, worldY);
  }

  private anchor(x: number, y: number, cardX: number, cardY: number): void {
    const tip = this.tooltip;
    if (!tip) return;
    tip.setPosition(Math.round(x), Math.round(y));
    if (!this.pointer) return;
    const localX = (cardX - tip.x) / tip.scaleX;
    const localY = (cardY - tip.y) / tip.scaleY;
    const pad = UI.CARD_TIP.PAD;
    const dx = Math.min(tip.width - pad, Math.max(pad, localX));
    const dy = Math.min(tip.height - pad, Math.max(pad, localY));
    this.pointer.setVisible(true);
    if (localX < 0) this.pointer.setPosition(0, dy).setAngle(180);
    else if (localX > tip.width) this.pointer.setPosition(tip.width, dy).setAngle(0);
    else if (localY < 0) this.pointer.setPosition(dx, 0).setAngle(-90);
    else if (localY > tip.height) this.pointer.setPosition(dx, tip.height).setAngle(90);
    else this.pointer.setVisible(false);
  }

  private startPinnedFollow(): void {
    if (this.pinnedFollowHandler) return;

    this.pinnedFollowHandler = () => {
      if (!this.tooltip || !this.pinned) return;
      this.positionTooltip('above');
    };
    this.scene.events.on('postupdate', this.pinnedFollowHandler);
  }

  private stopPinnedFollow(): void {
    if (!this.pinnedFollowHandler) return;
    this.scene.events.off('postupdate', this.pinnedFollowHandler);
    this.pinnedFollowHandler = null;
  }

  private destroyTooltip(): void {
    this.stopPinnedFollow();
    if (this.tooltip) {
      this.scene.tweens.killTweensOf(this.tooltip);
      this.tooltip.destroy();
      this.tooltip = null;
      this.pointer = undefined;
    }
  }
}
