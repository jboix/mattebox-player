/** A `<style>` with `text`, for a shadow root. */
export function style(text: string): HTMLStyleElement {
  const node = document.createElement('style');
  node.textContent = text;
  return node;
}

/**
 * The player's attribute that carries the translation: absent while no
 * subtitle track that the browser can translate shows, `off`, or the
 * language translated into. <mbx-subtitle-translation-items> reads and writes the same
 * attribute from the subtitles menu.
 */
export const TRANSLATION = 'subtitle-translation';
/** The player's attribute that carries the language of the track that shows, which is translated from. <mbx-subtitle-translation-items> names it in the menu. */
export const SOURCE = 'subtitle-translation-source';
/** The player's attribute that lists the languages to translate into, separated by spaces. <mbx-subtitle-translation-items> reads it. */
export const LANGUAGES = 'subtitle-translation-languages';
/** The player's attribute that carries the download of the chosen language, from 0 to 100, while it runs. <mbx-subtitle-translation-items> reads it. */
export const PROGRESS = 'subtitle-translation-progress';
