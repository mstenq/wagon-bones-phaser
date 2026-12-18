// ─── SceneLayout ───
// Shared layout scaffolding used by all main scenes (Game, Shop, BoosterPack).
// Creates sidebar, equipment bar, consumable bar, dice pouch, and computes
// content area metrics. Scenes call `createLayout()` and get back references
// to the shared UI elements plus layout dimensions.

import { Scene, type GameObjects } from 'phaser';
import { UI } from '../../game/Constants';
import { computeLayoutMetrics, computeCardBarWidths, type LayoutMetrics } from './runLayout';
import { trailShade } from './trailArt';
import { vista } from './frontier';
import { getRunState } from '../../game/store/runStore';
import { Sidebar } from './Sidebar';
import { EquipmentBar } from './EquipmentBar';
import { ConsumableBar } from './ConsumableBar';
import { DicePouch } from './DicePouch';
import { TagStack } from './TagStack';
import { DicePouchModal } from './DicePouchModal';
import { JourneyInfoModal } from './JourneyInfoModal';
import { OptionsModal } from './OptionsModal';
import { openRunModalSingleton } from './modalShell';
import { RoundModificationsModal } from './RoundModificationsModal';
import { startAutoSaveLoop } from '../AutoSaveManager';
import { ensureBackgroundMusic } from '../BackgroundMusic';

export type { LayoutMode } from '../../game/Constants';

export { computeLayoutMetrics, computeFittedRowSpacing, isPortraitLayout } from './runLayout';
export type { CardBarMetrics, LayoutMetrics, ModalRegion } from './runLayout';

export interface LayoutResult extends LayoutMetrics {
  background: GameObjects.Image | null;
  sidebar: Sidebar;
  equipBar: EquipmentBar;
  consumableBar: ConsumableBar;
  dicePouch: DicePouch;
  tagStack: TagStack;
}

export function computeLayoutMetricsFromScene(scene: Scene): LayoutMetrics {
  const { width, height } = scene.scale;
  const key = scene.scene.key;
  return computeLayoutMetrics(width, height, key === 'Shop' ? 'shop' : key === 'Game' ? 'play' : 'other');
}

/** Horizontal center of the main content area (excludes left sidebar / below top bar). */
export function getContentLayoutCenter(scene: Scene): { cx: number; cy: number } {
  const metrics = computeLayoutMetricsFromScene(scene);
  const cy = metrics.layoutMode === 'topbar' ? metrics.topBarH + metrics.feltH / 2 : scene.scale.height / 2;
  return { cx: metrics.contentCX, cy };
}

export interface BackgroundCoverRegion {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Play area to the right of the sidebar or below the top bar — not covered by chrome. */
export function getContentBackgroundRegion(metrics: LayoutMetrics): BackgroundCoverRegion {
  return {
    x: metrics.feltX,
    y: metrics.feltY,
    w: metrics.feltW,
    h: metrics.feltH,
  };
}

/** Cover-scale an image into a region (centered, no letterboxing). */
export function applyCoverBackgroundImage(image: GameObjects.Image, region: BackgroundCoverRegion): void {
  const cx = region.x + region.w / 2;
  const cy = region.y + region.h / 2;
  image.setPosition(cx, cy);
  const scale = Math.max(region.w / image.width, region.h / image.height);
  image.setScale(scale);
}

export interface LayoutOptions {
  /** Use the same western landscape resources across setup, run and end screens. */
  vista?: number;
  bgKey?: string | null;
  /**
   * 'screen' — full canvas (shop, etc.).
   * 'content' — cover the play area beside/below sidebar chrome so less art sits behind HUD.
   */
  bgRegion?: 'screen' | 'content';
  /** Sidebar title override */
  sidebarTitle?: string;
}

/**
 * Creates the shared layout elements that every scene needs:
 * background, sidebar, equipment bar, consumable bar, dice pouch.
 */
export function createLayout(scene: Scene, options?: LayoutOptions): LayoutResult {
  const { width, height } = scene.scale;
  const metrics = computeLayoutMetricsFromScene(scene);
  const run = getRunState();
  const opts = options ?? {};

  if (run.professionId) {
    ensureBackgroundMusic(scene);
    startAutoSaveLoop();
  }

  // ─── Background ───
  if (metrics.surface === 'shop') {
    scene.add.tileSprite(metrics.feltX, metrics.feltY, metrics.feltW, metrics.feltH, 'trail_wood').setOrigin(0);
  }
  const bg = opts.vista
    ? vista(scene, opts.vista, getContentBackgroundRegion(metrics))
    : opts.bgKey
      ? scene.add.image(0, 0, opts.bgKey)
      : null;
  if (bg && !opts.vista) {
    if (opts.bgRegion === 'content') {
      applyCoverBackgroundImage(bg, getContentBackgroundRegion(metrics));
    } else {
      bg.setPosition(width / 2, height / 2);
      const scale = Math.max(width / bg.width, height / bg.height);
      bg.setScale(scale);
    }
  }

  if (metrics.surface !== 'other') {
    trailShade(scene, metrics.surface === 'shop' ? 'store' : 'vista', getContentBackgroundRegion(metrics));
  }

  // ─── Sidebar / TopBar ───
  const sidebar = new Sidebar(scene, metrics, opts.sidebarTitle);
  const { modalRegion } = metrics;
  sidebar.setJourneyInfoCallback(() => {
    openRunModalSingleton(
      scene,
      'journey-info',
      () => new JourneyInfoModal(scene, modalRegion.x, modalRegion.w, modalRegion.h, modalRegion.y),
    );
  });
  sidebar.setOptionsCallback(() => {
    openRunModalSingleton(
      scene,
      'options',
      () => new OptionsModal(scene, modalRegion.x, modalRegion.w, modalRegion.h, modalRegion.y),
    );
  });
  sidebar.setModifiersCallback(() => {
    new RoundModificationsModal(scene, modalRegion.x, modalRegion.w, modalRegion.h, modalRegion.y);
  });

  // ─── Equipment bar (left) + Consumable bar (right) ───
  const rackRight = metrics.contentCX + Math.min(metrics.contentW, UI.RUN.RACK_MAX_W) / 2;
  const tagStack = new TagStack(
    scene,
    rackRight,
    metrics.equipBarY + metrics.cardBar.headingH,
    metrics.equipBarH - metrics.cardBar.headingH,
  );
  const { x: rackX, equipW, consumableW, barGap } = computeCardBarWidths(metrics, tagStack.reservedWidth);
  const equipBar = new EquipmentBar(scene, rackX, metrics.equipBarY, equipW, metrics.equipBarH, metrics.cardBar);

  const consumableX = rackX + equipW + barGap;
  const consumableBar = new ConsumableBar(
    scene,
    consumableX,
    metrics.equipBarY,
    consumableW,
    metrics.equipBarH,
    metrics.cardBar,
  );

  // Card bars above sidebar/topbar so cards, tabs, and drag lifts overlap HUD chrome.
  sidebar.setDepth(UI.SIDEBAR_DEPTH);
  equipBar.setDepth(UI.EQUIP_BAR_DEPTH);
  consumableBar.setDepth(UI.CONSUMABLE_BAR_DEPTH);

  // ─── Dice Pouch (bottom-right) ───
  const pouchX = width - metrics.pouchMargin - UI.POUCH_SIZE;
  const pouchY = height - metrics.pouchMargin - UI.POUCH_SIZE;
  const dicePouch = new DicePouch(scene, pouchX, pouchY);
  dicePouch.setClickCallback(() => {
    new DicePouchModal(scene, modalRegion.x, modalRegion.w, modalRegion.h, modalRegion.y);
  });

  tagStack.on('rack-width', (width: number) => {
    const rack = computeCardBarWidths(metrics, width);
    equipBar.fitRack(rack.x, rack.equipW);
    consumableBar.fitRack(rack.x + rack.equipW + rack.barGap, rack.consumableW);
  });

  return { ...metrics, background: bg, sidebar, equipBar, consumableBar, dicePouch, tagStack };
}
