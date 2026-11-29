/**
 * Portuguese words of the live captions, for `MatteboxPlayerElement.addLocale('pt', …)`.
 * Machine-drafted, not yet reviewed by a native speaker.
 */
import type { LiveCaptionsMessages } from '../messages.js';

export default {
  liveCaptions: 'Legendas em direto',
  liveCaptionsGenerated: 'Geradas automaticamente a partir da fala',
  liveCaptionsPreparing: 'A preparar as legendas em direto',
  liveCaptionsLanguage: 'As legendas em direto não estão disponíveis neste idioma',
  liveCaptionsDownload: 'Não foi possível transferir as legendas em direto',
  liveCaptionsError: 'As legendas em direto pararam',
  liveCaptionsSource: 'As legendas em direto não conseguem ouvir este vídeo',
} satisfies LiveCaptionsMessages;
