// ─── SoundsSettingsModal ───
// Music and SFX enable toggles with volume sliders; persisted via AudioPreferences.

import { GameObjects, Scene } from 'phaser';
import { UI } from '../../game/Constants';
import { getAudioPreferences, setAudioPreferences, type AudioPreferences } from '../../game/AudioPreferences';
import { applyBackgroundMusicPreferences } from '../BackgroundMusic';
import { inset, trailText } from './trailArt';
import { SliderControl } from './SliderControl';
import { TOGGLE_CHECKBOX_HIT, ToggleCheckbox } from './ToggleCheckbox';
import { settingsPanel } from './settingsPanel';

export interface SoundsSettingsModalOptions {
  onBack: () => void;
}

export class SoundsSettingsModal extends GameObjects.Container {
  constructor(
    scene: Scene,
    contentX: number,
    width: number,
    height: number,
    options: SoundsSettingsModalOptions,
    contentY = 0,
  ) {
    super(scene, 0, 0);

    const C = UI.CABINET;
    const R = UI.RUN;
    const region = { contentX, contentY, width, height };
    const panel = settingsPanel(scene, this, 'Sound Settings', region, C.MIXER_H, options.onBack);
    const w = panel.width;
    const low = height < C.MIXER_H + R.GAP;
    const available = height - 2 * R.COMPACT_PAD - C.OPTIONS_HEAD - C.OPTIONS_FOOT - C.GAP - R.GAP;
    const rowH = low
      ? Math.max(UI.FRONTIER.FOOTER_H, Math.min(Math.floor(available / 2), R.TOUCH * 2))
      : R.TOUCH * 2 + C.GAP * 2;
    const pad = R.OUTER_PAD;
    const x = -w / 2 + pad;
    const prefs = getAudioPreferences();
    const kinds = ['music', 'sfx'] as const;
    for (const [i, kind] of kinds.entries()) {
      const top = R.MOBILE_GAP + i * (rowH + C.GAP);
      const enabled = kind === 'music' ? prefs.musicEnabled : prefs.sfxEnabled;
      const volume = kind === 'music' ? prefs.musicVolume : prefs.sfxVolume;
      const title = kind === 'music' ? 'Background Music' : 'Sound Effects';
      const g = scene.add.graphics();
      inset(g, -w / 2, top, w, rowH);
      const controlY = top + rowH / 4;
      const label = trailText(scene, x, controlY, title, UI.FRONTIER.BODY, {
        align: 0,
        maxWidth: w - 2 * pad - R.TOUCH,
      });
      const toggle = new ToggleCheckbox(scene, -x - TOGGLE_CHECKBOX_HIT / 2, controlY).setChecked(enabled);
      const slider = new SliderControl(scene, x + C.THUMB, top + rowH * 0.75, w - 2 * pad - C.SLIDER_PAD)
        .setValue(volume)
        .setEnabled(enabled);
      slider.onChange((value) => this.updatePref(kind, { volume: value }));
      toggle.onChange((checked) => {
        slider.setEnabled(checked);
        this.updatePref(kind, { enabled: checked });
      });
      panel.content.add([g, label, slider, toggle]);
    }
    panel.setHeight(2 * rowH + C.GAP + R.GAP);
  }

  private updatePref(kind: 'music' | 'sfx', change: { enabled?: boolean; volume?: number }): void {
    const current = getAudioPreferences();
    const next: AudioPreferences = { ...current };

    if (kind === 'music') {
      if (change.enabled !== undefined) next.musicEnabled = change.enabled;
      if (change.volume !== undefined) next.musicVolume = change.volume;
    } else {
      if (change.enabled !== undefined) next.sfxEnabled = change.enabled;
      if (change.volume !== undefined) next.sfxVolume = change.volume;
    }

    setAudioPreferences(next);
    applyBackgroundMusicPreferences(this.scene);
  }
}
