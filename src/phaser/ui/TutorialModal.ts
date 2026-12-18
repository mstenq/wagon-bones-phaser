import { GameObjects, Scene } from 'phaser';
import { FONTS, TRAIL, UI } from '../../game/Constants';
import { computeLayoutMetricsFromScene } from './SceneLayout';
import { createModalActionButton, createModalPanelBlocker, createModalShell, finalizeModal } from './modalShell';

const TUTORIAL_DEPTH = 2000;
const PANEL_MAX_WIDTH = 460;
const D = UI.DIALOG;

/** A blocking guide card. Measure with the actual face before sizing the panel. */
export function showTutorialModal(scene: Scene, message: string): Promise<void> {
  return new Promise((resolve) => {
    const { modalRegion: region } = computeLayoutMetricsFromScene(scene);
    const panelWidth = Math.min(region.w - D.MARGIN, PANEL_MAX_WIDTH);
    const body = scene.add.text(0, 0, message, {
      fontFamily: FONTS.PRIMARY,
      fontSize: UI.RUN.FONT_BODY + 'px',
      color: TRAIL.TEXT,
      resolution: 2,
      wordWrap: { width: panelWidth - D.MARGIN * 2 },
      lineSpacing: D.BODY_LINE_SPACING,
    });
    const padding = D.INTRO_TOP + D.INTRO_FOOTER;
    const panelHeight = Math.min(region.h - D.MARGIN, Math.max(D.INTRO_MIN_H, body.height + padding));
    const container = new GameObjects.Container(scene, 0, 0);
    const { layout, dim, panel, title } = createModalShell(scene, 'Trail Guide', {
      contentX: region.x,
      width: region.w,
      height: region.h,
      contentY: region.y,
      panelHeight,
      panelMaxWidth: PANEL_MAX_WIDTH,
      panelWidthInset: D.MARGIN,
    });
    const { panelX, panelW, panelY } = layout;
    const blocker = createModalPanelBlocker(scene, layout);
    const available = panelHeight - padding;
    body.setOrigin(0.5).setScale(Math.min(1, available / body.height));
    body.setPosition(panelX + panelW / 2, panelY + D.INTRO_TOP + available / 2);
    const close = createModalActionButton(scene, layout, () => container.destroy(), {
      label: 'Got it',
      bottomOffset: D.INTRO_FOOTER / 2,
      buttonWidth: D.STEP_W,
      buttonHeight: UI.RUN.TOUCH,
    });
    container.add([dim, blocker, panel, title, body, close]);
    container.once('destroy', () => resolve());
    finalizeModal(container, scene, TUTORIAL_DEPTH);
  });
}
