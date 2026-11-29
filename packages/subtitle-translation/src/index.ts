/**
 * @mattebox/player-subtitle-translation: the subtitles of
 * <mattebox-player> in a language the stream does not have. The browser's
 * Translator API translates each cue on the device, ahead of the playhead.
 * <mbx-subtitle-translation> translates and says which languages it
 * offers. <mbx-subtitle-translation-items>, placed inside the player's
 * subtitles menu, is the list of those languages. Importing this module
 * registers the two elements; that is the package's one side effect.
 */
import { MbxSubtitleTranslation } from './element.js';
import { MbxSubtitleTranslationItems } from './items.js';

export type { Unavailable } from './element.js';
export { MbxSubtitleTranslation } from './element.js';
export { MbxSubtitleTranslationItems } from './items.js';
export type { SubtitleTranslationMessages } from './messages.js';

if (customElements.get('mbx-subtitle-translation') === undefined) {
  customElements.define('mbx-subtitle-translation', MbxSubtitleTranslation);
}
if (customElements.get('mbx-subtitle-translation-items') === undefined) {
  customElements.define('mbx-subtitle-translation-items', MbxSubtitleTranslationItems);
}

declare global {
  interface HTMLElementTagNameMap {
    'mbx-subtitle-translation': MbxSubtitleTranslation;
    'mbx-subtitle-translation-items': MbxSubtitleTranslationItems;
  }
}
