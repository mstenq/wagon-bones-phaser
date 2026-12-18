// ─── Trail Guide Definitions ───
// Typed trail guide data following the trail_tags.ts pattern.
// Each guide upgrades a hand type's miles and mult per level.

import { HandType } from '../game/types';
import { getHandByType } from './hands';
import type { ItemDisplayContext, RoundHintContext } from '../game/displayContextTypes';
import type { HintSegment } from './items';

// ─── Types ───

export interface TrailGuideDef {
  id: string;
  name: string;
  description: string;
  handType: HandType;
  milesPerLevel: number;
  multPerLevel: number;
  display?: (round: RoundHintContext | null, player: ItemDisplayContext) => HintSegment[][];
}

// ─── Trail Guide Definitions ───

const segment = (text: string, style: HintSegment['style'] = 'text'): HintSegment => ({ text, style });

const trailGuidesBase: TrailGuideDef[] = [
  {
    id: 'tg_high_value',
    name: 'Jackrabbit Scout',
    description: 'High Value: +10 miles, +1 mult',
    handType: HandType.HIGH_VALUE,
    milesPerLevel: 10,
    multPerLevel: 1,
  },
  {
    id: 'tg_pair',
    name: 'Coyote Twins',
    description: 'Pair: +15 miles, +1 mult',
    handType: HandType.PAIR,
    milesPerLevel: 15,
    multPerLevel: 1,
  },
  {
    id: 'tg_two_pair',
    name: 'Mule & Buckboard',
    description: 'Two Pair: +20 miles, +1 mult',
    handType: HandType.TWO_PAIR,
    milesPerLevel: 20,
    multPerLevel: 1,
  },
  {
    id: 'tg_three_kind',
    name: 'Three Wolf Moon',
    description: 'Three of a Kind: +20 miles, +2 mult',
    handType: HandType.THREE_OF_A_KIND,
    milesPerLevel: 20,
    multPerLevel: 2,
  },
  {
    id: 'tg_full_house',
    name: 'Buffalo Herd',
    description: 'Full House: +25 miles, +2 mult',
    handType: HandType.FULL_HOUSE,
    milesPerLevel: 25,
    multPerLevel: 2,
  },
  {
    id: 'tg_four_kind',
    name: 'Wild Mustang',
    description: 'Four of a Kind: +30 miles, +3 mult',
    handType: HandType.FOUR_OF_A_KIND,
    milesPerLevel: 30,
    multPerLevel: 3,
  },
  {
    id: 'tg_five_kind',
    name: 'Five-Point Buck',
    description: 'Five of a Kind: +35 miles, +3 mult',
    handType: HandType.FIVE_OF_A_KIND,
    milesPerLevel: 35,
    multPerLevel: 3,
  },
  {
    id: 'tg_four_straight',
    name: 'Mountain Cougar',
    description: '4 Straight: +20 miles, +1 mult',
    handType: HandType.FOUR_STRAIGHT,
    milesPerLevel: 25,
    multPerLevel: 2,
  },
  {
    id: 'tg_five_straight',
    name: 'Diamondback',
    description: '5 Straight: +30 miles, +3 mult',
    handType: HandType.FIVE_STRAIGHT,
    milesPerLevel: 30,
    multPerLevel: 3,
  },
  {
    id: 'tg_flush',
    name: 'Phantom Stallion',
    description: 'Flush: +40 miles, +4 mult',
    handType: HandType.FLUSH,
    milesPerLevel: 40,
    multPerLevel: 4,
  },
  {
    id: 'tg_flush_house',
    name: 'Spirit Bear',
    description: 'Flush House: +50 miles, +5 mult',
    handType: HandType.FLUSH_HOUSE,
    milesPerLevel: 50,
    multPerLevel: 5,
  },
  {
    id: 'tg_straight_flush',
    name: 'Thunderbird',
    description: 'Straight Flush: +55 miles, +6 mult',
    handType: HandType.STRAIGHT_FLUSH,
    milesPerLevel: 55,
    multPerLevel: 6,
  },
  {
    id: 'tg_flush_five',
    name: 'Celestial Stag',
    description: 'Flush Five: +60 miles, +7 mult',
    handType: HandType.FLUSH_FIVE,
    milesPerLevel: 60,
    multPerLevel: 7,
  },
];

const trailGuides: TrailGuideDef[] = trailGuidesBase.map((guide) => ({
  ...guide,
  display: (_round, player) => {
    const { level, milesPerLevel, multPerLevel } = player.getHandStats(guide.handType);
    const hand = getHandByType(guide.handType)!;
    return [
      [
        segment(hand.name, 'condition'),
        segment('gains'),
        segment(`+${milesPerLevel} miles`, 'miles'),
        segment('and'),
        segment(`+${multPerLevel}`, 'mult'),
        segment('mult.'),
      ],
      [segment(`Current level: ${level}`, 'active')],
    ];
  },
}));

export default trailGuides;

// ─── Lookup Helpers ───

/** Find a trail guide definition by ID */
export function getTrailGuideById(id: string): TrailGuideDef | undefined {
  return trailGuides.find((tg) => tg.id === id);
}
