/**
 * @mattebox/player-live-captions: live captions in <mattebox-player>. The
 * browser's speech recognition writes what is said in the video, word by
 * word, over the picture. <mbx-live-captions> recognizes and draws.
 * <mbx-live-captions-item>, placed inside the player's subtitles menu, is
 * the item that turns them on and off. Importing this module registers
 * the two elements; that is the package's one side effect.
 */
import { MbxLiveCaptions } from './element.js';
import { MbxLiveCaptionsItem } from './item.js';

export type { TranscriptDetail, Unavailable, UnavailableDetail } from './element.js';
export { MbxLiveCaptions } from './element.js';
export { MbxLiveCaptionsItem } from './item.js';
export type { LiveCaptionsMessages } from './messages.js';

if (customElements.get('mbx-live-captions') === undefined) {
  customElements.define('mbx-live-captions', MbxLiveCaptions);
}
if (customElements.get('mbx-live-captions-item') === undefined) {
  customElements.define('mbx-live-captions-item', MbxLiveCaptionsItem);
}

declare global {
  interface HTMLElementTagNameMap {
    'mbx-live-captions': MbxLiveCaptions;
    'mbx-live-captions-item': MbxLiveCaptionsItem;
  }
  interface HTMLElementEventMap {
    transcript: CustomEvent<import('./element.js').TranscriptDetail>;
    unavailable: CustomEvent<import('./element.js').UnavailableDetail>;
  }
}
