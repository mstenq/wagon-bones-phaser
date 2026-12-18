// One scoreboard for the live hand preview and playback. No score calculations live here.
import { GameObjects, Scene } from 'phaser';
import { ANIM, FONTS, TRAIL, UI } from '../../game/Constants';
import type { DecimalSource } from '../../game/decimal';
import { formatMult, formatScoreComponent } from '../../game/formatScore';
import { milesFromSave } from '../../game/scoreMath';
import type { RoundSidebarOverlay } from '../../game/store/types';
import { cutRect, fitText, inset, trailText } from './trailArt';
import { prefersReducedMotion } from './buttonTheme';

const R = UI.RUN;

export class HandScore extends GameObjects.Container {
  readonly miles: GameObjects.Text;
  readonly mult: GameObjects.Text;
  readonly hand: GameObjects.Text;
  private readonly valueWidth: number;
  private readonly handWidth: number;
  private idleTitle = 'Hand score';

  constructor(scene: Scene, x: number, y: number, w: number, h: number, compact: boolean) {
    super(scene, x, y);
    const g = scene.add.graphics();
    this.add(g);
    const pad = compact ? 0 : R.COMPACT_PAD;
    if (!compact) inset(g, 0, 0, w, h);
    const headingH = Math.round(h * (compact ? 0.38 : 0.32));
    const gap = compact ? R.HAND_COMPACT_GAP : R.HAND_GAP;
    const plateW = Math.floor((w - pad * 2 - gap) / 2);
    const plateH = h - headingH - pad;
    this.handWidth = w - R.GAP * 2;
    this.valueWidth = plateW - R.GAP;
    this.hand = trailText(scene, w / 2, headingH / 2, this.idleTitle, compact ? R.FONT_LABEL : R.FONT_TITLE, {
      color: TRAIL.GOLD,
    });
    this.add(this.hand);

    const plate = (left: number, color: number, label: string) => {
      const cx = left + plateW / 2;
      const showLabel = !compact && plateH >= R.TOUCH;
      g.fillStyle(TRAIL.SHADE);
      cutRect(g, left, headingH + 3, plateW, plateH, 5);
      g.fillStyle(color);
      cutRect(g, left, headingH, plateW, plateH, 5);
      g.fillStyle(TRAIL.PAPER, 0.35).fillRect(left + 5, headingH + 1, plateW - 10, 2);
      g.fillStyle(TRAIL.INK, 0.3).fillRect(left + 4, headingH + plateH - 5, plateW - 8, 4);
      const value = trailText(
        scene,
        cx,
        headingH + plateH * (showLabel ? 0.39 : 0.5),
        '0',
        compact ? R.FONT_BODY : R.FONT_VALUE,
        { font: FONTS.NUMBER },
      );
      this.add(value);
      if (showLabel) {
        this.add(trailText(scene, cx, headingH + plateH * 0.77, label, R.FONT_SMALL, { tracking: 1.5 }));
      }
      return value;
    };
    this.miles = plate(pad, TRAIL.SKY, 'MILES');
    this.mult = plate(w - pad - plateW, TRAIL.RUST, 'MULT');
    this.add(
      trailText(scene, w / 2, headingH + plateH / 2, '×', compact ? R.FONT_BODY : R.FONT_VALUE, {
        font: FONTS.NUMBER,
        color: TRAIL.MUTED,
      }),
    );
  }

  sync(overlay: RoundSidebarOverlay | undefined | null): void {
    this.idleTitle = overlay?.title === 'READY TO ROLL' ? 'Ready to roll' : 'Hand score';
    const level = overlay?.handLevel ? '  ·  Lv. ' + overlay.handLevel : '';
    this.setHand(overlay?.handName ? overlay.handName + level : this.idleTitle);
    if (overlay?.milesBaseSave != null) this.setMiles(milesFromSave(overlay.milesBaseSave));
    if (overlay?.multSave != null) this.setMult(milesFromSave(overlay.multSave));
  }

  setHand(label = this.idleTitle): void {
    fitText(this.hand.setText(label), this.handWidth);
  }

  setMiles(value: DecimalSource): void {
    fitText(this.miles.setText(formatScoreComponent(value)), this.valueWidth);
  }

  setMult(value: DecimalSource): void {
    fitText(this.mult.setText(formatMult(value)), this.valueWidth);
  }

  pulse(label: GameObjects.Text, intense = false): void {
    if (prefersReducedMotion()) return;
    this.scene.tweens.killTweensOf(label);
    // Restart at the fitted scale even if another score event lands halfway through a pop.
    fitText(label, this.valueWidth);
    this.scene.tweens.add({
      targets: label,
      scale: label.scale * (intense ? ANIM.HUD_POP_INTENSE : ANIM.HUD_POP_SCALE),
      duration: ANIM.HUD_POP_MS,
      yoyo: true,
      ease: 'Back.easeOut',
    });
  }
}
