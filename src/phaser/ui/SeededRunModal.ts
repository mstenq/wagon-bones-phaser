// Keep the native field focused when the soft keyboard changes the canvas size.
import { GameObjects, Scene } from 'phaser';
import { TRAIL, UI } from '../../game/Constants';
import { cell, paragraph, sign } from './frontier';
import { createModalShell, finalizeModal, wireModalBackdropDismiss } from './modalShell';

const P = UI.PICKER;
const R = UI.RUN;

export class SeededRunModal extends GameObjects.Container {
  private readonly field: HTMLInputElement;

  constructor(
    scene: Scene,
    private readonly onEmbark: (seed: string) => void,
    private readonly onCancel: () => void,
  ) {
    super(scene, 0, 0);
    const input = document.createElement('input');
    input.className = 'run-seed-input';
    input.type = 'text';
    input.enterKeyHint = 'go';
    input.autocomplete = 'off';
    input.autocapitalize = 'off';
    input.spellcheck = false;
    input.placeholder = 'Type a run seed';
    input.setAttribute('aria-label', 'Run seed');
    input.maxLength = P.SEED_CHARS;
    input.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      if (event.key === 'Enter') this.submit();
      if (event.key === 'Escape') this.cancel();
    });
    this.field = input;
    (scene.game.canvas.parentElement ?? document.body).appendChild(input);
    this.layoutModal();
    scene.scale.on('resize', this.layoutModal, this);
    this.once('destroy', () => {
      scene.scale.off('resize', this.layoutModal, this);
      input.remove();
    });
    finalizeModal(this, scene, UI.MODAL_DEPTH);
    input.focus({ preventScroll: true });
  }

  private submit() {
    const seed = this.field.value.trim();
    this.destroy();
    this.onEmbark(seed);
  }
  private cancel() {
    this.destroy();
    this.onCancel();
  }

  private layoutModal() {
    this.removeAll(true);
    const { width, height } = this.scene.scale;
    const h = Math.min(P.SEED_H, height - 2 * R.MOBILE_GAP);
    const { layout, dim, panel, title } = createModalShell(this.scene, 'Seeded Run', {
      contentX: 0,
      width,
      height,
      panelHeight: h,
      panelMaxWidth: P.SEED_W,
      panelWidthInset: 2 * R.COMPACT_PAD,
    });
    this.add([dim, wireModalBackdropDismiss(dim, () => this.cancel(), layout, this.scene), panel, title]);
    const { panelX, panelW, panelY } = layout;
    const w = Math.min(P.SEED_INPUT_W, panelW - 2 * R.OUTER_PAD);
    const x = panelX + (panelW - w) / 2;
    const buttons = { x, y: panelY + h - R.OUTER_PAD - R.TOUCH, w, h: R.TOUCH };
    const inputY = buttons.y - R.GAP - R.TOUCH;
    if (h >= P.STAKE_H) {
      const copy = paragraph(
        this.scene,
        width / 2,
        panelY + R.TOUCH + R.GAP,
        w,
        'Enter a seed to replay a run.\nLeave it blank for a random trail.',
        UI.FRONTIER.SMALL,
        TRAIL.MUTED,
      );
      this.add(copy);
    }
    const canvas = this.scene.game.canvas.getBoundingClientRect();
    const fitX = canvas.width / width;
    const fitY = canvas.height / height;
    Object.assign(this.field.style, {
      left: canvas.left + x * fitX + 'px',
      top: canvas.top + inputY * fitY + 'px',
      width: w * fitX + 'px',
      height: R.TOUCH * fitY + 'px',
    });
    this.add([
      sign(this.scene, cell(buttons, 2, 0, R.GAP), 'Cancel', 'dark', () => this.cancel(), undefined, UI.FRONTIER.BODY),
      sign(
        this.scene,
        cell(buttons, 2, 1, R.GAP),
        'Embark',
        'primary',
        () => this.submit(),
        undefined,
        UI.FRONTIER.BODY,
      ),
    ]);
  }
}
