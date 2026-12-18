// ─── BoosterPackScene ───
// Opened when player buys a booster pack. Cards are used immediately via
// a fixed action row. Dice-targeting cards select from a visible dice lineup
// displayed above the pack cards. All effects applied inline — no consumable slots needed.

import * as Phaser from 'phaser';
import { Scene } from 'phaser';
import { EventBus, Events } from '../../game/EventBus';
import { gameFacade } from '../../game/facade';
import { canAcquirePackCardItem, packCardNeedsEquipSlot, resolvePackCardUse } from '../../game/facade/pack';
import type { PackDefinition, PackItem } from '../../game/facade/pack';
import {
  canUseConsumable,
  getPackLineupSelectedDieIds,
  isSecondHelpingsCloneTarget,
  resolvePackItemDefId,
  type ConsumableDef,
  type ConsumableInstance,
} from '../../game/facade/consumable';
import { getPackDefById } from '../../game/facade/pack';
import { getRunState } from '../../game/store';
import { getItemDisplayContext } from '../../game/displayContext';
import { resolveEquipmentList, resolveLastUsedConsumableDef } from '../../game/store/resolve';
import { getBonusPackPicks } from '../../game/effects/helpers';
import {
  getDiceSelectionMaxPicks,
  getDiceSelectionMinPicks,
  isDiceSelectionReady,
  type DiceSelectionConfig,
} from '../../game/facade/diceSelection';
import { Die } from '../../game/types';
import { TRAIL, FONTS, UI, ANIM, DICE } from '../../game/Constants';
import { Button } from '../ui/Button';
import { DiceSprite } from '../ui/DiceSprite';
import { createHorizontalDragReorder, type HorizontalDragReorder } from '../ui/horizontalDragReorder';
import { hitIncludesObjectOrChild, installClickAwayDismiss } from '../ui/clickAwayDismiss';
import { type PackLayout, packLayout } from './packLayout';
import { type PackCard, dealPackCard, markPackCardUsed, posePackCard } from './packCards';
import { heading, sign, cell } from '../ui/frontier';
import { flourish, trailText, fitText, trailIcon } from '../ui/trailArt';
import { wireTapOnlySession } from '../ui/pointerDragSession';
import { DiceRowBackdrop } from './game/DiceRowBackdrop';
import { clearSceneCardTooltips } from '../ui/itemCard/cardTooltipRegistry';
import { EquipmentBar } from '../ui/EquipmentBar';
import {
  ConsumableBar,
  type ConsumableTargetingCommitRequest,
  type ConsumableTargetingRequest,
} from '../ui/ConsumableBar';
import { createRunSceneShell, type RunSceneShell } from './runSceneShell';
import { computeDiceRowLayout, getArcOffset, getRowXPositions } from './game/diceRowGeometry';
import { DiceMarqueeSelection } from './game/DiceMarqueeSelection';
import { armPackCardTargeting, commitConsumableTargetingFlow } from '../../game/consumables/consumableFlowHarness';
import { type BoosterPackSaveData, deserializePackItem, serializePackItem } from '../../game/SaveLoad';
import { ConsumableBarTargetingBridge } from './game/ConsumableBarTargetingBridge';
import { getSceneState, sceneActions } from '../../game/store/sceneStore';
import type { BoosterPackSceneState } from '../../game/store/types';
import { needsCursedAcquisitionConfirm, showCursedAcquisitionConfirmModal } from '../ui/CursedAcquisitionConfirmModal';

export class BoosterPackScene extends Scene {
  private packDef!: PackDefinition;
  private returnScene = 'Shop';
  private queuedPackDefIds: string[] = [];
  private contents: PackItem[];
  private cardSprites: PackCard[] = [];
  private picksRemaining: number;
  private effectivePickCount: number;
  private skipBtn: Button;
  private picksText: Phaser.GameObjects.Text;
  private instructionText: Phaser.GameObjects.Text;

  // Shared UI
  private runShell: RunSceneShell | null = null;
  private equipBar: EquipmentBar;
  private consumableBar: ConsumableBar;

  // Layout helpers
  private contentCX: number = 0;
  private contentW: number = 0;
  private contentTop: number = 0;
  private table: PackLayout;
  private tray?: DiceRowBackdrop;
  private useButton: Button;
  private bumpButtons: Button[] = [];
  private titleText: Phaser.GameObjects.Text;
  private titleRule: Phaser.GameObjects.Graphics;
  private hasDiceSelectionLineup: boolean = false;

  // Dice lineup (displayed above cards; data lives in scene store)
  private lineupSprites: DiceSprite[] = [];
  private lineupLockIcons: Phaser.GameObjects.Image[] = [];
  private lineupY: number = 0;
  private consumableBarBridge!: ConsumableBarTargetingBridge;

  // Drag-to-reorder (dice lineup)
  private lineupDragReorder!: HorizontalDragReorder<DiceSprite>;
  private lineupMarquee!: DiceMarqueeSelection;

  // Pack selection
  private selectedCard: PackCard | null = null;
  private dismissClickAway: (() => void) | null = null;
  private pendingUsedCardIndices: number[] = [];

  constructor() {
    super('BoosterPack');
  }

  init(
    data: {
      packDef?: PackDefinition;
      packDefId?: string;
      returnScene?: string;
      free?: boolean;
      queuedPackDefIds?: string[];
      restorePack?: BoosterPackSaveData;
    } = {},
  ) {
    const scenePack = getSceneState().boosterPack;
    if (scenePack) {
      const def = getPackDefById(scenePack.packDefId);
      if (!def) throw new Error(`Unknown pack id: ${scenePack.packDefId}`);
      this.packDef = def;
      this.returnScene = scenePack.returnScene;
      this.queuedPackDefIds = [...scenePack.queuedPackDefIds];
    } else if (data.packDef) {
      this.packDef = data.packDef;
      this.returnScene = data.returnScene ?? 'Shop';
      this.queuedPackDefIds = [...(data.queuedPackDefIds ?? [])];
    } else if (data.packDefId) {
      const def = getPackDefById(data.packDefId);
      if (!def) {
        throw new Error(`Unknown pack id: ${data.packDefId}`);
      }
      this.packDef = def;
      this.returnScene = data.returnScene ?? 'Shop';
      this.queuedPackDefIds = [...(data.queuedPackDefIds ?? [])];
    }
  }

  private buildPackSceneState(): BoosterPackSceneState {
    const existing = getSceneState().boosterPack;
    return {
      packDefId: this.packDef.id,
      returnScene: this.returnScene,
      queuedPackDefIds: [...this.queuedPackDefIds],
      contents: this.contents.map(serializePackItem),
      picksRemaining: this.picksRemaining,
      effectivePickCount: this.effectivePickCount,
      usedCardIndices: this.cardSprites.filter((s) => s.used).map((s) => s.index),
      lineupDieIds: existing?.lineupDieIds ?? [],
      lineupSelectedDieIds: getPackLineupSelectedDieIds(),
    };
  }

  private syncPackToStore(): void {
    const next = this.buildPackSceneState();
    if (getSceneState().boosterPack) {
      sceneActions.patchBoosterPack(next);
    } else {
      sceneActions.enterBoosterPack(next);
    }
  }

  create() {
    const storedPack = getSceneState().boosterPack;
    if (storedPack) {
      this.contents = storedPack.contents.map(deserializePackItem);
      this.picksRemaining = storedPack.picksRemaining;
      this.effectivePickCount =
        (storedPack.effectivePickCount ?? 0) > 0
          ? storedPack.effectivePickCount!
          : this.packDef.pickCount + getBonusPackPicks(resolveEquipmentList());
      this.pendingUsedCardIndices = [...storedPack.usedCardIndices];
      this.syncPackToStore();
      sceneActions.enterScene('BoosterPack');
    } else {
      const opened = gameFacade.pack.openPack(this.packDef);
      this.contents = opened.contents;
      this.picksRemaining = opened.picksRemaining;
      this.effectivePickCount = opened.effectivePickCount;
      this.syncPackToStore();
      sceneActions.enterScene('BoosterPack');
    }

    this.cardSprites = [];
    this.lineupSprites = [];
    this.lineupLockIcons = [];
    const storedSelection = getSceneState().boosterPack?.lineupSelectedDieIds;
    sceneActions.patchPackLineupSelection(storedSelection ?? []);
    this.selectedCard = null;

    this.initLineupDragReorder();
    this.lineupMarquee = new DiceMarqueeSelection({
      scene: this,
      supportsRightClick: false,
      canUseMarquee: () => this.canUseLineupMarquee(),
      getSprites: () => this.lineupSprites,
      getZoneBounds: () => this.getLineupMarqueeZoneBounds(),
      onSpriteHit: (sprite, playSound, _isRightClick) => this.toggleLineupDieSelection(sprite, playSound),
      onSelectionComplete: () => {
        this.updateInstructionText();
        this.updateUseControls();
      },
      onDragBegin: () => {},
    });

    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize, this);
      this.lineupDragReorder.stop();
      this.lineupMarquee?.stopTracking();
      this.lineupMarquee?.destroy();
      this.clearDismissClickAway();
      this.tray = undefined;
      this.runShell?.destroy();
      this.runShell = null;
    });

    this.buildLayout();
    EventBus.emit(Events.SCENE_READY, this);
  }

  private initLineupDragReorder(): void {
    this.lineupDragReorder = createHorizontalDragReorder({
      scene: this,
      getItems: () => this.lineupSprites,
      getSlotPositions: (count) => {
        const diceLayout = this.rowLayout(count);
        const positions = getRowXPositions(count, this.contentCX, diceLayout.spacing);
        return positions.map((x, i) => {
          const arc = getArcOffset(i, count, diceLayout.scale);
          return { x, y: this.lineupY + arc.y, rotation: arc.rotation };
        });
      },
      canStart: (sprite) => !sprite._disabled && !this.lineupMarquee.isActive(),
      getPointerOffset: (sprite, pointer) => ({
        x: pointer.worldX - sprite.x,
        y: pointer.worldY - sprite.y,
      }),
      onBegin: (sprite) => {
        sprite.emit('pointerout');
        DiceSprite.suppressTooltips = true;
        sprite.setDepth(30);
        sprite.setScale(this.table.diceScale * UI.MARKET.OPEN_SCALE);
      },
      onMoveItem: (sprite, pointer, ctx) => {
        sprite.rotation = ctx.swing;
        sprite.x = pointer.worldX - ctx.offsetX;
        sprite.y = pointer.worldY - ctx.offsetY + ANIM.CARD_DRAG_LIFT_Y;
      },
      onReorder: (fromIndex, toIndex) => {
        gameFacade.pack.reorderLineup(fromIndex, toIndex);
        const lockIcon = this.lineupLockIcons.splice(fromIndex, 1)[0]!;
        this.lineupLockIcons.splice(toIndex, 0, lockIcon);
      },
      onSiblingMove: (sibling, index, slot) => {
        this.tweens.add({
          targets: sibling,
          x: slot.x,
          y: slot.y,
          rotation: slot.rotation ?? 0,
          duration: 150,
          ease: 'Power2',
        });
        this.lineupLockIcons[index]?.setPosition(slot.x, slot.y + this.getLineupLockIconOffsetY());
      },
      getSettleScale: () => ({ scaleX: this.table.diceScale, scaleY: this.table.diceScale }),
      getSettleSlot: (_sprite, index, count) => {
        const diceLayout = this.rowLayout(count);
        const positions = getRowXPositions(count, this.contentCX, diceLayout.spacing);
        const arc = getArcOffset(index, count, diceLayout.scale);
        return {
          x: positions[index],
          y: this.lineupY + arc.y,
          rotation: arc.rotation,
        };
      },
      onSettleStart: (sprite) => {
        sprite.setDepth(10);
        DiceSprite.suppressTooltips = false;
      },
      onDragEnd: (sprite) => {
        const idx = this.lineupSprites.indexOf(sprite);
        const count = this.lineupSprites.length;
        const diceLayout = this.rowLayout(count);
        const positions = getRowXPositions(count, this.contentCX, diceLayout.spacing);
        const arc = getArcOffset(idx, count, diceLayout.scale);
        const settleY = this.lineupY + arc.y;
        this.lineupLockIcons[idx]?.setPosition(positions[idx], settleY + this.getLineupLockIconOffsetY());
      },
      playSettleSound: true,
      canTap: () => !this.lineupMarquee.isActive(),
      onReleaseWithoutDrag: (sprite) => {
        this.onLineupDieClick(sprite);
      },
    });
  }

  private buildLayout(animate = true): void {
    this.runShell?.destroy();
    this.runShell = createRunSceneShell(this, {
      layout: { vista: 2, sidebarTitle: 'BOOSTER PACK' },
      consumableReturnScene: 'BoosterPack',
      showConsumableFailurePopup: false,
      autoDestroyOnShutdown: false,
      canUseConsumable: (def) => this.canUseConsumableFromBar(def),
      onConsumableUsed: (consumed) => {
        void this.handleConsumableUsed(consumed);
      },
    });

    const layout = this.runShell.layout;
    this.equipBar = layout.equipBar;
    this.consumableBar = layout.consumableBar;
    this.contentCX = layout.contentCX;
    this.contentW = layout.contentW;
    this.contentTop = layout.contentTop;

    this.equipBar.on('equipment-changed', () => this.updateEquipHints());
    this.consumableBar.on('consumable-changed', () => this.updateEquipHints());
    this.consumableBarBridge = new ConsumableBarTargetingBridge({
      surface: 'pack_lineup',
      getEligibilityContext: () => this.getPackBarUseContext(),
      seedDieIds: () => getPackLineupSelectedDieIds(),
      onArmEnter: () => {
        this.syncLineupFromTargetingSession();
        this.updateInstructionText();
      },
      onApplySuccess: async (result) => {
        this.showFloatingText(result.diceResult.message);
        sceneActions.patchPackLineupSelection([]);
        this.clearLineupSelections();
        this.renderLineupFromStore();
        this.updateInstructionText();
      },
      onFailure: (message) => {
        this.showFloatingText(message);
        this.sound.play('sfx_cancel', { volume: 0.5 });
      },
    });
    this.consumableBar.setTargetingStateProvider(() => this.consumableBarBridge.getTargetingState());
    this.consumableBar.on('consumable-arm-targeting', (payload: ConsumableTargetingRequest) => {
      this.dismissSelection();
      void this.consumableBarBridge.arm(this.consumableBar, payload.index, payload.instance);
    });
    this.consumableBar.on('consumable-commit-targeting', (payload: ConsumableTargetingCommitRequest) => {
      void this.consumableBarBridge.commit(this.consumableBar, payload);
    });
    this.consumableBar.on('consumable-cancel-targeting', () => {
      this.consumableBarBridge.cancel(() => this.updateInstructionText());
    });

    // Show equipment hints
    this.updateEquipHints();

    this.hasDiceSelectionLineup = this.shouldShowDiceLineup();
    if (this.hasDiceSelectionLineup && !gameFacade.pack.getLineupDice().length) gameFacade.pack.initLineup();
    const dice = this.hasDiceSelectionLineup ? gameFacade.pack.getLineupDice() : [];
    const table = packLayout(layout, this.contents.length, dice.length);
    this.table = table;
    this.lineupY = table.lineupY;
    const titleSize = table.low ? UI.FRONTIER.BODY : table.small ? UI.FRONTIER.SUBHEAD : UI.FRONTIER.HEADER;
    const titleY = this.contentTop + table.headerH * (table.low ? 0.48 : 0.32);
    const titleWidth = table.low ? this.contentW * 0.63 : this.contentW - UI.RUN.OUTER_PAD;
    const tx = table.low ? layout.contentX + titleWidth / 2 : this.contentCX;
    this.titleText = heading(this, tx, titleY, titleWidth, this.packDef.name, titleSize);
    this.titleRule = this.add.graphics();
    if (!table.low)
      flourish(this.titleRule, tx, titleY, Math.min(this.contentW, UI.ROUTE.LIMIT_W), this.titleText.displayWidth);
    const px = table.low ? layout.contentX + this.contentW * 0.82 : this.contentCX;
    const py = table.low ? titleY : this.contentTop + table.headerH * 0.79;
    this.picksText = trailText(this, px, py, '', UI.FRONTIER.SMALL, { color: TRAIL.GOLD, stroke: 2 });
    this.instructionText = trailText(this, this.contentCX, table.instructionY, '', UI.FRONTIER.SMALL, {
      color: TRAIL.TEXT,
      stroke: 2,
    }).setDepth(15);
    this.updatePicksText();
    if (this.hasDiceSelectionLineup) {
      this.tray = new DiceRowBackdrop(this);
      this.renderLineupFromStore();
      if (gameFacade.consumable.targeting.active()) this.syncLineupFromTargetingSession();
    }
    for (const [index, item] of this.contents.entries()) {
      const sprite = dealPackCard(this, table, item, index, animate);
      this.cardSprites.push(sprite);
      if (this.pendingUsedCardIndices.includes(index)) markPackCardUsed(this, table, sprite);
      else this.setupCardClick(sprite);
    }
    this.pendingUsedCardIndices = [];
    this.skipBtn = sign(
      this,
      table.skip,
      'Skip',
      'secondary',
      () => this.onSkip(),
      undefined,
      UI.FRONTIER.BODY,
    ).setDepth(50);
    this.useButton = sign(
      this,
      table.confirm,
      'Choose a card',
      'primary',
      () => this.useSelection(),
      undefined,
      UI.PACK.USE_LABEL,
    ).setDepth(50);
    this.bumpButtons = (['down', 'up'] as const).map((direction, i) =>
      sign(
        this,
        cell(table.confirm, 2, i, table.footerGap),
        direction === 'up' ? '+1' : '−1',
        direction === 'up' ? 'primary' : 'warning',
        () => this.useSelection(direction),
      ).setDepth(50),
    );
    this.updateUseControls();
    this.updateInstructionText();
  }

  private rowLayout(count: number) {
    return computeDiceRowLayout(count, this.contentW, this.table.diceScale);
  }

  private getLineupLockIconOffsetY(): number {
    const count = Math.max(1, this.lineupSprites.length);
    const { scale } = this.rowLayout(count);
    return DICE.SIZE * scale * 0.62;
  }

  // ─── Dice Lineup ───

  private renderLineupFromStore(): void {
    const selection = new Set(getPackLineupSelectedDieIds());
    this.layoutDiceLineup(gameFacade.pack.getLineupDice(), selection);
  }

  /** Lay out dice in store order (sprites only). */
  private layoutDiceLineup(dice: Die[], restoreSelection?: Set<string>): void {
    const selected = restoreSelection ?? new Set<string>();
    this.clearDiceLineupSprites();

    if (!dice.length) {
      this.tray?.hide();
      return;
    }

    const diceLayout = this.rowLayout(dice.length);
    this.tray?.sync(
      {
        diceCount: dice.length,
        rowY: this.lineupY,
        diceScale: diceLayout.scale,
        diceSpacing: diceLayout.spacing,
        contentCenterX: this.contentCX,
        hasLiftedDice: false,
      },
      true,
    );
    const positions = getRowXPositions(dice.length, this.contentCX, diceLayout.spacing);
    const lockOffsetY = DICE.SIZE * diceLayout.scale * 0.62;

    for (let i = 0; i < dice.length; i++) {
      const die = dice[i]!;
      const arc = getArcOffset(i, dice.length, diceLayout.scale);
      const x = positions[i];
      const y = this.lineupY + arc.y;

      const sprite = new DiceSprite(this, x, y, die, { showSelectedStroke: true });
      sprite.setScale(diceLayout.scale);
      sprite.rotation = arc.rotation;
      sprite.setDepth(10);
      this.lineupSprites.push(sprite);

      const lockIcon = trailIcon(this, 'lock', x, y + lockOffsetY, UI.PACK.LOCK_SIZE)
        .setDepth(11)
        .setVisible(false);
      this.lineupLockIcons.push(lockIcon);

      this.wireLineupSpriteInteraction(sprite);

      if (selected.has(die.id)) {
        sprite.setSelected(true);
        lockIcon.setVisible(true);
      }
    }

    this.setLineupInteractive(true);
    sceneActions.patchPackLineupSelection([...selected]);
    this.lineupMarquee.setup();
  }

  private clearDiceLineupSprites(): void {
    this.cancelLineupDrag();
    this.lineupMarquee?.stopTracking();
    for (const s of this.lineupSprites) {
      if (s.scene) s.destroy();
    }
    for (const icon of this.lineupLockIcons) {
      if (icon.scene) icon.destroy();
    }
    this.lineupSprites = [];
    this.lineupLockIcons = [];
  }

  private clearDiceLineup(): void {
    this.clearDiceLineupSprites();
    gameFacade.consumable.targeting.cancel();
    sceneActions.patchBoosterPack({ lineupDieIds: [], lineupSelectedDieIds: [] });
  }

  private setLineupInteractive(enabled: boolean): void {
    // Pointer rectangles are local. The sprite's scale already fits them to the tray.
    const { spacing, scale } = this.rowLayout(Math.max(1, this.lineupSprites.length));
    const w = Math.max(DICE.SIZE, Math.min(spacing, UI.RUN.TOUCH) / scale);
    const h = Math.max(DICE.SIZE, UI.RUN.TOUCH / scale);
    const hitArea = new Phaser.Geom.Rectangle((DICE.SIZE - w) / 2, (DICE.SIZE - h) / 2, w, h);

    for (const sprite of this.lineupSprites) {
      sprite.setDisabled(!enabled);
      if (enabled) {
        sprite.setInteractive(hitArea, Phaser.Geom.Rectangle.Contains);
        if (sprite.input) {
          sprite.input.hitArea = hitArea;
          sprite.input.cursor = 'grab';
        }
      } else {
        sprite.disableInteractive();
      }
    }
    if (!enabled) {
      this.cancelLineupDrag();
    }
  }

  private wireLineupSpriteInteraction(sprite: DiceSprite): void {
    sprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (sprite._disabled) return;
      this.lineupDragReorder.wirePointerDown(sprite, pointer, sprite);
    });
  }

  private cancelLineupDrag(): void {
    this.lineupDragReorder.stop();
    DiceSprite.suppressTooltips = false;
  }

  private onLineupDieClick(sprite: DiceSprite): void {
    const index = this.lineupSprites.indexOf(sprite);
    if (index < 0) return;
    const die = gameFacade.pack.getLineupDice()[index];
    if (!die) return;

    if (gameFacade.consumable.targeting.active()) {
      const result = gameFacade.consumable.targeting.toggleDie(die.id);
      if (!result.ok) return;
      this.syncLineupFromTargetingSession();
      this.consumableBarBridge.refreshTabs(this.consumableBar);
      this.updateUseControls();
      this.updateInstructionText();
      return;
    }

    this.toggleLineupDieSelection(sprite);
  }

  private toggleLineupDieSelection(sprite: DiceSprite, playSound = true): void {
    const index = this.lineupSprites.indexOf(sprite);
    if (index < 0) return;
    const die = gameFacade.pack.getLineupDice()[index];
    if (!die) return;

    const config = this.getLineupDiceConfig();
    const lockIcon = this.lineupLockIcons[index];
    const maxPicks = config ? getDiceSelectionMaxPicks(config) : Number.MAX_SAFE_INTEGER;
    const selected = new Set(getPackLineupSelectedDieIds());

    if (selected.has(die.id)) {
      selected.delete(die.id);
      sprite.setSelected(false);
      if (lockIcon) lockIcon.setVisible(false);
      if (playSound) this.sound.play('sfx_card_slide2', { volume: 0.25 });
    } else if (selected.size < maxPicks) {
      selected.add(die.id);
      sprite.setSelected(true);
      if (lockIcon) lockIcon.setVisible(true);
      if (playSound) this.sound.play('sfx_highlight1', { volume: 0.3 });
    }

    sceneActions.patchPackLineupSelection([...selected]);
    this.updateInstructionText();
    this.updateUseControls();
  }

  private canUseLineupMarquee(): boolean {
    return (
      this.hasDiceSelectionLineup &&
      this.lineupSprites.length > 0 &&
      !this.lineupDragReorder.isDragging() &&
      !gameFacade.consumable.targeting.active()
    );
  }

  private getLineupMarqueeZoneBounds(): { width: number; height: number; cx: number; cy: number } {
    const layout = this.runShell?.layout;
    const feltX = layout?.sidebarW ?? 0;
    const feltY = layout?.topBarH ?? 0;
    const feltW = this.scale.width - feltX;
    const feltH = this.scale.height - feltY;
    return {
      width: feltW,
      height: feltH,
      cx: feltX + feltW / 2,
      cy: feltY + feltH / 2,
    };
  }

  // Card selection ── the tray and the footer stay available with the description open.
  private setupCardClick(sprite: PackCard) {
    const card = sprite.container;
    card.on('pointerover', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.wasTouch && !sprite.used && this.selectedCard !== sprite)
        posePackCard(this, this.table, sprite, 'hover');
    });
    card.on('pointerout', () => {
      if (!sprite.used && this.selectedCard !== sprite) posePackCard(this, this.table, sprite, 'hand');
    });
    card.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      wireTapOnlySession(this, sprite, pointer, card, {
        canTap: () => card.active && !sprite.used && !sprite.useInProgress && this.picksRemaining > 0,
        onTap: () => this.choosePackCard(sprite),
      });
    });
  }

  private choosePackCard(sprite: PackCard) {
    const same = this.selectedCard === sprite;
    this.dismissSelection();
    if (same) return;
    this.selectedCard = sprite;
    const card = sprite.container;
    posePackCard(this, this.table, sprite, 'chosen');
    card.setTooltipContext(null, getItemDisplayContext());
    const bottom = this.hasDiceSelectionLineup
      ? this.table.trayTop
      : this.table.cardTop - UI.PACK.LIFT - UI.PACK.FOCUS_INSET;
    card.showPackPreview(this.contentCX, bottom);
    if (sprite.item.diceSelection) this.beginPackCardTargeting(sprite);
    this.updateInstructionText();
    this.updateUseControls();
    this.watchSelectionDismissal();
  }

  private useSelection(direction?: 'up' | 'down') {
    const sprite = this.selectedCard;
    if (!sprite || sprite.used || sprite.useInProgress || this.picksRemaining <= 0) return;
    if (!canAcquirePackCardItem(sprite.item)) {
      this.showPackCardPopup(sprite, 'No space!');
      this.updateUseControls();
      return;
    }
    if (direction) {
      void this.onUsePackDiceCard(sprite, direction);
      return;
    }
    void this.confirmCursedPackEquipmentUse(sprite, () => this.onUseCard(sprite));
  }

  private async confirmCursedPackEquipmentUse(sprite: PackCard, onUse: () => void): Promise<void> {
    const preview = sprite.item.category === 'equipment' ? sprite.item.equipmentPreview : undefined;
    if (needsCursedAcquisitionConfirm(preview)) {
      const confirmed = await showCursedAcquisitionConfirmModal(this, { confirmLabel: 'Use Anyway' });
      if (!confirmed || !this.scene.isActive() || !sprite.container.active) return;
    }
    onUse();
  }

  private dismissSelection() {
    const session = gameFacade.consumable.targeting.active();
    if (session?.source.kind === 'pack_card') gameFacade.consumable.targeting.cancel();
    const sprite = this.selectedCard;
    this.selectedCard = null;
    if (sprite) {
      sprite.container.hideTooltip();
      if (!sprite.used) posePackCard(this, this.table, sprite, 'hand');
      this.updateInstructionText();
      this.updateUseControls();
    }
    this.clearDismissClickAway();
  }

  private clearDismissClickAway(): void {
    if (this.dismissClickAway) {
      this.dismissClickAway();
      this.dismissClickAway = null;
    }
  }

  private watchSelectionDismissal(): void {
    this.clearDismissClickAway();
    this.dismissClickAway = installClickAwayDismiss(this, {
      isInside: (hitObjects) => {
        if (this.selectedCard) {
          const activeContainer = this.selectedCard.container;
          if (hitIncludesObjectOrChild(hitObjects, activeContainer)) return true;
          if (
            hitIncludesObjectOrChild(hitObjects, this.useButton) ||
            this.bumpButtons.some((btn) => hitIncludesObjectOrChild(hitObjects, btn))
          )
            return true;
        }
        for (const ds of this.lineupSprites) {
          if (hitIncludesObjectOrChild(hitObjects, ds)) return true;
        }
        return false;
      },
      onDismiss: () => this.dismissSelection(),
    });
  }

  private clearLineupSelections(): void {
    for (let i = 0; i < this.lineupSprites.length; i++) {
      if (this.lineupSprites[i].scene) {
        this.lineupSprites[i].setSelected(false);
      }
      this.lineupLockIcons[i]?.setVisible(false);
    }
  }

  // ─── Card Use Logic ───

  private getLineupDiceConfig(): DiceSelectionConfig | null {
    const session = gameFacade.consumable.targeting.active();
    if (session?.diceSelection) return session.diceSelection;
    return this.selectedCard?.item.diceSelection ?? null;
  }

  private updateUseControls() {
    const sprite = this.selectedCard;
    const item = sprite?.item;
    const config = item?.diceSelection;
    const bump = config?.effectType === 'BUMP_VALUE';
    const hasSpace = !!item && canAcquirePackCardItem(item);
    const cloneBlocked =
      item?.supplyCardId === 'second_helpings' && !isSecondHelpingsCloneTarget(resolveLastUsedConsumableDef());
    const needsDice = !!config && !isDiceSelectionReady(config, getPackLineupSelectedDieIds().length);
    const ready = hasSpace && !needsDice && !cloneBlocked && this.picksRemaining > 0;
    const prompt = needsDice && config ? this.dicePrompt(config) : '';
    const label = !item
      ? 'Choose a card'
      : !hasSpace
        ? 'No space'
        : cloneBlocked
          ? 'Nothing to copy'
          : needsDice
            ? prompt
            : item.category === 'equipment'
              ? 'Take equipment'
              : item.category === 'dice'
                ? 'Take die'
                : 'Use card';
    this.useButton.setVisible(!bump).setText(label).setEnabled(ready);
    for (const button of this.bumpButtons) button.setVisible(bump).setEnabled(ready);
    this.skipBtn.setEnabled(this.picksRemaining > 0);
  }

  private dicePrompt(config: DiceSelectionConfig) {
    const min = getDiceSelectionMinPicks(config);
    const max = getDiceSelectionMaxPicks(config);
    return 'Select ' + (min === max ? min : min + '–' + max) + (max === 1 ? ' die' : ' dice');
  }

  private updateInstructionText() {
    const config = this.getLineupDiceConfig();
    const selected = getPackLineupSelectedDieIds().length;
    const show = !!config && this.hasDiceSelectionLineup && (!this.table.low || !this.selectedCard);
    const max = config ? getDiceSelectionMaxPicks(config) : 0;
    const hint =
      config?.effectType === 'CLONE'
        ? 'Drag to reorder. The left die copies the right.'
        : selected + ' of ' + max + ' dice selected';
    fitText(this.instructionText.setText(hint), this.contentW - UI.RUN.GAP).setVisible(show);
    const showTitle = !this.selectedCard && (!show || !this.table.low);
    this.picksText.setVisible(showTitle);
    this.titleText.setVisible(showTitle);
    this.titleRule.setVisible(showTitle);
  }

  private shouldShowDiceLineup(): boolean {
    return this.packDef.category === 'supply' || this.packDef.category === 'frontier';
  }

  private canUseConsumableFromBar(def: ConsumableDef): boolean {
    const visibleDieIds = gameFacade.pack.getLineupDice().map((d) => d.id);
    return canUseConsumable(def, { scene: 'booster_pack', source: 'pack_bar', visibleDieIds }).allowed;
  }

  private lockPackCard(sprite: PackCard): void {
    sprite.container.prepareForRemoval();
    this.dismissSelection();
  }

  private unlockPackCardAfterFailedUse(sprite: PackCard): void {
    sprite.useInProgress = false;
    sprite.container.setInteractive({ useHandCursor: true });
    sprite.container.setDepth(10);
    this.tweens.add({
      targets: sprite.container,
      scaleX: 1,
      scaleY: 1,
      duration: 150,
    });
  }

  private beginPackCardUse(sprite: PackCard): boolean {
    if (sprite.used || sprite.useInProgress) return false;
    sprite.useInProgress = true;
    this.lockPackCard(sprite);
    return true;
  }

  private onUseCard(sprite: PackCard): void {
    if (sprite.used || sprite.useInProgress) return;

    const item = sprite.item;
    if (item.diceSelection) {
      void this.onUsePackDiceCard(sprite);
      return;
    }

    const run = getRunState();
    const useResult = resolvePackCardUse(item, {
      equipmentCountBefore: resolveEquipmentList(run).length,
    });

    if (useResult.status === 'blocked') {
      if (packCardNeedsEquipSlot(item) && !canAcquirePackCardItem(item)) {
        this.showPackCardPopup(sprite, 'No space!');
      }
      return;
    }
    if (!this.beginPackCardUse(sprite)) return;

    const { equipmentPopInCount, feedbackText, consumableResult } = useResult.outcome;
    if (consumableResult && !consumableResult.success) {
      this.unlockPackCardAfterFailedUse(sprite);
      if (feedbackText) {
        this.showFloatingText(feedbackText);
        this.sound.play('sfx_cancel', { volume: 0.5 });
      }
      return;
    }

    if (feedbackText) {
      this.showFloatingText(feedbackText);
    }

    this.finishUseCard(sprite, equipmentPopInCount);
  }

  private finishUseCard(sprite: PackCard, equipmentPopInCount = 0): void {
    sprite.used = true;
    this.dismissSelection();
    markPackCardUsed(this, this.table, sprite);

    this.picksRemaining--;
    sceneActions.markBoosterCardUsed(sprite.index);
    this.syncPackToStore();
    this.updatePicksText();
    this.updateUseControls();

    gameFacade.pack.enqueueEquipmentPopIn(equipmentPopInCount);
    this.updateEquipHints();

    if (this.picksRemaining <= 0) {
      this.clearDiceLineup();
      this.time.delayedCall(800, () => this.exitBoosterPackFlow());
    } else if (this.hasDiceSelectionLineup) {
      gameFacade.consumable.targeting.cancel();
      sceneActions.patchPackLineupSelection([]);
      this.renderLineupFromStore();
    }
  }

  private showPackCardPopup(sprite: PackCard, message: string): void {
    this.sound.play('sfx_cancel', { volume: 0.5 });

    const matrix = sprite.container.getWorldTransformMatrix();
    const worldX = matrix.tx;
    const worldY = matrix.ty;

    const text = this.add
      .text(worldX, worldY - 40, message, {
        fontFamily: FONTS.HEADING,
        fontSize: '24px',
        color: TRAIL.TEXT,
        stroke: TRAIL.DARK,
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(1000);
    fitText(text, this.contentW - UI.RUN.OUTER_PAD);

    this.tweens.add({
      targets: text,
      y: text.y - 15,
      fontSize: '32px',
      alpha: 0,
      duration: 2000,
      ease: 'Power2',
      onComplete: () => text.destroy(),
    });
  }

  private showFloatingText(message: string): void {
    const text = this.add
      .text(this.contentCX, this.lineupY || this.table.cardTop, message, {
        fontFamily: FONTS.HEADING,
        fontSize: '24px',
        color: TRAIL.GREEN,
        stroke: TRAIL.DARK,
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(1000);
    fitText(text, this.contentW - UI.RUN.OUTER_PAD);

    this.tweens.add({
      targets: text,
      y: text.y - 30,
      alpha: 0,
      duration: 2000,
      ease: 'Power2',
      onComplete: () => text.destroy(),
    });
  }

  // ─── Helpers ───

  private updatePicksText() {
    const count = this.picksRemaining;
    const label = count > 0 ? count + (count === 1 ? ' pick left' : ' picks left') : 'All picks used';
    fitText(this.picksText.setText(label), this.table.low ? this.contentW * 0.32 : this.contentW);
  }

  private onSkip(): void {
    if (!this.picksRemaining) return;
    this.dismissSelection();
    gameFacade.pack.skipPack();
    this.exitBoosterPackFlow();
  }

  private exitBoosterPackFlow(): void {
    const returnScene = this.returnScene;
    const queued = [...this.queuedPackDefIds];
    sceneActions.clearBoosterPack();

    if (queued.length > 0) {
      const nextId = queued[0]!;
      const packDef = getPackDefById(nextId);
      if (packDef) {
        this.scene.start('BoosterPack', {
          packDef,
          returnScene,
          free: true,
          queuedPackDefIds: queued.slice(1),
        });
        return;
      }
    }

    this.scene.start(returnScene, {});
  }

  private tearDownPackLayout(): void {
    clearSceneCardTooltips(this);
    this.dismissSelection();
    this.lineupDragReorder.stop();
    this.lineupMarquee?.stopTracking();
    this.lineupMarquee?.destroy();
    this.clearDiceLineupSprites();
    this.tray?.destroy();
    this.tray = undefined;

    for (const sprite of this.cardSprites) {
      sprite.container.hideTooltip();
      if (sprite.container.scene) {
        sprite.container.disableInteractive();
        sprite.container.removeAllListeners();
        sprite.container.destroy();
      }
    }
    this.cardSprites = [];
    this.selectedCard = null;

    this.runShell?.destroy();
    this.runShell = null;
    this.children.removeAll(true);
  }

  private onResize(): void {
    const stored = getSceneState().boosterPack;
    if (stored) {
      this.contents = stored.contents.map(deserializePackItem);
      this.picksRemaining = stored.picksRemaining;
      this.effectivePickCount =
        (stored.effectivePickCount ?? 0) > 0
          ? stored.effectivePickCount!
          : this.packDef.pickCount + getBonusPackPicks(resolveEquipmentList());
      this.pendingUsedCardIndices = [...stored.usedCardIndices];
      this.queuedPackDefIds = [...stored.queuedPackDefIds];
      this.returnScene = stored.returnScene;
    }

    const selected = this.selectedCard?.index;
    this.tearDownPackLayout();
    this.buildLayout(false);
    if (selected !== undefined && this.cardSprites[selected] && !this.cardSprites[selected].used)
      this.choosePackCard(this.cardSprites[selected]);
  }

  private updateEquipHints(): void {
    this.equipBar.setHintRound(null);
  }

  private getPackBarUseContext() {
    return {
      scene: 'booster_pack' as const,
      source: 'pack_bar' as const,
      visibleDieIds: gameFacade.pack.getLineupDice().map((d) => d.id),
    };
  }

  private getPackCardUseContext() {
    return {
      scene: 'booster_pack' as const,
      source: 'pack_card' as const,
      visibleDieIds: gameFacade.pack.getLineupDice().map((d) => d.id),
    };
  }

  private beginPackCardTargeting(sprite: PackCard): boolean {
    const item = sprite.item;
    const config = item.diceSelection;
    const defId = resolvePackItemDefId(item);
    if (!config || !defId || !this.hasDiceSelectionLineup) return false;

    const result = armPackCardTargeting(sprite.index, defId, config, {
      eligibilityContext: this.getPackCardUseContext(),
      surface: 'pack_lineup',
    });
    if (!result.ok) {
      this.showFloatingText(result.reason ?? 'Could not target dice');
      this.sound.play('sfx_cancel', { volume: 0.5 });
      return false;
    }

    this.syncLineupFromTargetingSession();
    return true;
  }

  private async onUsePackDiceCard(sprite: PackCard, bumpDirection?: 'up' | 'down'): Promise<void> {
    if (sprite.used || sprite.useInProgress) return;
    if (!sprite.item.diceSelection) return;

    if (!this.beginPackCardTargeting(sprite)) return;

    const result = commitConsumableTargetingFlow(
      {
        eligibilityContext: this.getPackCardUseContext(),
        surface: 'pack_lineup',
      },
      bumpDirection,
    );
    if (!result.ok) {
      this.showFloatingText(result.reason ?? 'Could not apply card');
      this.sound.play('sfx_cancel', { volume: 0.5 });
      this.updateUseControls();
      return;
    }

    if (!this.beginPackCardUse(sprite)) return;

    if (!result.applied) {
      this.unlockPackCardAfterFailedUse(sprite);
      this.showFloatingText('Could not apply card');
      this.sound.play('sfx_cancel', { volume: 0.5 });
      return;
    }

    this.showFloatingText(result.applied.diceResult.message);
    this.finishUseCard(sprite);
  }

  private syncLineupFromTargetingSession(): void {
    const session = gameFacade.consumable.targeting.active();
    if (!session) return;
    const selected = new Set(session.selectedDieIds);
    for (let i = 0; i < this.lineupSprites.length; i++) {
      const sprite = this.lineupSprites[i]!;
      const die = gameFacade.pack.getLineupDice()[i];
      const isSelected = die ? selected.has(die.id) : false;
      sprite.setSelected(isSelected);
      this.lineupLockIcons[i]?.setVisible(isSelected);
    }
    sceneActions.patchPackLineupSelection([...selected]);
  }

  private handleConsumableUsed(consumed: ConsumableInstance): void {
    if (gameFacade.consumable.targeting.active()) return;

    void this.handleConsumableUsedAsync(consumed);
  }

  private async handleConsumableUsedAsync(consumed: ConsumableInstance): Promise<void> {
    const result = gameFacade.pack.useFromPouch(consumed, {
      visibleDiceIds: gameFacade.pack.getLineupDice().map((d) => d.id),
    });

    if (!result.success && result.failReason) {
      this.showFloatingText(result.failReason);
      this.sound.play('sfx_cancel', { volume: 0.5 });
      return;
    }

    this.renderLineupFromStore();
    this.runShell?.handleConsumableResult(result);
  }
}
