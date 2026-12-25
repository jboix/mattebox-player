/**
 * <mbx-quality-menu>: the pin over `engine.quality`, where "auto" means
 * none. Hidden without renditions, and for a native session. The name
 * comes from `label`, the word for no pin from `label-auto`. It offers
 * `engine.quality.selectable`, named by `qualityNames`: a row is the
 * height and its marks, HD, the frame rate, HDR. A mark is a glyph, and
 * its text stays for a screen reader. Under Auto, the Auto row names what
 * plays, in its detail.
 *
 * `saver` adds a Data saver row after Auto, which opens a page. The page
 * lists Off and three levels: Balanced, Strong and Maximum. A level is a
 * cap on the bitrate, in kilobits per second: 2500, 1200 and 500, or what
 * `saver-balanced`, `saver-strong` and `saver-maximum` say, where `off`
 * takes the level away. A level shows the data an hour at its cap takes.
 * Nothing on the page or its row comes from the stream. The quality stays
 * automatic, at the cap or under. The viewer's choice is the player's
 * `saver` attribute, which holds the level: a page sets it in markup, and
 * a preferences package saves it. A choice of a level returns to Auto. A
 * pin still plays what it names.
 *
 * `saver="only"` makes the menu that page: Off and the levels, with no
 * Auto and no renditions. The button, and the row in a settings menu,
 * are then named and drawn as the Data saver. Hidden without a level.
 */
import type { Mattebox } from 'mattebox';
import type { IconName } from '../controls/icons.js';
import { icon } from '../controls/icons.js';
import type { MenuGroup } from '../controls/menu.js';
import { qualityLabels, qualityNames } from '../controls/quality-names.js';
import type { SaverLevel } from '../controls/saver.js';
import { hourly, SAVER_LEVELS, saverCap, saverHold } from '../controls/saver.js';
import type { PlayerHost } from '../host.js';
import { fill } from '../labels.js';
import type { Messages } from '../messages.js';
import { MenuElement } from './menu-element.js';
import { show } from './shared.js';

const AUTO = 'auto';
const OFF = 'off';
/**
 * The menu's attribute that offers Data saver, the player's attribute
 * that holds the viewer's level, and the name of the page.
 */
const SAVER = 'saver';
/** The value of the menu's `saver` that leaves the renditions out. */
const ONLY = 'only';
/** The message of each level, and its English name. */
const LEVEL_NAMES: Readonly<Record<SaverLevel, readonly [keyof Messages, string]>> = {
  balanced: ['saverBalanced', 'Balanced'],
  strong: ['saverStrong', 'Strong'],
  maximum: ['saverMaximum', 'Maximum'],
};
/** The name of the menu's constraint in `engine.quality.constraints`. */
const CAP = 'mbx-data-saver';

/** The marks drawn as a glyph, by their text. Another frame rate, and Dolby Vision, stay text in a box. */
const MARKS: Readonly<Record<string, IconName>> = {
  HD: 'hd',
  '4K': '4k',
  '8K': '8k',
  50: 'fps-50',
  60: 'fps-60',
  HDR: 'hdr',
};
const GLYPHS: Record<string, () => SVGSVGElement> = {};
for (const mark of Object.keys(MARKS)) GLYPHS[mark] = () => icon(MARKS[mark] as IconName);

export class MbxQualityMenu extends MenuElement<'default' | 'saver'> {
  static get observedAttributes(): readonly string[] {
    return [
      'label',
      'label-auto',
      'label-back',
      SAVER,
      'label-saver',
      'label-saver-off',
      'saver-balanced',
      'saver-strong',
      'saver-maximum',
      'label-saver-balanced',
      'label-saver-strong',
      'label-saver-maximum',
      'label-saver-gb',
      'label-saver-mb',
    ];
  }

  declare private engine: Mattebox | null;
  /** The name of what plays, as the Auto row last showed it. */
  declare private playing: string | undefined;
  /** Whether the menu registered its cap in an engine, which it then releases. */
  declare private capped: boolean;

  constructor() {
    super(['default', 'saver'], (state) => icon(state === 'saver' ? 'data-saver' : 'quality'));
    // The device picks its own: nothing here reaches it.
    this.leaves = 'device';
    this.engine = null;
    this.playing = undefined;
    this.capped = false;
    show(this.slots, 'default');
  }

  protected override name(): readonly [keyof Messages, string] {
    return ['quality', 'Quality'];
  }

  /** Whether the menu is the Data saver alone, without the renditions. */
  private only(): boolean {
    return this.getAttribute(SAVER) === ONLY;
  }

  protected override caption(): string {
    return this.only() && !this.hasAttribute('label') ? this.saverLabel() : super.caption();
  }

  private saverLabel(): string {
    return this.word('label-saver', 'qualitySaver', 'Data saver');
  }

  protected override attach(player: PlayerHost): void {
    // The page, or a preferences package, sets the level of the data saver here.
    this.observe(player, [SAVER], () => {
      this.render();
    });
    this.follow(player, (engine) => {
      this.engine = engine;
      this.render();
      if (engine === null) return undefined;
      const tick = (): void => {
        this.render();
      };
      // What plays changes as the playhead reaches another rendition's
      // segments, and no event says so: read it on the clock, draw on a change.
      const clock = (): void => {
        if (this.playingName() !== this.playing) this.render();
      };
      player.media.addEventListener('timeupdate', clock);
      const offs = [
        () => player.media.removeEventListener('timeupdate', clock),
        engine.on('tracks:changed', tick),
        // A switch of the video track, such as to the I-frame track for a
        // scrub and back, changes the renditions without changing the list.
        engine.on('tracks:selected', tick),
        engine.on('quality:constraints-unsatisfiable', tick),
        engine.on('quality:pin-unsatisfiable', tick),
      ];
      return () => {
        for (const off of offs) off();
        // The cap goes with the menu: without it, no item turns the data saver off.
        this.cap(engine.quality, null);
      };
    });
  }

  protected override render(): void {
    super.render();
    const only = this.only();
    show(this.slots, only ? 'saver' : 'default');
    const engine = this.engine;
    const player = this.player;
    if (engine === null || player === null) {
      this.hidden = true;
      return;
    }
    const quality = engine.quality;
    const names = qualityNames(quality.selectable);
    // The levels of this page with their caps, in kilobits per second. A
    // stream of one bitrate has nothing to be held under: no level, so no
    // row and no cap. A page that turned every level off has none either.
    const levels: Array<readonly [SaverLevel, number]> = [];
    if (this.hasAttribute(SAVER) && new Set(quality.selectable.map((r) => r.bitrate)).size > 1) {
      for (const [name, fallback] of SAVER_LEVELS) {
        const cap = saverCap(this.getAttribute(`${SAVER}-${name}`), fallback);
        if (cap !== null) levels.push([name, cap]);
      }
    }
    // The level is one of the words this page offers. Anything else is
    // off here: a number, another word, a level the page turned off. The
    // attribute stays as it is, for a page that offers the level.
    const wanted = player.getAttribute(SAVER);
    const level = levels.find(([name]) => name === wanted);
    // Engine gap: a cap no rendition meets is dropped, and the whole ladder
    // plays (engine guide chapter 05). A data saver wants the lowest
    // rendition then, as a pin outside the allowed set takes the nearest.
    // So the menu reads the bitrates and raises the cap to the lowest. It
    // does so again when the list changes, so a level set on one stream
    // holds on the next, and when the engine reports
    // `quality:constraints-unsatisfiable`. A constraint that falls back to
    // the nearest rendition would make this one call.
    const held = level === undefined ? null : saverHold(quality.selectable, level[1] * 1000);
    // A pin plays what it names: the cap holds the automatic choice only.
    this.cap(quality, quality.pinned === null ? held : null);
    this.playing = this.playingName();
    const list = this.levels(player, quality, levels, level?.[0]);
    const force = this.levelName(level?.[0]);
    if (only) {
      const { added } = this.compose(levels.length > 0 ? list : { ...list, items: [] }, [], {
        detail: levels.length > 0 && force,
      });
      this.hidden = levels.length === 0 && !added;
      return;
    }
    const auto = this.word('label-auto', 'qualityAuto', 'Auto');
    const first = [AUTO, auto, this.playing] as const;
    const rows = names.map(([id, name, marks]) => [id, name, undefined, undefined, marks] as const);
    const renditions = (items: MenuGroup['items']): MenuGroup => ({
      name: 'rendition',
      items,
      badgeGlyphs: GLYPHS,
      value: quality.pinned ?? AUTO,
      onSelect: (value) => {
        if (value === AUTO) quality.auto();
        else quality.pin(value);
        this.render();
      },
    });
    // A row draws its marks as glyphs. The row of this menu in a settings menu has the text alone.
    const pinned = quality.pinned;
    const detail =
      pinned === null
        ? auto
        : (qualityLabels(quality.selectable).find(([id]) => id === pinned)?.[3] ?? false);
    // With Data saver, Auto is a list of its own: the row comes after it, then a rule, then the renditions.
    const { added } = this.compose(
      renditions(levels.length > 0 ? [first] : [first, ...rows]),
      levels.length > 0
        ? [
            {
              name: SAVER,
              label: this.saverLabel(),
              glyph: () => icon('data-saver'),
              detail: force,
              entries: [list],
            },
            renditions(rows),
          ]
        : [],
      { detail },
    );
    this.hidden = names.length === 0 && !added;
  }

  /** The name of a level, or the word for none. */
  private levelName(level: SaverLevel | undefined): string {
    return level === undefined
      ? this.word('label-saver-off', 'saverOff', 'Off')
      : this.word(`label-saver-${level}`, ...LEVEL_NAMES[level]);
  }

  /**
   * The list of the Data saver: Off, then each of `levels` with what an
   * hour at its cap takes. `level` is the one in force.
   */
  private levels(
    player: PlayerHost,
    quality: Mattebox['quality'],
    levels: ReadonlyArray<readonly [SaverLevel, number]>,
    level: SaverLevel | undefined,
  ): MenuGroup {
    return {
      name: SAVER,
      label: this.saverLabel(),
      // The Back item, or the menu's name, says what the list is.
      hideLabel: true,
      items: [
        [OFF, this.levelName(undefined)],
        // The amount goes under the name: at the end of the row, a long
        // language does not fit the sheet of a narrow phone.
        ...levels.map(
          ([of, cap]) =>
            [of, this.levelName(of), undefined, undefined, [], this.cost(cap * 1000)] as const,
        ),
      ],
      value: level ?? OFF,
      onSelect: (value) => {
        if (value === OFF) player.removeAttribute(SAVER);
        else player.setAttribute(SAVER, value);
        // A level holds the automatic choice, so the pin goes. Without the
        // renditions no row shows a pin or takes it off, so Off does too.
        if (value !== OFF || this.only()) quality.auto();
        this.render();
      },
    };
  }

  /** What an hour at `bitrate` takes, in words: "up to 1.1 GB an hour". The sound is left out. */
  private cost(bitrate: number): string {
    const [amount, gigabytes] = hourly(bitrate);
    const digits = gigabytes ? 1 : 0;
    let text = amount.toFixed(digits);
    try {
      // The decimal mark of the player's language. English where the page set none.
      text = amount.toLocaleString(this.player?.locale || 'en', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
    } catch {
      // A language tag the browser rejects keeps the plain number.
    }
    return fill(
      gigabytes
        ? this.word('label-saver-gb', 'saverGigabytes', 'up to {amount} GB an hour')
        : this.word('label-saver-mb', 'saverMegabytes', 'up to {amount} MB an hour'),
      { amount: text },
    );
  }

  /** Holds the automatic choice at `maxBitrate` or under, in bits per second, or lets it go for null. */
  private cap(quality: Mattebox['quality'], maxBitrate: number | null): void {
    if (maxBitrate === null) {
      if (this.capped) quality.release(CAP);
      this.capped = false;
      return;
    }
    // Engine gap: `unload` drops every constraint, and a load takes none.
    // The menu registers the cap again at each session, once the manifest
    // is read, so the first segment may be fetched above it.
    if (quality.constraints.get(CAP)?.maxBitrate !== maxBitrate) {
      quality.constrain(CAP, { maxBitrate });
    }
    this.capped = true;
  }

  /** The name of the rendition that plays, under Auto only: a pin names itself by its tick. */
  private playingName(): string | undefined {
    const quality = this.engine?.quality;
    if (quality === undefined || quality.pinned !== null) return undefined;
    // Every label, twins too: what plays may be a twin the menu shows once.
    const id = quality.playing?.id;
    return qualityLabels(quality.selectable).find(([candidate]) => candidate === id)?.[3];
  }
}
