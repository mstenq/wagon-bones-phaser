// Native numeric inputs keep tab navigation, number pads and text selection intact.
import type { Scene } from 'phaser';
import { UI } from '../../../game/Constants';
import {
  DEFAULT_SCORE_ANIM_TIMINGS,
  getScoreAnimTimings,
  patchScoreAnimTimings,
  SCORE_ANIM_TIMING_GROUPS,
  type ScoreAnimTimings,
} from '../../../game/ScoreAnimTimings';
import type { Area } from '../../ui/frontier';

type Timing = keyof ScoreAnimTimings;

export class ScoreAnimTimingsPanel {
  private readonly panel = document.createElement('div');
  private readonly release: () => void;
  private closing = false;
  private readonly fields = new Map<Timing, HTMLInputElement>();

  constructor(scene: Scene, box: Area, changed: () => void) {
    const canvas = scene.game.canvas;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / scene.scale.width;
    const scaleY = rect.height / scene.scale.height;
    this.panel.className = 'score-timings';
    this.panel.setAttribute('role', 'group');
    this.panel.setAttribute('aria-label', 'Score animation timings');
    Object.assign(this.panel.style, {
      left: rect.left + box.x * scaleX + 'px',
      top: rect.top + box.y * scaleY + 'px',
      width: box.w * scaleX + 'px',
      height: box.h * scaleY + 'px',
    });
    // Keep the native scroll layer clipped to the cutout above the game canvas.
    const scroll = document.createElement('div');
    scroll.className = 'score-timings-list';
    this.panel.append(scroll);
    const note = document.createElement('p');
    note.textContent = 'Changes save automatically. Choosing a speed resets custom timings.';
    scroll.append(note);
    for (const group of SCORE_ANIM_TIMING_GROUPS) {
      const section = document.createElement('section');
      const title = document.createElement('h3');
      title.textContent = group.title;
      section.append(title);
      if (group.blurb) {
        const intro = document.createElement('p');
        intro.textContent = group.blurb;
        section.append(intro);
      }
      for (const { key, title, description, unit } of group.fields) {
        const row = document.createElement('label');
        const text = document.createElement('span');
        const name = document.createElement('strong');
        name.textContent = title;
        name.title = key;
        const hint = document.createElement('small');
        hint.textContent = 'Default ' + DEFAULT_SCORE_ANIM_TIMINGS[key] + (unit ? ' ' + unit : '');
        text.append(name, document.createTextNode(description), hint);
        const field = document.createElement('span');
        const input = document.createElement('input');
        input.type = 'number';
        input.step = 'any';
        input.inputMode = 'decimal';
        input.title = key;
        input.setAttribute('aria-label', unit ? title + ' (' + unit + ')' : title);
        const commit = () => {
          const current = getScoreAnimTimings()[key];
          if (!input.value || !Number.isFinite(input.valueAsNumber)) {
            input.value = String(current);
            return;
          }
          if (input.valueAsNumber === current) return;
          patchScoreAnimTimings({ [key]: input.valueAsNumber });
          input.value = String(getScoreAnimTimings()[key]);
          if (!this.closing) changed();
        };
        input.addEventListener('change', commit);
        input.addEventListener('blur', commit);
        field.append(input);
        if (unit) field.append(document.createTextNode(unit));
        row.append(text, field);
        section.append(row);
        this.fields.set(key, input);
      }
      scroll.append(section);
    }
    const parent = canvas.parentElement;
    (parent ?? document.body).append(this.panel);
    // A phone keyboard changes viewport height. Keep the game scene mounted
    // while its native field is being edited and resize just the scrolling list.
    const previousHeight = parent?.style.height;
    const viewport = window.visualViewport;
    const sync = () => {
      const field = document.activeElement;
      const keyboard = field instanceof HTMLInputElement && this.panel.contains(field);
      const bottom = viewport ? viewport.height + viewport.offsetTop : window.innerHeight;
      const fullTop = canvas.getBoundingClientRect().top + box.y * scaleY;
      const top = keyboard ? Math.max(0, Math.min(fullTop, bottom - UI.CABINET.INTRO_H * 2)) : fullTop;
      const height = Math.min(box.h * scaleY, Math.max(UI.RUN.TOUCH, bottom - top - UI.RUN.MOBILE_GAP));
      this.panel.style.top = top + 'px';
      this.panel.style.height = height + 'px';
      if (keyboard) {
        const fieldRect = field.getBoundingClientRect();
        if (fieldRect.bottom > top + height || fieldRect.top < top) {
          scroll.scrollTop += fieldRect.top - top - height / 2 + fieldRect.height / 2;
        }
      }
    };
    this.panel.addEventListener('focusin', () => {
      if (parent) parent.style.height = rect.height + 'px';
      sync();
    });
    window.addEventListener('resize', sync);
    viewport?.addEventListener('resize', sync);
    viewport?.addEventListener('scroll', sync);
    this.release = () => {
      window.removeEventListener('resize', sync);
      viewport?.removeEventListener('resize', sync);
      viewport?.removeEventListener('scroll', sync);
      if (parent) parent.style.height = previousHeight ?? '';
    };
    this.refreshInputs();
  }

  refreshInputs() {
    const values = getScoreAnimTimings();
    for (const [key, input] of this.fields) input.value = String(values[key]);
  }

  destroy() {
    this.closing = true;
    this.release();
    this.panel.remove();
  }
}
