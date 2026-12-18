// ─── modalShell ───
// Shared dim background, panel, title, and layout helpers for centered modals.

import * as Phaser from 'phaser';
import { GameObjects, Scene } from 'phaser';
import { ANIM, TRAIL, FONTS, UI } from '../../game/Constants';
import { Button } from './Button';
import { flourish, trailText } from './trailArt';
import { frame } from './frontier';
import { prefersReducedMotion } from './buttonTheme';

export interface ModalPanelLayout {
  panelX: number;
  panelY: number;
  panelW: number;
  panelH: number;
  labelX: number;
  controlRight: number;
}

export interface ModalShellOptions {
  contentX: number;
  width: number;
  height: number;
  /** Top of the modal content region (below portrait top bar). Default 0. */
  contentY?: number;
  panelHeight: number;
  panelMaxWidth?: number;
  panelWidthInset?: number;
}

export interface ModalShellChrome {
  layout: ModalPanelLayout;
  dim: GameObjects.Graphics;
  panel: GameObjects.Graphics;
  title: GameObjects.Text;
}

export function computeModalPanelLayout(options: ModalShellOptions): ModalPanelLayout {
  const { contentX, width, height, contentY = 0, panelHeight, panelMaxWidth = 420, panelWidthInset = 40 } = options;
  const panelW = Math.min(width - panelWidthInset, panelMaxWidth);
  const panelH = Math.min(panelHeight, height - UI.RUN.MOBILE_GAP * 2);
  const panelX = contentX + (width - panelW) / 2;
  const panelY = contentY + (height - panelH) / 2;
  const labelX = panelX + 32;
  const controlRight = panelX + panelW - 32;
  return { panelX, panelY, panelW, panelH, labelX, controlRight };
}

export function createModalDim(scene: Scene, height: number, width?: number, contentY = 0): GameObjects.Graphics {
  const dimWidth = width ?? scene.scale.width;
  const dim = scene.add.graphics();
  dim.fillStyle(0x000000, UI.MODAL_DIM_ALPHA);
  dim.fillRect(0, contentY, dimWidth, height);
  dim.setInteractive(new Phaser.Geom.Rectangle(0, contentY, dimWidth, height), Phaser.Geom.Rectangle.Contains);
  return dim;
}

export function createModalPanel(
  scene: Scene,
  layout: Pick<ModalPanelLayout, 'panelX' | 'panelY' | 'panelW' | 'panelH'>,
): GameObjects.Graphics {
  const { panelX, panelY, panelW, panelH } = layout;
  return frame(scene.add.graphics(), { x: panelX, y: panelY, w: panelW, h: panelH }, UI.MODAL_BG, UI.MODAL_BORDER);
}

export interface ModalTitleOptions {
  fontSize?: string;
  titleY?: number;
}

export function createModalTitle(
  scene: Scene,
  layout: Pick<ModalPanelLayout, 'panelX' | 'panelY' | 'panelW'>,
  titleText: string,
  options?: ModalTitleOptions,
): GameObjects.Text {
  const { panelX, panelY, panelW } = layout;
  const fontSize = options?.fontSize ?? '24px';
  const titleY = options?.titleY ?? 28;
  return trailText(scene, panelX + panelW / 2, panelY + titleY, titleText, parseFloat(fontSize), {
    font: FONTS.WESTERN,
    color: TRAIL.GOLD,
    maxWidth: panelW - UI.DIALOG.MARGIN * 2,
  });
}

export function createModalShell(scene: Scene, titleText: string, options: ModalShellOptions): ModalShellChrome {
  const layout = computeModalPanelLayout(options);
  const panel = createModalPanel(scene, layout);
  const title = createModalTitle(scene, layout, titleText);
  flourish(panel, title.x, title.y, layout.panelW - 2 * UI.FRONTIER.GUTTER, title.displayWidth);
  return {
    layout,
    // Full-canvas dim — options.width is the content column only (excludes sidebar).
    dim: createModalDim(scene, scene.scale.height, scene.scale.width, 0),
    panel,
    title,
  };
}

export interface ModalActionButtonOptions {
  label?: string;
  bottomOffset?: number;
  buttonWidth?: number;
  buttonHeight?: number;
}

export function createModalActionButton(
  scene: Scene,
  layout: Pick<ModalPanelLayout, 'panelX' | 'panelY' | 'panelW' | 'panelH'>,
  onClick: () => void,
  options?: ModalActionButtonOptions,
): Button {
  const label = options?.label ?? 'Back';
  const bottomOffset = options?.bottomOffset ?? 36;
  const buttonWidth = options?.buttonWidth ?? 120;
  const buttonHeight = options?.buttonHeight ?? UI.RUN.TOUCH;
  const btn = new Button(
    scene,
    layout.panelX + layout.panelW / 2,
    layout.panelY + layout.panelH - bottomOffset,
    label,
    { variant: 'primary', size: 'sm', width: buttonWidth, height: buttonHeight, trail: true },
  );
  btn.onClick(onClick);
  return btn;
}

export function createModalBackButton(
  scene: Scene,
  layout: ModalPanelLayout,
  onBack: () => void,
  bottomOffset = 36,
): Button {
  return createModalActionButton(scene, layout, onBack, { label: 'Back', bottomOffset });
}

export function finalizeModal(container: GameObjects.Container, scene: Scene, depth = 500): void {
  container.setDepth(depth);
  scene.add.existing(container);
  if (!prefersReducedMotion())
    scene.tweens.add({ targets: container.setAlpha(0), alpha: 1, duration: ANIM.PANEL_FADE, ease: 'Cubic.easeOut' });
}

const openRunModalsByScene = new WeakMap<Scene, Map<string, GameObjects.Container>>();

export function isRunModalOpen(scene: Scene, modalKey: string): boolean {
  const existing = openRunModalsByScene.get(scene)?.get(modalKey);
  return !!existing?.active;
}

function registerRunModal(scene: Scene, modalKey: string, modal: GameObjects.Container): void {
  let sceneModals = openRunModalsByScene.get(scene);
  if (!sceneModals) {
    sceneModals = new Map();
    openRunModalsByScene.set(scene, sceneModals);
  }
  sceneModals.set(modalKey, modal);
  modal.once('destroy', () => {
    if (sceneModals!.get(modalKey) === modal) {
      sceneModals!.delete(modalKey);
    }
  });
}

/** Open a run-scene modal only when that key is not already active. */
export function openRunModalSingleton<T extends GameObjects.Container>(
  scene: Scene,
  modalKey: string,
  create: () => T,
): T | null {
  if (isRunModalOpen(scene, modalKey)) return null;
  const modal = create();
  registerRunModal(scene, modalKey, modal);
  return modal;
}

/** Transparent hit target so panel clicks do not fall through to the dim backdrop. */
export function createModalPanelBlocker(
  scene: Scene,
  layout: Pick<ModalPanelLayout, 'panelX' | 'panelY' | 'panelW' | 'panelH'>,
): GameObjects.Rectangle {
  const { panelX, panelY, panelW, panelH } = layout;
  const blocker = scene.add.rectangle(panelX + panelW / 2, panelY + panelH / 2, panelW, panelH, 0x000000, 0);
  blocker.setInteractive();
  return blocker;
}

/** Clicking the dim backdrop closes the modal; the panel blocker absorbs clicks on the panel. */
export function wireModalBackdropDismiss(
  dim: GameObjects.Graphics,
  onClose: () => void,
  layout: Pick<ModalPanelLayout, 'panelX' | 'panelY' | 'panelW' | 'panelH'>,
  scene: Scene,
): GameObjects.Rectangle {
  const panelBlocker = createModalPanelBlocker(scene, layout);
  dim.on('pointerdown', onClose);
  return panelBlocker;
}
