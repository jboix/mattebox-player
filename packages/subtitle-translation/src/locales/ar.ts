/**
 * Arabic words of the subtitle translation, for `MatteboxPlayerElement.addLocale('ar', …)`.
 * Machine-drafted, not yet reviewed by a native speaker.
 */
import type { SubtitleTranslationMessages } from '../messages.js';

export default {
  subtitleTranslationPreparing: 'جارٍ تحضير الترجمة',
  subtitleTranslationNote: 'ترجمة تلقائية من متصفحك',
  subtitleTranslationLanguage: 'الترجمة غير متاحة لهذه اللغة',
  subtitleTranslationDownload: 'تعذّر تنزيل الترجمة',
  subtitleTranslationError: 'توقفت الترجمة',
  subtitleTranslationFrom: 'ترجمة من {language}',
  subtitleTranslationOff: 'إيقاف',
  subtitleTranslationOriginal: 'الأصل',
  subtitleTranslationYours: 'لغاتك',
  subtitleTranslationOthers: 'لغات أخرى',
} satisfies SubtitleTranslationMessages;
