// Shared two-step trail setup. Both the roster and the detail pane own their
// scrolling, so the active choice and the footer always have a stable hit area.
import type { GameObjects, Input, Scene } from 'phaser';
import { ANIM, FONTS, TRAIL, UI } from '../../game/Constants';
import { prefersReducedMotion } from './buttonTheme';
import { createScrollableViewport, type ScrollableViewportHandle } from './ScrollableViewport';
import { wireTapOnlySession } from './pointerDragSession';
import { centerX, centerY, frame, heading, inside, paragraph, sign, vista, type Area } from './frontier';
import { cutRect, diamond, flourish, trailIcon, trailText } from './trailArt';
import type { Button } from './Button';

const P = UI.PICKER;
const F = UI.FRONTIER;
const R = UI.RUN;

export interface JourneyChoice {
  id: string;
  title: string;
  texture: string;
  frame?: string;
  level?: number;
  locked?: boolean;
  beaten?: number;
}

type PickerConfig = {
  title: string;
  choices: JourneyChoice[];
  selected: number;
  detail?: boolean;
  back: () => void;
  load?: () => void;
  seed?: () => void;
  confirm: () => void;
  select: (index: number) => void;
  body: (parent: GameObjects.Container, w: number, y: number, compact: boolean) => number;
};

function viewport(scene: Scene, area: Area) {
  return createScrollableViewport({ scene, x: area.x, y: area.y, width: area.w, height: area.h, indicator: true });
}

function choiceImage(scene: Scene, row: JourneyChoice, x: number, y: number, size: number) {
  const img = scene.add.image(x, y, row.texture, row.frame);
  return img.setScale(size / Math.max(img.width, img.height));
}

/** A flexible grid favors showing the entire roster before it enables scrolling. */
function gridMetrics(area: Area, count: number, stakes: boolean) {
  const phone = area.w < R.COMPACT_W;
  const gap = phone ? P.PHONE_GAP : P.CARD_GAP;
  const cols = stakes
    ? area.w < P.STAKE_COMPACT_W * 1.35
      ? P.STAKE_MOBILE_COLS
      : P.STAKE_COLS
    : area.w < P.PHONE_CELL * 4
      ? 3
      : area.w < P.PHONE_CELL * 6
        ? 4
        : 6;
  const rows = Math.ceil(count / cols);
  const roomW = area.w - 2 * P.OVERFLOW;
  const roomH = area.h - 2 * P.OVERFLOW;
  const width = Math.floor(Math.min(stakes ? P.STAKE_MAX_W : P.MAX_CELL, (roomW + gap) / cols - gap));
  const available = Math.floor((roomH + gap) / rows - gap);
  const height = stakes
    ? Math.max(P.STAKE_MIN_H, Math.min(P.STAKE_H, available, width * 1.22))
    : Math.max(P.PHONE_MIN_H, Math.min(P.CELL_H, available, width * 1.27));
  return { cols, rows, gap, width, height: Math.floor(height) };
}

export class JourneyPicker {
  private readonly grid: GameObjects.Container;
  private readonly detail: GameObjects.Container;
  private readonly gridView: ScrollableViewportHandle;
  private readonly detailView: ScrollableViewportHandle;
  private readonly detailArea: Area;
  private readonly stacked: boolean;
  private readonly buttons: Button[] = [];
  private readonly paintings: Array<(selected: boolean) => void> = [];
  private index: number;
  private inDetail = false;

  constructor(
    private readonly scene: Scene,
    private readonly config: PickerConfig,
  ) {
    const { width, height } = scene.scale;
    this.index = config.selected;
    const pad = height <= R.SHORT_H || width < R.COMPACT_W ? R.COMPACT_PAD : F.GUTTER;
    this.stacked = width < P.WIDE || height < F.MENU_GRID_H;
    const low = height <= R.SHORT_H;
    const headerH = low ? F.LOW_HEADER_H : this.stacked ? F.PHONE_HEADER_H : F.HEADER_H;
    const buttonH = low ? R.TOUCH : F.BAR_HEIGHT;
    const gap = low ? R.MOBILE_GAP : R.GAP;
    const w = Math.min(F.MAX_WIDTH, width - pad * 2);
    const left = Math.round((width - w) / 2);
    const paneW = this.stacked
      ? Math.min(P.PANEL_MAX, w)
      : Math.max(P.DETAIL_MIN, Math.min(P.DETAIL_MAX, Math.round(w * P.DETAIL_FRACTION)));
    const gridW = this.stacked ? w : w - paneW - F.GUTTER;
    const gridArea = { x: left, y: headerH, w: gridW, h: height - headerH - pad - gap - buttonH };
    const panel = {
      x: this.stacked ? Math.round((width - paneW) / 2) : left + w - paneW,
      y: pad,
      w: paneW,
      h: height - pad * 2,
    };
    const stakes = !!config.seed;
    vista(scene, stakes ? 3 : 1, { x: 0, y: 0, w: width, h: height });
    this.grid = scene.add.container();
    this.detail = scene.add.container();

    const title = heading(
      scene,
      centerX(gridArea),
      headerH / 2,
      gridW - 2 * R.GAP,
      config.title,
      this.stacked ? F.MOBILE_HEADER : F.HEADER,
    );
    const decor = scene.add.graphics();
    flourish(decor, centerX(gridArea), headerH / 2, gridW, title.displayWidth);
    this.grid.add([decor, title]);
    this.gridView = viewport(scene, gridArea);
    this.grid.add(this.gridView.root);
    const m = gridMetrics(gridArea, config.choices.length, stakes);
    const pitch = m.height + m.gap;
    const contentHeight = m.rows * pitch - m.gap + P.OVERFLOW * 2;
    this.gridView.setContentHeight(contentHeight);
    for (const [i, choice] of config.choices.entries()) {
      const row = Math.floor(i / m.cols);
      const count = Math.min(m.cols, config.choices.length - row * m.cols);
      const x = Math.round(((i % m.cols) - (count - 1) / 2) * (m.width + m.gap));
      const y = Math.round(row * pitch + m.height / 2 + P.OVERFLOW);
      const cell = { x, y, w: m.width, h: m.height };
      this.drawTile(choice, i, cell, gridArea);
    }
    this.gridView.scrollTo(Math.max(0, Math.floor(this.index / m.cols) * pitch - gridArea.h / 2 + m.height / 2), 0);

    const footer = { x: gridArea.x, y: height - pad - buttonH, w: gridArea.w, h: buttonH };
    const backW = this.stacked ? Math.min(P.BACK_W, Math.floor(gridW * 0.36)) : P.BACK_W;
    this.grid.add(sign(scene, { ...footer, w: backW }, 'Back', 'dark', config.back, undefined, F.BODY));
    if (config.load) {
      const loadW = Math.min(P.LOAD_W, gridW - backW - gap);
      this.grid.add(
        sign(
          scene,
          { ...footer, x: footer.x + gridW - loadW, w: loadW },
          'Load Game',
          'secondary',
          config.load,
          undefined,
          F.BODY,
        ),
      );
    }
    const ruleStart = footer.x + backW + gap;
    const ruleEnd = footer.x + gridW - (config.load ? P.LOAD_W + gap : 0);
    if (ruleEnd - ruleStart > R.TOUCH) {
      const mid = (ruleStart + ruleEnd) / 2;
      flourish(decor, mid, centerY(footer), ruleEnd - ruleStart, R.ICON);
      this.grid.add(trailIcon(scene, stakes ? 'post' : 'skull', mid, centerY(footer), R.ICON));
    }

    this.detail.add(frame(scene.add.graphics(), panel, TRAIL.WALNUT));
    const pane = inside(panel, F.PAD);
    const bar = { x: pane.x, y: pane.y + pane.h - buttonH, w: pane.w, h: buttonH };
    const content = { ...pane, h: bar.y - gap - pane.y };
    this.detailArea = content;
    this.detailView = viewport(scene, content);
    this.detail.add(this.detailView.root);
    this.drawControls(bar, stakes, gap);
    this.setPane(!this.stacked || !!config.detail);
    if (this.inDetail) this.paintDetail(false);
    scene.events.once('shutdown', () => {
      this.gridView.destroy();
      this.detailView.destroy();
    });
  }

  get detailOpen() {
    return this.stacked && this.inDetail;
  }

  select(index: number, audibly = true) {
    if (index < 0 || index >= this.config.choices.length) return;
    if (audibly) this.scene.sound.play('sfx_button', { volume: 0.4 });
    this.paintings[this.index](false);
    this.index = index;
    this.paintings[index](true);
    this.setPane(true);
    this.paintDetail(true);
  }

  showGrid() {
    if (this.stacked) this.setPane(false);
  }

  private setPane(detail: boolean) {
    this.inDetail = detail;
    this.grid.setVisible(!this.stacked || !detail);
    this.detail.setVisible(detail);
    this.gridView.setInputEnabled(this.grid.visible);
    this.detailView.setInputEnabled(detail);
  }

  private drawTile(choice: JourneyChoice, index: number, box: Area, view: Area) {
    const { scene } = this;
    const { x, y, w, h } = box;
    const stakes = !!choice.level;
    const caption = stakes
      ? h < P.CELL_H
        ? P.STAKE_NAME_MIN_H
        : P.STAKE_NAME_H
      : Math.min(P.NAME_H, Math.round(h * 0.235));
    const tile = scene.add.container(x, y).setName(choice.id);
    const face = scene.add.container();
    const bg = scene.add.graphics();
    const iconSize = Math.min(w - R.GAP, h - caption - R.MOBILE_GAP, stakes ? P.STAKE_ICON : P.ART_MAX);
    const img = choiceImage(scene, choice, 0, Math.round(-caption / 2), iconSize);
    if (choice.locked) img.setAlpha(0.68);
    const titleSize = stakes && w < P.CELL_H ? F.SMALL : w >= P.PHONE_CELL ? F.BODY : F.SMALL;
    const title = stakes
      ? paragraph(scene, 0, 0, w - 2 * R.MOBILE_GAP, choice.title, titleSize)
      : trailText(scene, 0, 0, choice.title, titleSize, { maxWidth: w - 2 * R.MOBILE_GAP });
    if (stakes && title.height > caption) title.setFontSize(Math.max(F.KICKER, titleSize - 1));
    title.setOrigin(0.5).setY(Math.round((h - caption) / 2) - 2);
    if (title.displayHeight > caption - F.RIM) title.setScale((caption - F.RIM) / title.height);
    const marker = scene.add.graphics();
    face.add([bg, img, title, marker]);
    if (stakes) {
      const sx = -w / 2 + F.PAD,
        sy = -h / 2 + F.PAD;
      face.add(trailText(scene, sx, sy, String(choice.level), F.SMALL, { font: FONTS.NUMBER, color: TRAIL.GOLD }));
      if (choice.locked) face.add(trailIcon(scene, 'lock', w / 2 - F.PAD, sy, P.STAKE_MARK));
    } else if (choice.beaten) {
      face.add(
        scene.add
          .image(w / 2 - F.NAIL, -h / 2 + F.NAIL, 'difficulty_' + choice.beaten)
          .setDisplaySize(P.THUMB_SIZE, P.THUMB_SIZE),
      );
    }
    const hit = scene.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
    tile.add([face, hit]);
    this.gridView.content.add(tile);
    let active = false;
    const paint = (selected: boolean, hover = false) => {
      active = selected;
      bg.clear().fillStyle(TRAIL.SHADE, 0.8);
      cutRect(bg, -w / 2, -h / 2 + F.RIM, w, h, F.FRAME);
      bg.fillStyle(selected ? TRAIL.LIGHT : hover ? TRAIL.BRASS : TRAIL.EDGE);
      cutRect(bg, -w / 2, -h / 2, w, h, F.FRAME);
      const d = selected ? F.RIM : 1;
      bg.fillStyle(selected ? TRAIL.TEAL : hover ? TRAIL.LEATHER : TRAIL.INK, selected || hover ? 1 : 0.93);
      cutRect(bg, -w / 2 + d, -h / 2 + d, w - 2 * d, h - 2 * d, F.FRAME - d);
      marker.clear();
      if (selected) {
        marker.fillStyle(TRAIL.LIGHT);
        diamond(marker, 0, h / 2 - F.RIM, F.RIM + 1);
      }
      title.setColor(selected ? TRAIL.GOLD : choice.locked ? TRAIL.MUTED : TRAIL.TEXT);
    };
    this.paintings.push(paint);
    paint(index === this.index);
    const lift = (over: boolean) => {
      paint(active, over);
      if (prefersReducedMotion()) return;
      scene.tweens.killTweensOf(face);
      scene.tweens.add({
        targets: face,
        y: over ? -ANIM.TILE_LIFT : 0,
        ease: 'Sine.easeOut',
        duration: ANIM.TILE_HOVER,
      });
    };
    hit.on('pointerover', (p: Input.Pointer) => {
      if (!p.wasTouch) lift(true);
    });
    hit.on('pointerout', () => lift(false));
    hit.on('pointerdown', (p: Input.Pointer) => {
      if (p.y < view.y || p.y > view.y + view.h) return;
      wireTapOnlySession(scene, choice, p, hit, {
        canTap: () => this.grid.visible,
        onTap: () => this.config.select(index),
      });
    });
  }

  private drawControls(area: Area, stakes: boolean, gap: number) {
    const { scene, config } = this;
    let { x, w } = area;
    if (this.stacked) {
      const backW = stakes ? P.COMPACT_BACK_W : Math.min(P.BACK_W, Math.floor(w / 3));
      this.detail.add(sign(scene, { ...area, w: backW }, 'Back', 'dark', () => this.showGrid(), undefined, F.BODY));
      x += backW + gap;
      w -= backW + gap;
    }
    if (config.seed) {
      const seedW = Math.floor((w - gap) * 0.48);
      const seedLabel = seedW < P.PHONE_CELL ? 'Seed' : 'Seeded Run';
      this.buttons.push(sign(scene, { ...area, x, w: seedW }, seedLabel, 'secondary', config.seed, undefined, F.BODY));
      w -= seedW + gap;
      x += seedW + gap;
    }
    this.buttons.push(
      sign(
        scene,
        { ...area, x, w },
        stakes ? 'Embark' : 'Select Difficulty',
        'primary',
        config.confirm,
        w > P.STAKE_MAX_W ? 'wagon' : undefined,
      ),
    );
    this.detail.add(this.buttons);
  }

  private addArrows(parent: GameObjects.Container, artSize: number) {
    const { scene, config } = this;
    const right = this.detailArea.w / 2 - R.MOBILE_GAP - R.TOUCH;
    const navY = artSize / 2;
    for (const direction of [-1, 1]) {
      const next = direction > 0;
      const nav = sign(
        scene,
        { x: next ? right : -right - R.TOUCH, y: navY - R.TOUCH / 2, w: R.TOUCH, h: R.TOUCH },
        '',
        'dark',
        () => {
          const count = config.choices.length;
          config.select((this.index + direction + count) % count);
        },
      );
      nav.setIcon(next ? 'icon_chevron_right' : 'icon_chevron_left', F.NAV_ICON);
      parent.add(nav);
    }
  }

  private paintDetail(animate: boolean) {
    const choice = this.config.choices[this.index];
    this.buttons.forEach((b) => b.setEnabled(!choice.locked));
    const { scene, detailArea: a } = this;
    const compact = a.h < P.FULL_H;
    const w = Math.min(P.BODY_MAX, a.w - F.PAD);
    const root = this.detailView.content;
    root.removeAll(true);
    const body = scene.add.container();
    root.add(body);
    const artSize = Math.floor(
      Math.min(w - 2 * R.TOUCH - R.GAP, Math.max(P.ART_COMPACT, Math.min(P.ART_LARGE, a.h * 0.265))),
    );
    const img = choiceImage(scene, choice, 0, artSize / 2, artSize);
    body.add(img);
    this.addArrows(body, artSize);
    const y = this.config.body(body, w, artSize + R.MOBILE_GAP, compact);
    this.detailView.setContentHeight(y + R.MOBILE_GAP);
    this.detailView.scrollTo(0, 0);
    if (!animate || prefersReducedMotion()) return;
    scene.tweens.add({ targets: body.setAlpha(0), alpha: 1, duration: ANIM.PANEL_FADE, ease: 'Cubic.easeOut' });
    const scale = img.scale;
    scene.tweens.add({ targets: img.setScale(scale * 0.93), scale, duration: ANIM.SIGN_IN, ease: 'Back.easeOut' });
  }
}
