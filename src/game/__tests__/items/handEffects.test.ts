import { describe, test, expect, beforeEach } from 'bun:test';
import '../setup';
import {
  die,
  diceWithValue,
  diceFromValues,
  item,
  calculateTestScore,
  setupGame,
  resetDieIds,
  pushEquipmentState,
  seedTestRoll,
} from '../testHelpers';
import { D } from '../../decimal';
import { processEquipmentOnHandPlayed, processEquipmentOnRoundStart } from '../../EquipmentEffects';
import { HandType } from '../../types';
import { getRunState } from '../../store/runStore';
import { getItemDisplayContext } from '../../displayContext';
import { progressionActions } from '../../store/actions/progressionActions';
import { getSecretHandTypes } from '../../../data/hands';
import { getSpawnableHandTypes, resolveWantedPosterTargetHand } from '../../handStatsHelpers';

beforeEach(() => resetDieIds());

// ─── HAND_MULT Items ───

describe('HAND_MULT: Wedding Ring (pair, +8)', () => {
  test('activates on pair', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(6, 2),
      equipment: [item('wedding_ring')],
    });
    // PAIR: baseMult=1, +8 = 9
    expect(result.mult).toBeMult(9);
  });

  test('activates on full house (contains pair)', () => {
    const { result } = calculateTestScore({
      scoredDice: [...diceWithValue(3, 3), ...diceWithValue(7, 2)],
      equipment: [item('wedding_ring')],
    });
    // FULL_HOUSE: baseMult=4, +8 = 12
    expect(result.mult).toBeMult(12);
  });

  test('activates on flush house (contains pair)', () => {
    const scoredDice = [5, 5, 5, 8, 8].map((value) => die({ value, enhancement: 'wooden' }));
    const { result } = calculateTestScore({
      scoredDice,
      equipment: [item('wedding_ring')],
    });
    // FLUSH_HOUSE: baseMult=14, +8 = 22
    expect(result.handResult.type).toBe(HandType.FLUSH_HOUSE);
    expect(result.mult).toBeMult(22);
  });

  test('activates on three of a kind (contains pair)', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(5, 3),
      equipment: [item('wedding_ring')],
    });
    // THREE_OF_A_KIND: baseMult=3, +8 = 11
    expect(result.mult).toBeMult(11);
  });

  test('does not activate on high value', () => {
    const { result } = calculateTestScore({
      scoredDice: [die({ value: 10 })],
      equipment: [item('wedding_ring')],
    });
    expect(result.mult).toBeMult(1);
  });

  test('does not activate on straight', () => {
    const { result } = calculateTestScore({
      scoredDice: diceFromValues([4, 5, 6, 7]),
      equipment: [item('wedding_ring')],
    });
    // FOUR_STRAIGHT: baseMult=2, no pair → no bonus from wedding ring
    expect(result.mult).toBeMult(2);
  });
});

describe('HAND_MULT: Town Choir (three of a kind, +12)', () => {
  test('activates on three of a kind', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(4, 3),
      equipment: [item('town_choir')],
    });
    // THREE_OF_A_KIND: baseMult=3, +12 = 15
    expect(result.mult).toBeMult(15);
  });

  test('activates on full house (contains three of a kind)', () => {
    const { result } = calculateTestScore({
      scoredDice: [...diceWithValue(4, 3), ...diceWithValue(9, 2)],
      equipment: [item('town_choir')],
    });
    // FULL_HOUSE: baseMult=4, +12 = 16
    expect(result.mult).toBeMult(16);
  });

  test('activates on four of a kind (contains three of a kind)', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(4, 4),
      equipment: [item('town_choir')],
    });
    // FOUR_OF_A_KIND: baseMult=5, +12 = 17
    expect(result.mult).toBeMult(17);
  });

  test('does not activate on pair', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(4, 2),
      equipment: [item('town_choir')],
    });
    // PAIR: baseMult=1, no three of a kind → no bonus
    expect(result.mult).toBeMult(1);
  });
});

describe('HAND_MULT: Deputy Brothers (two pair, +10)', () => {
  test('activates on two pair', () => {
    const { result } = calculateTestScore({
      scoredDice: [...diceWithValue(3, 2), ...diceWithValue(8, 2)],
      equipment: [item('deputy_brothers')],
    });
    // TWO_PAIR: baseMult=2, +10 = 12
    expect(result.mult).toBeMult(12);
  });

  test('activates on full house (contains two pair)', () => {
    const { result } = calculateTestScore({
      scoredDice: [...diceWithValue(3, 3), ...diceWithValue(8, 2)],
      equipment: [item('deputy_brothers')],
    });
    // FULL_HOUSE: baseMult=4, +10 = 14
    expect(result.mult).toBeMult(14);
  });

  test('does not activate on pair', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(6, 2),
      equipment: [item('deputy_brothers')],
    });
    expect(result.mult).toBeMult(1);
  });
});

// ─── HAND_MILES Items ───

describe('HAND_MILES: Work Boots (pair, +50 miles)', () => {
  test('adds miles on pair', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(5, 2),
      equipment: [item('work_boots')],
    });
    // PAIR: baseMiles=10, baseMult=1, totalValue=10
    // Equipment: +50 bonusMiles
    // finalMiles = (10 + 10 + 50) * 1 = 70
    expect(result.miles).toBeMiles(70);
  });

  test('activates on full house (contains pair)', () => {
    const { result } = calculateTestScore({
      scoredDice: [...diceWithValue(5, 3), ...diceWithValue(8, 2)],
      equipment: [item('work_boots')],
    });
    // FULL_HOUSE: baseMiles=25, baseMult=4, totalValue=31
    // +50 bonusMiles
    // finalMiles = (25 + 31 + 50) * 4 = 424
    expect(result.miles).toBeMiles(424);
  });

  test('does not activate on high value', () => {
    const { result } = calculateTestScore({
      scoredDice: [die({ value: 10 })],
      equipment: [item('work_boots')],
    });
    // HIGH_VALUE: baseMiles=5, totalValue=10, no bonus
    // miles = (5 + 10 + 0) * 1 = 15
    expect(result.miles).toBeMiles(15);
  });
});

describe('HAND_MILES: Buffalo Stampede (three of a kind, +100 miles)', () => {
  test('adds miles on three of a kind', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(4, 3),
      equipment: [item('buffalo_stampede')],
    });
    // THREE_OF_A_KIND: baseMiles=20, baseMult=3, totalValue=12
    // +100 bonusMiles
    // finalMiles = (20 + 12 + 100) * 3 = 396
    expect(result.miles).toBeMiles(396);
  });

  test('activates on four of a kind (contains three of a kind)', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(4, 4),
      equipment: [item('buffalo_stampede')],
    });
    // FOUR_OF_A_KIND: baseMiles=40, baseMult=5, totalValue=16
    // +100 bonusMiles
    // finalMiles = (40 + 16 + 100) * 5 = 780
    expect(result.miles).toBeMiles(780);
  });

  test('does not activate on pair', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(4, 2),
      equipment: [item('buffalo_stampede')],
    });
    // PAIR: baseMiles=10, totalValue=8, no bonus
    // miles = (10 + 8 + 0) * 1 = 18
    expect(result.miles).toBeMiles(18);
  });
});

// ─── HAND_MULT_GAIN: Card Counter ───

describe('HAND_MULT_GAIN: Card Counter', () => {
  test('starts at +0 mult', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(5, 2),
      equipment: [item('card_counter')],
    });
    expect(result.mult).toBeMult(1);
  });

  test('gains +2 mult when two pair is played', () => {
    const inst = item('card_counter');
    processEquipmentOnHandPlayed([inst], HandType.TWO_PAIR);
    expect(inst.state.mult).toBe(2);
  });

  test('gains mult from full house (contains two pair)', () => {
    const inst = item('card_counter');
    processEquipmentOnHandPlayed([inst], HandType.FULL_HOUSE);
    expect(inst.state.mult).toBe(2);
  });

  test('does NOT gain from pair (does not contain two pair)', () => {
    const inst = item('card_counter');
    processEquipmentOnHandPlayed([inst], HandType.PAIR);
    expect(inst.state.mult).toBe(0);
  });

  test('accumulates over multiple hands', () => {
    const inst = item('card_counter');
    processEquipmentOnHandPlayed([inst], HandType.TWO_PAIR);
    processEquipmentOnHandPlayed([inst], HandType.TWO_PAIR);
    processEquipmentOnHandPlayed([inst], HandType.TWO_PAIR);
    expect(inst.state.mult).toBe(6);

    const { result } = calculateTestScore({
      scoredDice: diceWithValue(5, 2),
      equipment: [inst],
    });
    // PAIR: baseMult=1 + 6 = 7
    expect(result.mult).toBeMult(7);
  });

  test('con artist gains +4 mult per two pair hand', () => {
    const inst = item('card_counter');
    const { player } = setupGame({ equipment: [inst] });
    player.applyProfession('con_artist');
    processEquipmentOnHandPlayed([inst], HandType.TWO_PAIR);
    expect(inst.state.mult).toBe(4);
  });

  test('accumulates mult via calculateScore and persists to store', () => {
    const twoPair = [...diceWithValue(3, 2), ...diceWithValue(8, 2)];
    const { game, player } = setupGame({
      equipment: [item('card_counter')],
      dice: [...twoPair, ...diceWithValue(1, 20)],
    });

    game.startRound();
    game.config.targetMiles = D(999_999);
    seedTestRoll(twoPair);
    game.selectForScore(twoPair.map((d) => d.id));
    game.calculateScore();
    player.syncFromStore();
    expect(player.equipment[0]?.state.mult).toBe(2);

    game.endDay();
    player.syncFromStore();
    game.selectForRoll(game.state.hand.slice(0, 5).map((d) => d.id));
    seedTestRoll(twoPair);
    game.selectForScore(twoPair.map((d) => d.id));
    game.calculateScore();
    player.syncFromStore();
    expect(player.equipment[0]?.state.mult).toBe(4);
  });
});

// ─── HAND_MILES Items ───

describe('HAND_MILES: Twin Colts (TWO_PAIR, +80 miles)', () => {
  test('adds miles when hand is TWO_PAIR', () => {
    const { result } = calculateTestScore({
      scoredDice: [...diceWithValue(3, 2), ...diceWithValue(7, 2)],
      equipment: [item('twin_colts')],
    });
    // TWO_PAIR: baseMiles=15, +80 = 95, baseMult=2
    // totalValue = 3+3+7+7 = 20
    // miles = (95 + 20) * 2 = 230
    expect(result.miles).toBeMiles(230);
  });

  test('does not trigger on non-TWO_PAIR hand', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(5, 3),
      equipment: [item('twin_colts')],
    });
    // THREE_OF_A_KIND: baseMiles=20, no bonus from twin_colts
    // totalValue = 15, miles = (20 + 15) * 3 = 105
    expect(result.miles).toBeMiles(105);
  });
});

describe('HAND_MILES: Rail Line (FOUR_STRAIGHT, +80 miles)', () => {
  test('adds miles when hand is FOUR_STRAIGHT', () => {
    const { result } = calculateTestScore({
      scoredDice: diceFromValues([3, 4, 5, 6]),
      equipment: [item('rail_line')],
    });
    // FOUR_STRAIGHT: baseMiles=15, +80 = 95, baseMult=2
    // totalValue = 18, miles = (95 + 18) * 2 = 226
    expect(result.miles).toBeMiles(226);
  });

  test('does not trigger on non-FOUR_STRAIGHT hand', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(5, 2),
      equipment: [item('rail_line')],
    });
    // PAIR: baseMiles=10, no bonus
    expect(result.miles).toBeMiles((10 + 10) * 1);
  });
});

describe('HAND_MILES: Long Haul (FIVE_STRAIGHT, +100 miles)', () => {
  test('adds miles when hand is FIVE_STRAIGHT', () => {
    const { result } = calculateTestScore({
      scoredDice: diceFromValues([2, 3, 4, 5, 6]),
      equipment: [item('long_haul')],
    });
    // FIVE_STRAIGHT: baseMiles=30, +100 = 130, baseMult=4
    // totalValue = 20, miles = (130 + 20) * 4 = 600
    expect(result.miles).toBeMiles(600);
  });
});

// ─── HAND_TIMES_PLAYED_MULT: Trail Journal ───

describe('HAND_TIMES_PLAYED_MULT: Trail Journal', () => {
  test('adds 0 mult if hand has never been played', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(5, 2),
      equipment: [item('trail_journal')],
    });
    // PAIR: baseMult=1, +0 from trail journal = 1
    expect(result.mult).toBeMult(1);
  });

  test('adds timesPlayed as mult after hand has been played', () => {
    const { game, player } = setupGame({ equipment: [item('trail_journal')] });
    player.recordHandPlayed(HandType.PAIR);
    player.recordHandPlayed(HandType.PAIR);
    player.recordHandPlayed(HandType.PAIR);

    const dice = diceWithValue(5, 2);
    game.startRound();
    game.state.phase = 'ROLL';
    game.state.rolledDice = dice;
    game.state.selectedForRoll = dice;
    game.state.rerollsRemaining = 6;
    game.selectForScore(dice.map((d) => d.id));
    const result = game.calculateScore()!;
    // PAIR: baseMult=1, +3 from trail journal = 4
    expect(result.mult).toBeMult(4);
  });

  test('uses correct hand type count', () => {
    const { game, player } = setupGame({ equipment: [item('trail_journal')] });
    player.recordHandPlayed(HandType.PAIR);
    player.recordHandPlayed(HandType.THREE_OF_A_KIND);
    player.recordHandPlayed(HandType.PAIR);

    const dice = diceWithValue(5, 2);
    game.startRound();
    game.state.phase = 'ROLL';
    game.state.rolledDice = dice;
    game.state.selectedForRoll = dice;
    game.state.rerollsRemaining = 6;
    game.selectForScore(dice.map((d) => d.id));
    const result = game.calculateScore()!;
    // PAIR played 2 times → +2 mult
    expect(result.mult).toBeMult(3);
  });
});

// ─── WANTED_HAND_MONEY: Wanted Poster ───

describe('WANTED_HAND_MONEY: Wanted Poster', () => {
  test('shows the live bounty and keeps the Hunter bonus separate from the base reward', () => {
    for (const profession of ['farmer', 'hunter']) {
      const poster = item('wanted_poster');
      const { game } = setupGame({ profession, equipment: [poster] });
      game.startRound();
      const display = poster.def.display(null, getItemDisplayContext());
      expect(display.hint[0][0].text).toBe(profession === 'hunter' ? '$8' : '$4');
      expect(display.tooltip[0].find((s) => s.style === 'money')?.text).toBe('$4');
      expect(display.tooltip[0].find((s) => s.style === 'condition')?.text).toBe(display.hint[1][0].text);
      expect(display.professionBonus?.find((s) => s.style === 'money')?.text).toBe('$8');
    }
  });

  test('earns $4 when hand matches target', () => {
    const inst = item('wanted_poster');
    const handTypes = Object.values(HandType);
    const pairIdx = handTypes.indexOf(HandType.PAIR);

    const { game, player } = setupGame({
      equipment: [inst],
      dice: [...diceWithValue(5, 2), ...diceWithValue(1, 50)],
      money: 10,
    });

    game.startRound();
    // Set target AFTER startRound (which randomizes it)
    inst.state.targetHand = pairIdx;
    pushEquipmentState(inst);

    game.state.phase = 'ROLL';
    game.state.rolledDice = diceWithValue(5, 2);
    game.state.selectedForRoll = game.state.rolledDice;
    game.state.rerollsRemaining = 6;
    game.selectForScore(game.state.rolledDice.map((d) => d.id));
    game.calculateScore();
    expect(player.economy.balance).toBe(14);
  });

  test('does not earn when hand does not match', () => {
    const inst = item('wanted_poster');
    const handTypes = Object.values(HandType);
    const threeIdx = handTypes.indexOf(HandType.THREE_OF_A_KIND);

    const { game, player } = setupGame({
      equipment: [inst],
      dice: [...diceWithValue(5, 2), ...diceWithValue(1, 50)],
      money: 10,
    });

    game.startRound();
    // Set target AFTER startRound (which randomizes it)
    inst.state.targetHand = threeIdx;
    pushEquipmentState(inst);

    game.state.phase = 'ROLL';
    game.state.rolledDice = diceWithValue(5, 2);
    game.state.selectedForRoll = game.state.rolledDice;
    game.state.rerollsRemaining = 6;
    game.selectForScore(game.state.rolledDice.map((d) => d.id));
    game.calculateScore();
    expect(player.economy.balance).toBe(10);
  });

  test('randomizes target hand on round start', () => {
    const inst = item('wanted_poster');
    inst.state.targetHand = 0;
    processEquipmentOnRoundStart([inst]);
    const handTypes = getSpawnableHandTypes(getRunState().handStats);
    expect(inst.state.targetHand).toBeGreaterThanOrEqual(0);
    expect(inst.state.targetHand).toBeLessThan(handTypes.length);
  });

  test('excludes undiscovered secret hands from random target pool', () => {
    setupGame();
    const inst = item('wanted_poster');
    const secretTypes = new Set(getSecretHandTypes());

    for (let i = 0; i < 50; i++) {
      inst.state.targetHand = 0;
      processEquipmentOnRoundStart([inst]);
      const handType = resolveWantedPosterTargetHand(inst.state.targetHand ?? 0, getRunState().handStats);
      expect(secretTypes.has(handType)).toBe(false);
    }
  });

  test('includes discovered secret hands in spawnable target pool', () => {
    setupGame();
    progressionActions.recordHandPlayed(HandType.FLUSH);
    const spawnable = getSpawnableHandTypes(getRunState().handStats);
    expect(spawnable).toContain(HandType.FLUSH);
  });

  test('hunter earns $8 when hand matches target', () => {
    const inst = item('wanted_poster');
    const handTypes = Object.values(HandType);
    const pairIdx = handTypes.indexOf(HandType.PAIR);

    const { game, player } = setupGame({
      equipment: [inst],
      dice: [...diceWithValue(5, 2), ...diceWithValue(1, 50)],
      money: 10,
      profession: 'hunter',
    });

    game.startRound();
    inst.state.targetHand = pairIdx;
    pushEquipmentState(inst);

    game.state.phase = 'ROLL';
    game.state.rolledDice = diceWithValue(5, 2);
    game.state.selectedForRoll = game.state.rolledDice;
    game.state.rerollsRemaining = 6;
    game.selectForScore(game.state.rolledDice.map((d) => d.id));
    game.calculateScore();
    expect(player.economy.balance).toBe(18);
  });
});

// ─── HAND_MULT: Rail Splitter (4 straight, +8) ───

describe('HAND_MULT: Rail Splitter (4 straight, +8)', () => {
  test('activates on 4 straight', () => {
    const { result } = calculateTestScore({
      scoredDice: diceFromValues([3, 4, 5, 6]),
      equipment: [item('rail_splitter')],
    });
    // FOUR_STRAIGHT: baseMult=2, +8 = 10
    expect(result.mult).toBeMult(10);
  });

  test('activates on 5 straight (contains 4 straight)', () => {
    const { result } = calculateTestScore({
      scoredDice: diceFromValues([3, 4, 5, 6, 7]),
      equipment: [item('rail_splitter')],
    });
    // FIVE_STRAIGHT: baseMult=4, +8 = 12
    expect(result.mult).toBeMult(12);
  });

  test('does not activate on pair', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(5, 2),
      equipment: [item('rail_splitter')],
    });
    expect(result.mult).toBeMult(1);
  });
});

// ─── HAND_MULT: Open Range (5 straight, +12) ───

describe('HAND_MULT: Open Range (5 straight, +12)', () => {
  test('activates on 5 straight', () => {
    const { result } = calculateTestScore({
      scoredDice: diceFromValues([3, 4, 5, 6, 7]),
      equipment: [item('open_range')],
    });
    // FIVE_STRAIGHT: baseMult=4, +12 = 16
    expect(result.mult).toBeMult(16);
  });

  test('does not activate on 4 straight', () => {
    const { result } = calculateTestScore({
      scoredDice: diceFromValues([3, 4, 5, 6]),
      equipment: [item('open_range')],
    });
    // FOUR_STRAIGHT: baseMult=2, no bonus
    expect(result.mult).toBeMult(2);
  });

  test('does not activate on pair', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(5, 2),
      equipment: [item('open_range')],
    });
    expect(result.mult).toBeMult(1);
  });
});

describe('Mirror Lake copies hand-type equipment', () => {
  test('wedding_ring: doubles PAIR mult bonus', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(6, 2),
      equipment: [item('mirror_lake'), item('wedding_ring')],
    });
    expect(result.mult).toBeMult(17);
  });

  test('town_choir: doubles three of a kind mult bonus', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(4, 3),
      equipment: [item('mirror_lake'), item('town_choir')],
    });
    expect(result.mult).toBeMult(27);
  });

  test('deputy_brothers: doubles two pair mult bonus', () => {
    const { result } = calculateTestScore({
      scoredDice: [...diceWithValue(3, 2), ...diceWithValue(8, 2)],
      equipment: [item('mirror_lake'), item('deputy_brothers')],
    });
    expect(result.mult).toBeMult(22);
  });

  test('work_boots: doubles PAIR miles bonus', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(5, 2),
      equipment: [item('mirror_lake'), item('work_boots')],
    });
    expect(result.miles).toBeMiles(120);
  });

  test('buffalo_stampede: doubles three of a kind miles bonus', () => {
    const { result } = calculateTestScore({
      scoredDice: diceWithValue(4, 3),
      equipment: [item('mirror_lake'), item('buffalo_stampede')],
    });
    expect(result.miles).toBeMiles(696);
  });

  test('card_counter: doubles accumulated mult without mutating mirror state', () => {
    const mirrorLake = item('mirror_lake');
    const cardCounter = item('card_counter');
    processEquipmentOnHandPlayed([mirrorLake, cardCounter], HandType.TWO_PAIR);
    processEquipmentOnHandPlayed([mirrorLake, cardCounter], HandType.TWO_PAIR);
    expect(mirrorLake.state.mult).toBeUndefined();
    expect(cardCounter.state.mult).toBe(4);

    const { result } = calculateTestScore({
      scoredDice: diceWithValue(5, 2),
      equipment: [mirrorLake, cardCounter],
    });
    expect(result.mult).toBeMult(9);
  });

  test('twin_colts: doubles TWO_PAIR miles bonus', () => {
    const { result } = calculateTestScore({
      scoredDice: [...diceWithValue(3, 2), ...diceWithValue(7, 2)],
      equipment: [item('mirror_lake'), item('twin_colts')],
    });
    expect(result.miles).toBeMiles(390);
  });

  test('rail_line: doubles FOUR_STRAIGHT miles bonus', () => {
    const { result } = calculateTestScore({
      scoredDice: diceFromValues([3, 4, 5, 6]),
      equipment: [item('mirror_lake'), item('rail_line')],
    });
    expect(result.miles).toBeMiles(386);
  });

  test('long_haul: doubles FIVE_STRAIGHT miles bonus', () => {
    const { result } = calculateTestScore({
      scoredDice: diceFromValues([2, 3, 4, 5, 6]),
      equipment: [item('mirror_lake'), item('long_haul')],
    });
    expect(result.miles).toBeMiles(1000);
  });

  test('trail_journal: doubles times-played mult bonus', () => {
    const { game, player } = setupGame({ equipment: [item('mirror_lake'), item('trail_journal')] });
    player.recordHandPlayed(HandType.PAIR);
    player.recordHandPlayed(HandType.PAIR);
    player.recordHandPlayed(HandType.PAIR);

    const dice = diceWithValue(5, 2);
    game.startRound();
    game.state.phase = 'ROLL';
    game.state.rolledDice = dice;
    game.state.selectedForRoll = dice;
    game.state.rerollsRemaining = 6;
    game.selectForScore(dice.map((d) => d.id));
    const result = game.calculateScore()!;
    expect(result.mult).toBeMult(7);
  });

  test('wanted_poster: doubles matching-hand money', () => {
    const inst = item('wanted_poster');
    const handTypes = Object.values(HandType);
    const pairIdx = handTypes.indexOf(HandType.PAIR);

    const { game, player } = setupGame({
      equipment: [item('mirror_lake'), inst],
      dice: [...diceWithValue(5, 2), ...diceWithValue(1, 50)],
      money: 10,
    });

    game.startRound();
    inst.state.targetHand = pairIdx;
    pushEquipmentState(inst);

    game.state.phase = 'ROLL';
    game.state.rolledDice = diceWithValue(5, 2);
    game.state.selectedForRoll = game.state.rolledDice;
    game.state.rerollsRemaining = 6;
    game.selectForScore(game.state.rolledDice.map((d) => d.id));
    game.calculateScore();
    expect(player.economy.balance).toBe(18);
  });

  test('rail_splitter: doubles FOUR_STRAIGHT mult bonus', () => {
    const { result } = calculateTestScore({
      scoredDice: diceFromValues([3, 4, 5, 6]),
      equipment: [item('mirror_lake'), item('rail_splitter')],
    });
    expect(result.mult).toBeMult(18);
  });

  test('open_range: doubles FIVE_STRAIGHT mult bonus', () => {
    const { result } = calculateTestScore({
      scoredDice: diceFromValues([3, 4, 5, 6, 7]),
      equipment: [item('mirror_lake'), item('open_range')],
    });
    expect(result.mult).toBeMult(28);
  });
});
