// ─── Tutorial popup copy — drip-fed at gameplay milestones ───

import { GAMEPLAY } from '../game/Constants';
import { formatScore } from '../game/formatScore';
import type { DecimalSource } from '../game/decimal';

export const TUTORIAL_MESSAGE_IDS = [
  'round_select_intro',
  'first_round_play',
  'reroll_intro',
  'days_rerolls_limit',
  'shop_welcome',
  'consumable_slots',
  'shop_extras',
  'round_choice_intro',
  'beat_showdown_advance',
  'reach_oregon',
  'equipment_order',
  'consumable_use',
  'loaded_dice_intro',
] as const;

export type TutorialMessageId = (typeof TUTORIAL_MESSAGE_IDS)[number];

export interface TutorialMessageContext {
  targetMiles?: DecimalSource;
}

function formatTargetMiles(targetMiles?: DecimalSource): string {
  if (targetMiles === undefined) return '300';
  return formatScore(targetMiles);
}

const STATIC_MESSAGES = {
  round_select_intro: (ctx: TutorialMessageContext) =>
    `Press Play to start the Mile Marker. Travel ${formatTargetMiles(ctx.targetMiles)} miles to clear it. You can also skip a round for the trail tag shown beside it.`,
  first_round_play: (ctx: TutorialMessageContext) =>
    `Roll the dice drawn from your pouch. Select up to ${GAMEPLAY.SCORE_SIZE} and press Score. Each hand earns miles × Mult. Reach ${formatTargetMiles(ctx.targetMiles)} miles before you run out of days. Open Journey Info to see the hands.`,
  reroll_intro:
    'Select dice to score them. To keep a die without scoring it, hold it on touchscreens or right-click it with a mouse. Reroll changes only the dice left over.',
  days_rerolls_limit:
    'Each hand costs a day. Keep an eye on your remaining days and rerolls as you approach the mile target.',
  shop_welcome: `Welcome to the Trading Post! Select a card to inspect it and see how to buy it. You can carry up to ${GAMEPLAY.MAX_EQUIPMENT_SLOTS} equipment and ${GAMEPLAY.MAX_CONSUMABLE_SLOTS} consumables — pick what fits your run.`,
  consumable_slots: `Supply cards go in your consumable slots (up to ${GAMEPLAY.MAX_CONSUMABLE_SLOTS}). Use them during rounds to buff dice before you score.`,
  shop_extras:
    'Permits passively upgrade your run when you can afford them — they restock after each Showdown. Booster Packs are worth checking every visit too.',
  round_choice_intro:
    'Play the River Ford for cash or skip it to earn a tag. Select the tag to see its effect before you decide. Check the Showdown for the boss’s rule.',
  beat_showdown_advance:
    'Beat the Showdown to advance to the next leg. Rounds get tougher as you push toward Oregon City.',
  reach_oregon: 'Reach Oregon City on leg 8 to win the trail. Choose your next round when you are ready.',
  equipment_order: 'You can drag equipment to reorder it. Equipment triggers left to right — position matters!',
  consumable_use:
    'Select a supply card and press Use. Choose the dice you want to change, then press Use again to confirm.',
  loaded_dice_intro:
    'Loaded dice have a 1 in 3 chance to roll your Loaded Die Number. Change it in the lower-left corner — tap the value or use +/− to adjust before you roll.',
} satisfies Record<TutorialMessageId, string | ((ctx: TutorialMessageContext) => string)>;

export function resolveTutorialMessage(id: TutorialMessageId, ctx: TutorialMessageContext = {}): string {
  const entry = STATIC_MESSAGES[id];
  if (typeof entry === 'function') return entry(ctx);
  return entry;
}

export function isTutorialMessageId(value: string): value is TutorialMessageId {
  return (TUTORIAL_MESSAGE_IDS as readonly string[]).includes(value);
}
