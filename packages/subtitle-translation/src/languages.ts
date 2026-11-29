/**
 * The language tags the translator takes, from the tags a stream or a
 * page gives. Pure: no DOM.
 *
 * A stream labels its subtitles as it likes: `de`, `deu` or `ger` (ISO
 * 639-2), `de_CH`. The translator takes the language alone, as BCP 47
 * writes it. `Intl.getCanonicalLocales` maps each to that form, from the
 * browser's own language data.
 */

/** Tags that name no language: undetermined, no linguistic content, several, missing. */
const NONE = new Set(['und', 'zxx', 'mul', 'mis']);

/** The regions that write Chinese in the traditional script. */
const TRADITIONAL = new Set(['TW', 'HK', 'MO']);

/**
 * The languages Chrome translates between, as its documentation lists them
 * (developer.chrome.com/docs/ai/translator-api, read 2026-11-29). The API
 * has no call that lists them. The element asks the browser about each one,
 * so a language this browser lacks is never offered.
 */
export const CANDIDATES: readonly string[] = [
  'ar',
  'bg',
  'bn',
  'cs',
  'da',
  'de',
  'el',
  'en',
  'es',
  'fi',
  'fr',
  'he',
  'hi',
  'hr',
  'hu',
  'id',
  'it',
  'ja',
  'kn',
  'ko',
  'lt',
  'mr',
  'nl',
  'no',
  'pl',
  'pt',
  'ro',
  'ru',
  'sk',
  'sl',
  'sv',
  'ta',
  'te',
  'th',
  'tr',
  'uk',
  'vi',
  'zh',
  'zh-Hant',
];

/** `tag` as a canonical BCP 47 tag, or '' when it names no language or is not a tag. */
export function normalize(tag: string | null | undefined): string {
  const text = (tag ?? '').trim().replace(/_/g, '-');
  if (text === '') return '';
  let canonical: string;
  try {
    canonical = Intl.getCanonicalLocales(text)[0] ?? '';
  } catch {
    return '';
  }
  return NONE.has(canonical.split('-')[0] ?? '') ? '' : canonical;
}

/** The primary language subtag, so `de-CH` and `de` are the same language (RFC 5646 §2.2.1). */
export function primary(tag: string): string {
  return tag.toLowerCase().split('-')[0] ?? '';
}

/**
 * The tag to give the translator for `tag`: the language alone, `zh-Hant`
 * for Chinese in the traditional script, and `no` for Norwegian Bokmål,
 * which is how Chrome's list names them. '' when `tag` names no language.
 */
export function translatable(tag: string | null | undefined): string {
  const [language = '', ...rest] = normalize(tag).split('-');
  if (language === '') return '';
  if (language === 'zh' && rest.some((part) => part === 'Hant' || TRADITIONAL.has(part))) {
    return 'zh-Hant';
  }
  return language === 'nb' ? 'no' : language;
}
