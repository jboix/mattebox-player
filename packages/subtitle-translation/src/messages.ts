/**
 * The words of the subtitle translation, by id, merged into the player's
 * `Messages` so one `addLocale` call carries them. Each id lists its
 * English text, which the element carries itself. Type only.
 */
export interface SubtitleTranslationMessages {
  /** "Preparing the translation": while the language downloads. */
  readonly subtitleTranslationPreparing: string;
  /** "Translated automatically by your browser": shown for a moment when the translated subtitles start. */
  readonly subtitleTranslationNote: string;
  /** "The translation is not available for this language". */
  readonly subtitleTranslationLanguage: string;
  /** "The translation could not be downloaded". */
  readonly subtitleTranslationDownload: string;
  /** "The translation stopped": any other failure. */
  readonly subtitleTranslationError: string;
  /** "Translate from {language}": the link of <mbx-subtitle-translation-items> in the subtitles menu. `{language}` is the language of the track that shows. */
  readonly subtitleTranslationFrom: string;
  /** "Off": the end of that link while the track shows its own words. */
  readonly subtitleTranslationOff: string;
  /** "Original": the first item of the link's page, for the track's own words. */
  readonly subtitleTranslationOriginal: string;
  /** "Your languages": the page's list of the viewer's own languages. */
  readonly subtitleTranslationYours: string;
  /** "Other languages": that page's list of the rest. */
  readonly subtitleTranslationOthers: string;
}

declare module '@mattebox/player' {
  interface Messages extends SubtitleTranslationMessages {}
}
