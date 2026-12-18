import type { GameObjects, Scene } from 'phaser';
import { UI } from '../../game/Constants';
import { createModalShell, finalizeModal, wireModalBackdropDismiss } from './modalShell';
import { createScrollableViewport } from './ScrollableViewport';
import { cell, sign, type Area } from './frontier';

const C = UI.CABINET;
const R = UI.RUN;

export type SettingsRegion = { contentX: number; width: number; height: number; contentY: number };

/** A stationary title and footer with a separate, touch-scrolling body. */
export function settingsPanel(
  scene: Scene,
  parent: GameObjects.Container,
  titleText: string,
  region: SettingsRegion,
  desiredH: number,
  onBack?: () => void,
  mainMenu?: () => void,
) {
  const { layout, dim, panel, title } = createModalShell(scene, titleText, {
    ...region,
    panelMaxWidth: C.OPTIONS_W,
    panelWidthInset: UI.DIALOG.MARGIN,
    panelHeight: Math.min(region.height - 2 * R.COMPACT_PAD, desiredH),
  });
  const { panelX: x, panelY: y, panelW: w, panelH: h } = layout;
  const close = () => parent.destroy();
  parent.add([dim, wireModalBackdropDismiss(dim, close, layout, scene), panel, title]);
  const listW = w - 2 * C.PAD;
  const view = createScrollableViewport({
    scene,
    x: x + C.PAD,
    y: y + C.OPTIONS_HEAD,
    width: listW,
    height: h - C.OPTIONS_HEAD - C.OPTIONS_FOOT,
    indicator: true,
  });
  parent.add(view.root);
  const cy = y + h - C.OPTIONS_FOOT / 2;
  parent.add([
    scene.add.zone(x + w / 2, y + C.OPTIONS_HEAD / 2, w, C.OPTIONS_HEAD).setInteractive(),
    scene.add.zone(x + w / 2, cy, w, C.OPTIONS_FOOT).setInteractive(),
  ]);
  const barW = mainMenu ? listW : Math.min(listW, UI.RESULTS.BUTTON_W);
  const bar: Area = { x: x + (w - barW) / 2, y: cy - R.TOUCH / 2, w: barW, h: R.TOUCH };
  const exit = mainMenu ? cell(bar, 2, 1, R.GAP) : bar;
  if (mainMenu) parent.add(sign(scene, cell(bar, 2, 0, R.GAP), 'Main Menu', 'dark', mainMenu, undefined, C.LABEL));
  parent.add(
    sign(
      scene,
      exit,
      onBack ? 'Back' : 'Close',
      'primary',
      () => {
        close();
        onBack?.();
      },
      undefined,
      C.LABEL,
    ),
  );
  parent.once('destroy', view.destroy);
  finalizeModal(parent, scene);
  return { content: view.content, width: listW - 2 * R.MOBILE_GAP, setHeight: view.setContentHeight };
}
