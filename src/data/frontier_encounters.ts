// ─── Frontier Encounter Definitions ───
// Typed encounter data following the trail_tags.ts pattern.
// Each encounter may use dice selection, an instant effect, or explicit handler logic.

import type { ConsumableUseMode } from './consumableTypes';
import type { DiceSelectionEffectParams, DiceSelectionEffectType } from '../game/DiceSelectionSystem';
import type { ItemDisplayContext, RoundHintContext } from '../game/displayContextTypes';
import type { HintSegment } from './items';
import { getDiceStickerById, type DiceStickerId } from './dice_stickers';

// ─── Types ───

export type FrontierInstantEffectType = 'CREATE_EQUIPMENT' | 'UPGRADE_ALL_HANDS';

export interface FrontierInstantEffect {
  type: FrontierInstantEffectType;
  enhancement?: string;
  count?: number;
  maxGain?: number;
  rarity?: string;
  excludeRarity?: string;
  setMoneyZero?: boolean;
  /** When true, granted equipment ignores difficulty modifiers (ingenuity, magic beans). */
  noModifiers?: boolean;
}

export interface FrontierDiceSelectionDef {
  drawCount: number;
  pickCount: number;
  effectType: DiceSelectionEffectType;
  effectParams: DiceSelectionEffectParams;
}

export interface FrontierEncounterDef {
  id: string;
  name: string;
  description: string;
  useMode: ConsumableUseMode;
  /** Show Buy & Use action in shop (for non-targeting cards). */
  shopBuyAndUse?: boolean;
  diceSelection?: FrontierDiceSelectionDef;
  instantEffect?: FrontierInstantEffect;
  display?: (round: RoundHintContext | null, player: ItemDisplayContext) => HintSegment[][];
}

// ─── Encounter Definitions ───

const segment = (text: string, style: HintSegment['style'] = 'text'): HintSegment => ({ text, style });

/** Use the same live effect text on the card, the die, and its shop preview. */
function stickerEncounter(sticker: DiceStickerId): Pick<FrontierEncounterDef, 'display' | 'diceSelection'> {
  const info = getDiceStickerById(sticker)!;
  return {
    diceSelection: { drawCount: 5, pickCount: 1, effectType: 'ADD_STICKER', effectParams: { sticker } },
    display: (_round, player) => [
      [segment('Give one die a'), segment(info.name, 'condition'), segment('sticker.')],
      ...(info.tooltip?.(player) ?? [[segment(info.description)]]),
    ],
  };
}

const frontierEncounters: FrontierEncounterDef[] = [
  {
    id: 'gold_rush',
    name: 'Gold Rush',
    description: 'Add golden dollar sticker to one die. Dice with golden dollar give $3 when scored.',
    useMode: 'visible_dice',
    ...stickerEncounter('golden_dollar'),
  },
  {
    id: 'snake_oil_salesman',
    name: 'Snake Oil Salesman',
    description: 'Add purple flower sticker to one die',
    useMode: 'visible_dice',
    ...stickerEncounter('purple_flower'),
  },
  {
    id: 'spirit_guide',
    name: 'Spirit Guide',
    description:
      'Add blue moon sticker to one die. Dice with blue moon when held in hand at round end, gain a trail guide for the winning hand.',
    useMode: 'visible_dice',
    ...stickerEncounter('blue_moon'),
  },
  {
    id: 'deputize',
    name: 'Deputize',
    description: 'Add red bullet sticker to one die. Dice with red bullet trigger twice.',
    useMode: 'visible_dice',
    ...stickerEncounter('red_bullet'),
  },
  {
    id: 'swamp_fever',
    name: 'Swamp Fever',
    description:
      'Add green contagion sticker to one die. Dice with contagion have a 50% chance to spread enhancements to adjacent dice.',
    useMode: 'visible_dice',
    ...stickerEncounter('green_contagion'),
  },
  {
    id: 'blood_moon',
    name: 'Blood Moon',
    description: 'Add ghost aura to random item, -1 hand size',
    useMode: 'any_time',
    shopBuyAndUse: true,
  },
  {
    id: 'spirit_shaman',
    name: 'Spirit Shaman',
    description: 'Bless one dice with random aura',
    useMode: 'visible_dice',
    diceSelection: {
      drawCount: 5,
      pickCount: 1,
      effectType: 'APPLY_AURA',
      effectParams: {},
    },
  },
  {
    id: 'raid',
    name: 'Raid',
    description: 'Destroy 5 random dice from active pool, gain $20',
    display: () => [[segment('Destroy up to 5 random visible dice to earn'), segment('$20', 'money'), segment('.')]],
    useMode: 'visible_dice',
  },
  {
    id: 'skin_walker',
    name: 'Skin Walker',
    description: 'Copy random item, destroy all others',
    useMode: 'any_time',
    shopBuyAndUse: true,
  },
  {
    id: 'priests_blessing',
    name: "Priest's Blessing",
    description: 'Add holy aura to random item, delete all others',
    useMode: 'any_time',
    shopBuyAndUse: true,
  },
  {
    id: 'seeing_double',
    name: 'Seeing Double',
    description: 'Create 2 copies of a dice',
    useMode: 'visible_dice',
    diceSelection: {
      drawCount: 5,
      pickCount: 1,
      effectType: 'COPY',
      effectParams: { copyCount: 2 },
    },
  },
  {
    id: 'magic_beans',
    name: 'Magic Beans',
    description: 'Create rare item, money is set to $0',
    display: () => [[segment('Create a rare item and set your balance to'), segment('$0', 'money'), segment('.')]],
    useMode: 'any_time',
    shopBuyAndUse: true,
    instantEffect: {
      type: 'CREATE_EQUIPMENT',
      rarity: 'rare',
      setMoneyZero: true,
      noModifiers: true,
    },
  },
  {
    id: 'pandoras_box',
    name: "Pandora's Box",
    description: 'Create legendary item (very rare)',
    useMode: 'any_time',
    shopBuyAndUse: true,
    instantEffect: {
      type: 'CREATE_EQUIPMENT',
      rarity: 'legendary',
      noModifiers: true,
    },
  },
  {
    id: 'spiritual_journey',
    name: 'Spiritual Journey',
    description: 'Increase all trail knowledge by 1 (very rare)',
    useMode: 'any_time',
    shopBuyAndUse: true,
    instantEffect: { type: 'UPGRADE_ALL_HANDS' },
  },
  {
    id: 'all_in',
    name: 'All In',
    description: 'Double your money. Lose all rerolls this round',
    useMode: 'any_time',
    shopBuyAndUse: true,
  },
  {
    id: 'echo_of_the_damned',
    name: 'Echo of the Damned',
    description: 'Your next played hand retriggers all scoring dice (stacks)',
    display: () => [
      [segment('Retrigger', 'retrigger'), segment('all scoring dice on your next hand. This effect stacks.')],
    ],
    useMode: 'any_time',
    shopBuyAndUse: true,
  },
];

export default frontierEncounters;

// ─── Lookup Helpers ───

/** Find a frontier encounter definition by ID */
export function getFrontierEncounterById(id: string): FrontierEncounterDef | undefined {
  return frontierEncounters.find((fe) => fe.id === id);
}
