/**
 * Catalan words of the subtitle translation, for `MatteboxPlayerElement.addLocale('ca', …)`.
 * Machine-drafted, not yet reviewed by a native speaker.
 */
import type { SubtitleTranslationMessages } from '../messages.js';

export default {
  subtitleTranslationPreparing: 'S’està preparant la traducció',
  subtitleTranslationNote: 'Traduït automàticament pel navegador',
  subtitleTranslationLanguage: 'La traducció no està disponible per a aquest idioma',
  subtitleTranslationDownload: 'No s’ha pogut baixar la traducció',
  subtitleTranslationError: 'La traducció s’ha aturat',
  subtitleTranslationFrom: 'Tradueix de: {language}',
  subtitleTranslationOff: 'Desactivada',
  subtitleTranslationOriginal: 'Original',
  subtitleTranslationYours: 'Els teus idiomes',
  subtitleTranslationOthers: 'Altres idiomes',
} satisfies SubtitleTranslationMessages;
