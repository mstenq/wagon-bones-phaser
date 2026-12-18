// The bag's top left remains the deal animation anchor. Only the artwork moves.
import { GameObjects, Scene, type Input } from 'phaser';
import { ANIM, TRAIL, UI } from '../../game/Constants';
import { runStore } from '../../game/store/runStore';
import { selectDicePouchCounts } from '../../game/store/selectors/uiSelectors';
import { bindGameObject } from '../store/subscribe';
import { prefersReducedMotion } from './buttonTheme';
import { DICE_ATLAS_KEY } from './diceAssets';
import { fitText, inset, trailIcon, trailText } from './trailArt';

const P = UI.POUCH_ICON;

export class DicePouch extends GameObjects.Container {
  private onClick?: () => void;

  constructor(scene: Scene, x: number, y: number) {
    super(scene, x, y);
    const size = UI.POUCH_SIZE;
    this.setSize(size, size).setDepth(UI.POUCH_DEPTH);
    scene.add.existing(this);

    const bg = scene.add.graphics();
    const bag = trailIcon(scene, 'pouch', Math.round(size * P.BAG_X), Math.round(size * P.BAG_Y), P.BAG_SIZE);
    const die = scene.add.image(
      Math.round(size * P.DIE_X),
      Math.round(size * P.DIE_Y),
      DICE_ATLAS_KEY,
      'standard-12.png',
    );
    die.setDisplaySize(P.DIE_SIZE, P.DIE_SIZE);
    const count = trailText(scene, size / 2, size * P.COUNT_Y, '', P.COUNT_SIZE);
    const hit = scene.add.zone(size / 2, size / 2, size, size).setInteractive({ useHandCursor: true });
    this.add([bg, bag, die, count, hit]);

    const baseY = die.y;
    const hint = scene.add.container(size - P.HOVER_W, -P.HOVER_H - UI.RUN.GAP).setVisible(false);
    const hintBg = scene.add.graphics();
    inset(hintBg, 0, 0, P.HOVER_W, P.HOVER_H, TRAIL.INK, TRAIL.BRASS);
    const title = trailText(scene, P.HOVER_W / 2, P.HOVER_H / 3, 'Dice Pouch', UI.RUN.FONT_BODY, { color: TRAIL.GOLD });
    const details = trailText(scene, P.HOVER_W / 2, (2 * P.HOVER_H) / 3, '', UI.RUN.FONT_LABEL);
    hint.add([hintBg, title, details]);
    this.add(hint);

    const paint = (hover: boolean) => {
      hint.setVisible(hover);
      inset(bg.clear(), 0, 0, size, size, hover ? TRAIL.LEATHER : TRAIL.INK, hover ? TRAIL.LIGHT : TRAIL.BRASS);
      if (prefersReducedMotion()) return;
      scene.tweens.killTweensOf(die);
      scene.tweens.add({
        targets: die,
        y: baseY - (hover ? P.LIFT : 0),
        angle: hover ? P.TILT : 0,
        duration: ANIM.POUCH_HOVER_MS,
        ease: 'Back.easeOut',
      });
    };
    inset(bg, 0, 0, size, size, TRAIL.INK, TRAIL.BRASS);
    hit.on('pointerover', (pointer: Input.Pointer) => {
      if (!pointer.wasTouch) paint(true);
    });
    hit.on('pointerout', () => paint(false));
    hit.on('pointerdown', () => {
      paint(false);
      this.onClick?.();
    });

    bindGameObject(this, runStore, selectDicePouchCounts, ({ available, total }) => {
      const label = available + '/' + total;
      if (label === count.text) return;
      const pulse = count.text.length > 0 && !prefersReducedMotion();
      scene.tweens.killTweensOf(count);
      fitText(count.setText(label), size - UI.RUN.MOBILE_GAP);
      fitText(details.setText(available + ' available  ·  ' + (total - available) + ' spent'), P.HOVER_W - UI.RUN.GAP);
      if (pulse)
        scene.tweens.add({
          targets: count,
          scale: count.scale * ANIM.HUD_POP_SCALE,
          duration: ANIM.POUCH_PULSE_MS,
          yoyo: true,
          ease: 'Sine.easeOut',
        });
    });
  }

  setClickCallback(cb: () => void): void {
    this.onClick = cb;
  }
}
