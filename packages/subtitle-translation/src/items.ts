/**
 * <mbx-subtitle-translation-items>: the translation of the subtitles that
 * show, as a row in the player's subtitles menu. Place it inside
 * <mbx-subtitles-menu>. While a track that can be translated shows, it
 * adds one link after the tracks, named after the track's language:
 * "Translate from English". The link opens a page with Original, then the
 * viewer's own languages, then the others by name.
 *
 * It reads the player's attributes that <mbx-subtitle-translation>
 * writes: `subtitle-translation-source` for the language of the track,
 * `subtitle-translation-languages` for the languages to translate into,
 * and `subtitle-translation-progress` for the download of the chosen one.
 * Choosing a language writes its tag to `subtitle-translation`. Original
 * writes `off`, and so does choosing a track, Off or another child's item
 * in the menu: a row of the menu shows as it is written.
 *
 * The track that shows stays checked: it is what is translated. The
 * link's end says what it is translated into, or that it is not. `label`
 * names the link, with `{language}` where the track's language goes.
 * `label-off` is the link's end while nothing is translated,
 * `label-original` names the page's first item, and
 * `label-your-languages` and `label-other-languages` name its two lists.
 * The element draws nothing itself: the menu draws what it adds.
 */
import type { MenuAddition, MenuItem, MenuList } from '@mattebox/player';
import { Component } from './component.js';
import type { PlayerHost } from './host.js';
import { primary } from './languages.js';
import { LANGUAGES, PROGRESS, SOURCE, TRANSLATION } from './shared.js';

/** The value of the page's Original item. No language tag reads so. */
const ORIGINAL = 'off';

const SVG = 'http://www.w3.org/2000/svg';

/** A character of one script beside a letter of another. Mattebox's own drawing, on a 32-unit viewBox. */
const TRANSLATE =
  'M8 3h2v3h-2zM2.5 6h13v2h-13zM7.9 9.5L10.1 9.5L15.5 19L13.2 19L9 11.9L4.8 19L2.5 19zM16 28L21.4 13L23.6 13L29 28zM22.5 15.8L24.74 22L20.26 22zM19.54 24L25.46 24L26.9 28L18.1 28z';

/** The link's glyph, hidden from the accessibility tree: the link carries the words. */
function glyph(): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('part', 'icon');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('fill-rule', 'evenodd');
  path.setAttribute('d', TRANSLATE);
  svg.append(path);
  return svg;
}

/**
 * The language's name in `locale`, with a capital first letter as the
 * player's menus show a track's. The tag itself without
 * `Intl.DisplayNames`, or for a tag or a locale it rejects.
 */
function languageName(tag: string, locale: string): string {
  try {
    // lib.dom types `Intl.DisplayNames` as always present.
    const name = new (Intl as { DisplayNames: typeof Intl.DisplayNames }).DisplayNames(locale, {
      type: 'language',
      fallback: 'none',
    }).of(tag);
    return name === undefined ? tag : name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return tag;
  }
}

export class MbxSubtitleTranslationItems extends Component {
  static get observedAttributes(): readonly string[] {
    return [
      'label',
      'label-off',
      'label-original',
      'label-your-languages',
      'label-other-languages',
    ];
  }

  protected override attach(player: PlayerHost): void {
    this.observe(player, [TRANSLATION, SOURCE, LANGUAGES, PROGRESS], () => {
      this.render();
    });
    this.render();
  }

  /** The menu draws again: the words, the languages or the choice changed. */
  protected override render(): void {
    this.dispatchEvent(new Event('menuchange', { bubbles: true }));
  }

  /** What the menu reads: the link to the page of languages. Null while no track that can be translated shows. */
  menuAddition(): MenuAddition | null {
    const player = this.player;
    const set = player?.getAttribute(TRANSLATION) ?? null;
    const from = player?.getAttribute(SOURCE) ?? '';
    const offered = (player?.getAttribute(LANGUAGES) ?? '').split(/\s+/).filter(Boolean);
    if (player === null || set === null || from === '' || offered.length === 0) return null;
    const target = set === 'off' ? null : set;
    const locale = player.locale || document.documentElement.lang || navigator.language;
    const name = (tag: string): string => languageName(tag, locale);
    // The viewer's languages, in the viewer's order, then the rest by name.
    const spoken = (navigator.languages ?? [navigator.language]).map(primary);
    const rank = (tag: string): number => spoken.indexOf(primary(tag));
    const mine = offered.filter((tag) => rank(tag) !== -1).sort((a, b) => rank(a) - rank(b));
    const others = offered
      .filter((tag) => rank(tag) === -1)
      .sort((a, b) => name(a).localeCompare(name(b), locale));
    const progress = player.getAttribute(PROGRESS);
    // The link names what it translates: a menu may list tracks in several languages.
    const label = this.word(
      'label',
      'subtitleTranslationFrom',
      'Translate from {language}',
    ).replace('{language}', name(from));
    const list = (id: string, heading: string, tags: readonly string[]): MenuList => ({
      name: id,
      label: heading,
      items: tags.map(
        (tag): MenuItem => ({
          value: tag,
          label: name(tag),
          ...(tag === target && progress !== null ? { detail: `${progress}%` } : {}),
        }),
      ),
      value: target,
      onSelect: (tag) => {
        player.setAttribute(TRANSLATION, tag);
      },
    });
    const yours = this.word('label-your-languages', 'subtitleTranslationYours', 'Your languages');
    const rest = this.word('label-other-languages', 'subtitleTranslationOthers', 'Other languages');
    const chosen = target === null ? '' : name(target);
    return {
      entries: [
        {
          name: 'translate',
          label,
          glyph,
          detail:
            target === null
              ? this.word('label-off', 'subtitleTranslationOff', 'Off')
              : progress === null
                ? chosen
                : `${chosen} ${progress}%`,
          entries: [
            {
              name: 'original',
              label,
              // The page's title says what the list is.
              hideLabel: true,
              items: [
                {
                  value: ORIGINAL,
                  label: this.word('label-original', 'subtitleTranslationOriginal', 'Original'),
                },
              ],
              value: target === null ? ORIGINAL : null,
              onSelect: () => {
                player.setAttribute(TRANSLATION, 'off');
              },
            },
            ...(mine.length === 0 ? [] : [list('your-languages', yours, mine)]),
            // Without a list of the viewer's own, "other" has nothing to be other than.
            ...(others.length === 0
              ? []
              : [{ ...list('other-languages', rest, others), hideLabel: mine.length === 0 }]),
          ],
        },
      ],
      // The track that shows is the choice in force: the translation is how it reads.
      active: false,
      // Written even while off: <mbx-subtitle-translation> reads it as the viewer's own choice.
      clear: () => {
        if (player.hasAttribute(TRANSLATION)) player.setAttribute(TRANSLATION, 'off');
      },
    };
  }
}
