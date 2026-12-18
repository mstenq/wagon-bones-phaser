// A felt-lined wooden tray. Its inner floor follows both selection lifts and the score animation.

import type { Scene } from 'phaser';
import { cutRect, rivet } from '../../ui/trailArt';
import { TRAIL, TEXTURES, UI } from '../../../game/Constants';
import {
  computeDiceRowBackdropBounds,
  type DiceRowBackdropBounds,
  type DiceRowBackdropLayout,
} from './diceRowGeometry';
import { diceRowElasticTweenProps } from './diceRowElasticTween';

const BACKDROP_DEPTH = 8;

export class DiceRowBackdrop {
  private readonly scene: Scene;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly felt: Phaser.GameObjects.TileSprite;
  private compact = false;
  private current: DiceRowBackdropBounds | null = null;
  private resizeTween: Phaser.Tweens.Tween | null = null;
  private readonly animState = { x: 0, y: 0, width: 0, height: 0 };

  constructor(scene: Scene) {
    this.scene = scene;
    this.gfx = scene.add.graphics().setDepth(BACKDROP_DEPTH);
    this.felt = scene.add
      .tileSprite(0, 0, 1, 1, TEXTURES.PANEL_GREEN)
      .setOrigin(0)
      .setDepth(BACKDROP_DEPTH)
      .setAlpha(UI.RUN.FELT_TEX_ALPHA);
    this.hide();
  }

  sync(config: DiceRowBackdropLayout, immediate = false): void {
    if (config.diceCount <= 0) {
      this.hide();
      return;
    }

    this.compact = config.diceScale < 1;
    const target = computeDiceRowBackdropBounds(config);
    this.gfx.setVisible(true);

    if (!this.current || immediate) {
      this.stopTween();
      this.current = { ...target };
      this.draw(this.current);
      return;
    }

    if (
      this.current.x === target.x &&
      this.current.y === target.y &&
      this.current.width === target.width &&
      this.current.height === target.height
    ) {
      return;
    }

    this.stopTween();
    this.animState.x = this.current.x;
    this.animState.y = this.current.y;
    this.animState.width = this.current.width;
    this.animState.height = this.current.height;

    this.resizeTween = this.scene.tweens.add({
      targets: this.animState,
      x: target.x,
      y: target.y,
      width: target.width,
      height: target.height,
      ...diceRowElasticTweenProps(),
      onUpdate: () => {
        const bounds: DiceRowBackdropBounds = {
          x: this.animState.x,
          y: this.animState.y,
          width: this.animState.width,
          height: this.animState.height,
        };
        this.current = bounds;
        this.draw(bounds);
      },
      onComplete: () => {
        this.current = { ...target };
        this.draw(target);
        this.resizeTween = null;
      },
    });
  }

  hide(): void {
    this.stopTween();
    this.current = null;
    this.gfx.clear();
    this.gfx.setVisible(false);
    this.felt.setVisible(false);
  }

  destroy(): void {
    this.stopTween();
    this.gfx.destroy();
    this.felt.destroy();
  }

  private stopTween(): void {
    this.resizeTween?.stop();
    this.resizeTween = null;
  }

  private draw(bounds: DiceRowBackdropBounds): void {
    const g = this.gfx.clear();
    const x = Math.round(bounds.x);
    const y = Math.round(bounds.y);
    const w = Math.round(bounds.width);
    const h = Math.round(bounds.height);
    const rim = this.compact ? UI.RUN.TRAY_MOBILE_RIM : UI.RUN.TRAY_RIM;
    const depth = this.compact ? UI.RUN.PLANK_DEPTH : UI.RUN.TRAY_SHADOW;
    const edge = (pad: number, dy: number, color: number, alpha = 1) => {
      g.fillStyle(color, alpha);
      cutRect(g, x + pad, y + pad + dy, w - 2 * pad, h - 2 * pad, Math.max(3, rim + 2 - pad));
    };
    edge(0, depth + 3, TRAIL.SHADE, 0.55);
    edge(0, depth, TRAIL.SHADE);
    edge(2, depth - 2, TRAIL.TIMBER);
    edge(0, 0, TRAIL.INK);
    edge(2, 0, TRAIL.OAK);
    edge(3, 0, TRAIL.TIMBER);
    g.fillStyle(TRAIL.BRASS).fillRect(x + rim, y + 2, w - 2 * rim, 2);
    edge(rim - 2, 0, TRAIL.EDGE);
    edge(rim, 0, TRAIL.SHADE);
    edge(rim + 2, 1, TRAIL.FELT);
    g.fillStyle(TRAIL.TEAL, 0.5).fillRect(x + rim + 3, y + rim + 8, w - rim * 2 - 6, h - rim * 2 - 12);
    g.fillStyle(TRAIL.INK, 0.25).fillRect(x + rim + 4, y + rim + 3, w - 2 * rim - 8, 6);
    const inside = rim + 4;
    this.felt
      .setPosition(x + inside, y + inside)
      .setSize(w - 2 * inside, h - 2 * inside)
      .setVisible(true);
    if (this.compact) return;

    // Brass corner pins and a short running stitch along each long edge.
    for (const left of [x + rim, x + w - rim]) {
      for (const top of [y + rim, y + h - rim]) rivet(g, left, top);
    }
    g.fillStyle(TRAIL.PAPER, 0.32);
    for (let i = rim * 2; i < w - rim * 2; i += 11) {
      g.fillRect(x + i, y + rim + 6, 6, 1);
      g.fillRect(x + i, y + h - rim - 6, 6, 1);
    }
  }
}
