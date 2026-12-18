import { GameObjects, Scene } from 'phaser';
import { UI } from '../../../game/Constants';
import {
  applyScoreAnimSpeedPreset,
  buildScoreAnimTimingsForPreset,
  getScoreAnimTimings,
  SCORE_ANIM_SPEED_PRESETS,
  SCORE_ANIM_SPEED_PRESET_LABELS,
  type ScoreAnimTimings,
} from '../../../game/ScoreAnimTimings';
import { cell, sign } from '../../ui/frontier';
import { createModalBackButton, createModalShell, finalizeModal, wireModalBackdropDismiss } from '../../ui/modalShell';
import { ScoreAnimTimingsPanel } from './scoreAnimTimingsPanel';

export interface ScoreAnimTimingsModalOptions {
  onBack: () => void;
}
const C = UI.CABINET;
const R = UI.RUN;
export class ScoreAnimTimingsModal extends GameObjects.Container {
  constructor(
    scene: Scene,
    contentX: number,
    width: number,
    height: number,
    options: ScoreAnimTimingsModalOptions,
    contentY = 0,
  ) {
    super(scene, 0, 0);
    const { layout, dim, panel, title } = createModalShell(scene, 'Score Animation', {
      contentX,
      width,
      height,
      contentY,
      panelHeight: Math.min(height - 2 * R.COMPACT_PAD, C.PRESETS_H),
      panelMaxWidth: C.PRESETS_W,
      panelWidthInset: UI.DIALOG.MARGIN,
    });
    const { panelX: x, panelY: y, panelW: w, panelH: h } = layout;
    this.add([dim, wireModalBackdropDismiss(dim, () => this.destroy(), layout, scene), panel, title]);
    const bar = { x: x + C.PAD, y: y + C.OPTIONS_HEAD, w: w - 2 * C.PAD, h: R.TOUCH };
    const row = SCORE_ANIM_SPEED_PRESETS.map((preset, i) => {
      const bounds = cell(bar, SCORE_ANIM_SPEED_PRESETS.length, i, R.MOBILE_GAP);
      const btn = sign(
        scene,
        bounds,
        SCORE_ANIM_SPEED_PRESET_LABELS[preset],
        'secondary',
        () => {
          applyScoreAnimSpeedPreset(preset);
          editor.refreshInputs();
          refresh();
        },
        undefined,
        C.LABEL,
      );
      this.add(btn);
      return btn;
    });
    const refresh = () => {
      const current = getScoreAnimTimings();
      const keys = Object.keys(current) as (keyof ScoreAnimTimings)[];
      row.forEach((button, i) => {
        const values = buildScoreAnimTimingsForPreset(SCORE_ANIM_SPEED_PRESETS[i]);
        button.setVariant(keys.every((key) => current[key] === values[key]) ? 'primary' : 'secondary');
      });
    };
    const top = bar.y + bar.h + C.GAP;
    const editor = new ScoreAnimTimingsPanel(
      scene,
      { x: bar.x, y: top, w: bar.w, h: y + h - C.OPTIONS_FOOT - top },
      refresh,
    );
    this.once('destroy', () => editor.destroy());
    refresh();
    this.add(
      createModalBackButton(scene, layout, () => {
        this.destroy();
        options.onBack();
      }),
    );
    finalizeModal(this, scene);
  }
}
