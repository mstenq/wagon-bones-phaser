// ─── DiceSprite ───
// Phaser Container that renders a d12 die from per-face atlas frames.
// Reads from a Die data object — no game logic here.

import * as Phaser from 'phaser';
import { GameObjects, Scene } from 'phaser';
import { Die } from '../../game/types';
import { diamond, inset, trailIcon, trailText } from './trailArt';
import { DICE, TRAIL, UI } from '../../game/Constants';
import { getGameplayPreferences } from '../../game/GameplayPreferences';
import { AuraEffectHost } from '../effects/AuraEffectHost';
import { effectPhaseFromSeed } from '../effects/context';
import { isRegistryAura } from '../effects/registry';
import { getAuraPrimary } from './AuraFX';
import { DICE_ATLAS_KEY, resolveDiceAtlasFrame } from './diceAssets';
import { getItemDisplayContext } from '../../game/displayContext';
import type { HintSegment } from '../../game/ItemsSystem';
import { buildCardTooltip } from './itemCard/itemCardTooltipRender';
import { hasPinnedCardTooltip } from './itemCard/cardTooltipRegistry';
import diceEnhancements from '../../data/dice_enhancements';
import diceAuras from '../../data/dice_auras';
import { getDiceStickerById } from '../../data/dice_stickers';

// Lookup maps for descriptions
const ENHANCEMENT_INFO = new Map(diceEnhancements.map((e) => [e.id, e]));
const AURA_INFO = new Map(diceAuras.map((a) => [a.id, a]));

const DICE_SIZE = DICE.SIZE;
const SELECTED_STROKE = DICE.SELECTED_STROKE;
const FORCED_STROKE = DICE.FORCED_STROKE;

function setOrbitPosition(obj: GameObjects.Components.Transform, angleRad: number): void {
  const r = DICE.STICKER_ORBIT_RADIUS;
  obj.setPosition(Math.cos(angleRad) * r, Math.sin(angleRad) * r);
}

function setStickerOrbitOrientation(image: GameObjects.Image, stickerId: Die['sticker'], angleRad: number): void {
  if (stickerId === 'red_bullet') {
    // Keep the bullet tangent to the orbit path so it appears to "fly" around the die.
    image.setRotation(angleRad + Math.PI / 2 + Phaser.Math.DegToRad(45));
    return;
  }
  image.setRotation(0);
}

const BONUS_MILES_BADGE_FILL = 0x55aaff;

function createBonusMilesBadge(scene: Scene, amount: number): GameObjects.Container {
  const badge = scene.add.container(0, 0);
  const radius = DICE.BONUS_MILES_BADGE_SIZE / 2;
  const circle = scene.add.graphics();
  circle.fillStyle(BONUS_MILES_BADGE_FILL, 1);
  circle.lineStyle(1, 0x000000, 0.55);
  circle.fillCircle(0, 0, radius);
  circle.strokeCircle(0, 0, radius);

  const digits = `${amount}`;
  const fontSize = digits.length >= 3 ? DICE.BONUS_MILES_BADGE_FONT_SIZE - 3 : DICE.BONUS_MILES_BADGE_FONT_SIZE;
  const label = scene.add
    .text(0, 0, digits, {
      fontFamily: 'Arial',
      fontSize: `${fontSize}px`,
      color: '#ffffff',
      fontStyle: 'bold',
    })
    .setOrigin(0.5, 0.5);

  badge.add([circle, label]);
  badge.setDepth(9);
  return badge;
}

export type DiceScorePresentation = 'none' | 'filler';

export class DiceSprite extends GameObjects.Container {
  static suppressTooltips = false;
  private static readonly instances = new Set<DiceSprite>();

  /** Re-apply sticker layout after the stationary/orbit preference changes */
  static applyStickerPreferenceToAll(): void {
    for (const sprite of DiceSprite.instances) {
      if (sprite.active && sprite.scene) sprite.redraw();
    }
  }
  private dieImage: GameObjects.Image;
  private dieShadow?: GameObjects.Image;
  private selectionGfx: GameObjects.Graphics;
  private stickerImage: GameObjects.Image | null = null;
  private bonusMilesBadge: GameObjects.Container | null = null;
  private orbitAngle = { rad: 0 };
  private orbitTween: Phaser.Tweens.Tween | null = null;
  /** Per-sprite orbit params so redraw does not re-sync every die */
  private orbitPhaseRad: number | null = null;
  private orbitDurationMs: number | null = null;
  private auraLabel: GameObjects.Text | null = null;
  private tooltip: GameObjects.Container | null = null;
  private effectHost: AuraEffectHost | null = null;
  private catalogAuraRing: GameObjects.Graphics | null = null;
  private _dieData: Die;
  private _selected: boolean = false;
  private _rerollLocked: boolean = false;
  private _showSelectedStroke: boolean = false;
  private rerollLockLabel: GameObjects.Image | null = null;
  private _forced: boolean = false;
  _disabled: boolean = false;
  private disabledOverlay: GameObjects.Graphics;
  private _showAuraLabel: boolean = false;
  private _catalogPreview: boolean = false;

  constructor(
    scene: Scene,
    x: number,
    y: number,
    dieData: Die,
    options?: { showAuraLabel?: boolean; showSelectedStroke?: boolean; catalogPreview?: boolean },
  ) {
    super(scene, x, y);
    this._dieData = dieData;
    this._showAuraLabel = options?.showAuraLabel ?? false;
    this._showSelectedStroke = options?.showSelectedStroke ?? false;
    this._catalogPreview = options?.catalogPreview ?? false;

    if (scene.scene.key === 'Game' && !this._catalogPreview) {
      this.dieShadow = scene.add.image(0, UI.RUN.DIE_SHADOW_Y, DICE_ATLAS_KEY, 'standard-01.png');
      this.dieShadow.setTint(TRAIL.SHADE).setAlpha(UI.CARD_SHADOW_ALPHA);
      this.add(this.dieShadow);
    }
    this.dieImage = scene.add.image(0, 0, DICE_ATLAS_KEY, 'standard-01.png').setOrigin(0.5, 0.5);
    this.selectionGfx = scene.add.graphics();
    this.disabledOverlay = scene.add.graphics();
    this.add([this.dieImage, this.selectionGfx, this.disabledOverlay]);

    this.setSize(DICE_SIZE, DICE_SIZE);
    // Container origin is 0.5 — InputManager adds displayOriginX/Y before hit tests,
    // so (0,0,w,h) aligns with the visually centered die, not (-half,-half,w,h).
    this.setInteractive(new Phaser.Geom.Rectangle(0, 0, DICE_SIZE, DICE_SIZE), Phaser.Geom.Rectangle.Contains);

    this.redraw();
    this.drawAuraFX();

    this.on('pointerover', this.showTooltip, this);
    this.on('pointerout', this.hideTooltip, this);

    scene.add.existing(this);
    DiceSprite.instances.add(this);
  }

  get dieData(): Die {
    return this._dieData;
  }

  get selected(): boolean {
    return this._selected;
  }

  setDieData(data: Die): void {
    this._dieData = data;
    this.redraw();
    this.drawAuraFX();
  }

  setSelected(selected: boolean): void {
    this._selected = selected;
    this.redraw();
  }

  setShowSelectedStroke(show: boolean): void {
    this._showSelectedStroke = show;
    this.redraw();
  }

  setRerollLocked(locked: boolean): void {
    this._rerollLocked = locked;
    this.drawRerollLockLabel();
  }

  get rerollLocked(): boolean {
    return this._rerollLocked;
  }

  setForced(forced: boolean): void {
    this._forced = forced;
    this._selected = forced;
    this.redraw();
  }

  /** Score line: full opacity for hand dice, dimmed for non-scoring kickers */
  setScorePresentation(presentation: DiceScorePresentation): void {
    this.setAlpha(presentation === 'filler' ? UI.DICE_SCORE_FILLER_ALPHA : 1);
  }

  get forced(): boolean {
    return this._forced;
  }

  setDisabled(disabled: boolean): void {
    this._disabled = disabled;
    this.setAlpha(disabled ? 0.55 : 1);
    this.drawDisabledOverlay();
  }

  private drawDisabledOverlay(): void {
    this.disabledOverlay.clear();
    if (!this._disabled) return;
    const r = DICE_SIZE / 2 - 2;
    this.disabledOverlay.lineStyle(4, 0xcc2222, 1);
    this.disabledOverlay.lineBetween(-r, -r, r, r);
    this.disabledOverlay.lineBetween(r, -r, -r, r);
    this.disabledOverlay.setDepth(10);
  }

  toggleSelected(): void {
    this.setSelected(!this._selected);
  }

  private redraw(): void {
    const frame = resolveDiceAtlasFrame(this.scene, this._dieData);
    this.dieImage.setTexture(DICE_ATLAS_KEY, frame);
    this.dieShadow?.setFrame(frame).setDisplaySize(DICE_SIZE, DICE_SIZE);
    this.dieImage.setDisplaySize(DICE_SIZE, DICE_SIZE);
    this.dieImage.clearTint();

    this.drawSelectionStroke();
    this.drawRerollLockLabel();
    this.drawOrbitDecorations();
  }

  private hasOrbitSticker(): boolean {
    if (!this._dieData.sticker || !this.scene) return false;
    return this.scene.textures.exists(`sticker_${this._dieData.sticker}`);
  }

  private bonusMilesAmount(): number {
    return this._dieData.bonusMiles ?? 0;
  }

  private hasOrbitDecorations(): boolean {
    return this.hasOrbitSticker() || this.bonusMilesAmount() > 0;
  }

  private drawOrbitDecorations(): void {
    this.clearOrbitDecorations();
    if (!this.hasOrbitDecorations()) return;

    const hasSticker = this.hasOrbitSticker();
    const bonusMiles = this.bonusMilesAmount();
    const hasBonus = bonusMiles > 0;

    if (hasSticker) {
      const textureKey = `sticker_${this._dieData.sticker}`;
      this.stickerImage = this.scene.add.image(0, 0, textureKey).setOrigin(0.5, 0.5);
      const maxDim = Math.max(this.stickerImage.width, this.stickerImage.height);
      this.stickerImage.setScale(DICE.STICKER_SIZE / maxDim);
      this.stickerImage.setDepth(8);
      this.add(this.stickerImage);
    }

    if (hasBonus) {
      this.bonusMilesBadge = createBonusMilesBadge(this.scene, bonusMiles);
      this.add(this.bonusMilesBadge);
    }

    if (this.stickerImage) this.bringToTop(this.stickerImage);
    if (this.bonusMilesBadge) this.bringToTop(this.bonusMilesBadge);

    if (getGameplayPreferences().stationaryStickers) {
      this.applyStationaryOrbitDecorations(hasSticker, hasBonus);
      return;
    }

    if (this.orbitPhaseRad === null) {
      this.orbitPhaseRad = Phaser.Math.FloatBetween(0, Math.PI * 2);
      this.orbitDurationMs = DICE.STICKER_ORBIT_DURATION_MS * Phaser.Math.FloatBetween(0.88, 1.14);
    }
    const phase = this.orbitPhaseRad;
    this.orbitAngle.rad = phase;
    this.applyOrbitingDecorations(phase, hasSticker, hasBonus);

    const endRad = phase + Math.PI * 2;
    this.orbitTween = this.scene.tweens.add({
      targets: this.orbitAngle,
      rad: endRad,
      duration: this.orbitDurationMs!,
      repeat: -1,
      ease: 'Linear',
      onUpdate: () => {
        this.applyOrbitingDecorations(this.orbitAngle.rad, hasSticker, hasBonus);
      },
    });
  }

  private applyStationaryOrbitDecorations(hasSticker: boolean, hasBonus: boolean): void {
    if (hasSticker && this.stickerImage) {
      this.stickerImage.setPosition(DICE.STICKER_OFFSET, DICE.STICKER_OFFSET);
    }
    if (hasBonus && this.bonusMilesBadge) {
      if (hasSticker) {
        this.bonusMilesBadge.setPosition(-DICE.STICKER_OFFSET, -DICE.STICKER_OFFSET);
      } else {
        this.bonusMilesBadge.setPosition(DICE.STICKER_OFFSET, DICE.STICKER_OFFSET);
      }
      this.bonusMilesBadge.setRotation(0);
    }
  }

  private applyOrbitingDecorations(angleRad: number, hasSticker: boolean, hasBonus: boolean): void {
    if (hasSticker && this.stickerImage) {
      setOrbitPosition(this.stickerImage, angleRad);
      setStickerOrbitOrientation(this.stickerImage, this._dieData.sticker, angleRad);
    }
    if (hasBonus && this.bonusMilesBadge) {
      const bonusAngle = angleRad + (hasSticker ? Math.PI : 0);
      setOrbitPosition(this.bonusMilesBadge, bonusAngle);
      this.bonusMilesBadge.setRotation(0);
    }
  }

  private clearOrbitDecorations(): void {
    if (this.orbitTween) {
      this.orbitTween.destroy();
      this.orbitTween = null;
    }
    if (this.stickerImage) {
      this.stickerImage.destroy();
      this.stickerImage = null;
    }
    if (this.bonusMilesBadge) {
      this.bonusMilesBadge.destroy();
      this.bonusMilesBadge = null;
    }
    if (!this.hasOrbitDecorations()) {
      this.orbitPhaseRad = null;
      this.orbitDurationMs = null;
    }
  }

  private drawSelectionStroke(): void {
    this.selectionGfx.clear();
    if (this.dieShadow && this._selected && !this._forced && !this._showSelectedStroke) {
      const pinY = DICE_SIZE / 2 + UI.RUN.SELECTED_PIN_SIZE;
      this.selectionGfx.fillStyle(TRAIL.INK);
      diamond(this.selectionGfx, 0, pinY, UI.RUN.SELECTED_PIN_SIZE + 2);
      this.selectionGfx.fillStyle(TRAIL.LIGHT);
      diamond(this.selectionGfx, 0, pinY, UI.RUN.SELECTED_PIN_SIZE);
    }
    if (!this._forced && !(this._selected && this._showSelectedStroke)) return;

    const strokeColor = this._forced ? FORCED_STROKE : SELECTED_STROKE;
    const strokeWidth = 3;
    const radius = DICE_SIZE / 2 - strokeWidth / 2;
    this.selectionGfx.lineStyle(strokeWidth, strokeColor, 1);
    this.selectionGfx.strokeCircle(0, 0, radius);
  }

  private drawRerollLockLabel(): void {
    if (this.rerollLockLabel) {
      this.rerollLockLabel.destroy();
      this.rerollLockLabel = null;
    }
    if (!this._rerollLocked) return;

    this.rerollLockLabel = trailIcon(this.scene, 'lock', 0, UI.RUN.LOCK_Y, UI.RUN.LOCK_SIZE);
    this.rerollLockLabel.setDepth(12);
    this.add(this.rerollLockLabel);
  }

  private clearAuraFX(): void {
    if (this.effectHost) {
      this.effectHost.destroy();
      this.effectHost = null;
    }
    if (this.catalogAuraRing) {
      this.catalogAuraRing.destroy();
      this.catalogAuraRing = null;
    }
  }

  /** Static ring for catalog grids — avoids art filters and ADD particles over neighbor labels. */
  private drawCatalogAuraIndicator(color: number): void {
    const ring = this.scene.add.graphics();
    ring.lineStyle(2, color, 0.55);
    ring.strokeCircle(0, 0, DICE_SIZE / 2 - 1);
    ring.setDepth(-1);
    this.add(ring);
    this.catalogAuraRing = ring;
  }

  private drawAuraFX(): void {
    if (this.auraLabel) {
      this.auraLabel.destroy();
      this.auraLabel = null;
    }
    this.clearAuraFX();

    const aura = this._dieData.aura;
    if (!aura) return;

    const half = DICE_SIZE / 2;
    const color = getAuraPrimary(aura);
    const info = AURA_INFO.get(aura);

    if (this._catalogPreview) {
      this.drawCatalogAuraIndicator(color);
      return;
    }

    if (isRegistryAura(aura)) {
      this.effectHost = new AuraEffectHost({
        scene: this.scene,
        parent: this,
        effectId: aura,
        hostKind: 'die',
        width: DICE_SIZE,
        height: DICE_SIZE,
        phase: effectPhaseFromSeed(this._dieData.id),
        getArtImage: () => this.dieImage,
      });
      this.effectHost.bindPointer(this);
    }

    if (info && this._showAuraLabel) {
      this.auraLabel = this.scene.add
        .text(0, half + 16, info.name, {
          fontFamily: 'Arial',
          fontSize: '12px',
          color: '#' + color.toString(16).padStart(6, '0'),
          align: 'center',
        })
        .setOrigin(0.5, 0);
      this.add(this.auraLabel);
    }
  }

  /** Keep scene-root tooltip aligned when the die moves (e.g. select lift tween). */
  syncTooltipPosition(): void {
    if (!this.tooltip) return;
    const matrix = this.getWorldTransformMatrix();
    this.positionTooltipAtWorld(matrix.tx, matrix.ty);
  }

  private showTooltip(): void {
    if (this.tooltip || DiceSprite.suppressTooltips || hasPinnedCardTooltip(this.scene)) return;
    const die = this._dieData;
    const enhancement = die.enhancement ? ENHANCEMENT_INFO.get(die.enhancement) : null;
    const aura = die.aura ? AURA_INFO.get(die.aura) : null;
    const sticker = die.sticker ? getDiceStickerById(die.sticker) : null;
    const name = enhancement ? enhancement.name + ' Die' : 'Standard Die';
    const rows: HintSegment[][] = [];
    if (enhancement) rows.push([{ text: enhancement.description, style: 'text' }]);
    if (aura)
      rows.push([
        { text: aura.name + ' Aura', style: 'condition' },
        { text: aura.description, style: 'text' },
      ]);
    if (sticker) {
      rows.push([{ text: sticker.name, style: 'condition' }]);
      const effect = sticker.tooltip?.(getItemDisplayContext());
      if (effect) rows.push(...effect);
      else rows.push([{ text: sticker.description, style: 'text' }]);
    }
    if (die.bonusMiles > 0) rows.push([{ text: '+' + die.bonusMiles + ' bonus miles', style: 'miles' }]);

    this.tooltip = rows.length
      ? buildCardTooltip(this.scene, { id: die.id, name }, { hint: [], tooltip: rows }, null, null)
      : this.standardLabel(name);
    this.tooltip.setDepth(UI.CARD_TOOLTIP_DEPTH);
    this.syncTooltipPosition();
  }

  private standardLabel(name: string): GameObjects.Container {
    const label = trailText(this.scene, 0, 0, name, UI.RUN.FONT_BODY);
    const width = label.width + UI.CARD_TIP.PAD * 2;
    const height = label.height + UI.CARD_TIP.NOTE_PAD * 2;
    const bg = this.scene.add.graphics();
    inset(bg, 0, 0, width, height, TRAIL.INK, TRAIL.BRASS);
    const root = this.scene.add.container().setSize(width, height);
    root.add([bg, label.setPosition(width / 2, height / 2)]);
    return root;
  }

  private positionTooltipAtWorld(worldX: number, worldY: number): void {
    if (!this.tooltip) return;
    const { displayWidth: w, displayHeight: h } = this.tooltip;
    const { width, height } = this.scene.scale;
    const margin = UI.ACTION_TAB_SCREEN_MARGIN;
    const offset = this.displayHeight / 2 + UI.CARD_TOOLTIP_PAD;
    const x = Phaser.Math.Clamp(worldX - w / 2, margin, width - margin - w);
    const above = worldY - offset - h;
    const y = above >= margin ? above : Math.min(worldY + offset, height - h - margin);
    this.tooltip.setPosition(Math.round(x), Math.round(y));
  }

  private hideTooltip(): void {
    if (this.tooltip) {
      this.tooltip.destroy();
      this.tooltip = null;
    }
  }

  destroy(fromScene?: boolean): void {
    if (!this.scene) return;
    DiceSprite.instances.delete(this);
    this.hideTooltip();
    if (this.rerollLockLabel) {
      this.rerollLockLabel.destroy();
      this.rerollLockLabel = null;
    }
    this.clearOrbitDecorations();
    this.clearAuraFX();
    super.destroy(fromScene);
  }
}
