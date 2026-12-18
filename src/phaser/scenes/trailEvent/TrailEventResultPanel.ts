import type { Scene } from 'phaser';
import type { TrailEventDef, TrailEventEffect, TrailEventResult } from '../../../game/facade/trail';
import { gameFacade } from '../../../game/facade';
import { filterEquipmentEligibleForTrailSacrifice } from '../../../game/TrailEventsSystem';
import type { EquipmentInstance } from '../../../game/ItemsSystem';
import type { Die } from '../../../game/types';
import { getEquipmentDefById } from '../../../game/equipmentCatalog';
import { resolveEquipmentList } from '../../../game/store/resolve';
import { ANIM, DICE, TRAIL, UI } from '../../../game/Constants';
import { Button } from '../../ui/Button';
import { DiceSprite } from '../../ui/DiceSprite';
import { getDiceGroupDisplayLabel, groupDiceByVisualIdentity } from '../../ui/diceGrouping';
import type { LayoutResult } from '../../ui/SceneLayout';
import { encounterArea } from './encounter';
import { centerX, centerY, frame, heading, paragraph, printImage, sign } from '../../ui/frontier';
import { trailText } from '../../ui/trailArt';
import { prefersReducedMotion } from '../../ui/buttonTheme';
import { createScrollableViewport, type ScrollableViewportHandle } from '../../ui/ScrollableViewport';
import { TRAIL_EVENTS_ATLAS_KEY, trailEventAtlasFrame } from '../../../game/trailEventAssets';

const E = UI.ENCOUNTER;
const R = UI.RUN;
const F = UI.FRONTIER;

export type TrailEventEffectLine = { text: string; color: string; negative: boolean };

export type TrailEventResultPanelDeps = {
  scene: Scene;
  shellLayout: LayoutResult | null;
  formatEffect: (
    effect: TrailEventEffect,
    negated: boolean,
    enhancedDiceBeforeCount?: number,
    equipmentBeforeCount?: number,
  ) => TrailEventEffectLine | null;
  showEquipmentPicker: (count: number, equipmentOwnedBeforeChoice: EquipmentInstance[], onComplete: () => void) => void;
  animateDiceLoss: (lostDice: Die[], cx: number, cy: number) => void;
  playSound: (key: string) => void;
  onProceed: () => void;
};

interface GainedDiceFlyTarget {
  sprite: DiceSprite;
  count: number;
}

export type TrailEventResultShowOptions = {
  event: TrailEventDef;
  result: TrailEventResult;
  layout: Pick<LayoutResult, 'contentCX' | 'contentTop' | 'contentBottom' | 'contentW'>;
  gainedDice: Die[];
  lostDice: Die[];
  enhancedDiceBeforeCount: number;
  equipmentBeforeResolve: EquipmentInstance[];
  sacrifices: string[];
  /** Reload after resolve — skip entry/loss animations and show panel immediately. */
  restored?: boolean;
};

export class TrailEventResultPanel {
  private container: Phaser.GameObjects.Container | null = null;
  private viewport?: ScrollableViewportHandle;
  private continueBtn: Button | null = null;
  private continueInProgress = false;
  private gainedDiceFlyTargets: GainedDiceFlyTarget[] = [];

  constructor(private readonly deps: TrailEventResultPanelDeps) {}

  destroy(): void {
    this.viewport?.destroy();
    this.viewport = undefined;
    this.continueBtn?.destroy();
    this.continueBtn = null;
    this.gainedDiceFlyTargets = [];
    this.container?.destroy();
    this.container = null;
    this.continueInProgress = false;
  }

  show(options: TrailEventResultShowOptions): void {
    this.destroy();

    const { scene } = this.deps;
    const {
      event,
      result,
      layout,
      gainedDice,
      lostDice,
      enhancedDiceBeforeCount,
      equipmentBeforeResolve,
      sacrifices,
      restored = false,
    } = options;
    const equipmentBeforeCount = equipmentBeforeResolve.length;
    const room = encounterArea(layout);
    const root = scene.add.container();
    this.container = root;
    const compact = room.h < E.SHORT_H;
    const split = room.w >= E.WIDE && room.h >= E.SPLIT_H;
    const animated = !restored && !prefersReducedMotion();
    const pad = compact ? R.COMPACT_PAD : E.RESULT_PAD;
    const gap = compact ? F.RIM : E.EFFECT_GAP;
    const width = Math.min(room.w, split ? E.MAX_W : E.DETAIL_W);
    const bodyW = split ? Math.round(width * E.CONTENT_FRACTION) : width;
    const textW = bodyW - pad * 2 - R.GAP;
    const lineSize = compact ? F.SMALL : F.BODY;
    const equipment = resolveEquipmentList();
    const shieldEquip = equipment.find((e) => e.def.id === 'saint_elmos_shield');
    const repairKitEquip = gameFacade.trail.findTrailRepairKit();
    const negatesNegatives = result.negatedNegativeEffects ?? false;

    const effectLines: TrailEventEffectLine[] = [];
    for (const effect of result.effects) {
      const negated = gameFacade.trail.isNegativeEffect(effect) && negatesNegatives;
      const line = this.deps.formatEffect(effect, negated, enhancedDiceBeforeCount, equipmentBeforeCount);
      if (!line) continue;
      if (effect.type === 'LOSE_EQUIPMENT_CHOICE' && sacrifices.length) {
        const names = sacrifices.map((id) => getEquipmentDefById(id)?.name ?? 'equipment');
        line.text = 'Sacrificed ' + names.join(', ') + '.';
      }
      effectLines.push(line);
    }
    if (effectLines.length === 0) {
      effectLines.push({ text: 'Nothing happens.', color: TRAIL.MUTED, negative: false });
    }

    const hadNegatedNegative = result.effects.some((e) => gameFacade.trail.isNegativeEffect(e) && negatesNegatives);
    let protectionText: string | null = null;
    if (hadNegatedNegative) {
      if (result.negationSource === 'omen_stone') {
        protectionText = 'Good Omen prevents the bad outcome!';
      } else if (result.negationSource === 'saint_elmos_shield' && shieldEquip) {
        protectionText = `${shieldEquip.def.name} protects you!`;
      } else if (result.negationSource === 'trail_repair_kit' && repairKitEquip) {
        const xm = repairKitEquip.state.xMult ?? 1;
        protectionText = `${repairKitEquip.def.name} patches the trail (x${xm.toFixed(2)})`;
      }
    }
    const body = scene.add.container();
    let y = 0;
    const textLine = (text: string, color: string, shake = false) => {
      const line = paragraph(scene, 0, y, textW, text, lineSize, color);
      body.add(line);
      y += line.displayHeight + gap;
      if (shake && animated)
        scene.tweens.add({
          targets: line,
          x: F.RIM,
          duration: ANIM.RECEIPT_STAGGER,
          yoyo: true,
          repeat: 2,
          delay: ANIM.RESULT_OPEN,
        });
    };
    if (protectionText) textLine(protectionText, TRAIL.GOLD);
    if (result.message) textLine(result.message, TRAIL.TEXT);
    for (const line of effectLines) textLine(line.text, line.color, line.negative && !negatesNegatives);
    y = this.renderDice(body, gainedDice, y, textW, compact, animated);
    const titleH = compact ? F.ROW : E.TITLE_H;
    const navH = R.TOUCH + gap;
    const fixed = titleH + navH + pad * 2 + gap;
    const contentH = y + fixed;
    const maxHeight = Math.min(room.h, split ? E.WIDE_H : E.DETAIL_H);
    const artH = split ? 0 : Math.max(0, Math.min(E.ART_H, maxHeight - contentH));
    const hasArt = split || artH >= E.MINI_HEADER_H;
    const headerArt = hasArt ? artH : 0;
    const h = split ? maxHeight : Math.min(maxHeight, contentH + headerArt);
    const x = Math.round(centerX(room) - width / 2),
      top = Math.round(centerY(room) - h / 2);
    const cx = Math.round(x + width - bodyW / 2);
    root.add(frame(scene.add.graphics(), { x, y: top, w: width, h }, TRAIL.WALNUT, TRAIL.BRASS, false));
    const asset = trailEventAtlasFrame(event.id);
    if (hasArt && scene.textures.get(TRAIL_EVENTS_ATLAS_KEY).has(asset)) {
      const a = {
        x: x + E.ART_PAD,
        y: top + E.ART_PAD,
        w: (split ? width - bodyW : width) - 2 * E.ART_PAD,
        h: (split ? h : headerArt) - 2 * E.ART_PAD,
      };
      root.add(printImage(scene.add.image(0, 0, TRAIL_EVENTS_ATLAS_KEY, asset), a));
    }
    const lineH = Math.min(y, h - fixed - headerArt);
    const excess = Math.max(0, h - fixed - y - headerArt);
    const titleY = top + headerArt + pad + excess / 2;
    root.add(heading(scene, cx, titleY + titleH / 2, textW, event.name, compact ? F.SUBHEAD : E.TITLE, TRAIL.GOLD));
    const bodyY = titleY + titleH + gap;
    if (y > lineH) {
      this.viewport = createScrollableViewport({
        scene,
        x: cx - (textW + R.GAP) / 2,
        y: bodyY,
        width: textW + R.GAP,
        height: lineH,
        indicator: true,
      });
      this.viewport.setContentHeight(y);
      this.viewport.content.add(body);
      root.add(this.viewport.root);
    } else root.add(body.setPosition(cx, bodyY));

    if (!restored) {
      if (lostDice.length) this.deps.animateDiceLoss(lostDice, centerX(room), centerY(room));
      const negative = result.effects.some((e) => gameFacade.trail.isNegativeEffect(e));
      if (negative && !negatesNegatives) this.deps.playSound('sfx_negative');
      else if (result.effects.some((e) => !gameFacade.trail.isNegativeEffect(e))) this.deps.playSound('sfx_coin');
    }
    if (animated) scene.tweens.add({ targets: root.setAlpha(0), alpha: 1, duration: ANIM.RESULT_OPEN, ease: 'Power2' });

    const loss = result.effects.find((e) => e.type === 'LOSE_EQUIPMENT_CHOICE' && !negatesNegatives);
    const eligible = filterEquipmentEligibleForTrailSacrifice(equipmentBeforeResolve, equipment).some(
      (e) => !gameFacade.trail.isEquipmentCursed(e),
    );
    const showContinue = () => {
      if (!this.container?.scene) return;
      const w = Math.min(UI.RESULTS.BUTTON_W, bodyW - 2 * pad);
      this.continueBtn = sign(
        scene,
        { x: cx - w / 2, y: top + h - pad - R.TOUCH, w, h: R.TOUCH },
        'Continue',
        'primary',
        () => this.onContinue(),
        'arrow',
      );
    };
    const ready = () => {
      if (!this.container?.scene) return;
      if (loss && eligible && sacrifices.length < (loss.count ?? 1))
        this.deps.showEquipmentPicker(loss.count ?? 1, equipmentBeforeResolve, showContinue);
      else showContinue();
    };
    if (animated) scene.time.delayedCall(ANIM.RESULT_CONTINUE, ready);
    else ready();
  }

  private renderDice(
    parent: Phaser.GameObjects.Container,
    dice: Die[],
    top: number,
    width: number,
    compact: boolean,
    animated: boolean,
  ): number {
    if (!dice.length) return top;
    const groups = groupDiceByVisualIdentity(dice);
    const { scene } = this.deps;
    const cols = Math.min(groups.length, E.MAX_DICE);
    const pitch = Math.min(E.DIE_CELL, width / cols);
    const size = Math.min(compact ? E.SMALL_DIE : E.DIE_SIZE, pitch - R.MOBILE_GAP);
    const height = size + E.EFFECT_H + E.EFFECT_GAP;
    for (const [i, group] of groups.entries()) {
      const row = Math.floor(i / cols);
      const count = Math.min(cols, groups.length - row * cols);
      const x = ((i % cols) - (count - 1) / 2) * pitch;
      const y = top + size / 2 + row * height + F.RIM;
      const sprite = new DiceSprite(scene, x, y, group.representative);
      const label = trailText(
        scene,
        x,
        y + size / 2 + E.EFFECT_H / 2,
        getDiceGroupDisplayLabel(group.representative, group.dice.length),
        F.DICE_LABEL,
        { color: TRAIL.MUTED, maxWidth: pitch - F.RIM },
      );
      parent.add([sprite, label]);
      this.gainedDiceFlyTargets.push({ sprite, count: group.dice.length });
      const scale = size / DICE.SIZE;
      if (animated)
        scene.tweens.add({
          targets: sprite.setScale(0),
          scale,
          duration: ANIM.SIGN_IN,
          delay: i * ANIM.RECEIPT_STAGGER,
          ease: 'Back.easeOut',
        });
      else sprite.setScale(scale);
    }
    return top + height * Math.ceil(groups.length / cols);
  }

  onContinue(): void {
    if (this.continueInProgress) return;
    this.continueInProgress = true;
    this.continueBtn?.setEnabled(false);

    if (this.gainedDiceFlyTargets.length === 0 || prefersReducedMotion()) {
      this.deps.onProceed();
      return;
    }

    if (this.container) {
      this.deps.scene.tweens.add({
        targets: this.container,
        alpha: 0,
        duration: 200,
        ease: 'Power2',
      });
    }

    const pouchCenter = this.getPouchCenter();
    let flyIndex = 0;
    let completed = 0;
    let totalFlies = 0;
    for (const target of this.gainedDiceFlyTargets) {
      totalFlies += target.count;
    }

    const onFlyComplete = (sprite: DiceSprite) => {
      sprite.destroy();
      completed++;
      if (completed === totalFlies) {
        this.deps.playSound('sfx_coin');
        this.destroy();
        this.deps.onProceed();
      }
    };

    for (const target of this.gainedDiceFlyTargets) {
      const worldStart = this.detachSpriteToWorld(target.sprite);

      for (let i = 0; i < target.count; i++) {
        const delay = flyIndex * 120;
        flyIndex++;

        const owned = i === 0;
        const sprite = owned
          ? target.sprite
          : new DiceSprite(this.deps.scene, worldStart.x, worldStart.y, target.sprite.dieData);

        if (!owned) {
          sprite.setScale(target.sprite.scaleX);
        }

        this.deps.scene.tweens.add({
          targets: sprite,
          x: pouchCenter.x,
          y: pouchCenter.y,
          scaleX: sprite.scaleX * 0.3,
          scaleY: sprite.scaleX * 0.3,
          alpha: 0.5,
          duration: 500,
          ease: 'Power2',
          delay,
          onComplete: () => onFlyComplete(sprite),
        });
      }
    }
  }

  private detachSpriteToWorld(sprite: DiceSprite): { x: number; y: number } {
    const matrix = sprite.getWorldTransformMatrix();
    sprite.parentContainer?.remove(sprite);
    sprite.setPosition(matrix.tx, matrix.ty);
    this.deps.scene.add.existing(sprite);
    return { x: matrix.tx, y: matrix.ty };
  }

  private getPouchCenter(): { x: number; y: number } {
    const pouch = this.deps.shellLayout?.dicePouch;
    if (pouch) {
      return {
        x: pouch.x + UI.POUCH_SIZE / 2,
        y: pouch.y + UI.POUCH_SIZE / 2,
      };
    }
    const { width, height } = this.deps.scene.scale;
    return {
      x: width - UI.POUCH_MARGIN - UI.POUCH_SIZE / 2,
      y: height - UI.POUCH_MARGIN - UI.POUCH_SIZE / 2,
    };
  }
}
