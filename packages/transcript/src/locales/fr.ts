/**
 * French words of the transcript, for `MatteboxPlayerElement.addLocale('fr', …)`.
 * Machine-drafted, not yet reviewed by a native speaker.
 */
import type { TranscriptMessages } from '../messages.js';

export default {
  transcript: 'Transcription',
  transcriptClose: 'Fermer',
  transcriptLanguage: 'Langue',
  transcriptSubtitles: 'Sous-titres',
  transcriptNone: 'Aucune',
  transcriptTrack: 'Piste',
  transcriptSearch: 'Rechercher',
  transcriptPrevious: 'Résultat précédent',
  transcriptNext: 'Résultat suivant',
  transcriptCount: '{at} sur {count}',
  transcriptNoMatch: 'Aucun résultat',
  transcriptSearchFailed: 'La recherche n’est pas disponible',
  transcriptBlocked: 'Cette partie n’est pas disponible',
  transcriptRange: '{start} à {end}',
  transcriptMore: 'Charger plus de lignes',
  transcriptLoading: 'Chargement des lignes',
  transcriptPartial: 'Chargement des lignes. La recherche porte sur les lignes déjà chargées.',
  transcriptChoose: 'Choisissez une langue pour lire la transcription.',
  transcriptEmpty: 'Cette langue n’a aucune ligne.',
  transcriptUnavailable: 'Aucune transcription n’est disponible.',
} satisfies TranscriptMessages;
