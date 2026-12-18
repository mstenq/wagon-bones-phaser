// ─── JourneyInfoModal ───
// Modal showing trail knowledge levels (hand types and how many times played),
// and a Permits tab showing purchased frontier permits.

import { GameObjects, Scene } from 'phaser';
import { CARD_INK, TRAIL, UI } from '../../game/Constants';
import { getRunState } from '../../game/store/runStore';
import { selectHandStats, selectTagDescriptionContextForRound } from '../../game/store/selectors/runSelectors';
import { resolveTagDescription } from '../../data/trail_tags';
import { getTagDisplayContext } from '../../game/displayContext';
import { HandType } from '../../game/types';
import { Button } from './Button';
import { getPermitById } from '../../game/PermitsSystem';
import { devGrantPermit, isDevMode } from '../../game/DevMode';
import { createLegRoundPanelsForPlayer } from './RoundInfo';
import { ensureRoundSkipPreviewTags } from '../../game/TagSystem';
import { TagTooltip } from './TagTooltip';
import { inset, trailIcon, trailText } from './trailArt';
import { paragraph, section, sign } from './frontier';
import { cardCopy } from './itemCard/cardLettering';
import { createScrollableViewport, type ScrollableViewportHandle } from './ScrollableViewport';
import { createModalDim, createModalPanel, createModalTitle, wireModalBackdropDismiss } from './modalShell';
import hands from '../../data/hands';

const J = UI.JOURNAL;
const D = UI.DIALOG;
const R = UI.RUN;
const C = UI.CABINET;

export class JourneyInfoModal extends GameObjects.Container {
  private panelX: number;
  private panelY: number;
  private panelW: number;
  private panelH: number;
  private tabContent: GameObjects.Container;
  private tabButtons = new Map<string, Button>();
  private closeBtn: Button;
  private activeTab: string = 'knowledge';
  private tagTooltip = new TagTooltip();
  private viewport?: ScrollableViewportHandle;

  /** Layout below tab row — shared by all tabs */
  private getContentArea(): { top: number; bottom: number } {
    return {
      top: this.panelY + UI.DIALOG.HEADER_H,
      bottom: this.panelY + this.panelH - UI.DIALOG.FOOTER_H,
    };
  }

  private bringTabsToFront(): void {
    for (const tab of this.tabButtons.values()) {
      this.bringToTop(tab);
    }
    this.bringToTop(this.closeBtn);
  }

  constructor(scene: Scene, contentX: number, width: number, height: number, contentY = 0) {
    super(scene, 0, 0);

    const dim = createModalDim(scene, scene.scale.height);
    this.panelW = Math.min(width - D.MARGIN, J.WIDTH);
    this.panelH = Math.min(height - D.MARGIN, J.HEIGHT);
    this.panelX = contentX + (width - this.panelW) / 2;
    this.panelY = contentY + (height - this.panelH) / 2;

    const close = () => {
      this.tagTooltip.hide();
      this.destroy();
    };
    const panelBlocker = wireModalBackdropDismiss(
      dim,
      close,
      { panelX: this.panelX, panelY: this.panelY, panelW: this.panelW, panelH: this.panelH },
      scene,
    );
    this.add([dim, panelBlocker]);

    const frame = { panelX: this.panelX, panelY: this.panelY, panelW: this.panelW, panelH: this.panelH };
    this.add(createModalPanel(scene, frame));
    this.add(createModalTitle(scene, frame, 'Journey Info', { titleY: UI.DIALOG.TITLE_Y }));

    // ─── Tab Buttons ───
    this.buildTabButtons();

    // ─── Tab Content Container ───
    this.tabContent = scene.add.container(0, 0);
    this.add(this.tabContent);

    // Default: show knowledge tab
    this.showKnowledgeTab();

    // Close button
    this.closeBtn = new Button(scene, this.panelX + this.panelW / 2, this.panelY + this.panelH - 38, 'Close', {
      variant: 'primary',
      height: UI.RUN.TOUCH,
      trail: true,
      size: 'sm',
      width: 120,
    });
    this.closeBtn.onClick(close);
    this.add(this.closeBtn);

    this.bringTabsToFront();

    this.setDepth(500);
    scene.add.existing(this);
  }

  destroy(fromScene?: boolean): void {
    this.tagTooltip.hide();
    this.viewport?.destroy();
    super.destroy(fromScene);
  }

  private buildTabButtons(): void {
    const tabs = [
      { id: 'knowledge', label: 'Trail Knowledge' },
      { id: 'rounds', label: 'Rounds' },
      { id: 'permits', label: 'Permits' },
    ];

    const gap = UI.RUN.MOBILE_GAP;
    const w = Math.min(UI.DIALOG.TAB_MAX, (this.panelW - UI.DIALOG.MARGIN - gap * 2) / tabs.length);
    const y = this.panelY + UI.DIALOG.TABS_Y;
    for (const [index, tab] of tabs.entries()) {
      const x = this.panelX + this.panelW / 2 + (index - 1) * (w + gap);
      const label = w < UI.DIALOG.TAB_WRAP ? tab.label.replace(' ', '\n') : tab.label;
      const button = new Button(this.scene, x, y, label, {
        width: w,
        height: UI.DIALOG.TABS_H,
        trail: true,
        variant: tab.id === this.activeTab ? 'primary' : 'dark',
      })
        .setLabelFontSize(UI.DIALOG.LABEL)
        .onClick(() => {
          if (tab.id === this.activeTab) return;
          this.activeTab = tab.id;
          for (const [id, btn] of this.tabButtons) btn.setVariant(id === tab.id ? 'primary' : 'dark');
          this.refreshActiveTab();
        });
      this.tabButtons.set(tab.id, button);
      this.add(button);
    }
  }

  private showRoundsTab(): void {
    ensureRoundSkipPreviewTags();

    const { top, bottom } = this.getContentArea();
    const width = this.panelW - D.MARGIN;
    const h = Math.max(J.ROUTE_MIN_H, bottom - top - J.HEAD_H - R.MOBILE_GAP);
    this.tabContent.add(
      section(this.scene, this.panelX + this.panelW / 2, top + J.HEAD_H / 2, width, 'Leg ' + getRunState().leg),
    );
    const content = this.openList(top + J.HEAD_H, bottom, h + R.MOBILE_GAP);
    createLegRoundPanelsForPlayer(
      this.scene,
      { x: -width / 2 + R.MOBILE_GAP, y: 0, width: width - 2 * R.MOBILE_GAP, height: h },
      {
        parent: content,
        compact: true,
        showActions: false,
        depth: 510,
        onTagHover: (tag, round, ax, ay) => {
          const run = getRunState();
          const meta = selectTagDescriptionContextForRound(run, round);
          const desc = resolveTagDescription(
            tag,
            getTagDisplayContext(run, { round, surveyorHand: meta.surveyorHand }),
          );
          this.tagTooltip.show(
            this.scene,
            tag,
            desc,
            ax,
            ay,
            {
              minX: this.panelX + 8,
              maxX: this.panelX + this.panelW - 8,
              minY: this.getContentArea().top,
            },
            600,
          );
        },
        onTagHoverEnd: () => this.tagTooltip.hide(),
      },
    );
  }

  /** Keep headers and tabs in place while the long tables scroll underneath. */
  private openList(top: number, bottom: number, contentH: number) {
    const viewport = createScrollableViewport({
      scene: this.scene,
      x: this.panelX + D.INSET,
      y: top,
      width: this.panelW - D.MARGIN,
      height: bottom - top,
      indicator: true,
      onOffset: () => this.tagTooltip.hide(),
    });
    this.viewport = viewport;
    this.tabContent.add(viewport.root);
    viewport.setContentHeight(contentH);
    return viewport.content;
  }

  private showKnowledgeTab() {
    const { top, bottom } = this.getContentArea();
    const run = getRunState();
    const visible = hands.filter((h) => !h.secret || selectHandStats(run, h.type as HandType).timesPlayed > 0);
    const width = this.panelW - D.MARGIN - R.GAP;
    const rowH = Math.max(J.ROW_MIN, Math.min(J.ROW_H, Math.floor((bottom - top - J.HEAD_H) / visible.length)));
    const list = this.openList(top + J.HEAD_H, bottom, Math.max(bottom - top - J.HEAD_H, visible.length * rowH));
    const cx = this.panelX + this.panelW / 2;
    const nameW = Math.floor(width * 0.36);
    const step = (width - nameW) / 4;
    const col = (i: number) => (i === 0 ? -width / 2 + R.MOBILE_GAP : -width / 2 + nameW + step * (i - 0.5));
    const bounds = (i: number) => (i === 0 ? nameW - R.GAP : step - UI.FRONTIER.RIM);
    for (const [i, label] of ['Hand', 'Level', 'Miles', 'Mult', 'Played'].entries()) {
      this.tabContent.add(
        trailText(this.scene, cx + col(i), top + J.HEAD_H / 2, label, D.LABEL, {
          align: i ? 0.5 : 0,
          color: TRAIL.MUTED,
          maxWidth: bounds(i),
        }),
      );
    }
    const bg = this.scene.add.graphics();
    list.add(bg);
    for (const [index, hand] of visible.entries()) {
      const stats = selectHandStats(run, hand.type as HandType);
      const miles = hand.baseMiles + stats.milesPerLevel * (stats.level - 1);
      const mult = hand.baseMult + stats.multPerLevel * (stats.level - 1);
      const y = index * rowH + rowH / 2;
      if (index % 2 === 0) bg.fillStyle(TRAIL.INK, 0.72).fillRect(-width / 2, index * rowH, width, rowH);
      const values = [hand.name, String(stats.level), String(miles), '×' + mult, String(stats.timesPlayed)];
      const colors = [
        TRAIL.TEXT,
        stats.level > 1 ? TRAIL.GOLD : TRAIL.TEXT,
        CARD_INK.MILES,
        TRAIL.DANGER,
        stats.timesPlayed ? TRAIL.TEXT : TRAIL.MUTED,
      ];
      for (const [i, text] of values.entries()) {
        const size = width < J.SMALL ? C.SMALL : i === 0 ? C.LABEL : J.SCORE_SIZE;
        list.add(
          trailText(this.scene, col(i), y, text, size, { color: colors[i], align: i ? 0.5 : 0, maxWidth: bounds(i) }),
        );
      }
    }
  }

  private refreshActiveTab(): void {
    this.tagTooltip.hide();
    this.viewport?.destroy();
    this.viewport = undefined;
    this.tabContent.removeAll(true);
    if (this.activeTab === 'knowledge') {
      this.showKnowledgeTab();
    } else if (this.activeTab === 'rounds') {
      this.showRoundsTab();
    } else {
      this.showPermitsTab();
    }
    this.bringTabsToFront();
  }

  private devAddPermit(): void {
    const id = window.prompt('Enter permit ID:');
    if (!id?.trim()) return;

    const result = devGrantPermit(id.trim());
    if (!result.ok) {
      window.alert(result.error);
      return;
    }

    this.refreshActiveTab();
  }

  private showPermitsTab() {
    const { top, bottom } = this.getContentArea();
    const { scene } = this;
    const w = this.panelW - D.MARGIN - R.GAP;
    const list = scene.add.container();
    const permits = getRunState().purchasedPermits;
    let y: number = R.MOBILE_GAP;
    if (!permits.length) {
      const icon = trailIcon(scene, 'book', 0, y + C.BADGE / 2, C.BADGE);
      y += C.BADGE + R.GAP;
      const empty = paragraph(
        scene,
        0,
        y,
        w,
        'No permits yet. Visit the Trading Post to buy one.',
        C.LABEL,
        TRAIL.MUTED,
      );
      list.add([icon, empty]);
      y += empty.displayHeight + R.GAP;
    }
    for (const id of permits) {
      const permit = getPermitById(id);
      if (!permit) continue;
      const x = -w / 2 + D.INSET;
      const textX = x + J.STAMP_W + R.GAP;
      const room = w / 2 - D.INSET - textX;
      const body = cardCopy(scene, [{ text: permit.description, style: 'text' }], room, 'bonus');
      const h = Math.max(J.STAMP_H, body.height + J.HEAD_H) + R.GAP * 2;
      const g = scene.add.graphics();
      inset(g, -w / 2, y, w, h);
      list.add(g);
      const key = id + '.png';
      if (scene.textures.get('permits').has(key)) {
        const image = scene.add.image(x + J.STAMP_W / 2, y + h / 2, 'permits', key);
        list.add(image.setScale(Math.min(J.STAMP_W / image.width, J.STAMP_H / image.height)));
      }
      const textTop = y + (h - J.HEAD_H - body.height) / 2;
      list.add(
        trailText(scene, textX, textTop + J.HEAD_H / 2, permit.name, C.LABEL, {
          align: 0,
          color: TRAIL.GOLD,
          maxWidth: room - J.STAGE * permit.stage,
        }),
      );
      for (let i = 0; i < permit.stage; i++)
        list.add(trailIcon(scene, 'star', textX + room - J.STAGE * (i + 0.5), textTop + J.HEAD_H / 2, J.STAGE));
      body.draw(list, textX, textTop + J.HEAD_H);
      y += h + R.GAP;
    }
    if (isDevMode()) {
      const bw = Math.min(UI.RESULTS.BUTTON_W, w);
      list.add(sign(scene, { x: -bw / 2, y, w: bw, h: R.TOUCH }, 'Add Permit', 'secondary', () => this.devAddPermit()));
      y += R.TOUCH + R.GAP;
    }
    this.openList(top, bottom, y).add(list);
  }
}
