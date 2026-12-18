// ─── Supply Card Definitions ───
// Typed supply card data following the trail_tags.ts pattern.
// Each card may use dice selection, an instant effect, or explicit handler logic.

import type { ConsumableUseMode } from './consumableTypes';
import type { DiceSelectionEffectParams, DiceSelectionEffectType } from '../game/DiceSelectionSystem';
import type { ItemDisplayContext, RoundHintContext } from '../game/displayContextTypes';
import { formatLoadedOddsLabel } from '../game/equipmentUtils';
import { getTrailGuideById } from './trail_guides';
import type { HintSegment } from './items';

// ─── Types ───

export type SupplyInstantEffectType = 'DOUBLE_MONEY' | 'TRADE_EQUIPMENT' | 'CREATE_EQUIPMENT';

export interface SupplyInstantEffect {
  type: SupplyInstantEffectType;
  maxGain?: number;
  rarity?: string;
  excludeRarity?: string;
  /** When true, granted equipment ignores difficulty modifiers (ingenuity). */
  noModifiers?: boolean;
}

export interface SupplyDiceSelectionDef {
  drawCount: number;
  pickCount: number;
  /** Minimum selections to apply (defaults to pickCount). */
  minPickCount?: number;
  effectType: DiceSelectionEffectType;
  effectParams: DiceSelectionEffectParams;
}

export interface SupplyCardDef {
  id: string;
  name: string;
  description: string;
  useMode: ConsumableUseMode;
  /** Show Buy & Use action in shop (for non-targeting cards). */
  shopBuyAndUse?: boolean;
  diceSelection?: SupplyDiceSelectionDef;
  instantEffect?: SupplyInstantEffect;
  tooltip?: (round: RoundHintContext | null, player: ItemDisplayContext) => HintSegment[][];
}

// ─── Supply Card Definitions ───

const segment = (text: string, style: HintSegment['style'] = 'text'): HintSegment => ({ text, style });
const odds = (denominator: number, player: ItemDisplayContext) =>
  segment(formatLoadedOddsLabel(1, denominator, player.equipment), 'odds');

const supplyCards: SupplyCardDef[] = [
  {
    id: 'coffee_tin',
    name: 'Coffee Tin',
    description: 'Make 2 steel dice',
    useMode: 'visible_dice',
    diceSelection: {
      drawCount: 0,
      pickCount: 2,
      minPickCount: 1,
      effectType: 'ENHANCE',
      effectParams: { enhancement: 'steel' },
    },
  },
  {
    id: 'buzzards',
    name: 'Buzzards',
    description: 'Make 3 bone dice',
    useMode: 'visible_dice',
    diceSelection: {
      drawCount: 0,
      pickCount: 3,
      minPickCount: 1,
      effectType: 'ENHANCE',
      effectParams: { enhancement: 'bone' },
    },
  },
  {
    id: 'rabbits_foot',
    name: "Rabbit's Foot",
    description: 'Make 3 lucky dice',
    useMode: 'visible_dice',
    diceSelection: {
      drawCount: 0,
      pickCount: 3,
      minPickCount: 1,
      effectType: 'ENHANCE',
      effectParams: { enhancement: 'lucky' },
    },
  },
  {
    id: 'firewood',
    name: 'Firewood',
    description: 'Make 3 wooden dice',
    useMode: 'visible_dice',
    diceSelection: {
      drawCount: 0,
      pickCount: 3,
      minPickCount: 1,
      effectType: 'ENHANCE',
      effectParams: { enhancement: 'wooden' },
    },
  },
  {
    id: 'loaded',
    name: 'Loaded',
    description: 'Make 3 loaded dice',
    useMode: 'visible_dice',
    diceSelection: {
      drawCount: 0,
      pickCount: 3,
      minPickCount: 1,
      effectType: 'ENHANCE',
      effectParams: { enhancement: 'loaded' },
    },
  },
  {
    id: 'pick_axe',
    name: 'Pick Axe',
    description: 'Make 2 diamond dice',
    useMode: 'visible_dice',
    diceSelection: {
      drawCount: 0,
      pickCount: 2,
      minPickCount: 1,
      effectType: 'ENHANCE',
      effectParams: { enhancement: 'diamond' },
    },
  },
  {
    id: 'pan_for_gold',
    name: 'Pan for Gold',
    description: 'Make 2 golden dice',
    useMode: 'visible_dice',
    diceSelection: {
      drawCount: 0,
      pickCount: 2,
      minPickCount: 1,
      effectType: 'ENHANCE',
      effectParams: { enhancement: 'gold' },
    },
  },
  {
    id: 'chisel',
    name: 'Chisel',
    description: 'Make 2 stone dice',
    useMode: 'visible_dice',
    diceSelection: {
      drawCount: 0,
      pickCount: 2,
      minPickCount: 1,
      effectType: 'ENHANCE',
      effectParams: { enhancement: 'stone' },
    },
  },
  {
    id: 'treasure_map',
    name: 'Treasure Map',
    description: 'Double your money (max $20)',
    useMode: 'any_time',
    shopBuyAndUse: true,
    instantEffect: { type: 'DOUBLE_MONEY', maxGain: 20 },
    tooltip: () => [[segment('Double your money. Gain up to'), segment('$20', 'money'), segment('.')]],
  },
  {
    id: 'shallow_grave',
    name: 'Shallow Grave',
    description: 'Choose 3 dice to destroy',
    useMode: 'visible_dice',
    diceSelection: {
      drawCount: 0,
      pickCount: 3,
      minPickCount: 1,
      effectType: 'DESTROY',
      effectParams: {},
    },
  },
  {
    id: 'trade',
    name: 'Trade',
    description: 'Get money equal to equipment value (max $50)',
    useMode: 'any_time',
    shopBuyAndUse: true,
    instantEffect: { type: 'TRADE_EQUIPMENT', maxGain: 50 },
    tooltip: (_round, player) => {
      const totalEquipmentValue = player.equipment.reduce((sum, equip) => sum + equip.sellValue, 0);
      const gain = Math.min(totalEquipmentValue, 50);
      return [
        [segment('Earn'), segment(`$${gain}`, 'money'), segment('based on the sell value of your equipment.')],
        [segment('Payout capped at'), segment('$50', 'money'), segment('.')],
      ];
    },
  },
  {
    id: 'doctor',
    name: 'Doctor',
    description: 'Creates 2 medicine cards',
    useMode: 'any_time',
    shopBuyAndUse: true,
  },
  {
    id: 'compass',
    name: 'Compass',
    description: 'Get 2 random trail guides',
    useMode: 'any_time',
    shopBuyAndUse: true,
  },
  {
    id: 'supply_cache',
    name: 'Supply Cache',
    description: 'Get 2 random supply cards',
    useMode: 'any_time',
    shopBuyAndUse: true,
  },
  {
    id: 'ingenuity',
    name: 'Ingenuity',
    description: 'Get 1 random piece of equipment',
    useMode: 'any_time',
    shopBuyAndUse: true,
    instantEffect: {
      type: 'CREATE_EQUIPMENT',
      excludeRarity: 'legendary',
      noModifiers: true,
    },
  },
  {
    id: 'mirage',
    name: 'Mirage',
    description: 'Pick 2 dice - left becomes a copy of right',
    useMode: 'visible_dice',
    diceSelection: {
      drawCount: 0,
      pickCount: 2,
      effectType: 'CLONE',
      effectParams: {},
    },
  },
  {
    id: 'bless',
    name: 'Bless',
    description: '1 in 4 chance to bless equipment with aura',
    useMode: 'any_time',
    shopBuyAndUse: true,
    tooltip: (_round, player) => [[odds(4, player), segment('chance to give a random piece of equipment an aura.')]],
  },
  {
    id: 'second_helpings',
    name: 'Second Helpings',
    description: 'Creates last used supply/trail guide',
    useMode: 'any_time',
    shopBuyAndUse: true,
    tooltip: (_round, player) => {
      const lastId = player.lastUsedConsumableId;
      const targetName =
        (lastId ? getSupplyCardById(lastId)?.name : null) ?? (lastId ? getTrailGuideById(lastId)?.name : null);
      return targetName
        ? [[segment(`Copies: ${targetName}`, 'active')]]
        : [[segment('No valid clone target', 'inactive')]];
    },
  },
  {
    id: 'medicine',
    name: 'Medicine',
    description: 'Choose a die — bump its value up or down by 1',
    useMode: 'scored_dice',
    diceSelection: {
      drawCount: 5,
      pickCount: 1,
      effectType: 'BUMP_VALUE',
      effectParams: {},
    },
  },
  {
    id: 'omen_stone',
    name: 'Omen Stone',
    description: 'Prevent the next negative trail event effects',
    useMode: 'any_time',
    shopBuyAndUse: true,
  },
  {
    id: 'shop_pass',
    name: 'Shop Pass',
    description: 'Reroll shop for free on your next shop visit',
    useMode: 'any_time',
    shopBuyAndUse: true,
  },
  {
    id: 'fools_gold',
    name: "Fool's Gold",
    description: '50% chance to gain $30. Otherwise lose half your money',
    useMode: 'any_time',
    shopBuyAndUse: true,
    tooltip: (_round, player) => [
      [odds(2, player), segment('chance to gain'), segment('$30', 'money'), segment('.')],
      [segment('Otherwise, lose half your money.', 'condition')],
    ],
  },
  {
    id: 'trading_post',
    name: 'Trading Post',
    description: 'Increase sell value of all equipment and consumables by $1',
    tooltip: () => [[segment('All equipment and consumables sell for'), segment('$1', 'money'), segment('more.')]],
    useMode: 'any_time',
    shopBuyAndUse: true,
  },
];

export default supplyCards;

// ─── Lookup Helpers ───

/** Find a supply card definition by ID */
export function getSupplyCardById(id: string): SupplyCardDef | undefined {
  return supplyCards.find((c) => c.id === id);
}
