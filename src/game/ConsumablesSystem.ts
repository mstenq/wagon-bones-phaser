// ─── Consumables System (No Phaser imports) ───
// Defines consumable card types, instances, and generation helpers.
// Consumables are one-time-use cards (supply cards, trail guides, frontier encounters)
// held in the consumable bar. They can be used, sold, or reordered.

import type { ItemAura, EquipmentInstance } from './ItemsSystem';
import type { HintSegment, ItemDisplayResult } from './ItemsSystem';
import { getItemAuraById, isEquipmentCursed } from './ItemsSystem';
import type { DiceSelectionConfig } from './DiceSelectionSystem';
import type { InstantEffect } from './BoosterPackSystem';
import { getConsumablePackExcludeIds, resolveEquipmentCreateExcludeIds } from './BoosterPackSystem';
import { HandType, HandDefinition, HandUpgradeInfo } from './types';
import type { ItemDisplayContext, RoundHintContext } from './displayContextTypes';
import hands, { getHandByType } from '../data/hands';
import { PACK_ONLY_FRONTIER_IDS } from './Constants';
import { checkLoadedChance } from './equipmentUtils';
import { resolveEffectParam } from './effects/helpers';
import { pickEquipmentAuraWeighted } from './auraRng';
import { rngFloat, rngPick, rngShuffle } from './RunRng';
import { pickWeightedSupplyCard } from './supplyCardWeights';
import { enqueueToastFeedback } from './playback/feedback';
import type { ConsumableUseMode } from '../data/consumableTypes';

const HAND_TABLE: HandDefinition[] = hands;

export type ConsumableCategory = 'supply' | 'trail_guide' | 'frontier';

/** Returns the texture key prefix used when loading/displaying a consumable category's image.
 *  Trail guide IDs already include `tg_`, so their prefix is empty. */
export function getConsumableTexturePrefix(category: ConsumableCategory): string {
  switch (category) {
    case 'supply':
      return 'supply_';
    case 'trail_guide':
      return ''; // IDs are already prefixed (e.g. tg_high_value)
    case 'frontier':
      return 'fe_';
  }
}

/** Returns the atlas texture key used for consumable card art by category. */
export function getConsumableAtlasKey(category: ConsumableCategory): string {
  switch (category) {
    case 'trail_guide':
      return 'trail_guides';
    case 'supply':
      return 'supplies';
    case 'frontier':
      return 'frontier_encounters';
  }
}

export interface ConsumableDef {
  id: string;
  name: string;
  description: string;
  category: ConsumableCategory;
  cost: number;
  /** When this consumable may be used (shop, game, packs). */
  useMode: ConsumableUseMode;
  /** Show Buy & Use action in shop (for non-targeting cards). */
  shopBuyAndUse?: boolean;
  aura?: ItemAura | null;
  instantEffect?: InstantEffect;
  diceSelection?: DiceSelectionConfig;
  /** For trail guides — which hand type they upgrade */
  handType?: string;
  /** Consumables provide tooltip rows only; adapter wraps into ItemDisplayResult. */
  display: (round: RoundHintContext | null, player: ItemDisplayContext) => ItemDisplayResult;
}

export interface ConsumableInstance {
  def: ConsumableDef;
  sellValue: number;
  /** Snapshot of history before using this card (used by second_helpings targeting). */
  lastUsedConsumableIdBeforeUse?: string | null;
}

// ─── Generation Helpers ───

import supplyCardsData, { type SupplyCardDef } from '../data/supply_cards';
import trailGuidesData, { type TrailGuideDef } from '../data/trail_guides';
import { filterSpawnableTrailGuides } from './trailGuideSpawn';
import { getSpawnableHandTypes } from './handStatsHelpers';
import frontierEncountersData, { type FrontierEncounterDef } from '../data/frontier_encounters';
const SUPPLY_CARDS = supplyCardsData;
const TRAIL_GUIDES = trailGuidesData;
const FRONTIER_ENCOUNTERS = frontierEncountersData;

/** Create a ConsumableDef from a supply card definition */
export function createSupplyConsumableDef(cardData: SupplyCardDef, aura?: ItemAura | null): ConsumableDef {
  const display =
    cardData.tooltip ??
    (() => {
      const segment: HintSegment = { text: cardData.description, style: 'text' };
      return [[segment]];
    });
  const def: ConsumableDef = {
    id: cardData.id,
    name: cardData.name,
    description: cardData.description,
    category: 'supply',
    cost: 3,
    useMode: cardData.useMode,
    shopBuyAndUse: cardData.shopBuyAndUse,
    aura: aura ?? null,
    display: (round, player) => ({ hint: [], tooltip: display(round, player) }),
  };
  if (cardData.instantEffect) {
    def.instantEffect = cardData.instantEffect as InstantEffect;
  }
  if (cardData.diceSelection) {
    const ds = cardData.diceSelection;
    def.diceSelection = {
      drawCount: ds.drawCount,
      pickCount: ds.pickCount,
      minPickCount: ds.minPickCount,
      effectType: ds.effectType,
      effectParams: ds.effectParams,
      cardName: cardData.name,
      description: cardData.description,
      skippable: true,
    };
  }
  return def;
}

/** Create a ConsumableDef from a trail guide definition */
export function createTrailGuideConsumableDef(tgData: TrailGuideDef, aura?: ItemAura | null): ConsumableDef {
  const display =
    tgData.display ??
    (() => {
      const segment: HintSegment = { text: tgData.description, style: 'text' };
      return [[segment]];
    });
  return {
    id: tgData.id,
    name: tgData.name,
    description: tgData.description,
    category: 'trail_guide',
    cost: 3,
    useMode: 'any_time',
    shopBuyAndUse: true,
    aura: aura ?? null,
    handType: tgData.handType,
    display: (round, player) => ({ hint: [], tooltip: display(round, player) }),
  };
}

/** Create a ConsumableDef from a frontier encounter definition */
export function createFrontierConsumableDef(feData: FrontierEncounterDef, aura?: ItemAura | null): ConsumableDef {
  const display =
    feData.display ??
    (() => {
      const segment: HintSegment = { text: feData.description, style: 'text' };
      return [[segment]];
    });
  const def: ConsumableDef = {
    id: feData.id,
    name: feData.name,
    description: feData.description,
    category: 'frontier',
    cost: 4,
    useMode: feData.useMode,
    shopBuyAndUse: feData.shopBuyAndUse,
    aura: aura ?? null,
    display: (round, player) => ({ hint: [], tooltip: display(round, player) }),
  };
  if (feData.instantEffect) {
    def.instantEffect = feData.instantEffect as InstantEffect;
  }
  if (feData.diceSelection) {
    const ds = feData.diceSelection;
    def.diceSelection = {
      drawCount: ds.drawCount,
      pickCount: ds.pickCount,
      effectType: ds.effectType,
      effectParams: ds.effectParams,
      cardName: feData.name,
      description: feData.description,
      skippable: true,
    };
  }
  return def;
}

/** Create a ConsumableInstance from a def */
export function createConsumableInstance(def: ConsumableDef): ConsumableInstance {
  return {
    def,
    sellValue: Math.max(1, Math.floor(def.cost / 2)),
  };
}

/** Get a random supply card def */
export function getRandomSupplyDef(aura?: ItemAura | null, excludeIds?: string[]): ConsumableDef {
  const effectiveExcludeIds = excludeIds ?? getConsumablePackExcludeIds();
  let pool = SUPPLY_CARDS;
  if (effectiveExcludeIds && effectiveExcludeIds.length > 0) {
    const excluded = new Set(effectiveExcludeIds);
    pool = pool.filter((c) => !excluded.has(c.id));
  }
  if (pool.length === 0) pool = SUPPLY_CARDS; // fallback if all excluded
  const card = pickWeightedSupplyCard(pool, 'consumables', {
    equipment: resolveEquipmentList(),
  });
  return createSupplyConsumableDef(card, aura);
}

/** Get a random trail guide def */
export function getRandomTrailGuideDef(aura?: ItemAura | null, excludeIds?: string[]): ConsumableDef {
  const run = getRunState();
  const spawnable = filterSpawnableTrailGuides(TRAIL_GUIDES, run);
  let pool = spawnable;
  if (excludeIds && excludeIds.length > 0) {
    const excluded = new Set(excludeIds);
    pool = pool.filter((t) => !excluded.has(t.id));
  }
  if (pool.length === 0) {
    pool = spawnable.filter((t) => !getHandByType(t.handType)?.secret);
  }
  const tg = rngPick('consumables', pool);
  return createTrailGuideConsumableDef(tg, aura);
}

/** Trail guide for a specific hand type (blue moon held reward). */
export function getTrailGuideDefForHand(handType: HandType, aura?: ItemAura | null): ConsumableDef {
  const matching = TRAIL_GUIDES.find((t) => t.handType === handType);
  if (matching) {
    // Blue Moon discovery reward — return the hand's guide even if the secret hand is undiscovered.
    return createTrailGuideConsumableDef(matching, aura);
  }
  const pool = filterSpawnableTrailGuides(TRAIL_GUIDES, getRunState());
  const tg = rngPick('consumables', pool);
  return createTrailGuideConsumableDef(tg, aura);
}

/** Get a random frontier encounter def (excludes pack-only ultra-rare cards). */
export function getRandomFrontierDef(aura?: ItemAura | null, excludeIds?: string[]): ConsumableDef {
  let pool = FRONTIER_ENCOUNTERS.filter((f) => !PACK_ONLY_FRONTIER_IDS.has(f.id));
  if (excludeIds && excludeIds.length > 0) {
    const excluded = new Set(excludeIds);
    pool = pool.filter((f) => !excluded.has(f.id));
  }
  if (pool.length === 0) pool = FRONTIER_ENCOUNTERS.filter((f) => !PACK_ONLY_FRONTIER_IDS.has(f.id));
  const fe = rngPick('consumables', pool);
  return createFrontierConsumableDef(fe, aura);
}

/** Shop stock frontier picker — pack-only cards never appear as standalone shop cards. */
export function getShopRandomFrontierDef(aura?: ItemAura | null, excludeIds?: string[]): ConsumableDef {
  return getRandomFrontierDef(aura, excludeIds);
}

/** Get a supply card def by id */
export function getSupplyDefById(id: string, aura?: ItemAura | null): ConsumableDef | null {
  const card = SUPPLY_CARDS.find((c) => c.id === id);
  if (!card) return null;
  return createSupplyConsumableDef(card, aura);
}

/** Get a trail guide def by id */
export function getTrailGuideDefById(id: string, aura?: ItemAura | null): ConsumableDef | null {
  const tg = TRAIL_GUIDES.find((t) => t.id === id);
  if (!tg) return null;
  return createTrailGuideConsumableDef(tg, aura);
}

/** Get a frontier encounter def by id */
export function getFrontierDefById(id: string, aura?: ItemAura | null): ConsumableDef | null {
  const fe = FRONTIER_ENCOUNTERS.find((f) => f.id === id);
  if (!fe) return null;
  return createFrontierConsumableDef(fe, aura);
}

/** Look up a consumable definition by ID across all categories. */
export function getConsumableDefById(id: string, aura?: ItemAura | null): ConsumableDef | null {
  return getSupplyDefById(id, aura) ?? getTrailGuideDefById(id, aura) ?? getFrontierDefById(id, aura);
}

/** Supply/trail guide consumables that Second Helpings can duplicate and track as "last used". */
export function isSecondHelpingsCloneTarget(def: ConsumableDef | null): boolean {
  if (!def || def.id === 'second_helpings') return false;
  return def.category === 'supply' || def.category === 'trail_guide';
}

/** Determine how last-used history advances after a consumable is used. */
export function nextLastUsedConsumableIdAfterUse(usedDef: ConsumableDef, previousId: string | null): string | null {
  if (usedDef.category === 'frontier') return previousId;
  return usedDef.id;
}

// ─── Shop Generation ───

/** Generate random consumable cards for the shop.
 *  Picks from supply cards and trail guides (frontier only if enabled). */
export function generateShopConsumables(count: number, options?: { includeFrontier?: boolean }): ConsumableDef[] {
  const pool: ConsumableDef[] = [];
  const run = getRunState();

  // Add all supply cards to pool
  for (const card of SUPPLY_CARDS) {
    pool.push(createSupplyConsumableDef(card));
  }

  // Add spawnable trail guides only (exclude undiscovered secret hands)
  for (const tg of filterSpawnableTrailGuides(TRAIL_GUIDES, run)) {
    pool.push(createTrailGuideConsumableDef(tg));
  }

  // Add frontier encounters if enabled (Demon Hunter) — excludes pack-only cards
  if (options?.includeFrontier) {
    for (const fe of FRONTIER_ENCOUNTERS.filter((f) => !PACK_ONLY_FRONTIER_IDS.has(f.id))) {
      pool.push(createFrontierConsumableDef(fe));
    }
  }

  // Shuffle and pick
  const shuffled = rngShuffle('consumables', pool);
  return shuffled.slice(0, Math.min(count, shuffled.length));
}

// ─── Use Execution (non-Phaser logic) ───

import { createDie } from './DiceSystem';
import { generateRandomEquipment } from './ItemsSystem';
import { acquireRewardEquipmentInstance } from './EquipmentModifiers';
import type { DiceEnhancement } from './types';
import { getRunState, runActions } from './store/runStore';
import { replaceEquipmentList, resolveEquipmentList, resolveLastUsedConsumableDef } from './store/resolve';
import { consumableActions } from './store/actions/consumableActions';
import { economyActions } from './store/actions/economyActions';
import { diceActions } from './store/actions/diceActions';
import { progressionActions } from './store/actions/progressionActions';
import { selectHandStats, selectProfession } from './store/selectors/runSelectors';
import { processEquipmentOnDiceDestroyed } from './EquipmentEffects';
import { buildSupplyConsumedPatch, recordSupplyCardConsumed } from './supplyCardUsage';

function writeEquipment(list: EquipmentInstance[]): void {
  replaceEquipmentList(list);
}

/** Record last-used consumable history (and supply counters) without executing card effects. */
export function trackConsumableUse(def: ConsumableDef): void {
  const run = getRunState();
  const supplyPatch = buildSupplyConsumedPatch(def, run);
  runActions.patch({
    lastUsedConsumableId: nextLastUsedConsumableIdAfterUse(def, run.lastUsedConsumableId),
    ...(supplyPatch ?? {}),
  });
}

/** Add a medicine supply card with ghost aura (Doctor profession, trail events, etc.). */
export function grantGhostMedicine(): boolean {
  const ghostAura = getItemAuraById('ghost');
  const def = getSupplyDefById('medicine', ghostAura);
  if (!def) return false;
  return consumableActions.addConsumable(def);
}

export interface UseConsumableResult {
  /** Whether the effect was applied successfully */
  success: boolean;
  /** If the consumable requires a dice selection scene, this config is set */
  diceSelection?: DiceSelectionConfig;
  /** Number of consumables created (for feedback) */
  consumablesCreated?: number;
  /** Reason for failure */
  failReason?: string;
  /** Hand upgrade info for animation (trail guides, etc.) */
  handUpgrade?: HandUpgradeInfo;
  /** Multi-hand upgrade info for effects like Spiritual Journey */
  handUpgrades?: HandUpgradeInfo[];
  /** Optional animation events for non-scoring consumable effects */
  consumableAnimEvents?: ConsumableAnimEvent[];
  /** Equipment added immediately (e.g. Ingenuity) — Phaser plays pop-in for this many cards */
  equipmentCreatedCount?: number;
}

export interface ConsumableEffectContext {
  /** Dice IDs currently visible/targetable in the active scene */
  visibleDiceIds?: string[];
  /** Extra def ids to treat as visible when rolling random equipment/consumables */
  visibleDefIds?: string[];
}

export type ConsumableAnimEvent =
  | {
      type: 'destroy_dice';
      diceIds: string[];
    }
  | {
      type: 'destroy_equipment';
      destructions: { sourceIdx: number; victimIdx: number }[];
      /** Equipment to add after all destruction animations (e.g. Skin Walker copy). */
      equipmentToAdd?: EquipmentInstance[];
    };

/** Increase sell value on all equipment and held consumables. */
export function bumpAllSellValues(delta: number): void {
  const equipment = resolveEquipmentList();
  for (const eq of equipment) {
    eq.sellValue += delta;
  }
  writeEquipment(equipment);
  const run = getRunState();
  if (run.consumables.length > 0) {
    runActions.patch({
      consumables: run.consumables.map((c) => ({ ...c, sellValue: c.sellValue + delta })),
    });
  }
}

/** Apply deferred equipment changes from consumable anim events (for tests / non-Phaser callers). */
export function finalizeConsumableEquipmentEvents(events: ConsumableAnimEvent[] | undefined): void {
  if (!events) return;
  for (const event of events) {
    if (event.type !== 'destroy_equipment') continue;
    const list = resolveEquipmentList();
    const sorted = [...event.destructions].sort((a, b) => b.victimIdx - a.victimIdx);
    for (const { victimIdx } of sorted) {
      const target = list[victimIdx];
      if (target && isEquipmentCursed(target)) continue;
      list.splice(victimIdx, 1);
    }
    if (event.equipmentToAdd?.length) {
      list.push(...event.equipmentToAdd);
    }
    writeEquipment(list);
  }
}

/**
 * Execute a consumable's game-logic effect (non-Phaser).
 * Returns a result indicating what happened so the scene can animate/chain appropriately.
 */
export function executeConsumableEffect(
  consumed: ConsumableInstance,
  context: ConsumableEffectContext = {},
): UseConsumableResult {
  const def = consumed.def;
  const run = getRunState();
  const professionId = selectProfession(run)?.id;

  if (def.category === 'supply') {
    recordSupplyCardConsumed(def);
  }

  // ─── Trail guide → upgrade hand level ───
  if (def.category === 'trail_guide' && def.handType) {
    const ht = def.handType as HandType;
    const stats = selectHandStats(run, ht);
    const handDef = HAND_TABLE.find((h) => h.type === ht)!;
    const oldLevel = stats.level;
    const oldBaseMiles = handDef.baseMiles + stats.milesPerLevel * (oldLevel - 1);
    const oldBaseMult = handDef.baseMult + stats.multPerLevel * (oldLevel - 1);

    progressionActions.upgradeHandLevel(ht);
    runActions.patch({ trailGuidesUsed: run.trailGuidesUsed + 1 });

    const newStats = selectHandStats(getRunState(), ht);
    const newLevel = newStats.level;
    const newBaseMiles = handDef.baseMiles + stats.milesPerLevel * (newLevel - 1);
    const newBaseMult = handDef.baseMult + stats.multPerLevel * (newLevel - 1);

    const equipment = resolveEquipmentList();
    for (const equip of equipment) {
      if (equip.def.effectType === 'TRAIL_GUIDE_XMULT') {
        const p = equip.def.effectParams as Record<string, unknown>;
        const gain = resolveEffectParam<number>(p, 'value', professionId) ?? 0.1;
        equip.state.xMult = (equip.state.xMult ?? 1) + gain;
      }
    }
    writeEquipment(equipment);
    return {
      success: true,
      handUpgrade: {
        handType: ht,
        handName: handDef.name,
        oldLevel,
        newLevel,
        oldBaseMiles,
        newBaseMiles,
        oldBaseMult,
        newBaseMult,
      },
    };
  }

  // ─── Dice selection cards — effect applied via applyConsumableTargetingCommit ───
  if (def.diceSelection) {
    return { success: true };
  }

  // ─── Instant effects ───
  if (def.instantEffect) {
    return applyRunInstantEffect(def.instantEffect, context);
  }

  // ─── Supply cards that create other consumables ───
  switch (def.id) {
    case 'doctor': {
      // Creates 2 medicine consumables
      const medicineDef = getSupplyDefById('medicine');
      if (!medicineDef) return { success: true, consumablesCreated: 0 };
      let created = 0;
      for (let i = 0; i < 2; i++) {
        if (consumableActions.addConsumable(medicineDef)) created++;
      }
      return { success: true, consumablesCreated: created };
    }
    case 'compass': {
      // Creates 2 random trail guide consumables (distinct picks)
      let created = 0;
      const excludeIds: string[] = [];
      for (let i = 0; i < 2; i++) {
        const tgDef = getRandomTrailGuideDef(undefined, excludeIds);
        if (consumableActions.addConsumable(tgDef)) {
          created++;
          excludeIds.push(tgDef.id);
        }
      }
      return { success: true, consumablesCreated: created };
    }
    case 'supply_cache': {
      // Creates 2 random supply consumables
      let created = 0;
      for (let i = 0; i < 2; i++) {
        const sDef = getRandomSupplyDef();
        if (consumableActions.addConsumable(sDef)) created++;
      }
      return { success: true, consumablesCreated: created };
    }
    case 'second_helpings': {
      const lastUsed =
        consumed.lastUsedConsumableIdBeforeUse !== undefined
          ? consumed.lastUsedConsumableIdBeforeUse
            ? getConsumableDefById(consumed.lastUsedConsumableIdBeforeUse)
            : null
          : resolveLastUsedConsumableDef();
      if (!isSecondHelpingsCloneTarget(lastUsed)) {
        return { success: false, failReason: 'No previous consumable used!' };
      }
      if (lastUsed && consumableActions.addConsumable(lastUsed)) {
        return { success: true, consumablesCreated: 1 };
      }
      return { success: false, failReason: 'No space!' };
    }
    case 'bless': {
      const equipment = resolveEquipmentList();
      const unblessed = equipment.filter((e) => !e.def.aura);
      if (unblessed.length === 0) return { success: false, failReason: 'All equipment already has auras!' };
      if (!checkLoadedChance([1, 4], equipment)) {
        enqueueToastFeedback('Unlucky! No blessing', 'failure');
        return { success: true };
      }
      const blessableIds = ['fire', 'arcane', 'holy'] as const;
      const target = rngPick('consumables', unblessed);
      const appliedAura = pickEquipmentAuraWeighted(blessableIds, 'consumables');
      target.def = { ...target.def, aura: appliedAura };
      const appliedAuraName = appliedAura.name;
      writeEquipment(equipment);
      enqueueToastFeedback(
        appliedAuraName ? `Success! ${appliedAuraName} blessing` : 'Success! Equipment blessed',
        'success',
      );
      return { success: true };
    }
    case 'priests_blessing': {
      const equipment = resolveEquipmentList();
      if (equipment.length === 0) return { success: false, failReason: 'No equipment!' };
      const holyAura = getItemAuraById('holy');
      if (!holyAura) return { success: true };
      const chosenIdx = Math.floor(rngFloat('consumables') * equipment.length);
      equipment[chosenIdx]!.def = { ...equipment[chosenIdx]!.def, aura: holyAura };
      const destructions = equipment
        .map((_, i) => i)
        .filter((i) => i !== chosenIdx && !isEquipmentCursed(equipment[i]!))
        .map((victimIdx) => ({ sourceIdx: chosenIdx, victimIdx }));

      if (destructions.length === 0) {
        writeEquipment(equipment);
        return { success: true };
      }

      writeEquipment(equipment);
      return {
        success: true,
        consumableAnimEvents: [{ type: 'destroy_equipment', destructions }],
      };
    }
    case 'blood_moon': {
      const equipment = resolveEquipmentList();
      if (equipment.length === 0) return { success: false, failReason: 'No equipment!' };
      const ghostAura = getItemAuraById('ghost');
      if (!ghostAura) return { success: true };
      const chosenIdx = Math.floor(rngFloat('consumables') * equipment.length);
      equipment[chosenIdx]!.def = { ...equipment[chosenIdx]!.def, aura: ghostAura };
      writeEquipment(equipment);
      const mods = getRunState().trailEventModifiers;
      runActions.patch({ trailEventModifiers: { ...mods, handSizePenalty: mods.handSizePenalty + 1 } });
      return { success: true };
    }
    case 'raid': {
      const visibleIds = new Set(context.visibleDiceIds ?? []);
      if (visibleIds.size === 0) {
        return { success: false, failReason: 'Raid can only be used when dice are visible!' };
      }
      const visibleDice = getRunState().dice.filter((d) => visibleIds.has(d.id));
      if (visibleDice.length === 0) {
        return { success: false, failReason: 'No visible dice available for Raid!' };
      }

      const toDestroy = rngShuffle('consumables', visibleDice).slice(0, Math.min(5, visibleDice.length));
      const destroyIds = new Set(toDestroy.map((d) => d.id));
      const enhancedCount = toDestroy.filter((d) => d.enhancement !== null).length;
      const before = getRunState().dice.length;
      const nextDice = getRunState().dice.filter((d) => !destroyIds.has(d.id));
      const spentSet = new Set(getRunState().spentDiceIds);
      for (const id of destroyIds) spentSet.delete(id);
      runActions.patch({ dice: nextDice, spentDiceIds: [...spentSet] });
      const removed = before - nextDice.length;
      if (removed > 0) {
        const equipment = resolveEquipmentList();
        processEquipmentOnDiceDestroyed(equipment, removed, enhancedCount);
        writeEquipment(equipment);
      }
      economyActions.earn(20);
      return {
        success: true,
        consumableAnimEvents: [{ type: 'destroy_dice', diceIds: [...destroyIds] }],
      };
    }
    case 'omen_stone': {
      const state = getRunState();
      const existing = state.statusTraitTokens.find((t) => t.id === 'omen_stone');
      if (existing) {
        runActions.patch({
          statusTraitTokens: state.statusTraitTokens.map((t) =>
            t.id === 'omen_stone' ? { ...t, copies: t.copies + 1 } : t,
          ),
        });
      } else {
        runActions.patch({ statusTraitTokens: [...state.statusTraitTokens, { id: 'omen_stone', copies: 1 }] });
      }
      return { success: true };
    }
    case 'shop_pass': {
      const state = getRunState();
      const existing = state.statusTraitTokens.find((t) => t.id === 'shop_pass');
      if (existing) {
        runActions.patch({
          statusTraitTokens: state.statusTraitTokens.map((t) =>
            t.id === 'shop_pass' ? { ...t, copies: t.copies + 1 } : t,
          ),
        });
      } else {
        runActions.patch({ statusTraitTokens: [...state.statusTraitTokens, { id: 'shop_pass', copies: 1 }] });
      }
      return { success: true };
    }
    case 'fools_gold': {
      const balance = getRunState().balance;
      const equipment = resolveEquipmentList();
      if (checkLoadedChance([1, 2], equipment)) {
        economyActions.earn(30);
        enqueueToastFeedback('Success! Gained $30', 'success');
        return { success: true };
      }

      // When at/under $0 (including debt), "lose half" would effectively
      // move the balance toward zero. On the downside roll, apply no change.
      if (balance > 0) {
        const loss = Math.floor(balance / 2);
        if (loss > 0) {
          economyActions.spend(loss);
          enqueueToastFeedback(`Too bad. Lost $${loss}`, 'failure');
          return { success: true };
        }
      }
      enqueueToastFeedback('Too bad. No gold to lose', 'failure');
      return { success: true };
    }
    case 'trading_post': {
      bumpAllSellValues(1);
      return { success: true };
    }
    case 'all_in': {
      const balance = getRunState().balance;
      economyActions.earn(balance);
      const runAfter = getRunState();
      const alreadyHad = runAfter.statusTraitTokens.some((t) => t.id === 'all_in');
      const nextCopies = (runAfter.statusTraitTokens.find((t) => t.id === 'all_in')?.copies ?? 0) + 1;
      runActions.patch({
        statusTraitTokens: runAfter.statusTraitTokens
          .filter((t) => t.id !== 'all_in')
          .concat({ id: 'all_in', copies: nextCopies }),
        ...(alreadyHad ? {} : { trailEventModifiers: { ...runAfter.trailEventModifiers, loseAllRerolls: true } }),
      });
      return { success: true };
    }
    case 'echo_of_the_damned': {
      const state = getRunState();
      const existing = state.statusTraitTokens.find((t) => t.id === 'echo_of_the_damned');
      if (existing) {
        runActions.patch({
          statusTraitTokens: state.statusTraitTokens.map((t) =>
            t.id === 'echo_of_the_damned' ? { ...t, copies: t.copies + 1 } : t,
          ),
        });
      } else {
        runActions.patch({
          statusTraitTokens: [...state.statusTraitTokens, { id: 'echo_of_the_damned', copies: 1 }],
        });
      }
      return { success: true };
    }
    case 'skin_walker': {
      const equipment = resolveEquipmentList();
      if (equipment.length === 0) return { success: false, failReason: 'No equipment!' };
      const chosenIdx = Math.floor(rngFloat('consumables') * equipment.length);
      const source = equipment[chosenIdx]!;
      const duplicated: EquipmentInstance = {
        def: source.def.aura?.id === 'ghost' ? { ...source.def, aura: undefined } : { ...source.def },
        sellValue: source.sellValue,
        state: { ...source.state },
        modifiers: [...source.modifiers],
        perishableRoundsLeft: source.perishableRoundsLeft,
      };
      const destructions = equipment
        .map((_, i) => i)
        .filter((i) => i !== chosenIdx && !isEquipmentCursed(equipment[i]!))
        .map((victimIdx) => ({ sourceIdx: chosenIdx, victimIdx }));

      if (destructions.length === 0) {
        const survivors = equipment.filter((e, i) => i === chosenIdx || isEquipmentCursed(e));
        survivors.push(duplicated);
        writeEquipment(survivors);
        return { success: true };
      }

      return {
        success: true,
        consumableAnimEvents: [
          {
            type: 'destroy_equipment',
            destructions,
            equipmentToAdd: [duplicated],
          },
        ],
      };
    }
  }

  // Fallback — no known effect
  return { success: true };
}

/**
 * Create a consumable instance from a def and execute its effect.
 * Handles lastUsedConsumable tracking (skips for second_helpings which reads the previous value).
 * Use this instead of manually setting lastUsedConsumable + calling executeConsumableEffect.
 */
export function useConsumableDirectly(def: ConsumableDef, context: ConsumableEffectContext = {}): UseConsumableResult {
  const consumed = createConsumableInstance(def);
  const previousLastUsedId = getRunState().lastUsedConsumableId;
  if (def.id === 'second_helpings') {
    const lastUsedDef = resolveLastUsedConsumableDef();
    if (!isSecondHelpingsCloneTarget(lastUsedDef)) {
      return { success: false, failReason: 'No previous consumable used!' };
    }
    consumed.lastUsedConsumableIdBeforeUse = previousLastUsedId;
  }
  runActions.patch({ lastUsedConsumableId: nextLastUsedConsumableIdAfterUse(def, previousLastUsedId) });
  return executeConsumableEffect(consumed, context);
}

/** Apply a pack/instant effect directly against the run store. */
export function applyRunInstantEffect(
  effect: InstantEffect,
  context: ConsumableEffectContext = {},
): UseConsumableResult {
  const run = getRunState();
  switch (effect.type) {
    case 'CREATE_DICE': {
      const count = effect.count ?? 1;
      const enhancement = (effect.enhancement ?? null) as DiceEnhancement;
      for (let i = 0; i < count; i++) {
        diceActions.addDie(createDie({ enhancement }));
      }
      return { success: true };
    }
    case 'DOUBLE_MONEY': {
      const gain = Math.min(run.balance, effect.maxGain ?? 20);
      economyActions.earn(gain);
      return { success: true };
    }
    case 'TRADE_EQUIPMENT': {
      const equipment = resolveEquipmentList();
      const totalValue = equipment.reduce((sum, eq) => sum + eq.sellValue, 0);
      const gain = Math.min(totalValue, effect.maxGain ?? 50);
      economyActions.earn(gain);
      return { success: true };
    }
    case 'CREATE_EQUIPMENT': {
      let equipmentCreatedCount = 0;
      const state = getRunState();
      const list = resolveEquipmentList();
      const usedSlots = list.filter((e) => e.def.aura?.id !== 'ghost').length;
      if (usedSlots < state.maxEquipmentSlots) {
        const def = generateRandomEquipment({
          rarity: effect.rarity,
          excludeRarity: effect.excludeRarity,
          excludeIds: resolveEquipmentCreateExcludeIds(state, context.visibleDefIds ?? []),
        });
        list.push(acquireRewardEquipmentInstance(def, state.purchasedPermits));
        writeEquipment(list);
        equipmentCreatedCount = 1;
      }
      if (effect.setMoneyZero) {
        economyActions.spend(getRunState().balance);
      }
      return { success: true, equipmentCreatedCount };
    }
    case 'UPGRADE_ALL_HANDS': {
      return { success: true, handUpgrades: createAllHandUpgrades() };
    }
    default:
      return { success: true };
  }
}

/** Upgrade every hand type discovered this run (secret hands stay locked until scored). */
function createAllHandUpgrades(): HandUpgradeInfo[] {
  const upgrades: HandUpgradeInfo[] = [];
  for (const type of getSpawnableHandTypes(getRunState().handStats)) {
    const stats = selectHandStats(getRunState(), type);
    const handDef = HAND_TABLE.find((h) => h.type === type)!;
    const oldLevel = stats.level;
    const oldBaseMiles = handDef.baseMiles + stats.milesPerLevel * (oldLevel - 1);
    const oldBaseMult = handDef.baseMult + stats.multPerLevel * (oldLevel - 1);
    progressionActions.upgradeHandLevel(type);
    const newLevel = selectHandStats(getRunState(), type).level;
    upgrades.push({
      handType: type,
      handName: handDef.name,
      oldLevel,
      newLevel,
      oldBaseMiles,
      newBaseMiles: handDef.baseMiles + stats.milesPerLevel * (newLevel - 1),
      oldBaseMult,
      newBaseMult: handDef.baseMult + stats.multPerLevel * (newLevel - 1),
    });
  }
  return upgrades;
}
