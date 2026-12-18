// ─── CursedAcquisitionConfirmModal ───
// Blocking confirmation before acquiring cursed equipment in shop or booster packs.

import { GameObjects, Scene } from 'phaser';
import { TRAIL, UI } from '../../game/Constants';
import type { EquipmentInstance } from '../../game/ItemsSystem';
import { isEquipmentCursed } from '../../game/ItemsSystem';
import { cell, paragraph, sign } from './frontier';
import { addModifierBadgeImage } from './ModifierAssets';
import { computeLayoutMetricsFromScene } from './SceneLayout';
import { createModalPanelBlocker, createModalShell, finalizeModal, openRunModalSingleton } from './modalShell';

const MODAL_KEY = 'cursed-acquisition-confirm';
const MODAL_DEPTH = 2000;
const C = UI.CABINET;
const BODY_TEXT = 'Cursed equipment stays with you for the rest of the run. You cannot sell, remove or destroy it.';

export function needsCursedAcquisitionConfirm(instance: EquipmentInstance | undefined): boolean {
  return !!instance && isEquipmentCursed(instance);
}

export interface CursedAcquisitionConfirmOptions {
  confirmLabel?: string;
}

/** Show a blocking cursed-equipment confirmation; resolves true if the player confirms. */
export function showCursedAcquisitionConfirmModal(
  scene: Scene,
  options: CursedAcquisitionConfirmOptions = {},
): Promise<boolean> {
  const confirmLabel = options.confirmLabel ?? 'Buy Anyway';

  return new Promise((resolve) => {
    const modal = openRunModalSingleton(scene, MODAL_KEY, () => {
      const { modalRegion } = computeLayoutMetricsFromScene(scene);
      const container = new GameObjects.Container(scene, 0, 0);

      const { layout, dim, panel, title } = createModalShell(scene, 'Cursed Equipment', {
        contentX: modalRegion.x,
        width: modalRegion.w,
        height: modalRegion.h,
        contentY: modalRegion.y,
        panelHeight: C.DANGER_H,
        panelMaxWidth: C.DANGER_W,
        panelWidthInset: UI.DIALOG.MARGIN,
      });
      title.setColor(TRAIL.DANGER);

      const panelBlocker = createModalPanelBlocker(scene, layout);
      container.add([dim, panelBlocker, panel, title]);

      const { panelX: x, panelY: y, panelW: w, panelH: h } = layout;
      const badge = scene.add.container(x + w / 2, y + C.INTRO_H);
      addModifierBadgeImage(scene, badge, 'cursed', C.BADGE);
      const body = paragraph(scene, x + w / 2, y + UI.DIALOG.HEADER_H, w - 2 * C.PAD, BODY_TEXT, C.LABEL);
      const row = { x: x + C.PAD, y: y + h - C.PAD - UI.RUN.TOUCH, w: w - 2 * C.PAD, h: UI.RUN.TOUCH };
      const close = (ok: boolean) => {
        resolve(ok);
        container.destroy();
      };
      container.once('destroy', () => resolve(false));
      container.add([
        badge,
        body,
        sign(scene, cell(row, 2, 0, C.GAP), 'Cancel', 'dark', () => close(false), undefined, C.LABEL),
        sign(scene, cell(row, 2, 1, C.GAP), confirmLabel, 'danger', () => close(true), undefined, C.LABEL),
      ]);
      dim.on('pointerdown', () => close(false));
      finalizeModal(container, scene, MODAL_DEPTH);
      return container;
    });

    if (!modal) {
      resolve(false);
    }
  });
}
