// ─── Dev-only GameScene controls (background picker + dev win) ───

import type { Scene } from 'phaser';
import * as Phaser from 'phaser';
import { isDevMode } from '../../../game/DevMode';
import { FONTS, TEXT_COLORS } from '../../../game/Constants';
import { Button } from '../../ui/Button';

export type GameSceneDevPanelDeps = {
  scene: Scene;
  onDevWin: () => void;
  onDevBgCycle: (delta: number) => void;
  getDevBgIndex: () => number;
  getDevBgCount: () => number;
};

export class GameSceneDevPanel {
  private devWinBtn: Button | null = null;
  private devBgPrevBtn: Button | null = null;
  private devBgNextBtn: Button | null = null;
  private devBgLabel: Phaser.GameObjects.Text | null = null;

  constructor(private readonly deps: GameSceneDevPanelDeps) {}

  build(): void {
    if (isDevMode()) {
      const devBtnX = this.deps.scene.scale.width - 70;
      this.devWinBtn = new Button(this.deps.scene, devBtnX, 280, 'Dev Win', {
        variant: 'warning',
        size: 'sm',
        width: 120,
      }).onClick(() => this.deps.onDevWin());
      this.devWinBtn.setDepth(100);

      this.devBgLabel = this.deps.scene.add
        .text(devBtnX, 316, this.formatBgLabel(), {
          fontFamily: FONTS.PRIMARY,
          fontSize: '11px',
          color: TEXT_COLORS.SECONDARY,
          align: 'center',
        })
        .setOrigin(0.5)
        .setDepth(100);

      this.devBgPrevBtn = new Button(this.deps.scene, devBtnX - 40, 342, '◀', {
        variant: 'secondary',
        width: 48,
        height: 28,
      }).onClick(() => this.deps.onDevBgCycle(-1));
      this.devBgPrevBtn.setDepth(100);
      this.devBgPrevBtn.setLabelFontSize(14);

      this.devBgNextBtn = new Button(this.deps.scene, devBtnX + 40, 342, '▶', {
        variant: 'secondary',
        width: 48,
        height: 28,
      }).onClick(() => this.deps.onDevBgCycle(1));
      this.devBgNextBtn.setDepth(100);
      this.devBgNextBtn.setLabelFontSize(14);
    } else {
      this.devWinBtn = null;
      this.devBgPrevBtn = null;
      this.devBgNextBtn = null;
      this.devBgLabel = null;
    }
  }

  getDevWinBtn(): Button | null {
    return this.devWinBtn;
  }

  update(): void {
    this.updateBgPreviewLabel();
  }

  private formatBgLabel(): string {
    return `BG ${this.deps.getDevBgIndex()}/${this.deps.getDevBgCount()}`;
  }

  private updateBgPreviewLabel(): void {
    this.devBgLabel?.setText(this.formatBgLabel());
  }
}
