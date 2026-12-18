// ─── Pure tooltip line-flow helpers (word wrap across styled segments) ───

import type { HintSegment } from '../../../game/ItemsSystem';
import { HINT_COLORS } from './itemCardHintStyles';

/** A value and its icon or multiplier backing travel as one unit. */
export function segmentIsAtomic(seg: HintSegment): boolean {
  const ink = HINT_COLORS[seg.style];
  return !!ink.icon || ink.bg !== undefined;
}

// Die faces and permits also carry short, plain-text descriptions. Apply the same
// ink to literal values there without rewriting any authored styles or numbers.
const plainValue =
  /(?<money>[+-]?\$\d+(?:[.,]\d+)*)|(?<odds>\b\d+ in \d+\b)|(?<retrigger>\bretrigger(?:s|ed|ing)?\b)|(?<mult>[+×x-]\d+(?:\.\d+)?)(?=\s+mult\b)|(?<miles>[+-]?\d+)(?=\s+(?:base )?miles?\b)/gi;

export function styleDescriptionValues(seg: HintSegment): HintSegment[] {
  if (seg.style !== 'text') return [seg];
  const parts: HintSegment[] = [];
  let start = 0;
  for (const match of seg.text.matchAll(plainValue)) {
    if (match.index > start) parts.push({ ...seg, text: seg.text.slice(start, match.index) });
    const style = Object.keys(match.groups!).find((key) => match.groups![key]) as HintSegment['style'];
    parts.push({ ...seg, text: match[0], style });
    start = match.index + match[0].length;
  }
  if (!parts.length) return [seg];
  if (start < seg.text.length) parts.push({ ...seg, text: seg.text.slice(start) });
  return parts;
}

/** Split wrappable segments into word tokens so lines can break mid-sentence */
export function expandSegmentRowToTokens(row: HintSegment[]): HintSegment[] {
  const tokens: HintSegment[] = [];

  for (const seg of row) {
    if (segmentIsAtomic(seg) || !/\s/.test(seg.text)) {
      tokens.push(seg);
      continue;
    }

    const words = seg.text.match(/\S+\s*/g);
    if (!words) {
      tokens.push(seg);
      continue;
    }

    for (const word of words) {
      tokens.push({ text: word, style: seg.style, size: seg.size });
    }
  }

  return tokens;
}

/** Rejoin adjacent tokens that share style/size after line wrapping */
export function mergeAdjacentSegments(segments: HintSegment[]): HintSegment[] {
  if (segments.length === 0) return [];

  const merged: HintSegment[] = [{ ...segments[0] }];
  for (let i = 1; i < segments.length; i++) {
    const seg = segments[i];
    const last = merged[merged.length - 1];
    if (!segmentIsAtomic(last) && last.style === seg.style && last.size === seg.size) {
      const space = segmentGap(last, seg, 1) ? ' ' : '';
      last.text = last.text.trimEnd() + space + seg.text.trimStart();
    } else {
      merged.push({ ...seg });
    }
  }

  return merged;
}

/** Item descriptions mix explicit spaces with implicit gaps at style boundaries. */
export function segmentGap(prev: HintSegment | undefined, next: HintSegment, gap: number): number {
  if (!prev || /[(\[{]$/.test(prev.text) || /^[.,:;!?%)\]}’']/.test(next.text)) return 0;
  return gap;
}

export type MeasureSegment = (seg: HintSegment) => number;

/** Keep units, apostrophes and trailing punctuation with the value immediately before them. */
function wordGroups(row: HintSegment[], maxWidth: number, measure: MeasureSegment): HintSegment[][] {
  const groups: HintSegment[][] = [];
  for (const segment of row) {
    const text = segment.text.trim();
    if (!text) continue;
    const run = { ...segment, text };
    const single = segment.style !== 'text' && measure(run) <= maxWidth;
    for (const token of single ? [run] : expandSegmentRowToTokens([run])) {
      const word = { ...token, text: token.text.trim() };
      const group = groups[groups.length - 1];
      const prev = group?.[group.length - 1];
      const unit =
        prev &&
        (prev.style === 'miles' || prev.style === 'mult' || prev.style === 'xmult') &&
        /^(?:miles?|mi|mult)[.,!?;:]?$/i.test(word.text);
      if (prev && (unit || !segmentGap(prev, word, 1))) group.push(word);
      else groups.push([word]);
    }
  }
  return groups;
}

/** Measure the merged runs we actually paint, using one gap at each color change. */
export function wrapSegmentRow(
  row: HintSegment[],
  maxWidth: number,
  gap: number,
  measure: MeasureSegment,
): HintSegment[][] {
  const paragraphs: HintSegment[][] = [[]];
  for (const seg of row) {
    for (const [index, text] of seg.text.split('\n').entries()) {
      if (index) paragraphs.push([]);
      paragraphs[paragraphs.length - 1].push({ ...seg, text });
    }
  }

  const lines: HintSegment[][] = [];
  for (const paragraph of paragraphs) {
    let line: HintSegment[] = [];
    for (const group of wordGroups(paragraph, maxWidth, measure)) {
      const candidate = mergeAdjacentSegments([...line, ...group]);
      const width = candidate.reduce((w, seg, i) => w + segmentGap(candidate[i - 1], seg, gap) + measure(seg), 0);
      if (line.length && width > maxWidth) {
        lines.push(line);
        line = mergeAdjacentSegments(group);
      } else {
        line = candidate;
      }
    }
    if (line.length) lines.push(line);
  }
  return lines;
}
