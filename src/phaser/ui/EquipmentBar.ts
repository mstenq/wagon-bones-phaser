// ─── EquipmentBar ───
// Top bar in the main content area showing owned equipment cards.
// Balatro-style: always visible across shop and game scenes.
// Cards are drag-to-reorder since scoring depends on equipment order (L→R).

import * as Phaser from 'phaser';
import { Scene } from 'phaser';
import { getItemDisplayContext } from '../../game/displayContext';
import { isEquipmentTimingAlertActive } from '../../game/equipmentAlertWiggle';
import { equipmentActions } from '../../game/store/actions/equipmentActions';
import { resolveEquipmentList } from '../../game/store/resolve';
import { runStore } from '../../game/store/runStore';
import { roundStore } from '../../game/store/roundStore';
import {
  selectEquipmentBarSlotLabel,
  selectEquipmentBarSnapshot,
  selectEquipmentHintRoundContext,
} from '../../game/store/selectors/uiSelectors';
import { ItemCard, type InventoryAction } from './ItemCard';
import { CardBar } from './CardBar';
import type { CardBarMetrics } from './SceneLayout';
import type { RoundHintContext } from '../../game/displayContext';
import { isDevMode, devGetAllAuras } from '../../game/DevMode';
import {
  getEquipmentDefById,
  getItemAuraById,
  isEquipmentCursed,
  isEquipmentPerishable,
  type EquipmentDef,
  type EquipmentInstance,
  type ItemAura,
} from '../../game/ItemsSystem';
import {
  getBossEquipmentDisplayOrder,
  isBossEquipmentHidden,
  isBossEquipmentHintsHidden,
  isEquipmentDisabledByBoss,
  remapEquipmentDisplayOrderAfterRemove,
  remapEquipmentDisplayOrderAfterReorder,
  syncEquipmentDisplayOrder,
} from '../../game/BossEffectsSystem';
import { applyEquipmentModifierDestructions, type EquipmentModifierRoundResult } from '../../game/EquipmentModifiers';
import { UI } from '../../game/Constants';
import { bindGameObject } from '../store/subscribe';

export class EquipmentBar extends CardBar {
  private devIcons: Phaser.GameObjects.Text[] = [];
  private hintRound: RoundHintContext | null = null;
  private slotLabel = '';

  constructor(scene: Scene, x: number, y: number, width: number, height: number, cardLayout: CardBarMetrics) {
    super(scene, x, y, width, height, cardLayout, 'equipment');
    this.baseBarDepth = UI.EQUIP_BAR_DEPTH;
    this.setDepth(UI.EQUIP_BAR_DEPTH);

    bindGameObject(this, runStore, selectEquipmentBarSnapshot, () => this.rebuildFromStore(), {
      equalityFn: (a, b) => a === b,
    });
    bindGameObject(this, runStore, selectEquipmentBarSlotLabel, (label) => {
      this.slotLabel = label;
      this.setSlotLabel(label);
    });
    bindGameObject(this, roundStore, selectEquipmentHintRoundContext, () => this.syncHintsFromStore());
  }

  /** Round facade for item hint display (null in shop / pack scenes). */
  setHintRound(round: RoundHintContext | null): void {
    this.hintRound = round;
    this.syncHintsFromStore();
  }

  private rebuildFromStore(): void {
    if (this.isCardInteractionBusy()) {
      this.rebuildCards();
      return;
    }
    this.syncCardsFromStore();
  }

  protected rebuildCardsNow(): void {
    super.rebuildCardsNow();
    this.syncHintsFromStore();
    this.addDevIconsIfNeeded();
  }

  protected syncCardsFromStore(): void {
    syncEquipmentDisplayOrder();
    for (const icon of this.devIcons) icon.destroy();
    this.devIcons = [];
    if (!this.tryRefreshCardsInPlace()) {
      this.rebuildCardsNow();
    } else {
      this.syncHintsFromStore();
      this.addDevIconsIfNeeded();
    }
  }

  /** Update hints/badges without destroying cards (preserves idle wobble tweens). */
  private tryRefreshCardsInPlace(): boolean {
    const count = this.getItemCount();
    if (this.cards.length !== count) return false;
    for (let i = 0; i < count; i++) {
      const equipIndex = this.getEquipmentIndexForSlot(i);
      const card = this.cards[i];
      const equip = resolveEquipmentList()[equipIndex];
      if (!card || (card.getData('equipIndex') as number) !== equipIndex) return false;
      if (!equip || card.equipment?.def.id !== equip.def.id) return false;
      if ((card.def.aura?.id ?? '') !== (equip.def.aura?.id ?? '')) return false;
    }
    return true;
  }

  private syncHintsFromStore(): void {
    const player = getItemDisplayContext();
    const equipment = resolveEquipmentList();
    const hintsHidden = this.shouldHideCardHints();
    const faceHidden = isBossEquipmentHidden();
    const slots = this.getCardXPositions(this.cards.length);
    const hintWidth = (slots.length > 1 ? slots[1] - slots[0] : this.preferredSpacing) - UI.RUN.GAP;
    for (const card of this.cards) {
      if (!card.scene) continue;
      const equipIndex = card.getData('equipIndex') as number;
      const equip = equipment[equipIndex];
      card.setSuppressHints(hintsHidden);
      card.setSuppressTooltip(isBossEquipmentHintsHidden());
      card.setFaceDown(faceHidden);
      card.setBossDisabled(isEquipmentDisabledByBoss(equipIndex));
      if (equip) {
        card.updateModifierBadges(equip);
        card.syncAuraFromEquipment(equip);
      }
      card.setTooltipContext(this.hintRound, player);
      if (!hintsHidden) card.updateHints(this.hintRound, player, hintWidth);
    }
    this.syncCardWobbleModes();
  }

  protected shouldUseAlertWobble(card: ItemCard, _index: number): boolean {
    if (isBossEquipmentHidden()) return false;
    const equipIndex = card.getData('equipIndex') as number;
    if (isEquipmentDisabledByBoss(equipIndex)) return false;
    const equip = resolveEquipmentList()[equipIndex];
    if (!equip) return false;
    return isEquipmentTimingAlertActive(equip, this.hintRound);
  }

  /** Animate perished/repossessed cards, then apply destruction and refresh. */
  animateModifierDestructions(result: EquipmentModifierRoundResult, onComplete: () => void): void {
    const entries = [
      ...result.perished.map((p) => ({ index: p.index, type: 'perished' as const })),
      ...result.leaseDefaulted.map((p) => ({ index: p.index, type: 'repossessed' as const })),
    ];

    const run = (i: number) => {
      if (i >= entries.length) {
        applyEquipmentModifierDestructions(result);
        onComplete();
        return;
      }

      const card = this.getCardByEquipIndex(entries[i].index);
      if (!card) {
        run(i + 1);
        return;
      }

      card.animateModifierDestruction(entries[i].type, () => run(i + 1));
    };

    run(0);
  }

  /** Flash warnings on perishable items with one round left. */
  flashPerishableWarnings(): void {
    const equipment = resolveEquipmentList();
    for (const card of this.cards) {
      const equipIndex = card.getData('equipIndex') as number;
      const equip = equipment[equipIndex];
      if (equip && isEquipmentPerishable(equip) && equip.perishableRoundsLeft === 1) {
        card.flashPerishableWarning();
      }
    }
  }

  /** Brief pulse on leased badges when upkeep was paid. */
  flashLeasedUpkeepPaid(indices: number[]): void {
    for (const index of indices) {
      this.getCardByEquipIndex(index)?.flashLeasedPaid();
    }
  }

  /** Find the card showing a specific equipment array index (respects Land Slide shuffle) */
  getCardByEquipIndex(equipIndex: number): ItemCard | null {
    return this.cards.find((c) => (c.getData('equipIndex') as number) === equipIndex) ?? null;
  }

  private addDevIconsIfNeeded(): void {
    if (!isDevMode()) return;
    const equipment = resolveEquipmentList();
    const count = equipment.length;
    if (count === 0) return;
    const positions = this.getCardXPositions(count);
    const cy = this.cardCenterY;

    for (let i = 0; i < count; i++) {
      const ix = positions[i] + (UI.CARD_W * this.cardScale) / 3;
      const iy = cy - (UI.CARD_H * this.cardScale) / 3;
      const icon = this.scene.add
        .text(ix, iy, '🔧', { fontSize: '14px' })
        .setOrigin(0.5)
        .setDepth(300)
        .setInteractive({ useHandCursor: true });
      const equipIndex = this.getEquipmentIndexForSlot(i);
      icon.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        this.devChangeAura(equipIndex);
      });
      icon.on('pointerover', () => icon.setScale(1.3));
      icon.on('pointerout', () => icon.setScale(1));
      this.add(icon);
      this.devIcons.push(icon);
    }
  }

  private devChangeAura(equipIndex: number): void {
    const equipment = resolveEquipmentList();
    const equip = equipment[equipIndex];
    if (!equip) return;

    const auras = devGetAllAuras();
    const options = ['none', ...auras.map((a) => `${a.id} (${a.name})`)];
    const current = equip.def.aura?.id ?? 'none';
    const choice = window.prompt(
      `Select aura for "${equip.def.name}"\nCurrent: ${current}\nOptions: ${options.join(', ')}`,
      current,
    );
    if (choice === null) return;

    const trimmed = choice.trim().split(' ')[0];
    let nextAura: ItemAura | null = null;
    if (trimmed !== 'none') {
      nextAura = getItemAuraById(trimmed);
      if (!nextAura) {
        window.alert('Aura not found');
        return;
      }
    }

    const next = [...equipment];
    next[equipIndex] = this.withDevAura(equip, nextAura);
    equipmentActions.setEquipment(next);
    this.emit('equipment-changed');
  }

  private withDevAura(equip: EquipmentInstance, aura: ItemAura | null): EquipmentInstance {
    const base = getEquipmentDefById(equip.def.id);
    if (!base) return equip;

    let def: EquipmentDef;
    if (aura) {
      def = { ...base, aura, cost: base.cost + aura.costIncrease };
    } else {
      def = { ...base, aura: undefined };
    }
    return { ...equip, def };
  }

  protected getSlotLabel(): string {
    return this.slotLabel || selectEquipmentBarSlotLabel();
  }

  protected getItemCount(): number {
    return resolveEquipmentList().length;
  }

  private getEquipmentIndexForSlot(slotIndex: number): number {
    const order = getBossEquipmentDisplayOrder();
    if (order && slotIndex < order.length) return order[slotIndex];
    return slotIndex;
  }

  protected createCardForItem(x: number, y: number, index: number): ItemCard {
    const equipIndex = this.getEquipmentIndexForSlot(index);
    const equip = resolveEquipmentList()[equipIndex]!;
    const card = new ItemCard(this.scene, x, y, equip.def, {
      mode: 'compact',
      cardScale: this.cardScale,
      equipment: equip,
    });
    card.setData('equipIndex', equipIndex);
    card.setBossDisabled(isEquipmentDisabledByBoss(equipIndex));
    card.setFaceDown(isBossEquipmentHidden());
    card.setSuppressTooltip(isBossEquipmentHintsHidden());
    card.setSuppressHints(this.shouldHideCardHints());
    return card;
  }

  /** On-card hints hidden on narrow viewports and during boss hint blackout. */
  private shouldHideCardHints(): boolean {
    return this.hideCardHints || isBossEquipmentHintsHidden();
  }

  protected buildActionTabs(card: ItemCard, index: number): InventoryAction[] | null {
    const equipIndex = (card.getData('equipIndex') as number) ?? this.getEquipmentIndexForSlot(index);
    const equip = resolveEquipmentList()[equipIndex];
    if (!equip) return null;
    if (isEquipmentCursed(equip)) {
      return [
        {
          label: 'Cursed',
          variant: 'danger',
          disabled: true,
          callback: () => {},
        },
      ];
    }

    return [
      {
        label: `Sell $${equip.sellValue}`,
        variant: 'danger',
        callback: () => this.animateSellCard(card, equipIndex),
      },
    ];
  }

  protected onReorder(fromIndex: number, toIndex: number): void {
    const fromEquip = this.getEquipmentIndexForSlot(fromIndex);
    const toEquip = this.getEquipmentIndexForSlot(toIndex);
    equipmentActions.reorderEquipment(fromEquip, toEquip);
    if (getBossEquipmentDisplayOrder()) {
      remapEquipmentDisplayOrderAfterReorder(fromEquip, toEquip);
    }
    this.syncCardEquipIndices();
    this.syncHintsFromStore();
  }

  /** Keep card equipIndex data aligned with visual slot after drag reorder (store order changed). */
  private syncCardEquipIndices(): void {
    for (let i = 0; i < this.cards.length; i++) {
      this.cards[i].setData('equipIndex', this.getEquipmentIndexForSlot(i));
    }
  }

  protected onSellComplete(index: number): void {
    remapEquipmentDisplayOrderAfterRemove(index);
    if (!equipmentActions.sellEquipment(index)) return;
    this.emit('equipment-changed');
  }
}
