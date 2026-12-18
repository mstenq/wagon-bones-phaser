import { CARD_INK } from '../../../game/Constants';
import type { HintSegment, HintStyle } from '../../../game/ItemsSystem';
import type { TrailIcon } from '../trailArt';

export type SegmentInk = {
  text: string;
  bg?: number;
  icon?: TrailIcon;
};

export const HINT_COLORS: Record<HintStyle, SegmentInk> = {
  money: { text: CARD_INK.MONEY, icon: 'coin' },
  odds: { text: CARD_INK.ODDS, icon: 'clover' },
  retrigger: { text: CARD_INK.REPEAT, icon: 'retrigger' },
  miles: { text: CARD_INK.MILES },
  mult: { text: CARD_INK.MULT, bg: CARD_INK.MULT_PLATE },
  xmult: { text: CARD_INK.MULT, bg: CARD_INK.MULT_PLATE },
  condition: { text: CARD_INK.CONDITION },
  active: { text: CARD_INK.ACTIVE },
  inactive: { text: CARD_INK.QUIET },
  text: { text: CARD_INK.BODY },
  aura_fire: { text: CARD_INK.FIRE },
  aura_arcane: { text: CARD_INK.ARCANE },
  aura_holy: { text: CARD_INK.HOLY },
};

export function getAuraHintRow(auraId: string | undefined): HintSegment[] | null {
  if (!auraId) return null;
  switch (auraId) {
    case 'fire':
      return [
        { text: '+10', style: 'mult', size: 'xs' },
        { text: 'Fire', style: 'aura_fire', size: 'xs' },
      ];
    case 'arcane':
      return [
        { text: '+50', style: 'miles', size: 'xs' },
        { text: 'Arcane', style: 'aura_arcane', size: 'xs' },
      ];
    case 'holy':
      return [
        { text: 'x1.5', style: 'xmult', size: 'xs' },
        { text: 'Holy', style: 'aura_holy', size: 'xs' },
      ];
    default:
      return null;
  }
}
