import type { GameObjects, Scene } from 'phaser';
import { TRAIL, UI } from '../../game/Constants';
import {
  createModalActionButton,
  createModalDim,
  createModalPanel,
  createModalTitle,
  finalizeModal,
  wireModalBackdropDismiss,
} from './modalShell';
import { createScrollableViewport } from './ScrollableViewport';
import { flourish, inset, trailText } from './trailArt';

type CatalogPanelBounds = { panelX: number; panelY: number; panelW: number; panelH: number };
interface CatalogModalShellOptions {
  scene: Scene;
  parent: GameObjects.Container;
  panel: CatalogPanelBounds;
  title: string;
  subtitle?: string;
  listTopOffset?: number;
  onClose: () => void;
  onOffset?: (contentY: number) => void;
}

const D = UI.DIALOG;
const C = UI.CABINET;
export type CatalogModalShell = ReturnType<typeof createCatalogModalShell>;

/** One display tree keeps every control above the dimmer. Masked objects cannot receive taps through the header. */
export function createCatalogModalShell({
  scene,
  parent,
  panel,
  title,
  subtitle,
  listTopOffset,
  onClose,
  onOffset,
}: CatalogModalShellOptions) {
  const { panelX: x, panelY: y, panelW: w, panelH: h } = panel;
  const cx = x + w / 2;
  const dim = createModalDim(scene, scene.scale.height);
  const bg = createModalPanel(scene, panel);
  const header = createModalTitle(scene, panel, title, { titleY: D.TITLE_Y });
  flourish(bg, cx, header.y, w - 2 * UI.FRONTIER.GUTTER, header.displayWidth);
  parent.add([dim, wireModalBackdropDismiss(dim, onClose, panel, scene), bg, header]);
  if (subtitle)
    parent.add(
      trailText(scene, cx, y + C.SUBTITLE_Y, subtitle, C.SMALL, { color: TRAIL.MUTED, maxWidth: w - D.MARGIN }),
    );
  const top = listTopOffset ?? (subtitle ? C.INTRO_H : C.OPTIONS_HEAD);
  const listTop = y + top;
  const listBottom = y + h - C.OPTIONS_FOOT;
  const scrollAreaH = listBottom - listTop;
  const listWidth = w - 2 * C.PAD;
  inset(bg, x + C.PAD - 2, listTop - 2, listWidth + 4, scrollAreaH + 4);
  const view = createScrollableViewport({
    scene,
    x: x + C.PAD,
    y: listTop,
    width: listWidth,
    height: scrollAreaH,
    indicator: true,
    onOffset,
  });
  const close = createModalActionButton(scene, panel, onClose, { label: 'Close', bottomOffset: C.OPTIONS_FOOT / 2 });
  parent.add([
    view.root,
    scene.add.zone(cx, y + top / 2, w, top).setInteractive(),
    scene.add.zone(cx, listBottom + C.OPTIONS_FOOT / 2, w, C.OPTIONS_FOOT).setInteractive(),
    close,
  ]);
  return {
    scrollContainer: view.content,
    scrollAreaH,
    listTop,
    listBottom,
    panel,
    listWidth,
    setContentHeight: (height: number) => {
      view.setContentHeight(height);
      view.scrollTo(0, 0);
    },
    destroyManagedObjects: view.destroy,
  };
}
export function finalizeCatalogModal(container: GameObjects.Container, scene: Scene) {
  finalizeModal(container, scene);
}
