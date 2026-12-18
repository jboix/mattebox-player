/**
 * The TV demo: a player with the spatial navigation, on a screen, with a
 * remote control beside it. The page plays the part of a TV application. It
 * has a row of films of its own, and moves focus to it when the player
 * fires `navigateout`. The markup that builds the same player is written out
 * under the screen.
 */
import '@mattebox/player';
import type { MatteboxPlayerElement } from '@mattebox/player';
import '@mattebox/player-spatial-nav/gamepad';
import logoUrl from '../../docs/logo.svg';
import { eventLog } from './event-log.js';
import { wirePanel } from './panel.js';
import { focusedIn, sendKey, wireRemote } from './remote.js';
import { wireTheme } from './theme.js';

for (const img of document.querySelectorAll<HTMLImageElement>('img.logo')) img.src = logoUrl;
for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')) {
  link.href = logoUrl;
}

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (node === null) throw new Error(`no #${id}`);
  return node as T;
}

interface Film {
  readonly title: string;
  readonly src: string;
  readonly artwork: string;
  readonly chapters?: string;
}

const ICONS = 'https://storage.googleapis.com/shaka-asset-icons';

/** The application's films. The first has tiles for the seek preview; the others have the menus. */
const FILMS: readonly Film[] = [
  {
    title: 'Big Buck Bunny',
    src: 'https://dash.akamaized.net/akamai/bbb_30fps/bbb_with_4_tiles_thumbnails.mpd',
    artwork: `${ICONS}/big_buck_bunny.png`,
    chapters: 'chapters/big-buck-bunny-metadata.vtt',
  },
  {
    title: 'Sintel',
    src: 'https://storage.googleapis.com/shaka-demo-assets/sintel/dash.mpd',
    artwork: `${ICONS}/sintel.png`,
  },
  {
    title: 'Tears of Steel',
    src: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
    artwork: `${ICONS}/tears_of_steel.png`,
    chapters: 'chapters/tears-of-steel.vtt',
  },
  {
    title: 'Apple test pattern',
    src: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
    artwork: `${ICONS}/apple_test_pattern.png`,
  },
];

const player = byId<MatteboxPlayerElement>('player');
const screen = byId<HTMLElement>('screen');
const nav = byId<HTMLElement>('nav');
const seek = byId<HTMLElement>('seek');
const title = byId<HTMLElement>('title');
const rail = byId<HTMLElement>('rail');
const keyMode = byId<HTMLSelectElement>('key-mode');
const initial = byId<HTMLSelectElement>('initial');
const code = byId<HTMLPreElement>('code');
const status = byId<HTMLElement>('status');
const log = eventLog(byId<HTMLElement>('log'), 'Keys and focus');

let film: Film | null = null;

// ---- the markup ------------------------------------------------------------------

function markup(): string {
  const first = initial.value === '' ? '' : ` initial="${initial.value}"`;
  const mode = keyMode.value === 'preview' ? ' key-mode="preview"' : '';
  const chapters = film?.chapters === undefined ? '' : `\n  chapters="${film.chapters}"`;
  const src = film === null ? '' : `\n  src="${film.src}"${chapters}`;
  const heading = film === null ? '' : ` heading="${film.title}"`;
  return `<mattebox-player controls="custom" autoplay muted${src}>
  <mbx-spatial-nav${first}></mbx-spatial-nav>
  <mbx-gamepad></mbx-gamepad>
  <mbx-gamepad-help></mbx-gamepad-help>
  <mbx-title${heading}></mbx-title>
  <mbx-start-button></mbx-start-button>
  <mbx-marker-button></mbx-marker-button>
  <mbx-error-screen></mbx-error-screen>
  <mbx-spinner></mbx-spinner>
  <mbx-control-bar idle-ms="5000" seek-step="10">
    <mbx-current-time></mbx-current-time>
    <mbx-seek-bar step="10"${mode}></mbx-seek-bar>
    <mbx-duration></mbx-duration>
    <mbx-live-button></mbx-live-button>
    <mbx-scan-button direction="backward"></mbx-scan-button>
    <mbx-play-button></mbx-play-button>
    <mbx-scan-button></mbx-scan-button>
    <mbx-spacer></mbx-spacer>
    <mbx-chapters-menu></mbx-chapters-menu>
    <mbx-subtitles-menu></mbx-subtitles-menu>
    <mbx-audio-menu></mbx-audio-menu>
    <mbx-quality-menu></mbx-quality-menu>
  </mbx-control-bar>
</mattebox-player>
<nav id="rail"><!-- Your own row: one button per film. --></nav>

<script type="module">
  import '@mattebox/player';
  import '@mattebox/player-spatial-nav/gamepad';

  // At an edge the spatial navigation hands focus to your application.
  document.querySelector('mattebox-player').addEventListener('navigateout', (event) => {
    if (event.detail === 'down') document.querySelector('#rail button').focus();
  });
</script>`;
}

function show(): void {
  code.textContent = markup();
}

// ---- the application: its films, and focus in and out of the player ----------------

function play(next: Film): void {
  film = next;
  title.setAttribute('heading', next.title);
  if (next.chapters === undefined) player.removeAttribute('chapters');
  else player.setAttribute('chapters', next.chapters);
  // The source goes last: the attributes that describe it are in place for its load.
  player.setAttribute('src', next.src);
  for (const card of rail.querySelectorAll('button')) {
    if (card.dataset.src === next.src) card.setAttribute('aria-current', 'true');
    else card.removeAttribute('aria-current');
  }
  status.textContent = next.title;
  show();
}

/** Puts focus on the player's play button, as the guide's chapter 06 does. */
function enterPlayer(): void {
  player.querySelector('mbx-play-button')?.shadowRoot?.querySelector('button')?.focus();
}

function openRail(): void {
  rail.hidden = false;
  const card = rail.querySelector<HTMLElement>('[aria-current]') ?? rail.querySelector('button');
  card?.focus({ preventScroll: true });
}

function closeRail(): void {
  enterPlayer();
  rail.hidden = true;
}

for (const each of FILMS) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'rail-card';
  card.dataset.src = each.src;
  const art = document.createElement('img');
  art.src = each.artwork;
  art.alt = '';
  const name = document.createElement('span');
  name.className = 'rail-name';
  name.textContent = each.title;
  card.append(art, name);
  card.addEventListener('click', () => {
    play(each);
    closeRail();
  });
  rail.append(card);
}

rail.addEventListener('keydown', (event) => {
  const cards = [...rail.querySelectorAll('button')];
  const at = cards.indexOf(focusedIn(rail) as HTMLButtonElement);
  if (event.key === 'ArrowLeft') cards[at - 1]?.focus({ preventScroll: true });
  else if (event.key === 'ArrowRight') cards[at + 1]?.focus({ preventScroll: true });
  else if (['ArrowUp', 'GoBack', 'BrowserBack', 'Escape'].includes(event.key)) closeRail();
  else if (event.key !== 'ArrowDown') return;
  event.preventDefault();
});
// Focus that goes anywhere else closes the row. A press on nothing leaves it open.
rail.addEventListener('focusout', (event) => {
  const to = event.relatedTarget;
  if (to instanceof Node && !rail.contains(to)) rail.hidden = true;
});

player.addEventListener('navigateout', (event) => {
  const direction = (event as CustomEvent<string>).detail;
  log.write('navigateout', direction);
  if (direction === 'down') openRail();
});

// ---- the remote --------------------------------------------------------------------

/** One key press, from the remote or from a keyboard that has focus on nothing. */
function press(key: string, repeat = false): void {
  // The pad's presses set this too: the browser rings a focus from script only after a real key.
  player.toggleAttribute('focus-ring', true);
  if (!repeat) log.write('key', key);
  const focused = focusedIn(screen);
  // A TV application sends the media keys to the player, wherever its focus is.
  const target = key.startsWith('Media') ? player : (focused ?? player);
  const free = sendKey(target, key, repeat);
  if (free && key === 'GoBack' && focused === null) {
    log.write('back', 'nothing in the player took it: an application leaves the player here');
  }
}

/** The volume keys, which the TV set handles: the page never sees them on a real one. */
function volume(action: string): void {
  const { media } = player;
  if (action === 'mute') media.muted = !media.muted;
  else {
    media.muted = false;
    const by = action === 'up' ? 0.05 : -0.05;
    media.volume = Math.min(1, Math.max(0, media.volume + by));
  }
  status.textContent = media.muted ? 'Muted' : `Volume ${Math.round(media.volume * 100)}%`;
}

wireRemote(byId<HTMLElement>('remote'), (button, repeat) => {
  if (button.dataset.volume !== undefined) volume(button.dataset.volume);
  else if (button.dataset.key !== undefined) press(button.dataset.key, repeat);
});

// A pointer takes the ring off again, as it does after a game controller.
player.addEventListener('pointerdown', () => player.removeAttribute('focus-ring'), {
  capture: true,
});

const TV_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'];

document.addEventListener('keydown', (event) => {
  if (!event.isTrusted || event.altKey || event.ctrlKey || event.metaKey) return;
  // With focus on nothing, the keyboard is the remote, so the first arrow reaches the TV.
  const nowhere = document.activeElement === null || document.activeElement === document.body;
  if (nowhere && TV_KEYS.includes(event.key)) {
    event.preventDefault();
    press(event.key, event.repeat);
  }
});
// The keys a real keyboard sends to the screen, before the player takes them.
screen.addEventListener(
  'keydown',
  (event) => {
    if (event.isTrusted && !event.repeat) log.write('key', event.key);
  },
  { capture: true },
);

/** What the log calls a control: its name as the viewer hears it, and its tag. */
function nameOf(element: HTMLElement): string {
  const root = element.getRootNode();
  const tag = root instanceof ShadowRoot ? root.host.localName : element.localName;
  const words = element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '';
  return words === '' ? tag : `${words} (${tag})`;
}

let last: HTMLElement | null = null;
screen.addEventListener('focusin', () => {
  const current = focusedIn(screen);
  if (current === null || current === last) return;
  last = current;
  log.write('focus', nameOf(current));
});
screen.addEventListener('focusout', () => {
  last = null;
});

// ---- the options -------------------------------------------------------------------

keyMode.addEventListener('change', () => {
  seek.setAttribute('key-mode', keyMode.value);
  show();
});
initial.addEventListener('change', () => {
  if (initial.value === '') nav.removeAttribute('initial');
  else nav.setAttribute('initial', initial.value);
  show();
});
byId<HTMLButtonElement>('copy-code').addEventListener('click', () => {
  void navigator.clipboard?.writeText(code.textContent ?? '');
});
player.addEventListener('error', (event) => {
  const detail = (event as CustomEvent<{ code?: string }>).detail;
  status.textContent = `error: ${detail.code ?? ''}`;
});

wirePanel(byId<HTMLButtonElement>('panel-toggle'));
wireTheme(byId<HTMLButtonElement>('theme-toggle'));
show();

// `?row=none` waits for a choice, as on the element's page: the E2E suite plays nothing from the internet.
if (new URLSearchParams(location.search).get('row') !== 'none') play(FILMS[0] as Film);
