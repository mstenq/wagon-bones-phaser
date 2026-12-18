import { GameObjects, Scene } from 'phaser';
import { TRAIL, UI } from '../../../game/Constants';
import { gameFacade } from '../../../game/facade';
import type { LayoutMetrics } from '../../ui/runLayout';
import { Button } from '../../ui/Button';
import { inset, trailText } from '../../ui/trailArt';
import type { GameHudLayout } from './gameHudLayout';

const R = UI.RUN;

/** Loaded pips are available to all professions, including before a roll. */
export class LoadedDieControl extends GameObjects.Container {
  private readonly decrement?: Button;
  private readonly increment?: Button;
  private readonly number: Button;
  private picker?: GameObjects.Container;
  private readonly metrics: LayoutMetrics;

  constructor(scene: Scene, layout: LayoutMetrics, hud: GameHudLayout) {
    super(scene, layout.contentX, hud.footerY);
    this.metrics = layout;
    const w = hud.stepper ? R.LOADED_CONTROL_W : UI.POUCH_SIZE;
    const y = R.MOBILE_GAP;
    this.add(
      trailText(scene, w / 2, y - R.TOUCH / 2 - R.COMPACT_PAD, hud.stepper ? 'LOADED DIE' : 'LOADED', R.FONT_SMALL, {
        tracking: hud.stepper ? 1.2 : 0,
        maxWidth: w,
        color: TRAIL.MUTED,
        stroke: 2,
      }),
    );
    if (hud.stepper) {
      const opts = { variant: 'dark', width: R.TOUCH, height: R.TOUCH, trail: true } as const;
      this.decrement = new Button(scene, R.TOUCH / 2, y, '−', opts).onClick(() => this.adjust(-1));
      this.increment = new Button(scene, w - R.TOUCH / 2, y, '+', opts).onClick(() => this.adjust(1));
      this.add([this.decrement, this.increment]);
    }
    this.number = new Button(scene, w / 2, y, '', {
      variant: 'secondary',
      width: R.TOUCH,
      height: R.TOUCH,
      trail: true,
    }).onClick(() => this.showPicker());
    this.add(this.number);
    this.setDepth(UI.PLAY_ACTION_DEPTH);
    scene.add.existing(this);
    this.refresh();
  }

  refresh(): void {
    const { syncLucky, target } = gameFacade.dice.getLoadedDieDisplay();
    this.number.setText(syncLucky ? '☘' : target === null ? '–' : String(target));
    this.decrement?.setEnabled(!syncLucky && target !== null);
    this.increment?.setEnabled(!syncLucky && (target === null || target < 12));
  }

  private adjust(step: number): void {
    const { syncLucky, rawTarget } = gameFacade.dice.getLoadedDieDisplay();
    if (syncLucky) return;
    const next = (rawTarget ?? 0) + step;
    gameFacade.dice.setLoadedDieTarget(next < 1 ? null : Math.min(12, next));
    this.refresh();
  }

  private dismiss(): void {
    this.picker?.destroy();
    this.picker = undefined;
    this.refresh();
  }

  private showPicker(): void {
    if (this.picker) return;
    const { scene } = this;
    const { syncLucky, hasLuckyNumberGear, rawTarget } = gameFacade.dice.getLoadedDieDisplay();
    const { contentX, height, width } = this.metrics;
    const step = R.TOUCH + R.PICKER_GAP;
    const rows = hasLuckyNumberGear ? 5 : 4;
    const w = R.PICKER_W;
    const h = R.PICKER_HEADER + rows * step + R.MOBILE_GAP;
    const x = contentX;
    const y = Math.max(R.MOBILE_GAP, this.y - R.TOUCH - h);
    const picker = scene.add.container(0, 0).setDepth(UI.MODAL_DEPTH);
    this.picker = picker;
    const dim = scene.add.rectangle(width / 2, height / 2, width, height, TRAIL.SHADE, 0.48).setInteractive();
    dim.on('pointerdown', () => this.dismiss());
    const bg = scene.add.graphics();
    inset(bg, x, y, w, h, TRAIL.WALNUT, TRAIL.BRASS);
    picker.add([dim, bg]);
    const cx = x + w / 2;
    picker.add(trailText(scene, cx, y + R.FONT_TITLE, 'Loaded die', R.FONT_TITLE));
    picker.add(
      trailText(scene, cx, y + R.TOUCH, gameFacade.dice.getLoadedDieOddsNote(), R.FONT_SMALL, {
        color: TRAIL.GOLD,
        maxWidth: w - R.OUTER_PAD,
      }),
    );
    const cols = R.PICKER_COLS;
    const startY = y + R.PICKER_HEADER + R.TOUCH / 2;
    for (let pip = 1; pip <= 12; pip++) {
      const col = (pip - 1) % cols;
      const row = Math.floor((pip - 1) / cols);
      const selected = !syncLucky && pip === rawTarget;
      const button = new Button(scene, cx + (col - (cols - 1) / 2) * step, startY + row * step, String(pip), {
        variant: selected ? 'primary' : 'secondary',
        width: R.TOUCH,
        height: R.TOUCH,
        trail: true,
      }).onClick(() => {
        gameFacade.dice.setLoadedDieTarget(pip);
        this.dismiss();
      });
      picker.add(button);
    }
    const actionW = w - R.GAP * 2;
    if (hasLuckyNumberGear) {
      const sync = new Button(scene, cx, startY + 3 * step, 'Sync lucky number', {
        variant: syncLucky ? 'primary' : 'secondary',
        width: actionW,
        height: R.TOUCH,
        trail: true,
      }).onClick(() => {
        gameFacade.dice.setLoadedDieSyncLucky(true);
        this.dismiss();
      });
      picker.add(sync);
    }
    const clear = new Button(scene, cx, startY + (rows - 1) * step, 'Clear', {
      variant: 'dark',
      width: actionW,
      height: R.TOUCH,
      trail: true,
    }).onClick(() => {
      gameFacade.dice.setLoadedDieTarget(null);
      this.dismiss();
    });
    picker.add(clear.setEnabled(syncLucky || rawTarget !== null));
  }

  destroy(fromScene?: boolean): void {
    this.picker?.destroy();
    super.destroy(fromScene);
  }
}
