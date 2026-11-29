/**
 * Chinese words of the subtitle translation, for `MatteboxPlayerElement.addLocale('zh', …)`.
 * Machine-drafted, not yet reviewed by a native speaker.
 */
import type { SubtitleTranslationMessages } from '../messages.js';

export default {
  subtitleTranslationPreparing: '正在准备翻译',
  subtitleTranslationNote: '由浏览器自动翻译',
  subtitleTranslationLanguage: '此语言无法翻译',
  subtitleTranslationDownload: '无法下载翻译',
  subtitleTranslationError: '翻译已停止',
  subtitleTranslationFrom: '从{language}翻译',
  subtitleTranslationOff: '关闭',
  subtitleTranslationOriginal: '原文',
  subtitleTranslationYours: '你的语言',
  subtitleTranslationOthers: '其他语言',
} satisfies SubtitleTranslationMessages;
