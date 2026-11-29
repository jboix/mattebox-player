/**
 * Japanese words of the subtitle translation, for `MatteboxPlayerElement.addLocale('ja', …)`.
 * Machine-drafted, not yet reviewed by a native speaker.
 */
import type { SubtitleTranslationMessages } from '../messages.js';

export default {
  subtitleTranslationPreparing: '翻訳を準備しています',
  subtitleTranslationNote: 'ブラウザによる自動翻訳',
  subtitleTranslationLanguage: 'この言語の翻訳は利用できません',
  subtitleTranslationDownload: '翻訳をダウンロードできませんでした',
  subtitleTranslationError: '翻訳が停止しました',
  subtitleTranslationFrom: '{language}から翻訳',
  subtitleTranslationOff: 'オフ',
  subtitleTranslationOriginal: 'オリジナル',
  subtitleTranslationYours: 'あなたの言語',
  subtitleTranslationOthers: 'ほかの言語',
} satisfies SubtitleTranslationMessages;
