// ─── HandUpgradeAnimation ───
// Plays a Balatro-style hand upgrade display when a hand level increases.
// Shows the hand name + level, then ticks up base miles, base mult, and level
// with scale pop and sound effects. Downgrades (Trickster) tick downward with sad SFX.

import { Scene } from 'phaser';
import { Sidebar } from '../ui/Sidebar';
import { EquipmentBar } from '../ui/EquipmentBar';
import { HandUpgradeInfo, HandUpgradeMissInfo } from '../../game/types';
import { FONTS, TRAIL, UI } from '../../game/Constants';
import { frame, heading } from '../ui/frontier';
import { cutRect, fitText, trailText } from '../ui/trailArt';
import { prefersReducedMotion } from '../ui/buttonTheme';

const TICK_DELAY = 500; // ms between each animated value change
const HOLD_DELAY = 1500; // ms to hold the final values before fading out
const MISS_HOLD_DELAY = 900; // ms to hold "Nope!" before next miss

export interface HandUpgradeMissAnimConfig {
  scene: Scene;
  equipBar: EquipmentBar;
  misses: HandUpgradeMissInfo[];
  onComplete: () => void;
}

/** Brief "Nope!" popup on equipment when a pre-score upgrade roll fails. */
export function playHandUpgradeMissAnimation(config: HandUpgradeMissAnimConfig): void {
  const { scene, equipBar, misses, onComplete } = config;

  let missIdx = 0;

  function playNext() {
    if (missIdx >= misses.length) {
      onComplete();
      return;
    }
    animateOneMiss(scene, equipBar, misses[missIdx], () => {
      missIdx++;
      playNext();
    });
  }

  playNext();
}

function animateOneMiss(scene: Scene, equipBar: EquipmentBar, miss: HandUpgradeMissInfo, onDone: () => void): void {
  const card = equipBar.getCardByEquipIndex(miss.equipIndex);
  if (!card) {
    onDone();
    return;
  }

  const wx = equipBar.x + card.x;
  const wy = equipBar.y + card.y;
  const origX = card.x;

  scene.tweens.add({
    targets: card,
    x: origX - 6,
    duration: 60,
    yoyo: true,
    repeat: 3,
    ease: 'Sine.easeInOut',
    onComplete: () => {
      card.x = origX;
    },
  });

  const popup = scene.add
    .text(wx, wy + 48, 'Nope!', {
      fontFamily: FONTS.HEADING,
      fontSize: '20px',
      color: TRAIL.DANGER,
      stroke: TRAIL.DARK,
      strokeThickness: 3,
      align: 'center',
    })
    .setOrigin(0.5)
    .setDepth(UI.SCORE_POPUP_DEPTH)
    .setScale(0.3)
    .setAlpha(1);

  scene.sound.play('sfx_cancel', { volume: 0.5 });

  scene.tweens.add({
    targets: popup,
    scaleX: 1.15,
    scaleY: 1.15,
    duration: 120,
    ease: 'Back.easeOut',
    onComplete: () => {
      scene.tweens.add({
        targets: popup,
        y: popup.y + 18,
        alpha: 0,
        duration: 400,
        delay: MISS_HOLD_DELAY - 520,
        ease: 'Sine.easeIn',
        onComplete: () => {
          popup.destroy();
          onDone();
        },
      });
    },
  });
}

export interface HandUpgradeAnimConfig {
  scene: Scene;
  sidebar: Sidebar;
  upgrades: HandUpgradeInfo[];
  onComplete: () => void;
}

/**
 * Play the hand upgrade animation sequence. Multiple upgrades are shown one after another.
 */
export function playHandUpgradeAnimation(config: HandUpgradeAnimConfig): void {
  const { scene, sidebar, upgrades, onComplete } = config;

  let upgradeIdx = 0;

  function playNext() {
    if (upgradeIdx >= upgrades.length) {
      onComplete();
      return;
    }
    animateOneUpgrade(scene, sidebar, upgrades[upgradeIdx], () => {
      upgradeIdx++;
      playNext();
    });
  }

  playNext();
}

function animateOneUpgrade(scene: Scene, sidebar: Sidebar, upgrade: HandUpgradeInfo, onDone: () => void): void {
  const isDowngrade = upgrade.newLevel < upgrade.oldLevel;
  const isTopBar = sidebar.getLayoutMode() === 'topbar';
  const chromeW = isTopBar ? scene.scale.width : sidebar.getSidebarWidth();
  const cx = chromeW / 2;
  const J = UI.JOURNAL;
  const pad = J.UPGRADE_PAD;
  const container = scene.add.container(sidebar.x, sidebar.y).setDepth(250);
  const panelW = chromeW - 2 * pad;
  const panelH = J.UPGRADE_H;
  const panelY = Math.max(
    pad,
    Math.min(scene.scale.height - panelH - pad, sidebar.getHandUpgradeY() - panelH / 2 + UI.FRONTIER.SUBHEAD),
  );
  const bg = scene.add.graphics();
  frame(bg, { x: pad, y: panelY, w: panelW, h: panelH }, TRAIL.WALNUT, isDowngrade ? TRAIL.RUST : TRAIL.BRASS, false);
  const nameText = heading(
    scene,
    cx,
    panelY + UI.FRONTIER.SUBHEAD,
    panelW - 2 * pad,
    upgrade.handName,
    J.UPGRADE_NAME,
    isDowngrade ? TRAIL.DANGER : TRAIL.GOLD,
  );
  const levelText = trailText(scene, cx, panelY + J.LEVEL_Y, 'Level ' + upgrade.oldLevel, UI.CABINET.SMALL);
  container.add([bg, nameText.setAlpha(0), levelText.setAlpha(0)]);
  const step = (panelW - pad) / 2;
  const statW = step - pad;
  const rowY = panelY + panelH - pad - J.STAT_H;
  function stat(index: number, label: string, value: number, tint: number) {
    const x = pad * 2 + step * index;
    bg.fillStyle(tint);
    cutRect(bg, x, rowY, statW, J.STAT_H, UI.FRONTIER.RIM);
    const center = x + statW / 2;
    const title = trailText(scene, center, rowY + UI.RUN.COMPACT_PAD, label, UI.ROUTE.MICRO, { tracking: 1 });
    const number = trailText(scene, center, rowY + UI.FRONTIER.ROW, String(value), UI.CABINET.LABEL, {
      maxWidth: statW - pad,
    });
    const change = trailText(scene, center, rowY + UI.FRONTIER.ROW, '', UI.CABINET.SMALL, { color: TRAIL.GOLD });
    container.add([title.setAlpha(0), number.setAlpha(0), change.setAlpha(0)]);
    return [title, number, change];
  }
  const [milesLabel, milesText, arrowMiles] = stat(0, 'MILES', upgrade.oldBaseMiles, TRAIL.SKY);
  const [multLabel, multText, arrowMult] = stat(1, 'MULT', upgrade.oldBaseMult, TRAIL.RUST);
  function updateStat(num: Phaser.GameObjects.Text, change: Phaser.GameObjects.Text, after: number, diff: number) {
    const middle = num.x;
    num.setText(String(after));
    const width = diff ? statW / 2 - pad : statW - pad;
    fitText(num, width);
    if (diff) {
      num.setX(middle - statW / 4);
      change
        .setText(formatDiff(diff))
        .setX(middle + statW / 4)
        .setAlpha(1);
      fitText(change, width);
    }
    scalePop(num);
  }

  scene.tweens.add({
    targets: [nameText, levelText, milesLabel, milesText, multLabel, multText],
    alpha: 1,
    duration: 200,
    ease: 'Sine.easeOut',
    onComplete: () => {
      scene.sound.play(isDowngrade ? 'sfx_negative' : 'sfx_card1', { volume: 0.4 });
      scene.time.delayedCall(400, () => {
        tickMiles();
      });
    },
  });

  function scalePop(target: Phaser.GameObjects.Text) {
    if (prefersReducedMotion()) return;
    const factor = target === nameText ? 1.09 : 1.22;
    scene.tweens.add({
      targets: target,
      scaleX: target.scaleX * factor,
      scaleY: target.scaleY * factor,
      duration: 80,
      yoyo: true,
      ease: 'Back.easeOut',
    });
  }

  function formatDiff(diff: number): string {
    return diff > 0 ? `+${diff}` : `${diff}`;
  }

  function tickMiles() {
    updateStat(milesText, arrowMiles, upgrade.newBaseMiles, upgrade.newBaseMiles - upgrade.oldBaseMiles);
    scene.sound.play(isDowngrade ? 'sfx_cancel' : 'sfx_multhit1', {
      volume: 0.6,
      detune: isDowngrade ? -100 : 0,
    });
    scene.time.delayedCall(TICK_DELAY, tickMult);
  }

  function tickMult() {
    updateStat(multText, arrowMult, upgrade.newBaseMult, upgrade.newBaseMult - upgrade.oldBaseMult);
    scene.sound.play(isDowngrade ? 'sfx_multhit2' : 'sfx_multhit1', {
      volume: 0.6,
      detune: isDowngrade ? -150 : 50,
    });
    scene.time.delayedCall(TICK_DELAY, tickLevel);
  }

  function tickLevel() {
    levelText.setText(`Level ${upgrade.newLevel}`);
    scalePop(levelText);
    scene.sound.play(isDowngrade ? 'sfx_negative' : 'sfx_polychrome1', {
      volume: 0.6,
      detune: isDowngrade ? -80 : 0,
    });
    scalePop(nameText);
    scene.time.delayedCall(HOLD_DELAY, fadeOut);
  }

  function fadeOut() {
    scene.tweens.add({
      targets: container,
      alpha: 0,
      duration: 300,
      ease: 'Sine.easeIn',
      onComplete: () => {
        container.destroy();
        onDone();
      },
    });
  }
}
