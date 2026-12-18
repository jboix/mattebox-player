/**
 * <mbx-control-bar>: an overlay over the bottom of the video that lays its
 * children out in two rows, the seek row over the buttons row. A child
 * with `slot="seek"` sits in the seek row; everything else in the buttons
 * row, in its order, and an <mbx-spacer> pushes what follows to the right.
 *
 * The bar owns what no one control can: the idle fade, the shortcuts, the
 * click on the video, and the subtitles lifted above it. It sets `idle` on
 * itself and on the player while it hides.
 *
 * The fade is one timer. Any activity, a pointer moving or pressing, a
 * key, playback starting, re-arms it for `idle-ms`, and when it fires the
 * bar hides unless something it can know for certain holds it: the video
 * is paused, a device plays in its place, a descendant carries `open`, or
 * keyboard focus is inside it, where keyboard means the last input was a
 * key and not a pointer.
 * Whether the pointer is over the player is never tracked: that goes
 * stale when the pointer leaves without a move the player sees.
 *
 * The shortcuts listen on the player, so they hear every key pressed
 * inside it, and only there: Space and `k` toggle play, `m` mutes, `f`
 * toggles fullscreen, the arrows seek by `seek-step`. The media keys a
 * remote or a keyboard sends do the same: play and pause, Stop pauses,
 * fast forward and rewind seek by `seek-step`. A seeking key fires
 * `seekkey` on the player first, which a seek bar may take to aim instead.
 * The bar is the one owner of the keys that work anywhere in the player:
 * it listens last, so the focused control, and a spatial navigation in
 * the capture phase, decide before it. Space is left to a
 * focused button, which is its own. A key another handler prevented is
 * left alone. A click on the picture toggles play. The picture is the
 * video and the stage around it, which shows where the box is taller or
 * wider than the picture. Anything the page placed over it takes its own
 * press.
 *
 * Not while something is open over the picture: a menu of the bar, or a
 * child of the player that carries `open`, as a transcript panel does. The
 * click then closes it and does nothing else. A menu closes itself on the
 * press. A panel loses its `open`, which is how its own button closes it.
 *
 * A tap is not a click. A finger on the picture shows the bar while it is
 * hidden and hides it while it shows, and never plays or pauses, as on a
 * phone's own players. The pointer's `pointerType` tells the two apart,
 * not the device, since a laptop can have both. `tap-plays` gives a tap
 * the click's play and pause back, and `click-shows` gives a click the
 * tap's show and hide, at every size or in the layouts it names. During a cast the bar stays, so a press plays and
 * pauses there whatever the two say.
 * Fullscreen goes on the player itself, so the bar comes along.
 *
 * A narrow bar collapses the buttons row by `priority`: each child carries
 * a number, its own attribute or the default for its tag, and the bar
 * marks the highest numbers `collapsed` one at a time until the row fits
 * with a little slack, from the right among equals. Zero, the default for
 * anything unlisted, never collapses: play and fullscreen stay whatever
 * the width. The mark is an attribute and the hiding is one `::slotted`
 * rule here, so a page styles or overrides it by the tag. The volume's
 * slider is a candidate of its own, and counts at its unfolded width, so
 * the row is sized for what the pointer will make of it. A child that
 * grows, as a seek bar among the buttons does, counts at its `min-width`:
 * its width is what the others left.
 *
 * A child that is not a custom element is a group, as a `<div>` around a
 * few buttons is. The controls inside it are candidates too, in the order
 * of the document, and a group goes with its last control, once every
 * child of it is collapsed or `hidden`. A group whose children are all
 * `hidden` goes at any width.
 *
 * `fade-children` keeps the bar opaque while it hides, and fades each
 * child and the `ground` part in its place, for a child with a
 * `backdrop-filter`.
 */

import { captionsHeight } from '../controls/captions.js';
import type { CueLift } from '../controls/cues.js';
import { cueLift, cueStyle } from '../controls/cues.js';
import type { Fullscreen } from '../controls/fullscreen.js';
import { fullscreen } from '../controls/fullscreen.js';
import { el } from '../dom.js';
import type { PlayerHost } from '../host.js';
import { videoOf } from '../host.js';
import {
  AIRPLAY_BUTTON,
  AUDIO_MENU,
  CHAPTERS_MENU,
  CONTROL_BAR,
  DRM_BADGE,
  MUTE_BUTTON,
  PIP_BUTTON,
  QUALITY_MENU,
  SCAN_BUTTON,
  SETTINGS_MENU,
  SKIP_BUTTON,
  SPACER,
  SPEED_MENU,
  SUBTITLES_MENU,
  VIDEO_MENU,
  VOLUME,
  VOLUME_SLIDER,
} from '../tags.js';
import { Component } from './component.js';
import STYLE from './control-bar.css?inline';
import { number, shownPaused, style } from './shared.js';

const IDLE_MS = 3000;
const SEEK_STEP = 5;

/**
 * What goes first when the row is too narrow, by tag: the scans, which
 * suit a TV remote more than a small screen; then the slider, which takes
 * the most room for the least; then the diagnostics, the lock and the
 * menus a viewer rarely opens; then the menus for the picture and the
 * sound; then the skips; then the mute, the subtitles and the video
 * menu. The subtitles and video menus go last of the menus because a
 * viewer may need them: the video menu holds the sign-language version.
 * The settings menu goes with them, since it may hold either.
 * The diagnostics is another package's, named here as a string. A
 * `priority` attribute on the control replaces its default.
 */
const PRIORITY: Readonly<Record<string, number>> = {
  [SCAN_BUTTON]: 6,
  [VOLUME_SLIDER]: 5,
  'mbx-diagnostics': 4,
  [DRM_BADGE]: 4,
  [SPEED_MENU]: 4,
  [CHAPTERS_MENU]: 4,
  [AUDIO_MENU]: 3,
  [QUALITY_MENU]: 3,
  [PIP_BUTTON]: 3,
  [AIRPLAY_BUTTON]: 2,
  [SKIP_BUTTON]: 2,
  [SUBTITLES_MENU]: 1,
  [VIDEO_MENU]: 1,
  [SETTINGS_MENU]: 1,
  [VOLUME]: 1,
  [MUTE_BUTTON]: 1,
};

/** The width the volume group unfolds its slider to, in em, from volume.css: what a folded slider is counted at. */
const SLIDER_WIDTH = 5;

/** Room kept between the last button and the edge, in em, so nothing sits flush against it. */
const SLACK = 0.5;

/** Marks the rule that hides a collapsed control inside a group. */
const NESTED = 'data-mattebox-collapse';

interface Candidate {
  readonly node: Element;
  /** Its place in the order of the document, for the order among equals. */
  readonly index: number;
  readonly priority: number;
}

function shown(node: Element): boolean {
  return node.getClientRects().length > 0;
}

/** Whether the bar collapsed `node`, or the node hides itself with `hidden`. */
function gone(node: Element): boolean {
  return node.hasAttribute('collapsed') || node.hasAttribute('hidden');
}

/** Whether a group's slider unfolds along the row. A vertical one opens over the row and takes no room in it. */
function inRow(node: Element): boolean {
  return node.getAttribute('orientation') !== 'vertical';
}

/** A child's priority: its attribute, else its tag's default, else zero. */
function priority(child: Element): number {
  const own = child.getAttribute('priority');
  if (own !== null) {
    const value = Number(own);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }
  return PRIORITY[child.localName] ?? 0;
}

function end(video: HTMLVideoElement): number {
  if (Number.isFinite(video.duration)) return video.duration;
  const ranges = video.seekable;
  return ranges.length > 0 ? ranges.end(ranges.length - 1) : video.currentTime;
}

/**
 * The player's own children that are open over the picture, by their
 * `open` attribute: a transcript, a playlist. Custom elements only, so a
 * page's own <details open> is left alone.
 */
function panels(player: PlayerHost): Element[] {
  return Array.from(player.children).filter(
    (child) => child.hasAttribute('open') && child.localName.includes('-'),
  );
}

/**
 * Whether `click-shows` holds for the player's size. Without a value it
 * holds at every size. With one it holds in the layouts it names, as
 * `click-shows="compact"` does: an attribute cannot follow `layout` from
 * a stylesheet.
 */
function clickShows(bar: Element, player: PlayerHost): boolean {
  const value = bar.getAttribute('click-shows');
  if (value === null) return false;
  const layouts = value.split(/\s+/).filter((name) => name !== '');
  return layouts.length === 0 || layouts.indexOf(player.getAttribute('layout') ?? '') !== -1;
}

function toggle(video: HTMLVideoElement): void {
  if (video.paused) video.play().catch(() => undefined);
  else video.pause();
}

/**
 * Puts the rule that hides a collapsed control in the tree `bar` is in,
 * once. The bar's `::slotted` rule reaches its children and no further,
 * so a control inside a group needs a rule from outside the bar. First in
 * its tree, after the cue rules, which the bar puts first: a rule of the
 * page with the same weight comes later and wins.
 */
function hideNested(bar: Element): void {
  const root = bar.getRootNode();
  const tree = root instanceof ShadowRoot ? root : document.head;
  if (tree.querySelector(`style[${NESTED}]`) !== null) return;
  const rule = style(`${CONTROL_BAR} [collapsed]{display:none}`);
  rule.setAttribute(NESTED, '');
  const cues = tree.querySelector('style[data-mattebox-cue]');
  if (cues === null) tree.prepend(rule);
  else cues.after(rule);
}

export class MbxControlBar extends Component {
  static get observedAttributes(): readonly string[] {
    return ['idle-ms', 'seek-step'];
  }

  declare private readonly seekRow: HTMLDivElement;
  declare private readonly buttonsRow: HTMLDivElement;
  declare private readonly buttons: HTMLSlotElement;
  declare private timer: ReturnType<typeof setTimeout> | undefined;
  /** Fires on a width change of the buttons row, so the collapse follows the page's layout. */
  declare private resizer: ResizeObserver | null;
  /** Whether the last input was a key, so focus inside holds the bar. */
  declare private keyboard: boolean;
  /** Whether the last press was a finger: its click on the video is a tap. */
  declare private touch: boolean;
  /** Whether the bar showed when that press began, before the press woke it. */
  declare private shownAtPress: boolean;
  /** Whether a menu or a panel was open when that press began: its click on the video only closes it. */
  declare private openAtPress: boolean;
  declare private cues: CueLift | null;
  declare private screen: Fullscreen | null;

  constructor() {
    super();
    this.timer = undefined;
    this.keyboard = false;
    this.touch = false;
    this.shownAtPress = false;
    this.openAtPress = false;
    this.cues = null;
    this.screen = null;
    this.resizer = null;
    const root = this.attachShadow({ mode: 'open' });
    this.seekRow = document.createElement('div');
    this.seekRow.setAttribute('part', 'row seek-row');
    const seek = document.createElement('slot');
    seek.name = 'seek';
    this.seekRow.append(seek);
    this.buttonsRow = document.createElement('div');
    this.buttonsRow.setAttribute('part', 'row buttons-row');
    this.buttons = document.createElement('slot');
    this.buttonsRow.append(this.buttons);
    // Under the rows. It draws nothing until `fade-children`.
    root.append(style(STYLE), el('div', 'ground'), this.seekRow, this.buttonsRow);
  }

  /** The bar's em in pixels: its sizes follow the player's font size. */
  private em(): number {
    return Number.parseFloat(getComputedStyle(this).fontSize) || 16;
  }

  /**
   * What the buttons need: their widths and their margins, which are the
   * gaps between them, the spacer aside since it takes what is left. Any
   * other child that grows has the width the others left too, so it
   * counts at its `min-width`, a length or nothing: a seek bar among the
   * buttons at the least it keeps. A folded slider counts at the width it
   * unfolds to. The row's own width says nothing, because what grows
   * fills it whatever the buttons take.
   */
  private needed(children: readonly Element[], sliders: readonly Element[]): number {
    let sum = 0;
    for (const child of children) {
      if (child.localName === SPACER || !shown(child)) continue;
      const box = getComputedStyle(child);
      sum += Number.parseFloat(box.marginLeft) + Number.parseFloat(box.marginRight);
      if (box.flexGrow === '0') sum += child.getBoundingClientRect().width;
      else if (box.minWidth.endsWith('px')) sum += Number.parseFloat(box.minWidth);
    }
    for (const folded of sliders) {
      if (shown(folded)) {
        sum += Math.max(0, SLIDER_WIDTH * this.em() - folded.getBoundingClientRect().width);
      }
    }
    return sum;
  }

  /**
   * Collapses the buttons row to its width. Everything is shown first, so
   * a wider bar gets its controls back, then the highest priorities go one
   * at a time while the buttons need more than the row has, less the
   * slack. Each step lays the row out again; a bar carries a dozen
   * controls, so that is cheap.
   */
  private collapse(): void {
    const children = this.buttons.assignedElements();
    const candidates: Candidate[] = [];
    /** The sliders inside a volume group, which fold. */
    const sliders: Element[] = [];
    const add = (node: Element): void => {
      node.removeAttribute('collapsed');
      candidates.push({ node, index: candidates.length, priority: priority(node) });
    };
    // In the order of the document, so a slider sorts after its group and
    // goes before it, and a control sorts after the group it sits in.
    const read = (nodes: readonly Element[]): void => {
      for (const node of nodes) {
        add(node);
        const inner = node.localName === VOLUME ? node.querySelector(VOLUME_SLIDER) : null;
        if (inner !== null) {
          inner.removeAttribute('collapsed');
          if (inRow(inner)) {
            add(inner);
            sliders.push(inner);
          }
        }
        if (node.localName.includes('-') || node.childElementCount === 0) continue;
        hideNested(this);
        read(Array.from(node.children));
        // A group whose controls all hide themselves has nothing to show at
        // any width, so it goes before the row is measured.
        if (Array.from(node.children).every(gone)) node.setAttribute('collapsed', '');
      }
    };
    read(children);
    candidates.sort((a, b) => b.priority - a.priority || b.index - a.index);
    const room = this.buttonsRow.clientWidth - SLACK * this.em();
    for (const { node, priority: level } of candidates) {
      if (level === 0 || this.needed(children, sliders) <= room) return;
      // What is not shown, by its own `hidden`, a page's rule or a group
      // that went, takes no room, so marking it would hide nothing and
      // say something false.
      if (!shown(node)) continue;
      node.setAttribute('collapsed', '');
      // A group with nothing left to show would keep its own box. By the
      // two attributes the bar hears change, and not by what shows: a
      // control a rule of the page hides may come back without a word.
      for (
        let group = node.parentElement;
        group !== null && group !== this && Array.from(group.children).every(gone);
        group = group.parentElement
      ) {
        group.setAttribute('collapsed', '');
      }
    }
  }

  /**
   * From the first row's top to the bar's bottom, in the viewport: what the
   * bar covers of the picture. The player's caption layer reads it too.
   */
  covered(): { top: number; bottom: number } {
    return {
      top: this.seekRow.getBoundingClientRect().top,
      bottom: this.getBoundingClientRect().bottom,
    };
  }

  private held(player: PlayerHost): boolean {
    if (shownPaused(player, ['switching'])) return true;
    // The device's controls are these: they stay while it plays.
    if (player.hasAttribute('casting')) return true;
    if (this.querySelector('[open]') !== null) return true;
    if (!this.keyboard) return false;
    const active = (this.getRootNode() as Document | ShadowRoot).activeElement;
    return active !== null && this.contains(active);
  }

  private idle(player: PlayerHost, on: boolean): void {
    if (this.hasAttribute('idle') === on) return;
    this.toggleAttribute('idle', on);
    player.toggleAttribute('idle', on);
    this.cues?.lifted(!on);
  }

  private sleep(player: PlayerHost): void {
    this.timer = undefined;
    // A hold is checked again later: a menu closes and a pause ends without
    // an event the bar hears.
    if (this.held(player)) {
      this.timer = setTimeout(() => this.sleep(player), number(this, 'idle-ms', IDLE_MS));
      return;
    }
    this.idle(player, true);
  }

  /** Hides the bar now, as a tap asks: the next input shows it again. */
  private rest(player: PlayerHost): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.idle(player, true);
  }

  private wake(player: PlayerHost): void {
    clearTimeout(this.timer);
    this.idle(player, false);
    this.timer = setTimeout(() => this.sleep(player), number(this, 'idle-ms', IDLE_MS));
  }

  /**
   * A seeking key: `seekkey` on the player first, cancellable, with the
   * seconds in `detail.by`. A seek bar under `key-mode="preview"` takes it
   * to aim instead. Nobody took it: the playhead moves now.
   */
  private seekBy(player: PlayerHost, by: number): void {
    const asked = new CustomEvent('seekkey', { detail: { by }, cancelable: true });
    if (!player.dispatchEvent(asked)) return;
    const video = player.media;
    video.currentTime = Math.min(end(video), Math.max(0, video.currentTime + by));
  }

  private key(player: PlayerHost, event: KeyboardEvent): void {
    this.keyboard = true;
    this.touch = false;
    this.wake(player);
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const video = player.media;
    const onButton = event.composedPath()[0] instanceof HTMLButtonElement;
    switch (event.key) {
      case ' ':
        if (onButton) return;
        toggle(video);
        break;
      case 'k':
      case 'K':
        toggle(video);
        break;
      case 'm':
      case 'M':
        video.muted = !video.muted;
        break;
      case 'f':
      case 'F':
        this.screen?.toggle();
        break;
      // The media keys, which remotes and many keyboards send. UI Events
      // KeyboardEvent key values, Multimedia keys.
      case 'MediaPlayPause':
        toggle(video);
        break;
      case 'MediaPlay':
        void video.play().catch(() => undefined);
        break;
      // Stop pauses: the source stays, as a viewer expects on a remote.
      case 'MediaPause':
      case 'MediaStop':
        video.pause();
        break;
      case 'ArrowLeft':
      case 'MediaRewind':
        this.seekBy(player, -number(this, 'seek-step', SEEK_STEP));
        break;
      case 'ArrowRight':
      case 'MediaFastForward':
        this.seekBy(player, number(this, 'seek-step', SEEK_STEP));
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  protected override attach(player: PlayerHost): void {
    const video = player.media;
    cueStyle();
    this.cues = cueLift(
      video,
      player,
      () => this.covered(),
      () => captionsHeight(player),
    );
    const screen = fullscreen(player, video);
    this.screen = screen;
    const reflect = (): void => {
      player.toggleAttribute('fullscreen', screen.active());
    };
    this.keep(screen.watch(reflect));
    reflect();
    // `menu` while one of the bar's menus is open, by its `open` attribute:
    // the bar then stacks above the screens and hides its tooltips.
    const menus = new MutationObserver(() => {
      this.toggleAttribute('menu', this.querySelector('[open]') !== null);
    });
    menus.observe(this, { subtree: true, attributes: true, attributeFilter: ['open'] });
    this.keep(() => {
      menus.disconnect();
      this.removeAttribute('menu');
    });

    const pointer = (): void => {
      this.keyboard = false;
      this.wake(player);
    };
    const press = (event: Event): void => {
      this.touch = (event as PointerEvent).pointerType === 'touch';
      this.shownAtPress = !this.hasAttribute('idle');
      pointer();
    };
    const key = (event: Event): void => {
      this.key(player, event as KeyboardEvent);
    };
    // On the window, in the capture phase: before a menu closes itself on the same press.
    const before = (): void => {
      this.openAtPress = this.querySelector('[open]') !== null || panels(player).length > 0;
    };
    window.addEventListener('pointerdown', before, true);
    this.keep(() => {
      window.removeEventListener('pointerdown', before, true);
    });
    const click = (event: Event): void => {
      const open = this.openAtPress;
      this.openAtPress = false;
      // The video, or the stage around it where the box is taller or wider
      // than the picture, and nothing else: a control handles its own click.
      const first = event.composedPath()[0];
      if (
        first !== videoOf(player) &&
        first !== player.shadowRoot?.querySelector('[part~="stage"]')
      ) {
        return;
      }
      // A press beside what is open closes it, and does nothing else: the viewer
      // meant to leave the menu or the panel, not to pause. A menu closed itself already.
      const shown = panels(player);
      if (open || shown.length > 0) {
        for (const panel of shown) panel.removeAttribute('open');
        return;
      }
      const plays = this.touch ? this.hasAttribute('tap-plays') : !clickShows(this, player);
      if (!plays && !player.hasAttribute('casting')) {
        // The press showed a hidden bar already; a press on a shown one hides it.
        if (this.shownAtPress) this.rest(player);
        return;
      }
      toggle(video);
    };
    this.listen(player, ['pointermove'], pointer);
    this.listen(player, ['pointerdown'], press);
    player.addEventListener('keydown', key);
    player.addEventListener('click', click);
    this.keep(() => {
      player.removeEventListener('keydown', key);
      player.removeEventListener('click', click);
    });
    this.listen(video, ['play', 'pause', 'ended'], () => {
      // The load of a switch pauses and plays the video, and the viewer did neither.
      if (!player.hasAttribute('switching')) this.wake(player);
    });
    this.wake(player);
    this.cues.lifted(true);

    // The row's width, its children, and what they hide or reprioritise on
    // their own: each can change what fits. `collapsed` is left out of the
    // filter, since the bar writes it. The children are watched in the
    // whole tree and not by `slotchange`, which a control that comes or
    // goes inside a group does not fire.
    const collapse = (): void => {
      this.collapse();
    };
    const tree = new MutationObserver(collapse);
    tree.observe(this, { childList: true, subtree: true });
    this.keep(() => {
      tree.disconnect();
    });
    this.observe(this, ['hidden', 'priority', 'slot'], collapse, true);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizer = new ResizeObserver(collapse);
      this.resizer.observe(this.buttonsRow);
    }
    collapse();
  }

  protected override detach(player: PlayerHost): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.resizer?.disconnect();
    this.resizer = null;
    for (const node of Array.from(this.querySelectorAll('[collapsed]'))) {
      node.removeAttribute('collapsed');
    }
    this.cues?.dispose();
    this.cues = null;
    this.screen = null;
    this.removeAttribute('idle');
    player.removeAttribute('idle');
    player.removeAttribute('fullscreen');
  }
}
