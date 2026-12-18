// ─── ToggleCheckbox ───
// Checkbox control with pointer hit zone and onChange callback.

import * as Phaser from 'phaser';
import { GameObjects, Scene } from 'phaser';
import { TRAIL, UI } from '../../game/Constants';
import { wireTapOnlySession } from './pointerDragSession';
import { cutRect } from './trailArt';

export const TOGGLE_CHECKBOX_HIT = UI.RUN.TOUCH;
export const TOGGLE_CHECKBOX_DRAW = UI.CABINET.SWITCH;

export class ToggleCheckbox extends GameObjects.Container {
  private box: GameObjects.Graphics;
  private check: GameObjects.Graphics;
  private hitZone: Phaser.GameObjects.Zone;
  private _checked = false;
  private onChangeCallback: ((checked: boolean) => void) | null = null;

  constructor(scene: Scene, x: number, y: number) {
    super(scene, x, y);

    this.box = scene.add.graphics();
    this.check = scene.add.graphics();
    this.hitZone = scene.add.zone(0, 0, TOGGLE_CHECKBOX_HIT, TOGGLE_CHECKBOX_HIT);

    this.add([this.box, this.check, this.hitZone]);

    this.box.disableInteractive();
    this.check.disableInteractive();

    this.hitZone.setInteractive({ useHandCursor: true });
    this.hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      wireTapOnlySession(scene, this, pointer, this.hitZone, {
        canTap: () => this.active,
        onTap: () => {
          this.setChecked(!this._checked);
          this.onChangeCallback?.(this._checked);
        },
      });
    });

    this.redraw();
  }

  onChange(cb: (checked: boolean) => void): this {
    this.onChangeCallback = cb;
    return this;
  }

  setChecked(checked: boolean): this {
    this._checked = checked;
    this.redraw();
    return this;
  }

  private redraw(): void {
    const half = TOGGLE_CHECKBOX_DRAW / 2;
    this.box.clear().fillStyle(TRAIL.BRASS);
    cutRect(this.box, -half, -half, TOGGLE_CHECKBOX_DRAW, TOGGLE_CHECKBOX_DRAW, UI.CABINET.NOTCH);
    this.box.fillStyle(this._checked ? TRAIL.BUY : TRAIL.WALNUT);
    cutRect(this.box, 1 - half, 1 - half, TOGGLE_CHECKBOX_DRAW - 2, TOGGLE_CHECKBOX_DRAW - 2, UI.CABINET.NOTCH - 1);
    this.check.clear();
    if (this._checked) {
      this.check.lineStyle(3, TRAIL.PAPER, 1);
      this.check.beginPath();
      this.check.moveTo(-6, 0);
      this.check.lineTo(-2, 5);
      this.check.lineTo(7, -6);
      this.check.strokePath();
    }
  }
}
