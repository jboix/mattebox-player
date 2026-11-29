/**
 * Korean words of the subtitle translation, for `MatteboxPlayerElement.addLocale('ko', …)`.
 * Machine-drafted, not yet reviewed by a native speaker.
 */
import type { SubtitleTranslationMessages } from '../messages.js';

export default {
  subtitleTranslationPreparing: '번역을 준비하는 중',
  subtitleTranslationNote: '브라우저가 자동으로 번역함',
  subtitleTranslationLanguage: '이 언어는 번역할 수 없습니다',
  subtitleTranslationDownload: '번역을 다운로드하지 못했습니다',
  subtitleTranslationError: '번역이 중지되었습니다',
  subtitleTranslationFrom: '{language}에서 번역',
  subtitleTranslationOff: '끄기',
  subtitleTranslationOriginal: '원본',
  subtitleTranslationYours: '내 언어',
  subtitleTranslationOthers: '다른 언어',
} satisfies SubtitleTranslationMessages;
