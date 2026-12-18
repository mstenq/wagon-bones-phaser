// ─── AchievementsModal ───
// Cross-run achievement progress (Completionist+ / Completionist++).

import { GameObjects, Scene } from 'phaser';
import { TRAIL, UI } from '../../game/Constants';
import { paragraph } from './frontier';
import { inset, trailText, trailIcon, cutRect, type TrailIcon } from './trailArt';
import {
  getCompletionistPlusPlusProgress,
  getCompletionistPlusProgress,
  getTrailMysticProgress,
  type AchievementProgress,
} from '../../game/Achievements';
import { createCatalogModalShell, finalizeCatalogModal, type CatalogModalShell } from './catalogModal';

const C = UI.CABINET;
const F = UI.FRONTIER;
const R = UI.RUN;

interface AchievementDef {
  icon: TrailIcon;
  title: string;
  description: string;
  getProgress: () => AchievementProgress;
  /** Omit from the list until complete; no progress bar when shown. */
  hiddenUntilComplete?: boolean;
}

const ACHIEVEMENTS: AchievementDef[] = [
  {
    icon: 'medal',
    title: 'Completionist+',
    description: 'Finish a Level 8 trail with every profession.',
    getProgress: getCompletionistPlusProgress,
  },
  {
    icon: 'cards',
    title: 'Completionist++',
    description: 'Finish Level 8 with each piece of equipment. Progress carries across runs.',
    getProgress: getCompletionistPlusPlusProgress,
  },
  {
    icon: 'star',
    title: 'Trail Mystic',
    description: 'Discover every hidden hand type.',
    getProgress: getTrailMysticProgress,
    hiddenUntilComplete: true,
  },
];

export class AchievementsModal extends GameObjects.Container {
  private shell!: CatalogModalShell;

  constructor(scene: Scene) {
    super(scene, 0, 0);

    const { width, height } = scene.scale;
    const entries = ACHIEVEMENTS.map((def) => ({ def, progress: def.getProgress() })).filter(
      (a) => !a.def.hiddenUntilComplete || a.progress.complete,
    );
    const panelW = Math.min(C.AWARD_W, width - R.OUTER_PAD);
    const compact = panelW < C.AWARD_LIMIT;
    const rowH = compact ? C.AWARD_SMALL : C.AWARD_H;
    const bodyH = entries.length * rowH + R.GAP;
    const panelH = Math.min(height - 2 * R.COMPACT_PAD, C.INTRO_H + C.OPTIONS_FOOT + bodyH + R.GAP);
    const panel = { panelX: (width - panelW) / 2, panelY: (height - panelH) / 2, panelW, panelH };
    this.shell = createCatalogModalShell({
      scene,
      parent: this,
      panel,
      title: 'Achievements',
      subtitle: 'Your record across all journeys',
      onClose: () => this.destroy(),
    });
    const root = this.shell.scrollContainer;
    const w = this.shell.listWidth - R.GAP * 2;
    const x = -w / 2;
    for (const [i, { def, progress }] of entries.entries()) {
      const top = R.GAP + i * rowH;
      const frame = scene.add.graphics();
      inset(frame, x, top, w, rowH - R.GAP, progress.complete ? TRAIL.FELT : TRAIL.WALNUT);
      const size = compact ? C.BADGE : C.AWARD_ICON;
      const iconX = x + size / 2 + R.GAP;
      const iconY = top + (compact ? F.ROW + R.MOBILE_GAP : (rowH - R.GAP) / 2);
      const icon = trailIcon(scene, def.icon, iconX, iconY, size);
      const textX = iconX + size / 2 + R.GAP;
      const textW = w / 2 - textX - R.GAP;
      const label = trailText(scene, textX, top + F.TITLE_H * 0.7, def.title, F.SUBHEAD, {
        align: 0,
        maxWidth: textW,
        color: TRAIL.GOLD,
      });
      const left = compact ? x + R.GAP : textX;
      const bodyW = w / 2 - left - R.GAP;
      const desc = paragraph(
        scene,
        left,
        top + F.TITLE_H + (compact ? R.MOBILE_GAP : 0),
        bodyW,
        def.description,
        compact ? C.SMALL : C.LABEL,
        TRAIL.TEXT,
        'left',
      );
      root.add([frame, icon, label, desc]);
      const y = top + rowH - F.TITLE_H;
      const status = progress.complete ? 'Unlocked' : progress.done + ' / ' + progress.total;
      const count = trailText(scene, w / 2 - R.GAP, y, status, C.LABEL, {
        align: 1,
        color: progress.complete ? TRAIL.GREEN : TRAIL.GOLD,
      });
      root.add(count);
      const barW = bodyW - count.displayWidth - R.GAP;
      inset(frame, left, y - C.AWARD_BAR / 2, barW, C.AWARD_BAR);
      const amount = progress.total ? progress.done / progress.total : 0;
      if (amount > 0) {
        frame.fillStyle(progress.complete ? TRAIL.LIGHT : TRAIL.BUY);
        cutRect(frame, left + 2, y - C.AWARD_BAR / 2 + 2, (barW - 4) * amount, C.AWARD_BAR - 4, 2);
      }
    }
    this.shell.setContentHeight(bodyH);
    finalizeCatalogModal(this, scene);
  }

  destroy(fromScene?: boolean) {
    if (!this.scene) return;
    this.shell.destroyManagedObjects();
    super.destroy(fromScene);
  }
}
