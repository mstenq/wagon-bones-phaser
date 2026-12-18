// ─── RoundInfo ───
// Reusable round column UI (Balatro blind-style) for RoundSelectScene and JourneyInfoModal.

import { GameObjects, Scene, type Input } from 'phaser';
import { GAMEPLAY, FONTS, ROUND_NAMES, TRAIL, UI } from '../../game/Constants';
import { computeRoundReward, computeTargetMiles } from '../../game/runProgression';
import { getRunState } from '../../game/store/runStore';
import {
  selectBlindSizeMultiplier,
  selectBossForLeg,
  selectBossPermitRerollLimit,
  selectSkipPreviewTagForRound,
  selectSkippedTagForRound,
} from '../../game/store/selectors/runSelectors';
import type { DifficultyLevel } from '../../game/types';
import { formatScore } from '../../game/formatScore';
import type { DecimalSource } from '../../game/decimal';
import { trailText, trailIcon, inset, cutRect, trailShade } from './trailArt';
import { arrive, cell, centerX, centerY, frame, heading, paragraph, printImage, sign, type Area } from './frontier';
import { gameRoundBackgroundTextureKey } from '../../game/roundBackgrounds';
import type { BossDef } from '../../data/bosses';
import type { TrailTagDef } from '../../game/types';
import { addTrailTagBadgeIcon, drawTrailTagBadgeBackground } from './TrailTagBadge';

export type RoundColumnState = 'skipped' | 'complete' | 'select' | 'upcoming';

const M = UI.ROUTE;
const R = UI.RUN;
const F = UI.FRONTIER;

export type LegRoundPanelLayout = 'columns' | 'rows';

export interface LegRoundPanelSlot {
  round: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LegRoundPanelGeometry {
  panels: LegRoundPanelSlot[];
  layout: LegRoundPanelLayout;
  compact: boolean;
  gap: number;
}

export function targetMilesForRound(
  leg: number,
  round: number,
  permitScoreReduction: number,
  difficulty: DifficultyLevel = 1,
): DecimalSource {
  const run = getRunState();
  const boss = round === GAMEPLAY.ROUNDS_PER_LEG ? selectBossForLeg(run, leg) : null;
  return computeTargetMiles(leg, round, permitScoreReduction, difficulty, boss, selectBlindSizeMultiplier(run));
}

export function getRoundColumnState(
  round: number,
  currentRound: number,
  skippedRoundsThisLeg: number[],
): RoundColumnState {
  if (skippedRoundsThisLeg.includes(round)) return 'skipped';
  if (round < currentRound) return 'complete';
  if (round === currentRound) return 'select';
  return 'upcoming';
}

export interface RoundInfoConfig {
  round: number;
  state: RoundColumnState;
  leg: number;
  difficulty: DifficultyLevel;
  permitScoreReduction: number;
  skippedTag?: TrailTagDef;
  /** Skip-reward tag for this round (preview on current/upcoming, earned when skipped). */
  skipPreviewTag?: TrailTagDef;
  showActions?: boolean;
  compact?: boolean;
  /** Portrait stacked rows — horizontal content within each panel. */
  stacked?: boolean;
  depth?: number;
  onPlay?: () => void;
  onSkip?: () => void;
  onRerollBoss?: () => void;
  canRerollBoss?: () => boolean;
  onTagHover?: (tag: TrailTagDef, round: number, anchorX: number, anchorY: number) => void;
  onTagHoverEnd?: () => void;
}

export interface LegRoundPanelsConfig {
  bounds: { x: number; y: number; width: number; height: number };
  /** When set, panels are added to this container instead of the scene root. */
  parent?: GameObjects.Container;
  gap?: number;
  layout?: LegRoundPanelLayout;
  currentRound: number;
  leg: number;
  difficulty: DifficultyLevel;
  permitScoreReduction: number;
  skippedRoundsThisLeg: number[];
  getSkippedTagForRound: (round: number) => TrailTagDef | undefined;
  getSkipPreviewTagForRound?: (round: number) => TrailTagDef | undefined;
  showActions?: boolean;
  compact?: boolean;
  depth?: number;
  onPlay?: () => void;
  onSkip?: () => void;
  onRerollBoss?: () => void;
  canRerollBoss?: () => boolean;
  onTagHover?: (tag: TrailTagDef, round: number, anchorX: number, anchorY: number) => void;
  onTagHoverEnd?: () => void;
}

/** Compute panel slots for three leg rounds within a bounding box. */
export function computeLegRoundPanelGeometry(
  bounds: LegRoundPanelsConfig['bounds'],
  options: {
    gap?: number;
    compact?: boolean;
    layout?: LegRoundPanelLayout;
    currentRound?: number;
    showActions?: boolean;
    skippedRoundsThisLeg?: number[];
  } = {},
): LegRoundPanelGeometry {
  const compact = options.compact ?? false;
  const layout =
    options.layout ?? (bounds.width < R.ROUND_LIST_W || bounds.height < M.COMPACT_COLUMNS_H ? 'rows' : 'columns');
  const count = GAMEPLAY.ROUNDS_PER_LEG;
  const rows = layout === 'rows';
  const gap = options.gap ?? (bounds.height < M.TINY_H ? M.SMALL_GAP : rows || compact ? M.ROW_GAP : M.GAP);
  const maxWidth = rows ? M.LIMIT_W : count * (compact ? M.COMPACT_W : M.MAX_W) + (count - 1) * gap;
  const width = Math.floor(Math.min(bounds.width, maxWidth));
  const height = Math.floor(Math.min(bounds.height, rows ? M.LIST_H : M.MAX_H));
  const box = {
    x: Math.round(bounds.x + (bounds.width - width) / 2),
    y: Math.round(bounds.y + (bounds.height - height) / 2),
    w: width,
    h: height,
  };
  const panels: LegRoundPanelSlot[] = [];
  const controls = options.showActions ? R.TOUCH + M.SMALL_GAP : 0;
  const bossExtra = Math.max(0, Math.min(M.BOSS_EXTRA, height - (count - 1) * gap - controls - count * M.ROW_MIN_H));
  const rowRoom = { ...box, h: height - controls - bossExtra };
  let y = box.y;
  for (let i = 0; i < count; i++) {
    const slot = cell(rows ? rowRoom : box, count, i, gap, rows);
    const round = i + 1;
    if (rows) {
      slot.y = y;
      if (round === (options.currentRound ?? 1)) slot.h += controls;
      if (round === count) slot.h += bossExtra;
      y += slot.h + gap;
    }
    panels.push({ round, x: slot.x, y: slot.y, width: slot.w, height: slot.h });
  }
  return { panels, layout, compact, gap };
}

/** Build three round columns for the current leg within a bounding box. */
export function createLegRoundPanels(scene: Scene, config: LegRoundPanelsConfig): RoundInfoPanel[] {
  const geometry = computeLegRoundPanelGeometry(config.bounds, {
    gap: config.gap,
    compact: config.compact,
    layout: config.layout,
    currentRound: config.currentRound,
    showActions: config.showActions,
    skippedRoundsThisLeg: config.skippedRoundsThisLeg,
  });
  const panels: RoundInfoPanel[] = [];

  for (const slot of geometry.panels) {
    const r = slot.round;
    const state = getRoundColumnState(r, config.currentRound, config.skippedRoundsThisLeg);
    const isSkippable = r <= 2;
    const skipPreviewTag =
      isSkippable && !config.skippedRoundsThisLeg.includes(r) ? config.getSkipPreviewTagForRound?.(r) : undefined;
    const panel = new RoundInfoPanel(scene, slot.x, slot.y, slot.width, slot.height, {
      round: r,
      state,
      leg: config.leg,
      difficulty: config.difficulty,
      permitScoreReduction: config.permitScoreReduction,
      skippedTag: config.getSkippedTagForRound(r),
      skipPreviewTag,
      showActions: config.showActions,
      compact: geometry.compact,
      stacked: geometry.layout === 'rows',
      depth: config.depth,
      onPlay: config.onPlay,
      onSkip: config.onSkip,
      onRerollBoss: config.onRerollBoss,
      canRerollBoss: config.canRerollBoss,
      onTagHover: config.onTagHover,
      onTagHoverEnd: config.onTagHoverEnd,
    });
    panels.push(panel);
    if (config.showActions) arrive(scene, panel, r - 1);
    if (config.parent) {
      config.parent.add(panel);
    } else {
      scene.add.existing(panel);
    }
  }

  return panels;
}

/** Build panels from current player state (convenience for modals). */
export function createLegRoundPanelsForPlayer(
  scene: Scene,
  bounds: LegRoundPanelsConfig['bounds'],
  options?: Omit<
    LegRoundPanelsConfig,
    | 'bounds'
    | 'currentRound'
    | 'leg'
    | 'difficulty'
    | 'permitScoreReduction'
    | 'skippedRoundsThisLeg'
    | 'getSkippedTagForRound'
    | 'getSkipPreviewTagForRound'
  >,
): RoundInfoPanel[] {
  const run = getRunState();
  return createLegRoundPanels(scene, {
    bounds,
    currentRound: run.round,
    leg: run.leg,
    difficulty: run.difficulty,
    permitScoreReduction: run.permitScoreReduction,
    skippedRoundsThisLeg: run.skippedRoundsThisLeg,
    getSkippedTagForRound: (r) => selectSkippedTagForRound(run, r),
    getSkipPreviewTagForRound: (r) => selectSkipPreviewTagForRound(run, r),
    ...options,
  });
}

const states: Record<RoundColumnState, string> = {
  skipped: 'Skipped',
  complete: 'Cleared',
  select: 'Current',
  upcoming: 'Ahead',
};

/** One route stop. All art, labels and input move with the same local panel. */
export class RoundInfoPanel extends GameObjects.Container {
  private readonly boss: BossDef | null;
  private readonly tag?: TrailTagDef;
  private readonly play: boolean;
  private readonly reroll: boolean;
  private readonly reward: number;
  private readonly miles: string;
  private readonly current: boolean;
  private readonly complete: boolean;

  constructor(
    scene: Scene,
    x: number,
    y: number,
    width: number,
    height: number,
    private readonly config: RoundInfoConfig,
  ) {
    super(scene, x, y);
    this.setSize(width, height).setDepth(config.depth ?? 0);
    const { round, state, leg, difficulty } = config;
    this.current = state === 'select';
    this.complete = state === 'skipped' || state === 'complete';
    this.play = !!config.showActions && this.current;
    this.boss = round === GAMEPLAY.ROUNDS_PER_LEG ? (selectBossForLeg(getRunState(), leg) ?? null) : null;
    this.reroll = !!(
      config.showActions &&
      this.boss &&
      !this.complete &&
      config.onRerollBoss &&
      selectBossPermitRerollLimit(getRunState()) !== 0
    );
    this.tag = state === 'skipped' ? config.skippedTag : this.complete ? undefined : config.skipPreviewTag;
    this.reward = computeRoundReward(round, difficulty);
    this.miles = formatScore(targetMilesForRound(leg, round, config.permitScoreReduction, difficulty)) + ' mi';
    const box = { x: 0, y: 0, w: width, h: height };
    const trim = this.current ? TRAIL.LIGHT : this.boss ? TRAIL.RUST : TRAIL.EDGE;
    this.add(frame(scene.add.graphics(), box, this.current ? TRAIL.FELT : TRAIL.WALNUT, trim, false));
    if (config.stacked) this.row();
    else this.column();
    if (this.complete) this.setAlpha(0.75);
  }

  private landscape(a: Area, caption: boolean) {
    const img = this.boss
      ? this.scene.add.image(0, 0, 'bosses', 'showdowns/' + this.boss.id + '.png')
      : this.config.round === 2
        ? this.scene.add.image(0, 0, 'trail_events', 'river_crossing.png')
        : this.scene.add.image(0, 0, gameRoundBackgroundTextureKey(1));
    const focus = this.boss ? { x: M.SHOWDOWN_FOCUS_X[this.boss.id], y: M.SHOWDOWN_FOCUS_Y } : undefined;
    this.add(printImage(img, a, focus));
    if (caption) this.add(trailShade(this.scene, 'caption', a));
  }

  private column() {
    const { scene, width: w, height: h, config } = this;
    const cx = w / 2;
    const compact = config.compact || h < UI.RUN.SUMMARY_SPLIT_H || w < M.COMPACT_COL_W;
    const gap = compact ? M.ART_PAD : M.PAD;
    const hasActions = this.play || this.reroll;
    const actionsH = hasActions ? R.TOUCH + gap : 0;
    const statsH = compact ? M.SCORE_COMPACT_H : M.SCORE_H;
    // Align landmarks and targets across the three columns, including the boss stop.
    const artH = Math.floor(
      Math.min(h * 0.46, h - gap * 3 - statsH - (config.showActions ? R.TOUCH + gap : 0) - M.SCORE_H),
    );
    const art = { x: M.ART_PAD, y: M.ART_PAD, w: w - 2 * M.ART_PAD, h: artH - M.ART_PAD };
    this.landscape(art, true);
    const plate = scene.add.graphics();
    // Leave the middle of the picture clear even in the narrow Journey Info cards.
    const narrow = w < M.COMPACT_COL_W;
    const state = states[config.state].toUpperCase();
    const status = trailText(scene, 0, 0, narrow ? state : config.round + '  ·  ' + state, M.MICRO, {
      color: this.current ? TRAIL.GREEN : TRAIL.TEXT,
      tracking: narrow ? 0 : 1,
    });
    const idW = status.width + (narrow ? M.PAD : F.GUTTER);
    const idH = narrow ? M.LABEL_H : M.STATE_H;
    const inset = narrow ? M.ART_PAD + F.RIM : M.PAD;
    plate.fillStyle(this.current ? TRAIL.FELT : TRAIL.INK, 0.94);
    cutRect(plate, inset, inset, idW, idH, F.RIM);
    plate.fillStyle(this.current ? TRAIL.LIGHT : TRAIL.EDGE).fillRect(art.x, artH, art.w, 1);
    this.add([plate, status.setPosition(inset + idW / 2, inset + idH / 2)]);
    this.add(
      heading(
        scene,
        cx,
        artH - (compact ? F.SUBHEAD : F.ROW),
        w - F.GUTTER,
        ROUND_NAMES[config.round - 1],
        compact ? F.SUBHEAD : F.MOBILE_HEADER,
      ),
    );
    const contentBottom = h - actionsH - gap;
    const statsY =
      artH + Math.max(0, (h - artH - statsH - (config.showActions ? R.TOUCH + gap : 0) - M.SCORE_H - gap) / 2);
    this.add(
      trailText(scene, cx, statsY + statsH * 0.33, this.miles, compact ? M.SMALL_TARGET : M.TARGET, {
        color: this.current ? TRAIL.GREEN : TRAIL.TEXT,
        font: FONTS.NUMBER,
        maxWidth: w - F.GUTTER,
      }),
    );
    const rewardLabel = this.reward ? 'Base reward  $' + this.reward : 'No round reward';
    const reward = trailText(scene, cx, statsY + statsH * 0.77, rewardLabel, compact ? M.LABEL : F.BODY, {
      color: this.reward ? TRAIL.GOLD : TRAIL.DANGER,
      maxWidth: w - F.GUTTER - R.MINI_ICON,
    });
    if (this.reward) {
      reward.x += R.MINI_ICON / 2;
      this.add(trailIcon(scene, 'coin', cx - reward.displayWidth / 2 - R.MOBILE_GAP, reward.y, R.MINI_ICON));
    }
    this.add(reward);
    const footerH = this.boss ? contentBottom - statsY - statsH : M.FOOTER;
    const footer = {
      x: M.PAD,
      y: Math.floor((contentBottom - footerH + statsY + statsH) / 2),
      w: w - M.PAD * 2,
      h: footerH,
    };
    if (this.boss) this.warning(footer);
    else if (this.tag) this.skipReward(footer, this.tag, true);
    else this.add(heading(scene, cx, centerY(footer), footer.w, states[config.state], F.SUBHEAD, TRAIL.MUTED));
    if (hasActions) this.actions({ x: M.PAD, y: h - gap - R.TOUCH, w: w - 2 * M.PAD, h: R.TOUCH });
  }

  private row() {
    const { scene, width: w, height: h, config } = this;
    const bodyH = h - (this.play ? R.TOUCH + M.SMALL_GAP : 0);
    const tight = bodyH < M.LOW_ROW;
    const tiny = bodyH < R.TOUCH;
    const pad = tiny ? F.RIM : M.ART_PAD;
    const mid = bodyH / 2;
    const rerollInRow = this.reroll && !this.play;
    const leftAction = rerollInRow && w < M.REROLL_INLINE_W;
    const artW = leftAction
      ? Math.min(M.BOSS_REROLL_W, Math.floor(w * 0.25))
      : Math.min(M.ROW_ART, Math.floor(w * 0.24), bodyH - 2 * pad);
    const left = artW + pad + R.COMPACT_PAD;
    const aux = rerollInRow && !leftAction ? M.BOSS_REROLL_W : this.tag ? R.TOUCH : 0;
    const right = w - aux - R.COMPACT_PAD;
    const room = right - left;
    const art = { x: pad, y: pad, w: artW, h: bodyH - 2 * pad };
    if (leftAction) {
      // Stack the reroll and portrait to give long boss effects a full text column.
      const remaining = art.h - R.TOUCH - R.MOBILE_GAP;
      const showArt = remaining >= R.TOUCH;
      if (showArt) this.landscape({ ...art, h: remaining }, false);
      this.actions({ ...art, y: showArt ? bodyH - R.TOUCH - pad : mid - R.TOUCH / 2, h: R.TOUCH });
    } else this.landscape(art, false);
    const state = states[config.state];
    const headingText = this.boss ? this.boss.name : ROUND_NAMES[config.round - 1];
    const lineH = tiny ? M.MICRO : tight ? M.LABEL : M.SMALL_TARGET;
    const contextH = bodyH >= M.MID_ROW + (this.boss && room < M.LOW_ROW * 4 ? M.LABEL_H : 0) ? M.LABEL_H : 0;
    const titleW = room * (this.boss ? 0.58 : 0.52);
    const tagLine = !!this.tag && bodyH >= M.MID_ROW;
    const headY = this.boss ? Math.min(mid, contextH + lineH / 2 + pad) : mid + (tagLine ? 0 : contextH / 2);
    if (tagLine) {
      const tagLabel = (this.complete ? 'Earned  ·  ' : 'Skip for  ·  ') + this.tag!.name;
      this.add(
        trailText(scene, left, headY + F.ROW, tagLabel, M.LABEL, { align: 0, color: TRAIL.MUTED, maxWidth: room }),
      );
    }
    if (contextH) {
      const line = this.boss ? 'Showdown' : state;
      this.add(
        trailText(scene, left, headY - lineH, '0' + config.round + '  ·  ' + line.toUpperCase(), M.MICRO, {
          align: 0,
          tracking: 1,
          color: this.current ? TRAIL.GREEN : TRAIL.MUTED,
          maxWidth: titleW,
        }),
      );
    }
    this.add(
      trailText(scene, left, headY, headingText, lineH, {
        font: this.boss ? FONTS.TITLE : FONTS.WESTERN,
        align: 0,
        color: this.boss ? TRAIL.GOLD : TRAIL.TEXT,
        maxWidth: titleW - R.MOBILE_GAP,
      }),
    );
    const money = this.reward ? '$' + this.reward : '$0';
    const statsW = room - titleW;
    this.add(
      trailText(scene, right, headY, this.miles + '  ·  ' + money, lineH, {
        align: 1,
        color: TRAIL.GOLD,
        maxWidth: statsW,
      }),
    );
    if (this.boss) {
      const top = headY + lineH / 2 + F.RIM;
      const warning = paragraph(
        scene,
        left,
        top,
        room,
        this.boss.description,
        bodyH > M.MID_ROW + M.LABEL_H ? F.SMALL : M.MICRO,
        TRAIL.TEXT,
        'left',
      );
      warning.setScale(Math.max(0, Math.min(warning.scale, (bodyH - top - R.MOBILE_GAP) / warning.height)));
      this.add(warning);
    } else if (this.complete && !contextH) {
      const mark = trailText(scene, art.x + art.w / 2, mid, state, M.MICRO, {
        color: TRAIL.TEXT,
        stroke: 3,
        maxWidth: art.w,
      });
      this.add(mark);
    }
    if (this.tag)
      this.skipReward(
        { x: w - aux - R.MOBILE_GAP, y: Math.max(0, mid - aux / 2), w: aux, h: Math.min(aux, bodyH) },
        this.tag,
        false,
      );
    if (rerollInRow && !leftAction) this.actions({ x: right + F.RIM, y: mid - R.TOUCH / 2, w: aux, h: R.TOUCH });
    if (this.play) this.actions({ x: R.COMPACT_PAD, y: h - R.TOUCH - M.ART_PAD, w: w - 2 * R.COMPACT_PAD, h: R.TOUCH });
  }

  private warning(a: Area) {
    if (!this.boss) return;
    const name = trailText(this.scene, centerX(a), a.y + M.LABEL_H / 2, this.boss.name, F.BODY, {
      color: TRAIL.GOLD,
      maxWidth: a.w,
    });
    const label = paragraph(this.scene, centerX(a), a.y + M.LABEL_H, a.w, this.boss.description, M.LABEL);
    label.setScale(Math.min(label.scale, (a.h - M.LABEL_H) / label.height));
    const offset = Math.floor((a.h - M.LABEL_H - label.displayHeight) / 2);
    name.y += offset;
    label.y += offset;
    this.add([name, label]);
  }

  private actions(a: Area) {
    const { scene, config } = this;
    const skip = this.play && !!this.tag;
    const both = this.play && (skip || this.reroll);
    const small = a.w <= M.COMPACT_W;
    const alt = both ? cell(a, 2, 0, M.BUTTON_GAP) : a;
    if (this.reroll) {
      const reroll = sign(
        scene,
        alt,
        'Reroll $' + GAMEPLAY.BOSS_REROLL_COST,
        'warning',
        config.onRerollBoss!,
        undefined,
        F.SMALL,
      );
      if (alt.w <= M.BOSS_REROLL_W) reroll.setWrappedCaption(M.LABEL);
      this.add(reroll.setEnabled(config.canRerollBoss?.() ?? true));
    } else if (skip && config.onSkip) {
      this.add(sign(scene, alt, 'Skip', 'secondary', config.onSkip, undefined, F.BODY));
    }
    if (this.play && config.onPlay) {
      const play = both ? cell(a, 2, 1, M.BUTTON_GAP) : a;
      this.add(
        sign(
          scene,
          play,
          play.w < M.TAG_W ? 'Play' : 'Play Round',
          'primary',
          config.onPlay,
          undefined,
          small ? F.SMALL : F.BODY,
        ),
      );
    }
  }

  private skipReward(a: Area, tag: TrailTagDef, full: boolean) {
    const { scene, config } = this;
    const size = full || this.height >= M.LOW_ROW ? M.BADGE : M.MINI_BADGE;
    const x = full ? a.x + R.MOBILE_GAP : centerX(a) - size / 2;
    const y = centerY(a) - size / 2;
    if (full) {
      const back = scene.add.graphics();
      inset(back, a.x, a.y, a.w, a.h);
      const labelX = x + size + R.COMPACT_PAD;
      const maxWidth = a.x + a.w - labelX - R.MOBILE_GAP;
      const label = trailText(
        scene,
        labelX,
        centerY(a) - M.MICRO,
        this.complete ? 'TAG EARNED' : 'SKIP REWARD',
        M.MICRO,
        { color: TRAIL.MUTED, align: 0, tracking: 1, maxWidth },
      );
      const name = trailText(scene, labelX, centerY(a) + R.COMPACT_PAD, tag.name, F.BODY, {
        align: 0,
        maxWidth,
        color: TRAIL.GOLD,
      });
      this.add([back, label, name]);
    }
    const badge = scene.add.graphics();
    drawTrailTagBadgeBackground(badge, x, y, size, tag.category);
    this.add(badge);
    addTrailTagBadgeIcon(scene, this, x, y, size, tag.id);
    if (!config.onTagHover) return;
    const zone = scene.add
      .zone(centerX(a), centerY(a), a.w, Math.max(a.h, R.TOUCH))
      .setInteractive({ useHandCursor: true });
    const show = () => {
      const m = zone.getWorldTransformMatrix();
      config.onTagHover?.(tag, config.round, m.tx, m.ty);
    };
    zone.on('pointerover', (pointer: Input.Pointer) => {
      if (!pointer.wasTouch) show();
    });
    zone.on('pointerout', (pointer: Input.Pointer) => {
      if (!pointer.wasTouch) config.onTagHoverEnd?.();
    });
    zone.on('pointerdown', (pointer: Input.Pointer) => {
      if (pointer.wasTouch) show();
    });
    this.add(zone);
  }
}
