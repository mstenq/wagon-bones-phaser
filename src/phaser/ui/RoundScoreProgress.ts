// The progress track keeps the same stacked-lap semantics at every screen size.
import { GameObjects, Scene, type Tweens } from 'phaser';
import { ANIM, FONTS, TRAIL, UI } from '../../game/Constants';
import { D, type DecimalSource } from '../../game/decimal';
import { formatScore } from '../../game/formatScore';
import { getScoreProgressTierColor, getStackedProgressLayers } from './roundScoreProgressMath';
import { fitText, trailIcon, trailText } from './trailArt';
import { prefersReducedMotion } from './buttonTheme';

const R = UI.RUN;

export class RoundScoreProgress extends GameObjects.Container {
  private readonly label: GameObjects.Text;
  private readonly wagon: GameObjects.Image;
  private readonly track: GameObjects.Graphics;
  private readonly fill: GameObjects.Graphics;
  private readonly trackW: number;
  private readonly trackY: number;
  private readonly trackH: number;
  private readonly inset: number;
  private displayedScore = D(0);
  private targetMiles = D(0);
  private animateTween: Tweens.Tween | null = null;

  constructor(scene: Scene, x: number, y: number, w: number, h: number, compact: boolean) {
    super(scene, x, y);
    const wagonSize = compact ? R.METER_MOBILE_ICON : R.METER_ICON;
    const postSize = compact ? R.MINI_ICON : R.METER_FLAG;
    this.inset = Math.round(wagonSize / 2);
    this.trackW = w - this.inset * 2;
    this.trackH = compact ? R.MOBILE_GAP : R.METER_H;
    this.trackY = h - this.trackH - R.MOBILE_GAP;
    this.track = scene.add.graphics();
    this.fill = scene.add.graphics();
    this.track
      .fillStyle(TRAIL.EDGE)
      .fillRoundedRect(this.inset - 3, this.trackY - 2, this.trackW + 6, this.trackH + 5, 3);
    this.track
      .fillStyle(TRAIL.SHADE)
      .fillRoundedRect(this.inset - 3, this.trackY - 3, this.trackW + 6, this.trackH + 5, 3);
    const fontSize = compact ? R.FONT_BODY : R.FONT_VALUE;
    this.label = trailText(scene, w / 2, Math.floor(h / 4), '', fontSize, { font: FONTS.NUMBER });
    this.wagon = trailIcon(scene, 'wagon', this.inset, this.trackY - wagonSize / 3, wagonSize);
    const post = trailIcon(scene, 'post', w - postSize / 2, this.trackY - postSize / 3, postSize);
    this.add([this.track, this.fill, post, this.wagon, this.label]);
  }

  setInstant(score: DecimalSource, target: DecimalSource): void {
    this.killAnimation();
    this.displayedScore = D(score);
    this.targetMiles = D(target);
    this.draw();
  }

  setTarget(target: DecimalSource): void {
    if (this.targetMiles.eq(target)) return;
    this.targetMiles = D(target);
    this.draw();
  }

  animateTo(score: DecimalSource, target: DecimalSource): void {
    this.killAnimation();
    const from = this.displayedScore;
    const delta = D(score).minus(from);
    this.targetMiles = D(target);
    const duration = UI.SCORE_PROGRESS_ANIM_MS;
    const rate = UI.SCORE_PROGRESS_LEVELUP_SEC / (duration / 1000);
    this.scene.sound.play('sfx_level_up', { volume: 0.45, rate });
    const proxy = { t: 0 };
    const reduced = prefersReducedMotion();
    this.animateTween = this.scene.tweens.add({
      targets: proxy,
      t: 1,
      duration,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        this.displayedScore = from.plus(delta.times(proxy.t));
        this.draw();
        if (!reduced) this.wagon.angle = Math.sin(proxy.t * Math.PI * 12) * 5;
      },
      onComplete: () => {
        this.animateTween = null;
        this.displayedScore = D(score);
        this.wagon.angle = 0;
        this.draw();
        if (!reduced) {
          this.scene.tweens.add({
            targets: this.label,
            scale: this.label.scale * ANIM.HUD_POP_SCALE,
            duration: ANIM.HUD_POP_MS,
            yoyo: true,
            ease: 'Back.easeOut',
          });
        }
      },
    });
  }

  destroy(fromScene?: boolean): void {
    this.killAnimation();
    super.destroy(fromScene);
  }

  private killAnimation(): void {
    if (!this.animateTween) return;
    this.animateTween.stop();
    this.animateTween = null;
    this.wagon.angle = 0;
    this.scene.sound.stopByKey('sfx_level_up');
  }

  private draw(): void {
    const { layers, tierFill, multiplierLabel } = getStackedProgressLayers(this.displayedScore, this.targetMiles);
    const lap = multiplierLabel == null ? '' : '  ×' + multiplierLabel;
    const label = formatScore(this.displayedScore) + ' / ' + formatScore(this.targetMiles) + ' mi' + lap;
    if (this.label.text !== label) fitText(this.label.setText(label), this.trackW);
    const g = this.fill.clear();
    for (const layer of layers) {
      const width = Math.round(layer.fill * this.trackW);
      if (!width) continue;
      g.fillStyle(getScoreProgressTierColor(layer.tierIndex));
      g.fillRect(this.inset, this.trackY, width, this.trackH);
      g.fillStyle(TRAIL.PAPER, 0.55).fillRect(this.inset, this.trackY, width, 2);
    }
    for (let i = 1; i < 10; i++) {
      const x = this.inset + Math.round((i * this.trackW) / 10);
      g.fillStyle(TRAIL.PAPER, 0.3).fillRect(x, this.trackY, 1, this.trackH);
    }
    this.wagon.x = this.inset + this.trackW * tierFill;
  }
}
