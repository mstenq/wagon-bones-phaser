// ─── Action tabs (card-agnostic Sell / Use / etc.) ───

import * as Phaser from 'phaser';
import { GameObjects, Scene } from 'phaser';
import { FONTS, TRAIL, UI } from '../../game/Constants';
import type { CardActionTabConfig } from './itemCard/itemCardTypes';

export interface ActionTabsLayout {
  cardW: number;
  cardH: number;
  cardScale?: number;
  tabAnchorX?: number;
  /** Extra offset above the bottom-right tab stack (default: 30 * scale). */
  rightTabYOffset?: number;
}

export interface ActionTabsOptions {
  scene: Scene;
  parent: GameObjects.Container;
  layout: ActionTabsLayout;
  /** Slide parent up when bottom tabs are shown (default true). */
  liftParentForBottomTabs?: boolean;
  /** Play whoosh SFX on show/hide (default true). */
  playSound?: boolean;
}

export type ActionTabsShowOptions = {
  /** Skip slide-in tween when refreshing tabs during an active pointer gesture. */
  instant?: boolean;
};

export interface ActionTabsHandle {
  show(tabs: CardActionTabConfig[], options?: ActionTabsShowOptions): void;
  hide(animate?: boolean): void;
  getContainers(): GameObjects.Container[];
  readonly visible: boolean;
}

type SideTabDirection = 'left' | 'right';

interface ActionTabInstance {
  container: GameObjects.Container;
  config: CardActionTabConfig;
  side?: SideTabDirection;
}

function clampTabSize(scaled: number): number {
  return Math.max(UI.ACTION_TAB_MIN_SIZE, Math.round(scaled));
}

function resolveSideTabPosition(
  scene: Scene,
  parent: GameObjects.Container,
  tabAnchorX: number,
  tabW: number,
): SideTabDirection {
  const matrix = parent.getWorldTransformMatrix();
  const centerX = matrix.tx;
  // Choose a side that still fits once the selection lift has finished.
  const scaleX = Math.max(matrix.scaleX, UI.MARKET.OPEN_SCALE);
  const worldHalfW = tabAnchorX * scaleX;
  const worldTabW = tabW * scaleX;
  const margin = UI.ACTION_TAB_SCREEN_MARGIN;
  const screenW = scene.scale.width;

  const rightEdge = centerX + worldHalfW + worldTabW;
  const leftEdge = centerX - worldHalfW - worldTabW;

  const fitsRight = rightEdge <= screenW - margin;
  const fitsLeft = leftEdge >= margin;

  if (fitsRight) return 'right';
  if (fitsLeft) return 'left';

  const roomRight = screenW - margin - (centerX + worldHalfW);
  const roomLeft = centerX - worldHalfW - margin;
  return roomLeft > roomRight ? 'left' : 'right';
}

interface SideTabCorners {
  tl: number;
  tr: number;
  bl: number;
  br: number;
}

function sideTabCorners(side: SideTabDirection, tabRadius: number): SideTabCorners {
  if (side === 'right') {
    return { tl: 0, tr: tabRadius, bl: 0, br: tabRadius };
  }
  return { tl: tabRadius, tr: 0, bl: tabRadius, br: 0 };
}

export function createActionTabs(options: ActionTabsOptions): ActionTabsHandle {
  const { scene, parent, layout } = options;
  const liftParentForBottomTabs = options.liftParentForBottomTabs ?? true;
  const playSound = options.playSound ?? true;

  const scale = layout.cardScale ?? 1;
  const tabAnchorX = layout.tabAnchorX ?? layout.cardW / 2;
  const rightTabYOffset = layout.rightTabYOffset ?? Math.round(30 * scale);

  let actionTabs: ActionTabInstance[] = [];
  let tabsVisible = false;
  let restingY: number | null = null;
  let liftTween: Phaser.Tweens.Tween | null = null;
  let lastSideTabW: number = UI.ACTION_TAB_MIN_SIZE;

  const handle: ActionTabsHandle = {
    get visible() {
      return tabsVisible;
    },

    getContainers() {
      return actionTabs.map((tab) => tab.container);
    },

    show(tabs: CardActionTabConfig[], options?: ActionTabsShowOptions) {
      const instant = options?.instant ?? false;
      handle.hide();

      tabsVisible = true;

      const tabRadius = Math.round(6 * scale);
      const fontSize = Math.max(11, Math.round(16 * scale));
      const hw = tabAnchorX;
      const hh = layout.cardH / 2;

      const bottomTabs = tabs.filter((t) => t.position === 'bottom');
      const sideTabs = tabs.filter((t) => t.position !== 'bottom');

      if (bottomTabs.length > 0) {
        const btabH = clampTabSize(30 * scale);
        const btabW = Math.max(UI.MARKET.BUY_TAB_W, Math.round(layout.cardW * 0.9));

        for (let i = 0; i < bottomTabs.length; i++) {
          const cfg = bottomTabs[i]!;
          const tabContainer = scene.add.container(0, 0);
          tabContainer.setDepth(-1);

          const tabY = hh + btabH * i;

          const bg = scene.add.graphics();
          const redraw = (hover: boolean) => {
            const color = hover ? Phaser.Display.Color.ValueToColor(cfg.color).lighten(12).color : cfg.color;
            bg.clear()
              .fillStyle(TRAIL.SHADE)
              .fillRoundedRect(-btabW / 2, tabY, btabW, btabH + 3, tabRadius);
            bg.fillStyle(color).fillRoundedRect(-btabW / 2, tabY, btabW, btabH, tabRadius);
            bg.fillStyle(TRAIL.PAPER, 0.45).fillRect(-btabW / 2 + tabRadius, tabY + 1, btabW - tabRadius * 2, 2);
          };
          redraw(false);
          const label = scene.add
            .text(0, tabY + btabH / 2, cfg.label, {
              fontFamily: FONTS.TITLE,
              fontSize: Math.max(fontSize, UI.RUN.FONT_BODY) + 'px',
              color: cfg.textColor ?? TRAIL.TEXT,
              align: 'center',
              resolution: 2,
            })
            .setOrigin(0.5);
          const zone = scene.add.zone(0, tabY + btabH / 2, btabW, btabH);
          tabContainer.add([bg, label, zone]);
          if (!cfg.disabled) {
            zone.setInteractive({ useHandCursor: true });
            zone.on('pointerover', () => redraw(true));
            zone.on('pointerout', () => redraw(false));
            zone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
              pointer.event?.stopPropagation();
              cfg.callback();
            });
          }

          parent.add(tabContainer);
          parent.sendToBack(tabContainer);
          actionTabs.push({ container: tabContainer, config: cfg });
        }

        if (liftParentForBottomTabs) {
          const liftAmount = bottomTabs.length * btabH;
          restingY ??= parent.y;
          liftTween?.stop();
          liftTween = scene.tweens.add({
            targets: parent,
            y: restingY - liftAmount,
            duration: 200,
            ease: 'Back.easeOut',
          });
        }
      }

      const tabW = clampTabSize(50 * scale);
      const tabH = clampTabSize(45 * scale);
      const tabGap = Math.round(4 * scale);
      lastSideTabW = tabW;

      if (sideTabs.length > 0) {
        const side = resolveSideTabPosition(scene, parent, tabAnchorX, tabW);
        const anchorX = side === 'right' ? hw : -hw;
        const corners = sideTabCorners(side, tabRadius);

        for (let i = 0; i < sideTabs.length; i++) {
          const cfg = sideTabs[i]!;
          const tabContainer = scene.add.container(anchorX, 0);
          tabContainer.setDepth(-1);

          const tabY = hh - tabH - (tabH + tabGap) * i - rightTabYOffset;
          const drawX = side === 'right' ? 0 : -tabW;
          const labelX = side === 'right' ? tabW / 2 : -tabW / 2;
          const hitCenterX = side === 'right' ? tabW / 2 : -tabW / 2;

          const bg = scene.add.graphics();
          bg.fillStyle(cfg.color, 0.95);
          bg.fillRoundedRect(drawX, tabY, tabW, tabH, corners);
          bg.lineStyle(1, 0xffffff, 0.2);
          bg.strokeRoundedRect(drawX, tabY, tabW, tabH, corners);
          tabContainer.add(bg);

          const label = scene.add
            .text(labelX, tabY + tabH / 2, cfg.label, {
              fontFamily: FONTS.TITLE,
              fontSize: Math.max(fontSize, UI.RUN.TAB_FONT_MIN) + 'px',
              color: cfg.textColor ?? '#ffffff',
              align: 'center',
              lineSpacing: -2,
            })
            .setOrigin(0.5);
          tabContainer.add(label);

          tabContainer.setSize(tabW, tabH);
          tabContainer.setInteractive(
            new Phaser.Geom.Rectangle(hitCenterX, tabY + tabH / 2, tabW, tabH),
            Phaser.Geom.Rectangle.Contains,
          );

          const redrawSideTab = (strokeAlpha: number, lighten: number) => {
            bg.clear();
            const fillColor = lighten ? Phaser.Display.Color.ValueToColor(cfg.color).lighten(lighten).color : cfg.color;
            bg.fillStyle(fillColor, 0.95);
            bg.fillRoundedRect(drawX, tabY, tabW, tabH, corners);
            bg.lineStyle(1, 0xffffff, strokeAlpha);
            bg.strokeRoundedRect(drawX, tabY, tabW, tabH, corners);
          };

          tabContainer.on('pointerover', () => redrawSideTab(0.4, 20));
          tabContainer.on('pointerout', () => redrawSideTab(0.2, 0));

          if (!cfg.disabled) {
            tabContainer.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
              pointer.event?.stopPropagation();
              cfg.callback();
            });
          } else {
            tabContainer.disableInteractive();
          }

          const finalX = anchorX;
          const hiddenX = side === 'right' ? anchorX - tabW : anchorX + tabW;
          tabContainer.x = instant ? finalX : hiddenX;
          parent.add(tabContainer);
          parent.sendToBack(tabContainer);

          if (!instant) {
            scene.tweens.add({
              targets: tabContainer,
              x: finalX,
              duration: 200,
              ease: 'Back.easeOut',
              delay: i * 50,
            });
          }

          actionTabs.push({ container: tabContainer, config: cfg, side });
        }
      }

      if (playSound) {
        scene.sound.play('sfx_whoosh', { volume: 0.3 });
      }
    },

    hide(animate: boolean = false) {
      if (!tabsVisible) return;
      tabsVisible = false;

      if (restingY !== null) {
        liftTween?.stop();
        if (animate) {
          liftTween = scene.tweens.add({
            targets: parent,
            y: restingY,
            duration: 150,
            ease: 'Power2',
            onComplete: () => {
              restingY = null;
              liftTween = null;
            },
          });
        } else {
          parent.y = restingY;
          restingY = null;
        }
      }

      if (animate && actionTabs.length > 0) {
        if (playSound) {
          scene.sound.play('sfx_whoosh2', { volume: 0.3 });
        }
        const tabW = lastSideTabW;
        for (const tab of actionTabs) {
          const container = tab.container;
          if (tab.config.position !== 'bottom' && tab.side) {
            const anchorX = tab.side === 'right' ? tabAnchorX : -tabAnchorX;
            const hiddenX = tab.side === 'right' ? anchorX - tabW : anchorX + tabW;
            scene.tweens.add({
              targets: container,
              x: hiddenX,
              duration: 150,
              ease: 'Power2',
              onComplete: () => container.destroy(),
            });
          } else {
            container.destroy();
          }
        }
      } else {
        for (const tab of actionTabs) {
          tab.container.destroy();
        }
      }
      actionTabs = [];
    },
  };

  return handle;
}
