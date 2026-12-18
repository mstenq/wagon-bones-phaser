// ─── Constants (No Phaser imports) ───
// All magic numbers, colors, sizing, and config values in one file.
// When tuning gameplay or visuals, change values here — not in game logic.

import type { DifficultyDef } from './types';

// ─── Game Canvas ───
export const GAME = {
  WIDTH: 1024,
  HEIGHT: 768,
  BACKGROUND_COLOR: '#180f15',
  BACKGROUND_HEX: 0x180f15,
};

// ─── Gameplay Defaults ───
export const ROUND_NAMES = ['Mile Marker', 'River Ford', 'Showdown'] as const;

export const GAMEPLAY = {
  MAX_DAYS: 4,
  MAX_REROLLS: 4,
  ROLL_SIZE: 8,
  SCORE_SIZE: 5,
  STARTING_DICE: 50,
  STARTING_MONEY: 4,
  MAX_EQUIPMENT_SLOTS: 5,
  MAX_CONSUMABLE_SLOTS: 2,
  SHOP_SLOTS: 2,
  SHOP_REROLL_COST: 5,
  BOSS_REROLL_COST: 10,
  LEGS: 8, // story-complete threshold (8-leg Oregon Trail)
  MAX_LEGS: 39, // endless mode cap (see src/data/target_miles.ts)
  ROUNDS_PER_LEG: 3,
  /** Numbered game-round backgrounds in public/assets/backgrounds/ (1.png … N.png) */
  ROUND_BACKGROUND_COUNT: 16,
  // Round difficulty multiplier within a leg (round 1 = 1x, round 2 = 1.5x, round 3/boss = 2x)
  ROUND_MULTIPLIERS: [1, 1.5, 2],
  // Money earned for completing each round (index 0 = round 1)
  ROUND_REWARDS: [3, 4, 5],
  // Interest: $1 per INTEREST_PER dollars held, capped at INTEREST_CAP
  INTEREST_PER: 5,
  INTEREST_CAP: 25, // default cap; vouchers can raise this
  /** Miles/score at or above this use Balatro-style scientific notation (e.g. 1.27e11) */
  SCORE_SCIENTIFIC_THRESHOLD: 1e11,
  /** Decimal places for mult/miles products (avoids float drift in scoring math) */
  SCORE_MATH_DECIMALS: 2,
  /** Money earned per trigger when a gold die is held (not scored) at round end */
  GOLD_DICE_HELD_MONEY: 3,
  /** Auto-save interval while a run is in progress (localStorage, ms) */
  AUTOSAVE_INTERVAL_MS: 10_000,
  /** localStorage key for the auto-save snapshot */
  AUTOSAVE_STORAGE_KEY: 'wagon-bones-autosave',
  /** localStorage key for the snapshot before the last autosave change (debug retesting) */
  AUTOSAVE_PREV_STORAGE_KEY: 'wagon-bones-autosave-prev',
  /** localStorage key for user preferences (audio, etc.) — not part of auto-save */
  PREFERENCES_STORAGE_KEY: 'wagon-bones-preferences',
  /** localStorage key for cross-run user stats (per-profession difficulty progression) */
  USER_STATS_STORAGE_KEY: 'wagon-bones-user-stats',
};

export const DIFFICULTIES: DifficultyDef[] = [
  {
    level: 1,
    id: 'clear_skies',
    name: 'Clear Skies',
    description: 'Base difficulty. The trail is calm.',
    color: 0xffffff,
    effects: [],
  },
  {
    level: 2,
    id: 'thin_supplies',
    name: 'Thin Supplies',
    description: 'Round 1 of each leg gives no money reward.',
    color: 0xff6666,
    effects: ['No reward for Round 1'],
  },
  {
    level: 3,
    id: 'rough_trail',
    name: 'Rough Trail',
    description: 'Target miles escalate faster each leg.',
    color: 0x66cc66,
    effects: ['No reward for Round 1', 'Increased mile targets'],
  },
  {
    level: 4,
    id: 'cursed_relics',
    name: 'Cursed Relics',
    description: 'Cursed equipment cannot be sold.',
    color: 0x333333,
    effects: ['No reward for Round 1', 'Increased mile targets', 'Cursed equipment'],
  },
  {
    level: 5,
    id: 'harsh_rations',
    name: 'Harsh Rations',
    description: 'Lose 1 reroll per round.',
    color: 0x6688ff,
    effects: ['No reward for Round 1', 'Increased mile targets', 'Cursed equipment', '-1 Reroll'],
  },
  {
    level: 6,
    id: 'deadly_frontier',
    name: 'Deadly Frontier',
    description: 'Mile targets become brutal.',
    color: 0xaa44ff,
    effects: ['No reward for Round 1', 'Brutal mile targets', 'Cursed equipment', '-1 Reroll'],
  },
  {
    level: 7,
    id: 'spoiled_goods',
    name: 'Spoiled Goods',
    description: 'Perishable equipment (destroyed after 5 rounds).',
    color: 0xff8800,
    effects: ['No reward for Round 1', 'Brutal mile targets', 'Cursed equipment', '-1 Reroll', 'Perishable equipment'],
  },
  {
    level: 8,
    id: 'debt_to_company_store',
    name: 'Debt to the Company Store',
    description: 'Leased equipment requires $3/round upkeep.',
    color: 0xffd700,
    effects: [
      'No reward for Round 1',
      'Brutal mile targets',
      'Cursed equipment',
      '-1 Reroll',
      'Perishable equipment',
      'Leased equipment',
    ],
  },
];

export const EQUIPMENT_MODIFIER = {
  CURSED_RATE: 0.3,
  PERISHABLE_RATE: 0.3,
  PERISHABLE_ROUNDS: 5,
  LEASED_RATE: 0.3,
  LEASED_UPKEEP: 3,
  LEASED_BUY_PRICE: 1,
} as const;

// ─── RNG / Chance Tuning ───
export const CHANCES = {
  RARE: 0.05,
  UNCOMMON: 0.25,
  COMMON: 0.7,
  /** Pandora's Box / Spiritual Journey spawn rate in eligible booster packs */
  RARE_PACK_CARD: 3 / 1000,
};

/** Frontier cards that only appear in booster packs — never shop, trail events, or random grants. */
export const PACK_ONLY_FRONTIER_IDS = new Set(['pandoras_box', 'spiritual_journey']);

/** Supply card ids excluded from booster pack generation (in-run only). */
export const PACK_EXCLUDED_SUPPLY_IDS: string[] = ['medicine'];

// ─── Shop Stock Category Weights ───
// Controls the mix of equipment vs consumables in shop slots.
// Each slot rolls independently from this weighted pool.
export const SHOP_WEIGHTS = {
  equipment: 20, // ~71%
  supply: 4, // ~14%
  trail_guide: 4, // ~14%
  dice: 4, // unlocked by dice permits
  frontier: 2, // added when Demon Hunter profession is active
};

// ─── Pack Weight Multipliers ───
// Multiply against each pack's base JSON weight to control shop generation.
// Set a category to 0 to never see it, or crank it up for testing.
export const PACK_WEIGHTS = {
  // Category multipliers
  dice: 1.0,
  supply: 1.0,
  trail_guide: 1.0,
  frontier: 1.0,
  equipment: 1.0,
  // Tier multipliers (stacks with category)
  normal: 1.0,
  jumbo: 1.0,
  mega: 1.0,
};

// ─── Colors (hex numbers for Phaser tints/fills) ───
export const COLORS = {
  // Backgrounds
  BG_PRIMARY: 0x1d1716,
  BG_DARK: 0x0a0a1a,
  BG_CARD: 0x2a2a3a,
  BG_PANEL: 0x1e1e3a,
  BG_WIN: 0x1a3a1a,
  BG_LOSE: 0x3a1a1a,

  // Button (legacy flat style)
  BTN_DEFAULT: 0x3a3a5c,
  BTN_HOVER: 0x5a5a8c,
  BTN_DISABLED: 0x2a2a3a,

  // Playful button face colors (Tailwind 500 palette)
  BTN_FACE_PRIMARY: 0x3b82f6,
  BTN_FACE_SECONDARY: 0xffffff,
  BTN_FACE_DARK: 0x2d3236,
  BTN_FACE_DANGER: 0xef4444,
  BTN_FACE_WARNING: 0xf97316,
  BTN_FACE_SUCCESS: 0x22c55e,
  BTN_FACE_DISABLED: 0x9ca3af,

  // Tooltip
  TOOLTIP_BG: 0x1a1a2e,
  TOOLTIP_BORDER: 0x555588,

  // Accents
  GOLD: 0xffd700,
  SELECTION: 0xffcc00,
  SELECTION_BORDER: 0x44ff44,
  SCORE_GREEN: 0x44ff44,
  ERROR_RED: 0xff4444,
  PANEL_BORDER: 0x6666aa,

  // Sidebar sections
  SIDEBAR_SECTION: 0x1a1a30,
  SIDEBAR_SECTION_BORDER: 0xffffff,

  // Score display (Balatro-style chips/mult)
  MILES_BG: 0x2266cc,
  MULT_BG: 0xcc3333,
};

// ─── Text Colors (CSS strings for Phaser Text objects) ───
export const TEXT_COLORS = {
  PRIMARY: '#ffffff',
  SECONDARY: '#ebebeb',
  MUTED: '#c0c0c0',
  DISABLED: '#b0b0b0',
  /** Dark label on disabled playful button face (BTN_FACE_DISABLED) */
  BTN_DISABLED_LABEL: '#1f2937',
  GOLD: '#ffcc00',
  MONEY: '#ffd700',
  SCORE_GREEN: '#a2d752',
  ERROR_RED: '#ff4444',
  WIN: '#44ff44',
  LOSE: '#ff4444',
  LABEL: '#888888',
};

// ─── Fonts ───
// The run UI combines carved headings with serif body text and chunky figures.
/** Stylized display font used for numeric stat values (money, score, miles, mult…). */
export const FONT_NUMBER = 'Angkor';
/** Serif font used for titles, labels, and body copy. */
export const FONT_TITLE = 'Bree Serif';

export const FONTS = {
  WESTERN: 'Rye',
  PRIMARY: FONT_TITLE,
  HEADING: FONT_TITLE,
  /** Titles, labels, and body copy. */
  TITLE: FONT_TITLE,
  /** Big numeric stat values. */
  NUMBER: FONT_NUMBER,
};

// ─── UI Textures (tileable panel backgrounds) ───
// Tileable felt for the dice tray.
export const TEXTURES = {
  PANEL_GREEN: 'tex_green',
} as const;

// Run UI palette. Wood, brass and ink repeat across the cabinet, racks, trays and signs.
export const TRAIL = {
  INK: 0x180f15,
  SHADE: 0x100b10,
  WALNUT: 0x372329,
  TIMBER: 0x69392b,
  OAK: 0x9d5935,
  LEATHER: 0x432a25,
  EDGE: 0x805237,
  BRASS: 0xc58a49,
  LIGHT: 0xffd78e,
  PAPER: 0xffe5b0,
  TAN: 0xe4b77c,
  SEPIA: '#704427',
  STAMP: '#8d3528',
  INK_GREEN: '#14564a',
  TEAL: 0x24514b,
  TAG: {
    shop: 0x548db8,
    shop_aura: 0x9a72c5,
    boss: 0xbe5143,
    immediate_pack: 0x589768,
    immediate_money: 0xeab34d,
    immediate_equipment: 0xbe8457,
    immediate_upgrade: 0xe89044,
    next_round: 0x4bada1,
    meta: 0xd47e9d,
  },
  FELT: 0x143534,
  SKY: 0x34729b,
  RUST: 0xac4134,
  RED: 0xff6753,
  TEXT: '#fff1cf',
  MUTED: '#d7b892',
  GOLD: '#ffd172',
  DARK: '#291718',
  DANGER: '#ff967e',
  BUY: 0x246e5c,
  USE: 0x985123,
  GREEN: '#9fdfbb',
  // Face, bevel, keyline and type for signs. All variants use the same touch/tilt mechanics.
  BUTTON: {
    primary: { face: 0x227863, light: 0x66c799, base: 0x143f38, text: '#fffae2' },
    success: { face: 0x227863, light: 0x66c799, base: 0x143f38, text: '#fffae2' },
    warning: { face: 0xc6652d, light: 0xffb958, base: 0x753217, text: '#fff6cb' },
    danger: { face: 0xa73f32, light: 0xed8660, base: 0x592223, text: '#fff0cf' },
    secondary: { face: 0x73402b, light: 0xd6914d, base: 0x391e1d, text: '#ffeaca' },
    dark: { face: 0x422a26, light: 0x97643f, base: 0x24151a, text: '#f8deb4' },
    disabled: { face: 0x494043, light: 0x786961, base: 0x2e2327, text: '#e3d4be' },
  },
} as const;

// Ink and enamel used on both the small equipment labels and the expanded item detail.
export const CARD_INK = {
  BODY: '#f4e6cf',
  CONDITION: '#ffcb91',
  QUIET: '#cdb6a3',
  MONEY: '#ffdc78',
  ODDS: '#9ce8b9',
  REPEAT: '#e0c1ff',
  MILES: '#94d9ff',
  MULT: '#fff1e3',
  MULT_PLATE: 0x963c38,
  MULT_LIGHT: 0xda7560,
  ACTIVE: '#a5e9bc',
  FIRE: '#ff996a',
  ARCANE: '#98d8ff',
  HOLY: '#fff2af',
  PANEL: 0x22161c,
  PANEL_HEADER: 0x392228,
  BONUS: 0x312123,
  BONUS_ACTIVE: 0x193832,
  PLATE: 0x21151b,
  BRONZE: 0x86532e,
  TRIM: 0xd79953,
  RARITY: {
    common: '#acdfaf',
    uncommon: '#a6ccff',
    rare: '#ffd172',
    legendary: '#edb7f7',
    permit: '#ffce96',
    pack: '#ffce96',
    supply: '#ffd09a',
    trail_guide: '#acd7e7',
    frontier: '#e9b6fa',
  } as Record<string, string>,
} as const;

// ─── UI Layout ───
export type LayoutMode = 'sidebar' | 'topbar';

export const UI = {
  JOURNAL: {
    WIDTH: 692,
    HEIGHT: 594,
    ROW_H: 38,
    ROW_MIN: 32,
    SMALL: 344,
    SCORE_SIZE: 17,
    HEAD_H: 29,
    ROUTE_MIN_H: 256,
    STAMP_W: 49,
    STAMP_H: 70,
    STAGE: 16,
    UPGRADE_H: 112,
    UPGRADE_PAD: 8,
    STAT_H: 40,
    LEVEL_Y: 45,
    UPGRADE_NAME: 19,
  },
  CABINET: {
    OPTIONS_W: 486,
    OPTIONS_HEAD: 54,
    OPTIONS_FOOT: 70,
    GAP: 9,
    PAD: 15,
    RULE: 28,
    ICON_ROW_MIN: 152,
    LABEL: 16,
    SMALL: 14,
    LONG_LABEL: 18,
    SWITCH: 26,
    NOTCH: 4,
    SLIDER_PAD: 76,
    THUMB: 11,
    SLIDER_H: 10,
    MIXER_H: 362,
    PREF_H: 434,
    SETTING_H: 83,
    PRESETS_W: 652,
    PRESETS_H: 710,
    DANGER_W: 430,
    DANGER_H: 264,
    BADGE: 42,
    COLLECTION_W: 1296,
    COLLECTION_H: 944,
    CATEGORY: 47,
    GRID_W: 146,
    GRID_PHONE: 93,
    GAP_H: 48,
    NAME: 14,
    CARD_H: 185,
    MAX_COLS: 8,
    SLOT_PAD: 8,
    INTRO_H: 75,
    SUBTITLE_Y: 51,
    POUCH_W: 656,
    POUCH_H: 600,
    GROUP_H: 135,
    GROUP_W: 104,
    SUMMARY: 48,
    AWARD_W: 610,
    AWARD_H: 156,
    AWARD_SMALL: 168,
    AWARD_ICON: 70,
    AWARD_BAR: 10,
    AWARD_LIMIT: 468,
  },
  PACK: {
    BAR_W: 530,
    SKIP_W: 145,
    COMPACT_SKIP_W: 79,
    LARGE_H: 234,
    DOUBLE_ROW_W: 508,
    DOUBLE_ROW_H: 292,
    DOUBLE_ROW_PITCH: 1.19,
    GAP: 18,
    SHORT_GAP: 4,
    LOW: 295,
    TIGHT: 420,
    MIN_CARD: 67,
    HEADER: 72,
    MOBILE_HEADER: 54,
    SHORT_HEADER: 26,
    CAPTION: 28,
    PROMPT: 27,
    MAX_PITCH: 202,
    CARD_SHARE: 0.55,
    MIN_TRAY_SCALE: 0.44,
    SMALL_TRAY_MAX: 0.98,
    LIFT: 6,
    FAN_ANGLE: 3,
    CURVE: 6,
    SELECTED_SCALE: 1.06,
    FOCUS_INSET: 5,
    USE_LABEL: 18,
    NAME: 16,
    DICE_TEXT: 15,
    DICE_TITLE: 0.14,
    DICE_FOOT: 0.84,
    DICE_FIT: 0.66,
    DICE_Y: 0.47,
    USED_ANGLE: -11,
    LOCK_SIZE: 17,
    SMALL_CARD_W: 90,
    LABEL_PAD: 12,
  },
  ENCOUNTER: {
    WIDE: 752,
    MAX_W: 1020,
    SPLIT_H: 282,
    SHORT_H: 309,
    LOW: 211,
    TALL_W: 512,
    TALL_H: 612,
    ART_H: 277,
    ART_PAD: 6,
    TITLE: 26,
    TITLE_H: 38,
    BUTTON_H: 55,
    BUTTON_GAP: 9,
    WIDE_H: 390,
    CONTENT_FRACTION: 0.46,
    MINI_ART: 0.24,
    MINI_HEADER_H: 66,
    HERO_LIMIT: 132,
    DETAIL_W: 526,
    DETAIL_H: 550,
    EFFECT_H: 22,
    EFFECT_GAP: 8,
    RESULT_PAD: 19,
    MAX_DICE: 4,
    DIE_CELL: 98,
    DIE_SIZE: 66,
    SMALL_DIE: 44,
    PICKER_MAX: 768,
    PICKER_H: 304,
    PICKER_CARD: 176,
    PICKER_CAPTION: 54,
    SPY_W: 472,
    SPY_FOOT: 62,
    SPY_RIM: 10,
    SPY_HEAD: 76,
    SPY_CONTROL: 0.32,
  },
  RESULTS: {
    PAGE_W: 476,
    GRAND_TOTAL: 26,
    EARNING: 18,
    ITEM_H: 34,
    MIN_ITEM_H: 21,
    SHORT_ITEM_H: 26,
    HEADER_H: 112,
    SMALL_HEADER_H: 72,
    TOTAL_H: 57,
    SMALL_TOTAL: 39,
    LEADER: 5,
    BUTTON_W: 330,
    SHORT_LIMIT: 242,
    SPLIT_LIMIT: 336,
    SPLIT_W: 898,
    SHORT_WIDTH: 0.4,
    NOTCH: 7,
    END_W: 624,
    END_COMPACT_W: 464,
    END_SHORT_H: 432,
    SEED_COPY_W: 114,
    END_TOP: 98,
    END_HEAD: 44,
    END_SMALL_HEAD: 30,
    END_NAV_W: 496,
    END_TOP_ICON: 66,
    END_LOW_ICON: 42,
    END_CARD_H: 212,
    END_ROW_H: 54,
    END_BADGE_SIZE: 70,
    END_LANDSCAPE_MIN: 520,
    END_TEXT: 18,
    METER_Y: 6,
  },
  ROUTE: {
    MAX_H: 476,
    MAX_W: 306,
    COLUMNS_H: 322,
    COMPACT_COLUMNS_H: 258,
    COMPACT_COL_W: 246,
    SHOWDOWN_FOCUS_Y: 0.18,
    // Position the narrow portrait crops around the subject and their identifying prop.
    SHOWDOWN_FOCUS_X: {
      the_banker: 0.45,
      the_finish_line: 0.61,
      the_marathon: 0.58,
      the_preacher: 0.44,
      the_standoff: 0.39,
      the_trickster: 0.55,
    } as Readonly<Partial<Record<string, number>>>,
    COMPACT_W: 184,
    GAP: 18,
    ROW_GAP: 9,
    SMALL_GAP: 5,
    LIMIT_W: 638,
    LIST_H: 526,
    BOSS_EXTRA: 38,
    PAD: 13,
    ART_PAD: 6,
    BADGE: 36,
    MINI_BADGE: 28,
    STATE_H: 25,
    SCORE_H: 72,
    SCORE_COMPACT_H: 59,
    FOOTER: 54,
    ROW_ART: 105,
    TARGET: 26,
    SMALL_TARGET: 19,
    LABEL: 14,
    MICRO: 12,
    TAG_W: 122,
    BUTTON_GAP: 8,
    MAIN_HEADING: 58,
    LOW_ROW: 69,
    MID_ROW: 96,
    TINY_H: 300,
    LABEL_H: 20,
    BOSS_REROLL_W: 92,
    REROLL_INLINE_W: 440,
    ROW_MIN_H: 38,
    TAG_HINT_MS: 4200,
  },
  MENU: {
    TALL_ASPECT: 0.76,
    WIDE_ASPECT: 1.4,
    SKY_ANCHOR: 0.42,
    TITLE_TOP: 0.035,
    TALL_TITLE_TOP: 0.06,
    TITLE_WIDTH: 0.94,
    TITLE_MAX_WIDTH: 920,
    HAND_TOP_GAP: 0.025,
    HAND_BOTTOM_GAP: 0.034,
    CARD_HEIGHT: 0.27,
    CARD_MAX_H: 344,
    CARD_TEXTURE_H: 226,
    CARD_STEP: 0.57,
    PHONE_STEP: 0.48,
    FAN_ANGLE: 9,
    CONTROLS_W: 460,
    ROW_W: 704,
    STACK_WIDTH: 0.78,
    CONTROLS_BASE_H: 830,
    CONTROLS_MAX_SCALE: 1.3,
    CARD_SHADOW_BLUR: 12,
    CARD_SHADOW_Y: 9,
    PRIMARY_SHARE: 0.4,
    PRIMARY_H: 64,
    SECONDARY_H: 50,
    START_FONT: 26,
    BOTTOM_PAD: 0.042,
    STACK_H: 710,
    EMBERS: 16,
    EMBER_SIZE: 3,
    LAMP_SIZE: 0.22,
    // Coordinates within each painting, before the viewport crop.
    SCENERY: {
      bg_main_menu: { titleLimit: 0.74, lampX: 0.935, lampY: 0.81 },
      bg_main_menu_square: { titleLimit: 0.61, lampX: 0.918, lampY: 0.863 },
      bg_main_menu_tall: { titleLimit: 0.52, lampX: 0.914, lampY: 0.792 },
    },
  },
  FRONTIER: {
    GUTTER: 22,
    MAX_WIDTH: 1472,
    FRAME: 8,
    RIM: 3,
    NAIL: 10,
    HEADER: 32,
    MOBILE_HEADER: 24,
    SUBHEAD: 20,
    KICKER: 13,
    BODY: 17,
    SMALL: 15,
    HEADER_H: 90,
    PHONE_HEADER_H: 74,
    LOW_HEADER_H: 58,
    FOOTER_H: 76,
    MENU_GRID_H: 490,
    ART_DIM: 0.54,
    DAY_DIM: 0.34,
    HEADER_TRACK: 2,
    DICE_LABEL: 13,
    NAV_ICON: 20,
    BAR_HEIGHT: 52,
    PAD: 14,
    ROW: 26,
    TITLE_H: 46,
  },
  PICKER: {
    WIDE: 845,
    DETAIL_MIN: 318,
    DETAIL_MAX: 464,
    DETAIL_FRACTION: 0.36,
    PANEL_MAX: 520,
    OVERFLOW: 5,
    ART_MAX: 138,
    ART_LARGE: 182,
    ART_COMPACT: 94,
    MAX_CELL: 172,
    THUMB_SIZE: 23,
    NAME_H: 28,
    CELL_H: 164,
    PHONE_CELL: 114,
    PHONE_GAP: 8,
    PHONE_MIN_H: 93,
    CARD_GAP: 14,
    STAKE_MAX_W: 212,
    STAKE_H: 204,
    STAKE_MIN_H: 91,
    STAKE_ICON: 116,
    STAKE_MARK: 22,
    STAKE_NAME_H: 41,
    STAKE_NAME_MIN_H: 33,
    STAKE_MOBILE_COLS: 2,
    STAKE_COLS: 4,
    SCROLL_W: 4,
    SCROLL_MIN: 20,
    BACK_W: 108,
    LOAD_W: 136,
    COMPACT_BACK_W: 68,
    PROFILE_NAME: 30,
    PROFILE_SMALL: 24,
    PROFILE_INFO: 18,
    BODY_MAX: 400,
    TITLE_CARD: 41,
    EMPHASIS: 19,
    FULL_H: 645,
    FULL_DICE: 46,
    MINI_DICE: 36,
    DIE_CELL_W: 64,
    GEAR_H: 96,
    GEAR_SMALL_H: 80,
    GEAR_INSET: 9,
    DETAIL_GAP: 14,
    COMPACT_GAP: 9,
    LEVEL_H: 34,
    SEED_W: 428,
    SEED_H: 258,
    SEED_INPUT_W: 346,
    SEED_CHARS: 32,
    STAKE_COMPACT_W: 390,
  },
  // Sidebar (Balatro-style left panel) / portrait top bar
  /** Maximum width of the side rail. Portrait runs use a top bar. */
  SIDEBAR_WIDTH: 318,
  // A wide rail on desktop, a horizontal ledger on phones, a narrow rail when turned sideways.
  RUN: {
    RAIL_MIN: 272,
    RAIL_RATIO: 0.243,
    SHORT_H: 530,
    SHORT_RAIL_W: 202,
    RAIL_START: 550,
    RAIL_SHORT_RATIO: 0.3,
    RACK_SMALL_SCREEN: 610,
    PLAY_MIN_W: 386,
    PLAY_LIFT_RATIO: 0.96,
    TIGHT_RACK_H: 58,
    PLAY_SHORT_KICKER_GAP: 6,
    PLAY_MIN_INSTRUCTION_GAP: 96,
    COMPACT_W: 640,
    TOP_BREAK: 970,
    TOP_H: 128,
    TOP_COMPACT_H: 68,
    OUTER_PAD: 16,
    COMPACT_PAD: 9,
    TOUCH: 44,
    MOBILE_GAP: 6,
    GAP: 12,
    RACK_MAX_W: 1160,
    RACK_GAP: 24,
    RACK_CARD_H: 166,
    RACK_PHONE_H: 104,
    RACK_HEIGHT_RATIO: 0.184,
    RACK_SHORT_H: 76,
    RACK_TITLE_H: 32,
    RACK_TITLE_COMPACT: 24,
    RACK_HINT_H: 42,
    RACK_BOTTOM: 8,
    RACK_FAN_RATIO: 1.03,
    RACK_COUNT_W: 40,
    RACK_EMPTY_SCALE: 0.81,
    HEADER_ART_RATIO: 0.18,
    HEADER_ART_MAX_H: 184,
    HEADER_ART_MIN_H: 92,
    HEADER_TITLE: 28,
    HEADER_LABEL: 14,
    HEADER_PAD: 16,
    RAIL_COMPACT_H: 675,
    RAIL_FOOTER_H: 64,
    RAIL_PERSON_H: 104,
    RAIL_PERSON_COMPACT_H: 80,
    RAIL_HAND_H: 120,
    RAIL_HAND_COMPACT_H: 100,
    RAIL_DAYS_H: 82,
    RAIL_DAYS_COMPACT_H: 62,
    RAIL_SCORE_H: 90,
    RAIL_SCORE_COMPACT_H: 74,
    RAIL_BOSS_H: 84,
    METER_H: 10,
    METER_ICON: 43,
    METER_FLAG: 30,
    METER_MOBILE_ICON: 28,
    HAND_GAP: 26,
    HAND_COMPACT_GAP: 18,
    PORTRAIT: 88,
    PORTRAIT_COMPACT: 68,
    ICON: 28,
    STAKE: 32,
    MINI_ICON: 20,
    FONT_SMALL: 12,
    FONT_LABEL: 14,
    FONT_BODY: 16,
    FONT_TITLE: 21,
    FONT_VALUE: 28,
    FONT_LARGE: 34,

    SUMMARY_LABEL_W: 94,

    SUMMARY_SPLIT_H: 410,

    ROUND_LIST_H: 452,
    ROUND_LIST_W: 624,
    ROUND_LIST_TITLE: 38,

    PLAY_ACTION_H: 62,
    PLAY_ACTION_COMPACT_H: 54,
    PLAY_ACTION_W: 208,
    PLAY_ROLL_W: 248,
    PLAY_ROW_BREATHING: 38,
    PLAY_SHORT_SPACING: 18,
    PLAY_INSTRUCTION_H: 32,
    PLAY_MOBILE_MIN_H: 620,
    PLAY_DICE_GAP: 0.24,
    LOADED_CONTROL_W: 144,
    PICKER_W: 264,
    PICKER_GAP: 6,
    PICKER_HEADER: 62,
    PICKER_COLS: 4,
    TRAY_SHORT_SCALE: 0.78,
    TRAY_BIG_SCALE: 1.12,
    TRAY_WIDE_W: 1000,
    TRAY_MOBILE_PAD: 10,
    TRAY_PAD: 22,
    TRAY_MARKER_GAP: 26,
    TRAY_TIGHT_MARKER_GAP: 18,
    TRAY_MARKER_RADIUS: 7,
    TRAY_MARKER_SPACING: 25,
    TRAY_LOWER_PAD: 19,
    TRAY_LOWER_PHONE_PAD: 13,
    TRAY_MIN_GAP: 12,
    MIN_SKY_H: 148,
    BIRD_SIZE: 26,
    BIRD_SMALL: 16,
    BIRD_FRAME: 13,
    BIRD_FLOCK: [
      [0, 0, 1],
      [1.3, -0.56, 0.75],
      [1.94, 0.48, 0.56],
      [-1.5, -0.2, 0.72],
      [-2.56, -0.84, 0.45],
    ],
    BIRD_TINT_ALPHA: 0.78,
    FELT_TEX_ALPHA: 0.28,
    SELECTED_PIN_SIZE: 6,
    HOLD_TO_LOCK_MS: 500,
    LOCK_SIZE: 24,
    LOCK_Y: 27,
    DIE_SHADOW_Y: 6,
    TRAY_RIM: 11,
    TRAY_MOBILE_RIM: 6,
    TRAY_SHADOW: 8,
    ATLAS_FRAME: 64,
    VIGNETTE_SCALE: 256,
    PLANK_H: 68,
    PLANK_DEPTH: 5,
    TAB_FONT_MIN: 13,
  },
  /** Portrait reference width for UI scale (typical phone) */
  UI_SCALE_REF_WIDTH: 420,
  UI_SCALE_MIN: 0.72,
  SIDEBAR_PADDING: 12,
  /** Round score / target progress bar (sidebar + topbar). */
  SCORE_PROGRESS_ANIM_MS: 2000,
  /** Show "Skip Animation" during score playback when animEvents exceed this count. */
  SCORE_ANIM_SKIP_BUTTON_MIN_EVENTS: 30,
  SCORE_PROGRESS_LEVELUP_SEC: 2.12,
  /** Hide xN overflow label above this lap count — huge values overlap the bar text. */
  SCORE_PROGRESS_OVERFLOW_LABEL_MAX: 1_000_000,

  /** Max share of content width for the consumable bar on compact layouts */
  CONSUMABLE_BAR_COMPACT_MAX_RATIO: 0.34,
  /** Sidebar (landscape) and top bar (portrait) chrome — below card bars. */
  SIDEBAR_DEPTH: 200,
  /** Scene depth for the consumable card bar (created after equipment bar). */
  CONSUMABLE_BAR_DEPTH: 210,
  /** Equipment bar sits above consumable bar so right-edge sell tabs are not covered. */
  EQUIP_BAR_DEPTH: 220,
  /** Raised while a card is dragged or action tabs are open. */
  CARD_BAR_INTERACTION_DEPTH: 235,
  /** Score flyouts and grant ghosts — above card bars during drag/tabs. */
  SCORE_POPUP_DEPTH: 300,
  /** Base card scale for both equipment and consumable bars at full content width */
  CARD_BAR_BASE_SCALE: 0.85,
  CARD_BAR_SPACING: 150,
  // Dice pouch (bottom-right indicator)
  POUCH_SIZE: 56,
  POUCH_ICON: {
    BAG_SIZE: 41,
    BAG_X: 0.43,
    BAG_Y: 0.37,
    DIE_SIZE: 25,
    DIE_X: 0.71,
    DIE_Y: 0.51,
    COUNT_Y: 0.83,
    COUNT_SIZE: 13,
    LIFT: 3,
    TILT: 8,
    HOVER_W: 160,
    HOVER_H: 58,
  },
  POUCH_DEPTH: 150,
  POUCH_MARGIN: 16,

  // HUD (legacy — replaced by sidebar)
  HUD_HEIGHT: 56,
  HUD_Y: 20,
  HUD_ALPHA: 0.85,

  // Playful button chrome (variant face colors in COLORS.BTN_FACE_*)
  BTN_CORNER_RADIUS: 10,
  BTN_DEPTH_OFFSET_X: 2,
  BTN_DEPTH_OFFSET_Y: 2,
  BTN_DEPTH_ALPHA: 0.25,
  BTN_EDGE_WIDTH: 1,
  BTN_EDGE_DARKEN: 0.15,
  /** Supersampled face bake — smoother edges when faceContainer rotates */
  BTN_FACE_TEXTURE_SCALE: 2,
  BTN_FACE_TEXTURE_PAD: 2,

  /** Trading counter, ticket and shelf measurements. */
  MARKET: {
    MAX_WIDTH: 1120,
    ROW_SLOT_W: 133,
    ROW_SHORT_SLOT_W: 86,
    WIDE_SLOT_MAX: 212,
    SIGN_W: 382,
    SIGN_ART_X: 0.55,
    SIGN_ART_Y: 0.154,
    SHELF_FOOTER_GAP: 14,
    TIGHT_MARKET_H: 350,
    BUY_TAB_W: 76,
    OPEN_SCALE: 1.1,
    SIGN_H: 82,
    SIGN_H_PHONE: 54,
    SIGN_H_SMALL: 38,
    SIGN_TEXT: 36,
    SIGN_TEXT_SMALL: 22,
    DECOR_SIZE: 64,
    LAMP_GLOW: 150,
    MIN_ROW_H: 152,
    MAX_CARD_H: 242,
    MAX_ROW_H: 384,
    ROW_GAP: 16,
    HEADING_H: 46,
    HEADING_PHONE_H: 30,
    HEADING_SHORT_H: 22,
    CAPTION_H: 44,
    CAPTION_PHONE_H: 34,
    CAPTION_SMALL_H: 24,
    SHELF_H: 18,
    SHELF_H_SMALL: 10,
    PRICE_W: 72,
    PRICE_H: 32,
    PRICE_GAP: 8,
    PRICE_MIN_W: 46,
    PRICE_MIN_H: 23,
    PRICE_FONT: 19,
    PRICE_MIN_FONT: 14,
    ACTION_W: 222,
    SHORT_ROW_H: 202,
    HIGH_ROW_H: 268,
    OVERSCAN: 0.88,
    ACTION_GAP: 16,
    SOLD_FONT: 20,
    SECTION_DEPTH: 3,
    STOCK_DEPTH: 10,
  },
  PLAY_ACTION_DEPTH: 50,
  SHOP_PANEL_DEPTH: 1,
  /** Keep shop actions above the counter. */
  SHOP_ACTION_BTN_DEPTH: 15,

  // Cards
  /** Equipment modifier badges (cursed / perishable / leased) */
  MODIFIER_BADGE_SIZE: 30,
  MODIFIER_BADGE_GAP: 2,
  MODIFIER_BADGE_OFFSET: 4,

  /** Minimum width/height for card action tabs (Apple HIG / touch accessibility). */
  ACTION_TAB_MIN_SIZE: 44,
  /** Screen-edge margin when auto-picking side-tab direction. */
  ACTION_TAB_SCREEN_MARGIN: 8,

  CARD_W: 133,
  CARD_H: 200,
  CARD_RADIUS: 10,
  CARD_SHADOW_OFFSET: 4,
  CARD_SHADOW_ALPHA: 0.35,
  /** Supersampled card chrome bake — smoother edges when ItemCard rotates (wobble/tilt) */
  CARD_FACE_TEXTURE_SCALE: 2,
  CARD_FACE_TEXTURE_PAD: 2,
  CARD_TOOLTIP_PAD: 10,
  CARD_TIP: {
    MAX_W: 330,
    LANDSCAPE_W: 422,
    // In short landscape views, preserve the type size and the button face.
    SHORT: { HEADER_H: 34, PAD: 8, PORTRAIT: 35, ROW_GAP: 4, NOTE_PAD: 5, LINE_GAP: 1 },
    POINTER: 6,
    MIN_W: 216,
    PAD: 14,
    TITLE: 19,
    TITLE_MIN: 16,
    HEADER_H: 42,
    TYPE_SIZE: 11,
    TYPE_TRACK: 1,
    TYPE_GAP: 22,
    BODY: 16,
    DETAIL: 14,
    BONUS_LABEL: 14,
    BONUS_TEXT: 15,
    PORTRAIT: 45,
    NOTE_PAD: 8,
    ROW_GAP: 6,
    LINE_GAP: 3,
    ICON_SIZE: 16,
    ICON_GAP: 3,
    LEADING: 3,
    CHIP_LEADING: 4,
    CHIP_R: 4,
    WORD_GAP: 4,
    CHIP_PAD: 4,
    SHADOW: 4,
    CORNER: 7,
    TIP_OFFSET: 5,
    ACTION_W: 136,
    ACTION_GAP: 8,
    ACTION_FONT: 15,
    ACTION_INSET: 10,
  },
  /** Hover tooltip depth (scene root). */
  CARD_TOOLTIP_DEPTH: 1000,
  /** Active/pinned tooltip depth — must render above sidebar/topbar (SIDEBAR_DEPTH). */
  CARD_TOOLTIP_ACTIVE_DEPTH: 2500,

  CARD_HINT: {
    PAD: 5,
    LABEL: 13,
    VALUE: 16,
    SMALL: 12,
    COMPACT_W: 98,
    COMPACT_GAP: 2,
    ICON: 15,
    GAP_Y: 1,
    GAP_X: 4,
    INSET: 5,
    OVERLAP: 34,
    CORNER: 5,
    BOOST: 1.12,
    CHIP_PAD: 4,
  },
  DICE_SPACING: 92,
  /** Content width below which dice shrink and row padding tightens */
  DICE_ROW_COMPACT_WIDTH: 650,
  /** Display scale at narrowest supported content widths (below compact width) */
  DICE_ROW_SCALE_MIN: 0.52,
  DICE_ARC_HEIGHT: 12, // max Y lift at center of arc (px)
  DICE_ARC_ROTATION: 0.04, // max rotation at edges (radians, ~2.3°)
  /** How far locked roll-phase dice rise above the row (Balatro-style hold) */
  DICE_LOCKED_LIFT_Y: 50,
  /** Non-scoring kickers sit this many px below the scoring line (Balatro play line) */
  DICE_SCORE_FILLER_DROP_Y: 50,
  DICE_SCORE_FILLER_ALPHA: 0.72,
  /** Gap between score-row dice bottom and dice row backdrop top during scoring */
  DICE_ROW_BACKDROP_SCORE_CLEARANCE: 8,
  /** Roll-phase score-slot dots below the dice row backdrop */
  DICE_SELECTION_DOT_PULSE_SCALE: 1.25,
  DICE_SELECTION_DOT_SHRINK_SCALE: 0.9,
  DICE_SELECTION_DOT_PULSE_UP_MS: 100,
  DICE_SELECTION_DOT_PULSE_HOLD_MS: 10,

  // Modal
  MODAL_DEPTH: 500,
  MODAL_DIM_ALPHA: 0.7,
  MODAL_BG: 0x2b1c20,
  MODAL_BORDER: TRAIL.BRASS,
  DIALOG: {
    TABS_Y: 68,
    TABS_H: 44,
    HEADER_H: 100,
    FOOTER_H: 58,

    INSET: 12,
    MARGIN: 24,
    LABEL: 13,
    TITLE_Y: 25,
    INTRO_TOP: 62,
    INTRO_FOOTER: 74,
    INTRO_MIN_H: 226,
    BODY_LINE_SPACING: 3,
    TAB_MAX: 144,
    TAB_WRAP: 112,
    MODIFIER_W: 420,
    MODIFIER_ICON: 52,
    STEP_W: 144,
  },

  // Scrollable viewport (catalog modals, select scenes)
  /** Exponential deceleration time constant for kinetic scroll (ms). */
  SCROLL_KINETIC_TIME_MS: 325,
  /** Mouse wheel delta scale (higher = faster scroll). */
  SCROLL_WHEEL_SCALE: 0.5,
  /** Minimum release velocity (px/s) to trigger kinetic coast. */
  SCROLL_KINETIC_MIN_VELOCITY: 10,
  /** Kinetic amplitude damping factor applied on release. */
  SCROLL_KINETIC_AMPLITUDE_FACTOR: 0.8,
} as const;

// ─── Tag Stack ───
export const TAG_STACK = {
  BADGE_SIZE: 40,
  BADGE_GAP: 4,
} as const;

// ─── Dice ───
export const DICE = {
  SIZE: 75,
  STICKER_OFFSET: 12,
  STICKER_SIZE: 22,
  /** Orbit radius for sticker “moon” around the die (px from center) */
  STICKER_ORBIT_RADIUS: 45,
  /** Full orbit period in ms */
  STICKER_ORBIT_DURATION_MS: 12800,
  /** Blue circle badge for permanent bonus miles orbiting with stickers */
  BONUS_MILES_BADGE_SIZE: 16,
  BONUS_MILES_BADGE_FONT_SIZE: 10,
  SELECTED_STROKE: 0xffcc00,
  FORCED_STROKE: 0xff4444,
};

// ─── Marquee selection (roll phase dice lock) ───
export const MARQUEE = {
  FILL_ALPHA: 0.15,
  /** Marquee outline when left-dragging to lock/unlock dice */
  LOCK_STROKE: 0x66a3ff,
  GFX_DEPTH: 25,
  ZONE_DEPTH: 5,
  /** Bottom strip reserved for action buttons, sort controls, and instruction text */
  BOTTOM_RESERVE: 120,
} as const;

// ─── Animations ───
export const ANIM = {
  PACK_DEAL: 290,
  PACK_DEAL_STAGGER: 46,
  PACK_SLIDE: 21,
  PACK_FOCUS: 150,
  RESULT_OPEN: 320,
  RESULT_CONTINUE: 680,
  LOSS_DELAY: 200,
  LOSS_STAGGER: 150,
  COPY_FEEDBACK: 1800,
  RECEIPT_STAGGER: 65,
  SIGN_IN: 245,
  SIGN_OFFSET: 12,
  ENTRY_STAGGER: 38,
  PANEL_FADE: 190,
  LAMP_PULSE: 1640,
  MENU_DRIFT: 6900,
  MENU_FLOAT: 45,
  MENU_DEAL: 410,
  MENU_STAGGER: 48,
  MENU_LIFT: 0.12,
  MENU_ZOOM: 1.12,
  MENU_FOCUS: 160,
  TILE_LIFT: 4,
  TILE_HOVER: 120,
  ROLL_DURATION: 600,
  ROLL_INTERVAL: 60,
  ROLL_BOUNCE_DURATION: 80,
  /** Shared elastic timing for dice row backdrop resize and die select lift/drop */
  DICE_ROW_ELASTIC_DURATION: 420,
  DICE_ROW_ELASTIC_EASE_PARAMS: [1.05, 0.85] as [number, number],
  HOVER_DURATION: 100,
  CARD_HOVER_SCALE: 1.05,

  POUCH_HOVER_MS: 155,
  POUCH_PULSE_MS: 130,
  TOOLTIP_IN_MS: 110,
  RACK_DEAL_MS: 330,
  RACK_DEAL_STAGGER: 52,
  RACK_DEAL_OFFSET: 24,
  HUD_POP_MS: 110,
  HUD_POP_SCALE: 1.18,
  HUD_POP_INTENSE: 1.34,
  SHOP_TRANSFER_MS: 390,
  LANTERN_GLOW_MS: 1500,
  LANTERN_SWAY_MS: 2600,
  BIRD_CROSSING_MS: 47000,
  BIRD_FRAME_RATE: 4,
  // Button interaction
  BTN_HOVER_MS: 180,
  BTN_PRESS_MS: 100,
  BTN_RELEASE_MS: 320,
  BTN_ELASTIC_EASE_PARAMS: [1.05, 0.85] as [number, number],
  BTN_CLICK_PUNCH_MS: 80,
  /** Wiggle preset: rotation at BTN_WIGGLE_WIDTH_REF; scales down as buttons get wider */
  BTN_WIGGLE_WIDTH_REF: 120,
  BTN_WIGGLE_WIDTH_MIN: 48,
  BTN_WIGGLE_HOVER_ANGLE_MIN: 0.006,
  BTN_WIGGLE_HOVER_ANGLE_MAX: 0.028,
  BTN_WIGGLE_HOVER_RANDOM_MIN: 0.7,
  BTN_WIGGLE_HOVER_RANDOM_MAX: 1.0,
  BTN_WIGGLE_PRESS_ROTATION_FACTOR: 1.15,
  /** Hover scale bonus (added to 1.0) — clamped; scales with width like rotation */
  BTN_HOVER_SCALE_BONUS_MAX: 0.1,
  BTN_HOVER_SCALE_BONUS_MIN: 0.04,

  // Card wobble / tilt / drag swing
  CARD_WOBBLE_ANGLE: 0.022, // radians, ~1°
  CARD_WOBBLE_DURATION_MIN: 1800, // ms per half-cycle
  CARD_WOBBLE_DURATION_MAX: 2600,
  CARD_TILT_MAX: 0.08, // radians, ~4.5° max rotation on hover
  CARD_TILT_SCALE_AMOUNT: 0.06, // scaleX foreshortening at max tilt
  CARD_TILT_LIFT: 1.05, // scale-up when hovered (card "lifts" toward you)
  CARD_TILT_LERP: 0.15, // lerp speed toward target tilt (0-1, lower = smoother)
  CARD_DRAG_SWING_FACTOR: 0.04, // rotation per px of velocity
  CARD_DRAG_SWING_MAX: 0.35, // radians, ~20° max swing
  CARD_DRAG_SWING_DAMPING: 0.75, // velocity damping per frame (lower = more responsive)
  CARD_DRAG_SETTLE_DURATION: 300, // ms to settle back after drop (Back.easeOut — subtle overshoot)
  CARD_DRAG_LIFT_Y: -6, // Y offset while dragging (card lifts up)

  /** Card-bar alert wiggle (timing-sensitive equipment) */
  CARD_ALERT_WIGGLE_INTERVAL: 2000,
  CARD_ALERT_WIGGLE_SCALE: 1.08,
  CARD_ALERT_SHAKE_OFFSET: 3,
  CARD_ALERT_SHAKE_DURATION: 50,
  CARD_ALERT_SHAKE_REPEATS: 5,
  CARD_ALERT_SCALE_DURATION: 180,

  /** Equipment fire-destruction VFX (Haunted Totem, Dynamite, Nitro, …) */
  EQUIP_FIRE_DESTROY_BUILDUP_MS: 600,
  EQUIP_FIRE_DESTROY_SLICE_MS: 400,
  EQUIP_FIRE_DESTROY_CLEANUP_MS: 500,
  EQUIP_FIRE_DESTROY_SOUND_FADE_MS: 300,
  /** Pause after fire audio fades before chaining the next destruction or day-end step */
  EQUIP_FIRE_DESTROY_COMPLETE_HOLD_MS: 400,
  /** Extra pause after destruction VFX before leaving GameScene on round win/loss */
  EQUIP_FIRE_DESTROY_ROUND_END_HOLD_MS: 600,
};

export const TRAIL_EVENT = {
  AMOUNT_PER_MISSING_DIE: 3, // $ lost per missing die for LOSE_RANDOM_DICE
  AMOUNT_PER_MISSING_EQUIP: 4, // $ lost per missing equipment for LOSE_RANDOM_EQUIPMENT
  SPYGLASS_VIEW_RADIUS: 180, // radius of the static circular spy preview
};

// ─── Copy Equipment Incompatibility ───
/** Effect types that cannot be copied by Mirror Lake / Echo Chamber */
export const COPY_INCOMPATIBLE_EFFECTS = new Set([
  'FREE_SHOP_REROLL', // Coupon Book
  'PREVENT_DEATH', // Guardian Totem, Saint Elmo's Shield
  'BANK_NOTE', // Bank Note
  'MODIFY_REROLLS', // Spare Holster
  'END_ROUND_MONEY', // Payday
  'END_ROUND_MONEY_PER_REROLL', // Rainy Day Fund
  'ROUND_START_SELL_VALUE', // Antique Revolver
  'END_ROUND_SELL_VALUE_ALL', // Raffle Ticket
  'LOADED_DICE', // Loaded Dice
  'GRAVITY', // Gravity
  'STACKED_DECK', // Stacked Deck
  'SPIRIT_PATH', // Spirit Path
  'END_ROUND_MONEY_SCALING', // Railroad Bonds
  'SELL_DISABLE_BOSS', // Sheriff's Badge
  'SELL_GRANT_TAG', // Bounty Contract
  'TRAIL_ALMANAC_MONEY', // Trail Almanac
  'ALLOW_DUPLICATES', // Counterfeit Goods
  'FIRST_HAND_ENHANCED_SIX', // Hellfire Round
  'ALL_DICE_SCORE', // Open Palm
  'SAVINGS_ACCOUNT_INTEREST', // Savings Account
  'EXPLORER_GUILD', // Explorer's Guild
  'PHANTOM_WAGON', // Phantom Wagon
  'PACK_SADDLE', // Pack Saddle
  'COFFEE', // Coffee
  'FLOUR_SACK', // Flour Sack
  'COPY_RIGHT', // Mirror Lake (prevent self-reference)
  'COPY_LEFTMOST', // Echo Chamber (prevent self-reference)
  'TRAIL_BACKPACK', // Trail Backpack,
  'GAMBLERS_DICE_CUP', // Gambler's Dice Cup,
  'ALCHEMY_KIT', // Alchemy Kit
  'SOLO_FIRST_DAY_ENHANCE', // Lucky Find
  'EXTRA_PACK_PICK', // Rustler
  'POTLUCK', // Potluck - no need to copy, would have no effect
  'PACK_MULE',
  'MOST_USED_SUPPLY_PACK', // Shadowpaw
  'FIRST_DAY_NONSCORING_DESTROY', // Skullwing
]);

/**
 * Effect types that must dispatch from both copy and source slots when
 * `walkEquipmentLifecycle` dedupes copied equipment. Most Mirror Lake doubling uses
 * `walkEquipmentPerSlot` (round boundaries, scoring, economy) instead — do not add those here.
 * Add an entry only when a lifecycle-dedupe hook grants a one-shot side effect per dispatch.
 */
export const LIFECYCLE_MIRROR_DOUBLES = new Set([
  'LOW_MONEY_SUPPLY', // Emergency Supplies — afterHandScored grants a supply card
  'DAY_START_DOMINANT_ENHANCEMENT_HAND', // Nightshard — copy doubles dominant-hand dice picks
]);
