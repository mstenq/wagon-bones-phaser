import { describe, expect, test } from 'bun:test';
import type { HintSegment } from '../../../../game/ItemsSystem';
import {
  expandSegmentRowToTokens,
  mergeAdjacentSegments,
  segmentGap,
  styleDescriptionValues,
  segmentIsAtomic,
  wrapSegmentRow,
} from '../itemCardTooltipFlow';

describe('itemCardTooltipFlow', () => {
  test('segmentIsAtomic is true for chip styles', () => {
    expect(segmentIsAtomic({ text: 'x2', style: 'xmult' })).toBe(true);
    expect(segmentIsAtomic({ text: '+3', style: 'mult' })).toBe(true);
  });

  test('segmentIsAtomic is false for inline text styles', () => {
    expect(segmentIsAtomic({ text: '+12', style: 'miles' })).toBe(false);
    expect(segmentIsAtomic({ text: 'plain', style: 'text' })).toBe(false);
  });

  test('expandSegmentRowToTokens splits wrappable segments on words', () => {
    const row: HintSegment[] = [
      { text: '+12', style: 'miles' },
      { text: 'miles for each trail guide', style: 'text' },
    ];
    const tokens = expandSegmentRowToTokens(row);
    expect(tokens).toEqual([
      { text: '+12', style: 'miles' },
      { text: 'miles ', style: 'text' },
      { text: 'for ', style: 'text' },
      { text: 'each ', style: 'text' },
      { text: 'trail ', style: 'text' },
      { text: 'guide', style: 'text' },
    ]);
  });

  test('expandSegmentRowToTokens keeps chip segments intact', () => {
    const row: HintSegment[] = [
      { text: 'x2.5', style: 'xmult' },
      { text: 'when active', style: 'text' },
    ];
    const tokens = expandSegmentRowToTokens(row);
    expect(tokens[0]).toEqual({ text: 'x2.5', style: 'xmult' });
    expect(tokens.slice(1).map((t) => t.text)).toEqual(['when ', 'active']);
  });

  test('mergeAdjacentSegments joins same-style tokens on a line', () => {
    const line: HintSegment[] = [
      { text: 'Currently: ', style: 'text' },
      { text: '+72', style: 'miles' },
      { text: ' miles', style: 'text' },
    ];
    expect(mergeAdjacentSegments(line)).toEqual(line);
  });

  test('mergeAdjacentSegments merges split words back together', () => {
    const line: HintSegment[] = [
      { text: 'miles ', style: 'text' },
      { text: 'for ', style: 'text' },
      { text: 'each', style: 'text' },
    ];
    expect(mergeAdjacentSegments(line)).toEqual([{ text: 'miles for each', style: 'text' }]);
  });
});

describe('card description wrapping', () => {
  const wrap = (row: HintSegment[], width: number) => wrapSegmentRow(row, width, 1, (seg) => seg.text.length);
  const plain = (text: string): HintSegment => ({ style: 'text', text });

  test('plain die and permit descriptions reuse value styles without changing the copy', () => {
    const sentence = '1 in 5 chance for +20 Mult, 1 in 15 chance to win $20.';
    const runs = styleDescriptionValues(plain(sentence));
    expect(runs.map((r) => r.text).join('')).toBe(sentence);
    expect(runs.filter((r) => r.style !== 'text').map((r) => r.style)).toEqual(['odds', 'mult', 'odds', 'money']);
    expect(styleDescriptionValues(plain('x1.5 Mult when held'))[0].style).toBe('mult');
    expect(styleDescriptionValues(plain('+30 base miles'))[0].style).toBe('miles');
    expect(styleDescriptionValues(plain('The die retriggers twice.'))[1].style).toBe('retrigger');
    const condition: HintSegment = { text: 'under $5', style: 'condition' };
    expect(styleDescriptionValues(condition)).toEqual([condition]);
    expect(styleDescriptionValues(plain('Pick 1 of 3'))).toEqual([plain('Pick 1 of 3')]);
  });

  test('one word space across styled boundaries, regardless of whitespace in the source', () => {
    const amount: HintSegment = { style: 'money', text: '$4' };
    const row = [plain('Earn '), amount, plain(' for scoring ')];
    const tight = [plain('Earn'), amount, plain('for scoring')];
    expect(wrap(row, 19)).toEqual(wrap(tight, 19));
    expect(wrap(row, 19)).toHaveLength(1);
    expect(row[0].text).toBe('Earn ');
  });

  test('unspaced words in matching styles keep a single space before the next word', () => {
    const row = [plain('Select'), plain('one '), plain('die'), plain('.')];
    expect(wrap(row, 30)).toEqual([[plain('Select one die.')]]);
  });

  test('a short hand name and its punctuation wrap together', () => {
    const hand: HintSegment = { style: 'condition', text: 'Full House' };
    const lines = wrap([plain('Earn for scoring '), hand, plain('.')], 24);
    expect(lines).toHaveLength(2);
    expect(lines[1].map((seg) => seg.text)).toEqual(['Full House', '.']);
    expect(segmentGap(hand, plain('.'), 4)).toBe(0);
    expect(segmentGap(hand, plain('again'), 4)).toBe(4);
  });

  test('odds and retrigger symbols belong to the full value', () => {
    const chance: HintSegment = { style: 'odds', text: '1 in 1000' };
    const repeat: HintSegment = { style: 'retrigger', text: 'Lucky retrigger' };
    expect(segmentIsAtomic(chance)).toBe(true);
    expect(segmentIsAtomic(repeat)).toBe(true);
    expect(wrap([plain('Chance'), chance], 11)[1]).toEqual([chance]);
    expect(mergeAdjacentSegments([chance, chance])).toHaveLength(2);
  });

  test('miles and mult do not wrap away from their numbers', () => {
    for (const style of ['miles', 'mult'] as const) {
      const amount = { text: '+80', style };
      const last = wrap([plain('Gives you'), amount, plain(' ' + style)], 14);
      expect(last[1].map((seg) => seg.text)).toEqual(['+80', style]);
    }
  });

  test('a pack subtitle with an explicit break remains on two lines', () => {
    const lines = wrap([plain('Standard Dice Pack\nPick 1 of 3')], 40);
    expect(lines.map((line) => line.map((seg) => seg.text).join(''))).toEqual(['Standard Dice Pack', 'Pick 1 of 3']);
  });
});
