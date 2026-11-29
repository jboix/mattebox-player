/**
 * A cue's text, as the words to translate and back. Pure: no DOM.
 *
 * A translator takes plain sentences. A WebVTT cue carries tags
 * (`<i>`, `<c.yellow>`, `<v Ana>`), character references (`&amp;`) and
 * line breaks set for the source language (WebVTT §4.2.2). The tags and the
 * breaks go before the translation. The translation is escaped and broken
 * again after it.
 */

/** What a cue gives the translator, and what the answer needs to become a cue again. */
export interface CueSource {
  /** The texts to translate, one per speaker in a dialogue, else one for the cue. */
  readonly parts: readonly string[];
  /** The lines the cue had. */
  readonly lines: number;
  /** The whole cue was in `<i>`: a voice off screen, a title, a song. */
  readonly italic: boolean;
}

/** The character references a cue may carry (WebVTT §4.2.2). */
const REFERENCES: Readonly<Record<string, string>> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&nbsp;': ' ',
  '&lrm;': '‎',
  '&rlm;': '‏',
};

/** Shorter than this, a translation stays on one line. */
const BREAK_AT = 32;

/**
 * `text` without its tags and with its references read. Brackets are
 * counted, so a tag inside another's brackets goes with it.
 */
function plain(text: string): string {
  let out = '';
  let depth = 0;
  for (const char of text) {
    if (char === '<') depth += 1;
    else if (char === '>' && depth > 0) depth -= 1;
    else if (depth === 0) out += char;
  }
  return out.replace(/&(?:amp|lt|gt|nbsp|lrm|rlm);/g, (reference) => REFERENCES[reference] ?? '');
}

/** `text` as cue text: `&` and `<` written as references, so no word reads as a tag. */
function written(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
}

/** `text` on two lines, broken at the space nearest its middle. One line when it is short or has no space. */
function balance(text: string): string {
  if (text.length < BREAK_AT) return text;
  const middle = text.length / 2;
  let at = -1;
  for (let i = text.indexOf(' '); i !== -1; i = text.indexOf(' ', i + 1)) {
    if (at === -1 || Math.abs(i - middle) < Math.abs(at - middle)) at = i;
  }
  return at === -1 ? text : `${text.slice(0, at)}\n${text.slice(at + 1)}`;
}

/**
 * What to translate of a cue, or null when it has no words: an empty cue,
 * an image, music notes alone.
 *
 * Lines that each start with a dash are a dialogue, one speaker per line,
 * and are translated one by one. Any other lines are one sentence broken to
 * fit, and are translated as one.
 */
export function source(text: string): CueSource | null {
  const lines = plain(text)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  if (lines.length === 0) return null;
  // Notes, dashes and punctuation alone say nothing in any language.
  if (lines.every((line) => /^[\s♪♫\-–—.…!?*#()[\]]*$/.test(line))) return null;
  const dialogue = lines.length > 1 && lines.every((line) => /^[-–—]/.test(line));
  const italic = /^<i>[^<]*<\/i>$/.test(text.trim());
  return { parts: dialogue ? lines : [lines.join(' ')], lines: lines.length, italic };
}

/** The cue text of `translated`, the translator's answer for each part of `from`. */
export function compose(from: CueSource, translated: readonly string[]): string {
  const texts = translated.map((part) => part.trim());
  const text =
    texts.length > 1
      ? texts.map(written).join('\n')
      : from.lines > 1
        ? written(balance(texts[0] ?? ''))
        : written(texts[0] ?? '');
  return from.italic ? `<i>${text}</i>` : text;
}
