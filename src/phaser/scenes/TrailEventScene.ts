// ─── TrailEventScene ───
// Narrative event scene that occurs between rounds (after payout, before shop).
// Shows a trail event with choices, resolves effects, and animates results.

import * as Phaser from 'phaser';
import { Scene } from 'phaser';
import { EventBus, Events } from '../../game/EventBus';
import { gameFacade } from '../../game/facade';
import type { TrailEventChoice, TrailEventDef, TrailEventEffect, TrailEventResult } from '../../game/facade/trail';
import { filterEquipmentEligibleForTrailSacrifice } from '../../game/TrailEventsSystem';
import type { EquipmentInstance } from '../../game/ItemsSystem';
import type { Die } from '../../game/types';
import { resolveEquipmentList } from '../../game/store/resolve';
import { selectEffectiveDays, selectEffectiveRerolls } from '../../game/store/selectors/runSelectors';
import { UI, TRAIL, ANIM, TRAIL_EVENT } from '../../game/Constants';
import { encounterCard, type EncounterLayout } from './trailEvent/encounter';
import { prefersReducedMotion } from '../ui/buttonTheme';
import { Button } from '../ui/Button';
import { ItemCard } from '../ui/ItemCard';
import { createModalShell, createModalPanelBlocker } from '../ui/modalShell';
import { sign } from '../ui/frontier';
import type { LayoutResult } from '../ui/SceneLayout';
import { computeLayoutMetrics } from '../ui/SceneLayout';
import { rngFloat } from '../../game/RunRng';
import type { TrailEventSaveData } from '../../game/SaveLoad';
import { getSceneState, sceneActions } from '../../game/store/sceneStore';
import { getRunState, runActions } from '../../game/store/runStore';
import { flushAutoSave } from '../AutoSaveManager';
import { SpyglassTrailPreview } from '../ui/SpyglassTrailPreview';
import type { Sidebar } from '../ui/Sidebar';
import { createRunSceneShell } from './runSceneShell';
import { TrailEventResultPanel } from './trailEvent/TrailEventResultPanel';
import { DiceSprite } from '../ui/DiceSprite';
import {
  diceFireDestroySoundMaxMs,
  fadeOutDiceFireDestroySound,
  playDiceFireDestroyVisual,
  scheduleDiceFireDestroySoundSafetyFade,
  startDiceFireDestroySound,
} from '../animations/DiceFireDestroyAnimation';

export class TrailEventScene extends Scene {
  private sidebar!: Sidebar;
  private shellLayout: LayoutResult | null = null;

  private currentEvent: TrailEventDef;
  private resolved: boolean = false;
  private spyglassRevealed: boolean = false;
  private choiceButtons: Button[] = [];
  private eventContainer: Phaser.GameObjects.Container | null = null;
  private resultPanel: TrailEventResultPanel | null = null;
  private resolvedContinueBtn: Button | null = null;

  constructor() {
    super('TrailEvent');
  }

  init(
    data: {
      restoreTrail?: TrailEventSaveData;
      eventId?: string;
      spyglassRevealed?: boolean;
      resolved?: boolean;
    } = {},
  ) {
    // Always reset scene state to prevent stale data from previous runs
    this.currentEvent = null!;
    this.resolved = false;
    this.spyglassRevealed = false;
    const sceneTrail = getSceneState().trailEvent;
    if (sceneTrail) {
      return;
    }

    if (data.eventId) {
      const event = gameFacade.trail.getEventById(data.eventId);
      if (event) {
        this.currentEvent = event;
        this.spyglassRevealed = data.spyglassRevealed ?? false;
        this.resolved = data.resolved ?? false;
      }
    }
  }

  private syncTrailToStore(): void {
    const eventId = this.currentEvent?.id ?? getSceneState().trailEvent?.eventId;
    if (!eventId) return;
    const slice = {
      eventId,
      resolved: this.resolved,
      spyglassRevealed: this.spyglassRevealed,
    };
    if (getSceneState().trailEvent) {
      sceneActions.patchTrailEvent(slice);
    } else {
      sceneActions.enterTrailEvent(slice);
    }
    sceneActions.enterScene('TrailEvent');
    if (gameFacade.trail.hasScoutsSpyglass() && !this.spyglassRevealed) {
      runActions.patch({ pendingTrailEventId: eventId });
    } else {
      runActions.patch({ pendingTrailEventId: null });
    }
  }

  private hydrateTrailFromStore(): void {
    const trail = getSceneState().trailEvent;
    if (!trail) return;
    const event = gameFacade.trail.getEventById(trail.eventId);
    if (!event) throw new Error(`Unknown trail event: ${trail.eventId}`);
    this.currentEvent = event;
    this.resolved = trail.resolved;
    this.spyglassRevealed = trail.spyglassRevealed;
  }

  create() {
    if (getSceneState().trailEvent) {
      this.hydrateTrailFromStore();
      if (this.currentEvent) gameFacade.trail.markSeen(this.currentEvent.id);
    }

    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize, this);
      this.resultPanel?.destroy();
      this.resultPanel = null;
    });

    // Standard layout with sidebar, equip bar, consumable bar, pouch
    const shell = createRunSceneShell(this, {
      layout: { vista: 7, sidebarTitle: 'TRAIL' },
      consumableReturnScene: 'TrailEvent',
      consumableFailureSound: () => this.safePlaySound('sfx_cancel', { volume: 0.5 }),
    });
    const layout = shell.layout;
    this.shellLayout = layout;
    this.sidebar = layout.sidebar;

    // Select / preview trail event (persist across resize restarts)
    if (!this.currentEvent) {
      if (gameFacade.trail.hasScoutsSpyglass()) {
        const pendingId = getSceneState().trailEvent?.eventId ?? getRunState().pendingTrailEventId;
        if (!pendingId) {
          this.currentEvent = gameFacade.trail.selectEvent();
          gameFacade.trail.markSeen(this.currentEvent.id);
          this.syncTrailToStore();
        } else {
          const event = gameFacade.trail.getEventById(pendingId);
          if (!event) throw new Error(`Unknown trail event: ${pendingId}`);
          this.currentEvent = event;
        }
        if (!this.spyglassRevealed) {
          this.syncTrailToStore();
          this.buildSpyglassPreview(layout);
          flushAutoSave();
          EventBus.emit(Events.SCENE_READY, this);
          return;
        }
        runActions.patch({ pendingTrailEventId: null });
      } else {
        this.currentEvent = gameFacade.trail.selectEvent();
        gameFacade.trail.markSeen(this.currentEvent.id);
        this.syncTrailToStore();
      }
      // Persist the seen-set update immediately so a refresh within the
      // 10s autosave window can't restore a snapshot that allows a repeat.
      flushAutoSave();
    }

    if (gameFacade.trail.hasScoutsSpyglass() && !this.spyglassRevealed) {
      this.syncTrailToStore();
      this.buildSpyglassPreview(layout);
      EventBus.emit(Events.SCENE_READY, this);
      return;
    }

    this.syncTrailToStore();

    if (this.resolved) {
      this.rebuildResolvedResult(layout);
    } else {
      this.buildEventDisplay(layout);
    }

    EventBus.emit(Events.SCENE_READY, this);
  }

  private resolveSpyglassPreviewEvent(): TrailEventDef {
    const eventId = getSceneState().trailEvent?.eventId ?? this.currentEvent?.id;
    const event = eventId ? gameFacade.trail.getEventById(eventId) : this.currentEvent;
    if (!event) {
      throw new Error('Spyglass preview missing trail event');
    }
    this.currentEvent = event;
    return event;
  }

  private buildSpyglassPreview(
    layout: Pick<LayoutResult, 'contentX' | 'contentW' | 'contentCX' | 'contentTop' | 'contentBottom'>,
  ): void {
    const event = this.resolveSpyglassPreviewEvent();
    SpyglassTrailPreview.show(this, layout, event.id, {
      onAvoid: () => {
        gameFacade.trail.applySpyglassAvoid();
        this.proceedToNextScene();
      },
      onInvestigate: () => {
        const committed = this.resolveSpyglassPreviewEvent();
        gameFacade.trail.applySpyglassInvestigate();
        this.currentEvent = committed;
        this.spyglassRevealed = true;
        runActions.patch({ pendingTrailEventId: null });
        sceneActions.patchTrailEvent({ spyglassRevealed: true, eventId: committed.id });
        this.scene.restart({
          eventId: committed.id,
          spyglassRevealed: true,
          resolved: this.resolved,
        });
      },
    });
  }

  private buildEventDisplay(layout: EncounterLayout) {
    const choices = gameFacade.trail.getAvailableChoices(this.currentEvent);
    const card = encounterCard(this, layout, this.currentEvent, choices, (choice) => this.onChoiceSelected(choice));
    this.eventContainer = card.root;
    this.choiceButtons = card.buttons;
  }

  private onChoiceSelected(choice: TrailEventChoice): void {
    if (this.resolved) return;
    const run = getRunState();
    const diceIdsBefore = new Set(run.dice.map((d) => d.id));
    const diceBefore = run.dice;

    this.resolved = true;

    const enhancedDiceBeforeCount = run.dice.filter(
      (d) => d.enhancement !== null || d.sticker !== null || d.aura !== null,
    ).length;
    const equipmentBeforeResolve = [...resolveEquipmentList(run)];

    for (const btn of this.choiceButtons) {
      btn.setEnabled(false);
    }

    const result = gameFacade.trail.resolveChoice(this.currentEvent, choice.id, () => rngFloat('trail'));
    const diceAfter = getRunState().dice;
    const gainedDice = diceAfter.filter((d) => !diceIdsBefore.has(d.id));
    const lostDice = diceBefore.filter((d) => !diceAfter.some((rd) => rd.id === d.id));

    sceneActions.patchTrailEvent({
      resolved: true,
      selectedChoiceId: choice.id,
      resolvedDisplay: {
        choiceId: choice.id,
        outcomeIndex: result.outcomeIndex,
        gainedDiceIds: gainedDice.map((d) => d.id),
        enhancedDiceBeforeCount,
        equipmentCountBeforeResolve: equipmentBeforeResolve.length,
        negatedNegativeEffects: result.negatedNegativeEffects,
        negationSource: result.negationSource,
        message: result.message,
      },
    });

    runActions.patch({
      trailEventModifiers: result.modifiers,
      ...(result.modifiers.skipNextShop ? { skipNextShop: true } : {}),
    });

    flushAutoSave();

    this.fadeOutEventCard(() => {
      this.showResult(result, enhancedDiceBeforeCount, equipmentBeforeResolve, gainedDice, lostDice);
    });
  }

  private fadeOutEventCard(onComplete: () => void): void {
    if (!this.eventContainer) {
      onComplete();
      return;
    }

    this.tweens.add({
      targets: this.eventContainer,
      alpha: 0,
      duration: prefersReducedMotion() ? 0 : ANIM.PANEL_FADE,
      ease: 'Power2',
      onComplete: () => {
        this.choiceButtons = [];
        this.eventContainer?.destroy();
        this.eventContainer = null;
        onComplete();
      },
    });
  }

  private rebuildResolvedResult(layout: LayoutResult): void {
    const trail = getSceneState().trailEvent;
    if (!trail?.resolvedDisplay) {
      this.showResolvedContinueFallback(layout);
      return;
    }

    const display = trail.resolvedDisplay;
    const result = gameFacade.trail.buildTrailEventResultFromResolvedDisplay(this.currentEvent, display);
    const gainedDiceIds = new Set(display.gainedDiceIds);
    const gainedDice = getRunState().dice.filter((d) => gainedDiceIds.has(d.id));
    const equipment = resolveEquipmentList();
    const equipmentBeforeResolve = equipment.slice(0, display.equipmentCountBeforeResolve);

    this.showResult(result, display.enhancedDiceBeforeCount, equipmentBeforeResolve, gainedDice, [], {
      restored: true,
    });
  }

  private showResult(
    result: TrailEventResult,
    enhancedDiceBeforeCount: number,
    equipmentBeforeResolve: EquipmentInstance[],
    gainedDice: Die[],
    lostDice: Die[],
    options?: { restored?: boolean },
  ): void {
    const layout = this.shellLayout ?? this.getContentLayout();

    this.resultPanel?.destroy();
    this.resultPanel = new TrailEventResultPanel({
      scene: this,
      shellLayout: this.shellLayout,
      formatEffect: (effect, negated, enhancedCount, equipCount) =>
        this.formatEffect(effect, negated, enhancedCount, equipCount),
      showEquipmentPicker: (count, ownedBefore, onComplete) => this.showEquipmentPicker(count, ownedBefore, onComplete),
      animateDiceLoss: (dice, cx, cy) => this.animateDiceLoss(dice, cx, cy),
      playSound: (key) => this.safePlaySound(key),
      onProceed: () => this.proceedToNextScene(),
    });

    this.resultPanel.show({
      event: this.currentEvent,
      result,
      layout,
      gainedDice,
      lostDice,
      enhancedDiceBeforeCount,
      equipmentBeforeResolve,
      sacrifices: getSceneState().trailEvent?.resolvedDisplay?.sacrificedEquipmentIds ?? [],
      restored: options?.restored,
    });

    const run = getRunState();
    this.sidebar.updateData({
      daysRemaining: selectEffectiveDays(run),
      rerolls: selectEffectiveRerolls(run),
    });
  }

  private showEquipmentPicker(count: number, owned: EquipmentInstance[], onComplete: () => void) {
    const existing = getSceneState().trailEvent?.resolvedDisplay?.sacrificedEquipmentIds ?? [];
    const gear = resolveEquipmentList();
    const eligible = filterEquipmentEligibleForTrailSacrifice(owned, gear).slice(
      0,
      Math.max(0, owned.length - existing.length),
    );
    const cards = eligible
      .map((instance, index) => ({ instance, index }))
      .filter(({ instance }) => !gameFacade.trail.isEquipmentCursed(instance));
    if (!cards.length || existing.length >= count) {
      onComplete();
      return;
    }
    const { width, height } = this.scale;
    const E = UI.ENCOUNTER;
    const R = UI.RUN;
    const { panel, dim, layout, title } = createModalShell(this, 'Choose a sacrifice', {
      contentX: 0,
      width,
      height,
      panelMaxWidth: E.PICKER_MAX,
      panelWidthInset: 2 * R.COMPACT_PAD,
      panelHeight: Math.min(E.PICKER_H, height - 2 * R.COMPACT_PAD),
    });
    const root = this.add
      .container(0, 0, [dim, createModalPanelBlocker(this, layout), panel, title])
      .setDepth(UI.MODAL_DEPTH);
    const areaW = layout.panelW - 2 * R.OUTER_PAD;
    const gap = R.MOBILE_GAP;
    const scale = Math.min(E.PICKER_CARD / UI.CARD_H, (areaW - gap * (cards.length - 1)) / cards.length / UI.CARD_W);
    const pitch = UI.CARD_W * scale + gap;
    const cx = width / 2;
    const buttonW = Math.min(UI.RESULTS.BUTTON_W, areaW);
    const buttonY = layout.panelY + layout.panelH - R.TOUCH - R.OUTER_PAD;
    const cardY = (layout.panelY + E.PICKER_CAPTION + buttonY) / 2;
    let selected: ItemCard | null = null;
    let index = -1;
    const button = sign(
      this,
      { x: cx - buttonW / 2, y: buttonY, w: buttonW, h: R.TOUCH },
      'Sacrifice',
      'danger',
      () => {
        if (!selected || index < 0) return;
        const id = selected.def.id;
        button.setEnabled(false);
        gameFacade.trail.destroyEquipment(index);
        const display = getSceneState().trailEvent?.resolvedDisplay;
        if (display) {
          sceneActions.patchTrailEvent({ resolvedDisplay: { ...display, sacrificedEquipmentIds: [...existing, id] } });
          flushAutoSave();
        }
        root.destroy();
        this.safePlaySound('sfx_explosion');
        if (existing.length + 1 < count) this.showEquipmentPicker(count, owned, onComplete);
        else if (this.shellLayout) this.rebuildResolvedResult(this.shellLayout);
        else onComplete();
      },
      undefined,
      UI.FRONTIER.BODY,
    ).setEnabled(false);
    root.add(button);
    for (const [i, { instance, index: slot }] of cards.entries()) {
      const card = new ItemCard(this, cx + (i - (cards.length - 1) / 2) * pitch, cardY, instance.def, {
        mode: 'compact',
        cardScale: scale,
        equipment: instance,
      });
      root.add(card);
      card.on('pointerup', () => {
        if (selected) selected.setY(cardY).setAngle(0);
        index = slot;
        selected = card.setY(cardY - gap).setAngle(-3);
        button.setText('Sacrifice ' + instance.def.name).setEnabled(true);
      });
    }
  }

  private animateDiceLoss(lostDice: Die[], cx: number, cy: number): void {
    if (prefersReducedMotion()) return;
    const diceToShow = lostDice.slice(0, 5);
    if (diceToShow.length === 0) return;

    const spacing = Math.min(
      UI.ENCOUNTER.DIE_CELL,
      (this.shellLayout?.contentW ?? this.scale.width) / diceToShow.length,
    );
    const scale = Math.min(0.95, spacing / UI.ENCOUNTER.DIE_CELL);
    const firstDelayMs = ANIM.LOSS_DELAY;
    const staggerMs = ANIM.LOSS_STAGGER;
    const fireSound = startDiceFireDestroySound(this, 1.2);
    scheduleDiceFireDestroySoundSafetyFade(
      this,
      fireSound,
      diceFireDestroySoundMaxMs(diceToShow.length, { firstDelayMs, staggerMs }),
    );

    let completed = 0;
    for (let i = 0; i < diceToShow.length; i++) {
      const die = diceToShow[i]!;
      const dieX = cx + (i - (diceToShow.length - 1) / 2) * spacing;
      this.time.delayedCall(firstDelayMs + i * staggerMs, () => {
        const sprite = new DiceSprite(this, dieX, cy, die);
        sprite.setScale(scale);
        sprite.setDepth(300);
        void playDiceFireDestroyVisual(this, sprite).then(() => {
          sprite.destroy();
          completed++;
          if (completed === diceToShow.length) {
            fadeOutDiceFireDestroySound(this, fireSound, () => {
              this.safePlaySound('sfx_slice1');
            });
          }
        });
      });
    }
  }

  private formatEffect(
    effect: TrailEventEffect,
    negated: boolean,
    enhancedDiceBeforeCount?: number,
    equipmentBeforeCount?: number,
  ): { text: string; color: string; negative: boolean } | null {
    const negative = gameFacade.trail.isNegativeEffect(effect);
    let color: string = negative ? TRAIL.DANGER : TRAIL.GREEN;
    if (negated) color = TRAIL.MUTED;

    let text = '';
    switch (effect.type) {
      case 'LOSE_MONEY':
        text = `Lost $${effect.amount}`;
        break;
      case 'LOSE_MONEY_PERCENT':
        text = `Lost ${effect.percent}% of money`;
        break;
      case 'GAIN_MONEY':
        text = `Gained $${effect.amount}`;
        break;
      case 'LOSE_DAYS':
        text = `Lost ${effect.amount} day${(effect.amount ?? 1) > 1 ? 's' : ''} next round`;
        break;
      case 'LOSE_REROLLS':
        text = `Lost ${effect.amount} reroll${(effect.amount ?? 1) > 1 ? 's' : ''} next round`;
        break;
      case 'LOSE_REROLLS_PER_DAY':
        text = `Lose ${effect.amount} reroll${(effect.amount ?? 1) > 1 ? 's' : ''} per day next round`;
        break;
      case 'LOSE_HAND_SIZE':
        text = `Hand size reduced by ${effect.amount} next round`;
        break;
      case 'LOSE_RANDOM_DICE': {
        const available = enhancedDiceBeforeCount ?? 0;
        if (available === 0 && !negated) {
          const lostAmount = (effect.count ?? 1) * TRAIL_EVENT.AMOUNT_PER_MISSING_DIE;
          text = `No enhanced dice to sacrifice. Lost $${lostAmount} instead.`;
          color = TRAIL.DANGER;
        } else {
          const lost = Math.min(effect.count ?? 0, available);
          text = `Lost ${lost} enhanced dice from pouch`;
        }
        break;
      }
      case 'GAIN_DICE':
        text = `Gained ${effect.count} dice`;
        break;
      case 'BOSS_UPGRADE':
        text = `Boss target x${effect.multiplier}`;
        break;
      case 'SCORE_MULTIPLIER':
        text = `Score target x${effect.multiplier} next round`;
        break;
      case 'DISABLE_REROLL_DAY1':
        text = 'No rerolls on Day 1 next round';
        break;
      case 'STANDARD_DICE_DAY1':
        text = 'Only standard dice Day 1 next round';
        break;
      case 'DIAMOND_CRACK_DOUBLED':
        text = 'Diamond crack chance doubled next round';
        break;
      case 'LUCKY_ODDS_HALVED':
        text = 'Lucky odds halved next round';
        break;
      case 'SCORED_DICE_DESTROY_CHANCE':
        text = `${Math.round((effect.chance ?? 0) * 100)}% chance scored dice are destroyed`;
        break;
      case 'SKIP_NEXT_SHOP':
        text = 'Shop skipped this round!';
        break;
      case 'DESTROY_EQUIPMENT':
        text = 'A piece of equipment was destroyed.';
        break;
      case 'ADD_AURA_TO_RANDOM_DICE':
        text = `Added ${effect.aura} aura to a die`;
        break;
      case 'GAIN_RANDOM_EQUIPMENT': {
        const isGhostReward = effect.aura === 'ghost';
        const equipNow = resolveEquipmentList().length;
        const substitutedDie = !isGhostReward && equipmentBeforeCount !== undefined && equipNow <= equipmentBeforeCount;
        text = substitutedDie
          ? 'Inventory full — gained a random enhanced die instead!'
          : 'Gained a random piece of equipment.';
        break;
      }
      case 'GAIN_TRAIL_GUIDES':
        text = `Gained ${effect.count} trail guide${(effect.count ?? 1) > 1 ? 's' : ''}`;
        break;
      case 'USE_MEDICINE':
        text = 'Used medicine to recover';
        break;
      case 'GAIN_RANDOM_SUPPLY_CARD':
        text = 'Gained a random supply card';
        break;
      case 'GAIN_FRONTIER_ENCOUNTER':
        text = 'Gained a frontier encounter card';
        break;
      case 'GAIN_MEDICINE_CARD':
        text = 'Gained a medicine card';
        break;
      case 'LOSE_ALL_SUPPLY_CARDS':
        text = 'Lost all supply cards!';
        break;
      case 'LOSE_EQUIPMENT_CHOICE':
        if ((equipmentBeforeCount ?? 0) === 0 && !negated) {
          const lostAmount = (effect.count ?? 1) * TRAIL_EVENT.AMOUNT_PER_MISSING_EQUIP;
          text = `No equipment to sacrifice. Lost $${lostAmount} instead.`;
          color = TRAIL.DANGER;
        } else {
          text = 'Sacrifice a piece of equipment.';
        }
        break;
      case 'LOSE_RANDOM_EQUIPMENT':
        if ((equipmentBeforeCount ?? 0) === 0 && !negated) {
          const lostAmount = (effect.count ?? 1) * TRAIL_EVENT.AMOUNT_PER_MISSING_EQUIP;
          text = `No equipment to sacrifice. Lost $${lostAmount} instead.`;
          color = TRAIL.DANGER;
        } else {
          text = 'Lost a random piece of equipment.';
        }
        break;
      case 'LOSE_MONEY_PER_DAY':
        text = `Lose $${effect.amount} per day next round`;
        break;
      case 'LOSE_ALL_REROLLS':
        text = 'No rerolls next round!';
        break;
      case 'LOSE_EQUIPMENT_SLOT_PERMANENT':
        text = 'Lost an equipment slot permanently!';
        break;
      case 'FLAT_MILES_PENALTY':
        text = `−${effect.amount} miles penalty next round`;
        break;
      case 'GAIN_SPECIFIC_SUPPLY_CARD':
        text = `Gained ${effect.id ?? 'a supply card'}`;
        break;
      case 'LOSE_RANDOM_SUPPLY_CARD':
        text = 'Lost a supply card';
        break;
      default: {
        const unknown = effect as { type: string };
        text = unknown.type.replace(/_/g, ' ').toLowerCase();
        break;
      }
    }

    if (negated) {
      text = `${text} (negated)`;
    }

    return { text, color, negative };
  }

  /** Old saves resolved before `resolvedDisplay` existed — bare Continue only. */
  private showResolvedContinueFallback(layout: Pick<LayoutResult, 'contentCX' | 'contentBottom'>): void {
    this.resolvedContinueBtn = new Button(this, layout.contentCX, layout.contentBottom - 28, 'Continue', {
      variant: 'primary',
      width: 200,
      trail: true,
      height: UI.RUN.TOUCH,
    });
    this.resolvedContinueBtn.onClick(() => this.proceedToNextScene());
  }

  private proceedToNextScene(): void {
    const skipShop = getRunState().skipNextShop;
    this.resultPanel?.destroy();
    this.resultPanel = null;
    this.resolvedContinueBtn?.destroy();
    this.resolvedContinueBtn = null;
    this.currentEvent = null!;
    this.resolved = false;
    this.spyglassRevealed = false;
    sceneActions.clearTrailEvent();
    runActions.patch({ pendingTrailEventId: null, ...(skipShop ? { skipNextShop: false } : {}) });
    if (skipShop) {
      this.scene.start('RoundSelect', {});
    } else {
      this.scene.start('Shop', {});
    }
  }

  private getContentLayout() {
    const { width, height } = this.scale;
    const metrics = computeLayoutMetrics(width, height);
    return {
      contentX: metrics.contentX,
      contentW: metrics.contentW,
      contentCX: metrics.contentCX,
      sidebarW: metrics.sidebarW,
      contentTop: metrics.contentTop,
      contentBottom: metrics.contentBottom,
    };
  }

  private safePlaySound(key: string, config?: Phaser.Types.Sound.SoundConfig): void {
    if (this.sound && this.cache?.audio?.exists(key)) {
      this.sound.play(key, config ?? { volume: 0.4 });
    }
  }

  private onResize(): void {
    this.syncTrailToStore();
    this.scene.restart({});
  }
}
