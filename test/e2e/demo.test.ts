/**
 * The demo page in three browsers: the element upgrades and its controls
 * render, and the options on the side shape the element and the markup. The
 * rows that reach the internet are not asserted on: this suite proves the
 * page, the routing it can do locally, and the element inside it.
 */
import { afterEach, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { accessibleName, mount as mountPage, unmount, visible } from './harness.js';

/**
 * The demo page with every section of the options unfolded, as a visitor
 * unfolds the ones they change. The page saves the open sections on their
 * toggle event, which fires a task later, so the wait lets a remount see them.
 */
async function mount(options?: Parameters<typeof mountPage>[0]): ReturnType<typeof mountPage> {
  const demo = await mountPage(options);
  for (const details of demo.$$<HTMLDetailsElement>('.section details')) details.open = true;
  await new Promise((resolve) => setTimeout(resolve, 0));
  return demo;
}

/** Sets a checkbox the way a pointer would, and only when it has to change. */
async function setChecked(box: HTMLInputElement, checked: boolean): Promise<void> {
  if (box.checked !== checked) await userEvent.click(box);
}

afterEach(() => {
  unmount();
});

it('the demo page upgrades <mattebox-player> with its own bar', async () => {
  const { $, $$, player } = await mount({ row: 'none' });
  expect(visible(player())).toBe(true);
  // The demo opens on the element's own bar, so the video has no native controls.
  expect($('mattebox-player > video').hasAttribute('controls')).toBe(false);
  expect(player().getAttribute('controls')).toBe('custom');
  expect(customElements.get('mattebox-player')).toBeDefined();
  // The default composition, appended to the element's own light DOM.
  expect($$('mattebox-player > mbx-control-bar')).toHaveLength(1);
  expect($$('mattebox-player > mbx-control-bar > mbx-play-button')).toHaveLength(1);
  // The scan buttons suit a TV remote; the page ticks them in.
  expect($$('mattebox-player mbx-scan-button')).toHaveLength(0);
});

it('the logo loads', async () => {
  const { $ } = await mount({ row: 'none' });
  const logo = $<HTMLImageElement>('img.logo');
  await expect.poll(() => logo.complete && logo.naturalWidth > 0).toBe(true);
  expect(visible(logo)).toBe(true);
});

it('the chooser opens from the masthead and lists the demo streams', async () => {
  const { $, $$ } = await mount({ row: 'none' });
  expect(visible($('#content-dialog'))).toBe(false);
  await userEvent.click($('#open-content'));
  expect(visible($('#content-dialog'))).toBe(true);
  const entries = $$('#stream-list li');
  expect(entries).toHaveLength(35);
  expect(entries.at(-1)?.textContent).toContain('Extensionless URL');
  // Under one heading per group, in a fixed order.
  expect($$('#stream-list .picks-group').map((heading) => heading.textContent)).toEqual([
    'Films',
    'Seeking and previews',
    'Tracks and chapters',
    'Live',
    'DRM',
    '360° video',
    'Formats and routing',
  ]);
  // Each entry names what it carries.
  const tags = (text: string) =>
    [...(entries.find((li) => li.textContent?.includes(text))?.querySelectorAll('.tag') ?? [])].map(
      (tag) => tag.textContent,
    );
  expect(tags('Tears of Steel')).toEqual(['chapters', 'markers']);
  expect(tags('chapters in the manifest')).toContain('I-frames');
  expect(tags('Angel One')).toEqual(['DRM']);
  expect(tags('every mark of the quality menu')).toContain('HDR');
  expect(tags('accessible tracks')).toEqual([
    'forced subtitles',
    'audio description',
    'SDH',
    'original audio',
  ]);
});

it('the extensionless entry falls through to the native handler', async () => {
  // Idle on arrival, so the choice is the only load in flight.
  const { $, $$, player } = await mount({ row: 'none' });
  // The only entry that reaches no network: the page builds the media itself.
  await userEvent.click($('#open-content'));
  const entry = $$('#stream-list button').find((b) => b.textContent?.includes('Extensionless URL'));
  expect(entry).toBeDefined();
  await userEvent.click(entry as HTMLElement);
  // A choice closes the chooser and the status says who took it.
  expect(visible($('#content-dialog'))).toBe(false);
  await expect.poll(() => $('#status').textContent, { timeout: 15_000 }).toMatch(/the browser/);
  // Native playback means no engine, so nothing of the engine's shows.
  const root = player().shadowRoot;
  expect(root === null ? -1 : root.querySelectorAll('[part~="quality"]').length).toBe(0);
});

it('a new source replaces the title alone, so live captions and the bar keep their state', async () => {
  const { $, $$ } = await mount({ row: 'none' });
  await setChecked($('[data-screen="live-captions"]'), true);
  const captions = $('mattebox-player > mbx-live-captions');
  // The item that turns them on is an element inside the subtitles menu.
  expect($$('mbx-subtitles-menu > mbx-live-captions-item')).toHaveLength(1);
  const bar = $('mattebox-player > mbx-control-bar');
  const title = $('mattebox-player > mbx-title');
  await userEvent.click($('#open-content'));
  const entry = $$('#stream-list button').find((b) => b.textContent?.includes('Extensionless URL'));
  await userEvent.click(entry as HTMLElement);
  await expect.poll(() => $('mattebox-player > mbx-title') !== title).toBe(true);
  expect($('mattebox-player > mbx-live-captions')).toBe(captions);
  expect($('mattebox-player > mbx-control-bar')).toBe(bar);
});

it('the controls option swaps the bar for the native controls, and the markup follows', async () => {
  const { $, $$ } = await mount({ row: 'none' });
  expect($$('mattebox-player > mbx-control-bar')).toHaveLength(1);
  expect($('#markup').textContent).toContain('controls="custom"');
  await userEvent.selectOptions($<HTMLSelectElement>('#controls'), 'native');
  expect($('mattebox-player > video').getAttribute('controls')).toBe('');
  expect($$('mattebox-player > mbx-control-bar')).toHaveLength(0);
  expect($('#markup').textContent).not.toContain('controls=');
  // Native is the video alone, until the diagnostics are ticked: then the
  // panel sits in the player itself, under the picture, and the markup says so.
  expect($$('mattebox-player > *')).toHaveLength(1);
  await setChecked($('#layout-right li[data-name="diagnostics"] input'), true);
  expect($$('mattebox-player > mbx-diagnostics')).toHaveLength(1);
  expect($('mattebox-player > mbx-diagnostics').hasAttribute('inline')).toBe(true);
  expect($('#markup').textContent).toContain('<mbx-diagnostics');
  expect($('#markup').textContent).toContain("import '@mattebox/player-diagnostics'");
  await setChecked($('#layout-right li[data-name="diagnostics"] input'), false);
  expect($$('mattebox-player > *')).toHaveLength(1);
});

it('the layout lists, the knobs and the language shape the bar and the markup', async () => {
  const { $, $$, bar } = await mount({ row: 'none' });
  expect($$('mbx-fullscreen-button', bar())).toHaveLength(1);
  expect($$('mbx-drm-badge', bar())).toHaveLength(0);

  await setChecked($('#layout-right li[data-name="fullscreen"] input'), false);
  expect($$('mbx-fullscreen-button', bar())).toHaveLength(0);
  expect($('#markup').textContent).not.toContain('mbx-fullscreen-button');
  await setChecked($('#layout-right li[data-name="drm"] input'), true);
  expect($$('mbx-drm-badge', bar())).toHaveLength(1);

  await userEvent.fill($('[data-knob="skip-forward"]'), '30');
  expect($$('mbx-skip-button', bar())[1]?.getAttribute('seconds')).toBe('30');
  expect($('#markup').textContent).toContain('seconds="30"');
  await userEvent.fill($('[data-knob="idle-ms"]'), '1000');
  expect(bar().getAttribute('idle-ms')).toBe('1000');

  await setChecked($('[data-screen="start"]'), false);
  expect($$('mattebox-player > mbx-start-button')).toHaveLength(0);

  // A language is the player's `language`; the words load and the controls follow.
  const play = () => $('mbx-play-button', bar());
  await userEvent.selectOptions($<HTMLSelectElement>('#language'), 'ca');
  expect($('mattebox-player').getAttribute('language')).toBe('ca');
  await expect.poll(() => accessibleName(play())).toBe('Reproduir');
  expect(play().hasAttribute('label-play')).toBe(false);
  expect(accessibleName($$('mbx-skip-button', bar())[0] as HTMLElement)).toBe('Enrere 10 segons');
  expect($('#markup').textContent).toContain('language="ca"');
  expect($('#markup').textContent).toContain("import words from '@mattebox/player/locales/ca';");
  // The live captions bring their own words.
  await setChecked($('[data-screen="live-captions"]'), true);
  expect($('#markup').textContent).toContain(
    "import liveCaptionsWords from '@mattebox/player-live-captions/locales/ca';",
  );
  expect($('#markup').textContent).toContain(
    "MatteboxPlayerElement.addLocale('ca', words, liveCaptionsWords);",
  );
  await userEvent.selectOptions($<HTMLSelectElement>('#language'), 'ja');
  await expect.poll(() => accessibleName(play())).toBe('再生');
  expect($$('#language option')).toHaveLength(12);
  await userEvent.selectOptions($<HTMLSelectElement>('#language'), 'en');
  await expect.poll(() => accessibleName(play())).toBe('Play');
  expect($('mattebox-player').hasAttribute('language')).toBe(false);
});

it('the chapters menu is in the bar, and the seek bar knob writes chapters="none"', async () => {
  const { $, $$, bar } = await mount({ row: 'none' });
  expect($$('mbx-chapters-menu', bar())).toHaveLength(1);
  // Hidden until the video has a chapters track.
  expect(visible($('mbx-chapters-menu', bar()))).toBe(false);
  expect($('mbx-seek-bar', bar()).hasAttribute('chapters')).toBe(false);
  await userEvent.selectOptions($<HTMLSelectElement>('[data-knob="chapters"]'), 'none');
  expect($('mbx-seek-bar', bar()).getAttribute('chapters')).toBe('none');
  expect($('#markup').textContent).toContain('chapters="none"');
  await userEvent.selectOptions($<HTMLSelectElement>('#language'), 'ca');
  await expect.poll(() => accessibleName($('mbx-chapters-menu', bar()))).toBe('Capítols');
});

it('the scrub knob starts off, and on it writes scrub="on" on the seek bar and in the markup', async () => {
  const first = await mount({ row: 'none' });
  const knob = () => first.$<HTMLSelectElement>('[data-knob="scrub"]');
  const seekBar = () => first.$('mbx-seek-bar', first.bar());
  expect(knob().value).toBe('off');
  expect(seekBar().hasAttribute('scrub')).toBe(false);
  expect(first.$('#markup').textContent).toContain('<mbx-seek-bar></mbx-seek-bar>');
  await userEvent.selectOptions(knob(), 'on');
  expect(seekBar().getAttribute('scrub')).toBe('on');
  expect(first.$('#markup').textContent).toContain('<mbx-seek-bar scrub="on"></mbx-seek-bar>');
  await userEvent.selectOptions(knob(), 'off');
  expect(seekBar().hasAttribute('scrub')).toBe(false);
  expect(first.$('#markup').textContent).toContain('<mbx-seek-bar></mbx-seek-bar>');
  // A visit from when the scrub was on by default saved `true`: the knob starts off all the same.
  localStorage.setItem('mattebox.demo.options', JSON.stringify({ knobs: { scrub: 'true' } }));
  const { $, bar } = await first.remount();
  expect($<HTMLSelectElement>('[data-knob="scrub"]').value).toBe('off');
  expect($('mbx-seek-bar', bar()).hasAttribute('scrub')).toBe(false);
});

it('the Data saver tick writes saver on the quality menu, and the markup follows the level and the caps', async () => {
  const { $, bar, player } = await mount({ row: 'none' });
  const menu = () => $('mbx-quality-menu', bar());
  expect(menu().hasAttribute('saver')).toBe(false);
  // Without the row, a cap writes nothing.
  await userEvent.fill($('[data-knob="saver-strong"]'), '1500');
  expect(menu().hasAttribute('saver-strong')).toBe(false);
  expect($('#markup').textContent).toContain('<mbx-quality-menu>');
  await userEvent.fill($('[data-knob="saver-strong"]'), '1200');
  await userEvent.click($('[data-knob="saver"]'));
  expect(menu().getAttribute('saver')).toBe('');
  // A cap at its default is no attribute.
  expect($('#markup').textContent).toContain('<mbx-quality-menu saver>');
  // The level is the player's attribute, which the quality menu writes on a choice.
  expect($('#markup').textContent).not.toContain('saver="');
  player().setAttribute('saver', 'strong');
  await expect.poll(() => $('#markup').textContent).toContain('\n  saver="strong"');
  // The caps of the levels, in kilobits per second, and a level taken off the page.
  await userEvent.fill($('[data-knob="saver-balanced"]'), '3000');
  await userEvent.fill($('[data-knob="saver-maximum"]'), 'off');
  expect(menu().getAttribute('saver-balanced')).toBe('3000');
  expect(menu().hasAttribute('saver-strong')).toBe(false);
  expect(menu().getAttribute('saver-maximum')).toBe('off');
  expect($('#markup').textContent).toContain(
    '<mbx-quality-menu saver saver-balanced="3000" saver-maximum="off">',
  );
  await userEvent.click($('[data-knob="saver-only"]'));
  expect(menu().getAttribute('saver')).toBe('only');
  expect(menu().getAttribute('saver-balanced')).toBe('3000');
  await userEvent.click($('[data-knob="saver-only"]'));
  expect(menu().getAttribute('saver')).toBe('');
  await userEvent.click($('[data-knob="saver"]'));
  expect(menu().hasAttribute('saver')).toBe(false);
  expect(menu().hasAttribute('saver-balanced')).toBe(false);
  expect($('#markup').textContent).toContain('<mbx-quality-menu>');
});

it('the transcript is off by default, and its panel, its button and its add-on come together', async () => {
  const { $, $$, bar } = await mount({ row: 'none' });
  expect($$('mattebox-player > mbx-transcript')).toHaveLength(0);
  expect($$('mbx-transcript-button', bar())).toHaveLength(0);
  expect($('#markup').textContent).not.toContain('@mattebox/player-transcript');
  await setChecked($('[data-screen="transcript"]'), true);
  expect($$('mattebox-player > mbx-transcript')).toHaveLength(1);
  // The button sits before the fullscreen button.
  expect($('mbx-transcript-button', bar()).nextElementSibling?.localName).toBe(
    'mbx-fullscreen-button',
  );
  expect($('#markup').textContent).toContain(
    "import { transcript } from '@mattebox/player-transcript';",
  );
  expect($('#markup').textContent).toContain('addons: [transcript()],');
});

it('the transcript goes beside the video, where for names the player', async () => {
  const { $, $$, bar } = await mount({ row: 'none' });
  await setChecked($('[data-screen="transcript"]'), true);
  const place = $<HTMLSelectElement>('[data-knob="transcript-place"]');
  await userEvent.selectOptions(place, 'beside');
  expect($$('mattebox-player > mbx-transcript')).toHaveLength(0);
  const panel = $('#watch > mbx-transcript');
  expect(panel.getAttribute('for')).toBe('player');
  await expect.poll(() => panel.hasAttribute('outside')).toBe(true);
  // Shown all the time, so its button in the bar has nothing to open.
  expect(visible(panel)).toBe(true);
  await expect.poll(() => visible($('mbx-transcript-button', bar()))).toBe(false);
  const markup = $('#markup').textContent ?? '';
  expect(markup).toContain('<div class="watch">');
  expect(markup).toContain('id="player"');
  expect(markup).toContain('<mbx-transcript for="player"></mbx-transcript>');
  expect(markup).toContain('addons: [transcript()],');
  await userEvent.selectOptions(place, 'player');
  expect($$('#watch > mbx-transcript')).toHaveLength(0);
  expect($$('mattebox-player > mbx-transcript')).toHaveLength(1);
  expect($('#markup').textContent).not.toContain('class="watch"');
});

it('the subtitle translation is off by default, and its import and its words come with it', async () => {
  const { $, $$ } = await mount({ row: 'none' });
  expect($$('mattebox-player > mbx-subtitle-translation')).toHaveLength(0);
  expect($('#markup').textContent).not.toContain('@mattebox/player-subtitle-translation');
  await setChecked($('[data-screen="subtitle-translation"]'), true);
  expect($$('mattebox-player > mbx-subtitle-translation')).toHaveLength(1);
  // The row that offers the languages is an element inside the subtitles menu.
  expect($$('mbx-subtitles-menu > mbx-subtitle-translation-items')).toHaveLength(1);
  expect($('#markup').textContent).toContain('<mbx-subtitle-translation>');
  expect($('#markup').textContent).toContain('<mbx-subtitle-translation-items>');
  expect($('#markup').textContent).toContain("import '@mattebox/player-subtitle-translation';");
  await userEvent.selectOptions($<HTMLSelectElement>('#language'), 'ca');
  expect($('#markup').textContent).toContain(
    "import subtitleTranslationWords from '@mattebox/player-subtitle-translation/locales/ca';",
  );
});

it('the diagnostics control is off by default, and its import comes with it', async () => {
  const { $, $$, bar } = await mount({ row: 'none' });
  expect($$('mbx-diagnostics', bar())).toHaveLength(0);
  expect($('#markup').textContent).not.toContain('@mattebox/player-diagnostics');
  await setChecked($('#layout-right li[data-name="diagnostics"] input'), true);
  expect($$('mbx-diagnostics', bar())).toHaveLength(1);
  expect($('#markup').textContent).toContain("import '@mattebox/player-diagnostics';");
  // A page's control, upgraded: the button carries its name.
  expect(accessibleName($('mbx-diagnostics', bar()))).toBe('Diagnostics');
  await userEvent.selectOptions($<HTMLSelectElement>('#language'), 'ca');
  await expect.poll(() => accessibleName($('mbx-diagnostics', bar()))).toBe('Diagnòstic');
  expect($('#markup').textContent).toContain(
    "import diagnosticsWords from '@mattebox/player-diagnostics/locales/ca';",
  );
});

it('a chapters track in the chooser reaches the element', async () => {
  const { $, $$, player } = await mount({ row: 'none' });
  await userEvent.click($('#open-content'));
  const entry = $$('#stream-list button').find((b) => b.textContent?.includes('Progressive mp4'));
  expect(entry).toBeDefined();
  await userEvent.click(entry as HTMLElement);
  expect(visible($('#content-dialog'))).toBe(false);
  expect(player().getAttribute('chapters')).toBe('chapters/sintel-trailer.vtt');
  expect($('#markup').textContent).toContain('chapters="chapters/sintel-trailer.vtt"');
  await expect.poll(() => $$('mattebox-player > video > track[kind="chapters"]').length).toBe(1);
});

it('a control dragged to another row lands there', async () => {
  const { $, $$, bar } = await mount({ row: 'none' });
  // The volume from the left to the seek row, by the drop the lists take.
  // The lists sit in a flag that scrolls. Both must be in view before the
  // drag: Chromium picks the source when the pointer first moves, and a
  // scroll to the target between the press and that move would put the
  // item above under the pointer.
  $('#layout-seek').scrollIntoView({ block: 'start' });
  await userEvent.dragAndDrop($('#layout-left li[data-name="volume"]'), $('#layout-seek'));
  expect($$('#layout-seek li[data-name="volume"]')).toHaveLength(1);
  expect($('mbx-volume', bar()).getAttribute('slot')).toBe('seek');
});

it('a menu dragged to Folded in settings goes inside the settings menu, and the markup follows', async () => {
  const { $, $$, bar } = await mount({ row: 'none' });
  // Separate buttons are the default: no settings menu, and nothing folded.
  expect($$('mbx-settings-menu', bar())).toHaveLength(0);
  expect($$('#layout-settings li')).toHaveLength(0);
  expect($('#markup').textContent).not.toContain('mbx-settings-menu');
  // Both lists in view before the drag, as for the rows.
  $('#layout-settings').scrollIntoView({ block: 'end' });
  await userEvent.dragAndDrop($('#layout-right li[data-name="speed"]'), $('#layout-settings'));
  expect($$('#layout-settings li[data-name="speed"]')).toHaveLength(1);
  // The drop ticks the settings button, which sits in the right side.
  expect($<HTMLInputElement>('#layout-right li[data-name="settings"] input').checked).toBe(true);
  expect($$('mbx-speed-menu', bar())).toHaveLength(1);
  expect($('mbx-settings-menu > mbx-speed-menu', bar()).parentElement?.parentElement).toBe(bar());
  expect($('#markup').textContent).toContain(
    [
      '    <mbx-settings-menu>',
      '      <mbx-speed-menu></mbx-speed-menu>',
      '    </mbx-settings-menu>',
    ].join('\n'),
  );
  expect($<HTMLSelectElement>('#setup').value).toBe('custom');
  // The one menu inside is the settings menu's one link, with the choice in force.
  const links = () =>
    [
      ...($('mbx-settings-menu', bar()).shadowRoot?.querySelectorAll('[part~="page-item"]') ?? []),
    ].map((link) => link.textContent);
  await expect.poll(links).toEqual(['Playback speedNormal']);
  // What acts on the picture stays in the bar: the list refuses it.
  $('#layout-settings').scrollIntoView({ block: 'end' });
  await userEvent.dragAndDrop($('#layout-right li[data-name="fullscreen"]'), $('#layout-settings'));
  expect($$('#layout-settings li[data-name="fullscreen"]')).toHaveLength(0);
  expect($('mbx-fullscreen-button', bar()).parentElement).toBe(bar());
});

it('the Settings menu setup folds four menus into one button, with what each menu holds', async () => {
  const { $, $$, bar } = await mount({ row: 'none' });
  await userEvent.selectOptions($<HTMLSelectElement>('#setup'), 'settings');
  const names = (list: string) => $$(`${list} li`).map((item) => item.dataset.name);
  expect(names('#layout-settings')).toEqual(['subtitles', 'audio', 'quality', 'speed']);
  expect(names('#layout-right')).not.toContain('speed');
  const settings = $('mbx-settings-menu', bar());
  expect(settings.parentElement).toBe(bar());
  expect([...settings.children].map((child) => child.localName)).toEqual([
    'mbx-subtitles-menu',
    'mbx-audio-menu',
    'mbx-quality-menu',
    'mbx-speed-menu',
  ]);
  expect(accessibleName(settings)).toBe('Settings');
  await expect.poll(() => visible(settings)).toBe(true);
  // A child of a menu inside stays inside that menu, one level deeper in the markup.
  await setChecked($('[data-screen="live-captions"]'), true);
  expect($$('mbx-settings-menu > mbx-subtitles-menu > mbx-live-captions-item')).toHaveLength(1);
  expect($('#markup').textContent).toContain(
    [
      '    <mbx-settings-menu>',
      '      <mbx-subtitles-menu>',
      '        <mbx-live-captions-item></mbx-live-captions-item>',
      '      </mbx-subtitles-menu>',
      '      <mbx-audio-menu></mbx-audio-menu>',
      '      <mbx-quality-menu></mbx-quality-menu>',
      '      <mbx-speed-menu></mbx-speed-menu>',
      '    </mbx-settings-menu>',
    ].join('\n'),
  );
  // The transcript's button folds too: it is an item of the settings menu there.
  await setChecked($('[data-screen="transcript"]'), true);
  $('#layout-settings').scrollIntoView({ block: 'end' });
  await userEvent.dragAndDrop($('#layout-right li[data-name="transcript"]'), $('#layout-settings'));
  expect($$('mbx-settings-menu > mbx-transcript-button', bar())).toHaveLength(1);
  // The drop lands where the pointer is, among the menus.
  expect($('#markup').textContent).toContain(
    '\n      <mbx-transcript-button></mbx-transcript-button>\n      <mbx-',
  );
  // Default puts the separate buttons back.
  await userEvent.selectOptions($<HTMLSelectElement>('#setup'), 'default');
  expect($$('mbx-settings-menu', bar())).toHaveLength(0);
  expect($('mbx-speed-menu', bar()).parentElement).toBe(bar());
  expect($$('#layout-settings li')).toHaveLength(0);
});

it('the media options set the attributes the element forwards or reads', async () => {
  const { $, player } = await mount({ row: 'none' });
  expect(player().getAttribute('muted')).toBe('');
  expect($('#markup').textContent).toContain('muted');
  await setChecked($('[data-flag="muted"]'), false);
  expect(player().hasAttribute('muted')).toBe(false);
  expect($('#markup').textContent).not.toContain('muted');
  await setChecked($('[data-flag="autoplay"]'), true);
  expect(player().getAttribute('autoplay')).toBe('');
  expect($('mattebox-player > video').getAttribute('autoplay')).toBe('');
  await userEvent.selectOptions($<HTMLSelectElement>('#preset'), 'hls');
  expect($('#markup').textContent).toContain('preset="hls"');
  await userEvent.selectOptions($<HTMLSelectElement>('[data-look="subtitle-size"]'), 'large');
  expect(player().getAttribute('subtitle-size')).toBe('large');
  expect($('#markup').textContent).toContain('subtitle-size="large"');
});

it('the caption fields on the side write over the picture, each as an owner of its own', async () => {
  const { $, player } = await mount({ row: 'none' });
  const layer = (): HTMLElement =>
    player().shadowRoot?.querySelector('[part~="captions"]') as HTMLElement;
  expect(visible(layer())).toBe(false);
  await userEvent.fill($('[data-layer-owner="demo"]'), 'Good evening');
  expect(player().captions.list).toEqual([{ text: 'Good evening' }]);
  expect(visible(layer())).toBe(true);
  // Over the picture, in the look the size field sets for the subtitles.
  const picture = $('mattebox-player > video').getBoundingClientRect();
  const box = layer().getBoundingClientRect();
  expect(box.top).toBeGreaterThan(picture.top);
  expect(box.bottom).toBeLessThan(picture.bottom);
  const size = (): number => Number.parseFloat(getComputedStyle(layer()).fontSize);
  expect(size()).toBe(Math.round(picture.height * 0.05));
  await userEvent.selectOptions($<HTMLSelectElement>('[data-look="subtitle-size"]'), 'xlarge');
  await expect.poll(size).toBe(Math.round(picture.height * 0.1));
  // The second owner's words go above the first's, as a notice.
  await userEvent.fill($('[data-layer-owner="demo-2"]'), 'A notice');
  expect(player().captions.list).toEqual([
    { text: 'A notice', notice: true },
    { text: 'Good evening' },
  ]);
  await userEvent.clear($('[data-layer-owner="demo"]'));
  expect(player().captions.list).toEqual([{ text: 'A notice', notice: true }]);
  await userEvent.clear($('[data-layer-owner="demo-2"]'));
  expect(visible(layer())).toBe(false);
});

it('the thumbnails and the chapters fields on the side reach the element', async () => {
  const { $, player } = await mount({ row: 'none' });
  await userEvent.fill($('#thumbnails'), 'https://example.com/thumbnails.vtt');
  await userEvent.fill($('#chapters'), 'https://example.com/chapters.vtt');
  await userEvent.tab();
  expect(player().getAttribute('thumbnails')).toBe('https://example.com/thumbnails.vtt');
  expect(player().getAttribute('chapters')).toBe('https://example.com/chapters.vtt');
  expect($('#markup').textContent).toContain('chapters="https://example.com/chapters.vtt"');
  await userEvent.clear($('#chapters'));
  await userEvent.tab();
  expect(player().hasAttribute('chapters')).toBe(false);
});

it("the cast button names the receiver the side gives, the demo's own by default", async () => {
  const { $, bar } = await mount({ row: 'none' });
  expect($<HTMLInputElement>('#cast-receiver').value).toBe('6BCED548');
  // Edited before a cast button is on the page, so the page has no reason to reload.
  await userEvent.fill($('#cast-receiver'), 'ABCD1234');
  await userEvent.tab();
  await setChecked($('#layout-right li[data-name="cast"] input'), true);
  expect($('mbx-cast-button', bar()).getAttribute('receiver')).toBe('ABCD1234');
  expect($('#markup').textContent).toContain('receiver="ABCD1234"');
});

it('the theme toggle switches rooms and remembers the choice', async () => {
  const first = await mount({ row: 'none' });
  const html = document.documentElement;
  // Headless browsers report a light system, so the button offers the dark room.
  expect(html.hasAttribute('data-theme')).toBe(false);
  expect(first.$('#theme-toggle').getAttribute('aria-label')).toMatch(/Switch to dark/);
  await userEvent.click(first.$('#theme-toggle'));
  expect(html.getAttribute('data-theme')).toBe('dark');
  expect(first.$('#theme-toggle').getAttribute('aria-label')).toMatch(/Switch to light/);
  const again = await first.remount();
  expect(html.getAttribute('data-theme')).toBe('dark');
  await userEvent.click(again.$('#theme-toggle'));
  expect(html.getAttribute('data-theme')).toBe('light');
});

it('the options are remembered across a reload', async () => {
  const first = await mount({ row: 'none' });
  await setChecked(first.$('[data-flag="autoplay"]'), true);
  await setChecked(first.$('#layout-right li[data-name="fullscreen"] input'), false);
  await userEvent.fill(first.$('[data-knob="skip-forward"]'), '15');
  await userEvent.selectOptions(first.$<HTMLSelectElement>('#language'), 'ca');
  const { $, $$, bar } = await first.remount();
  expect($<HTMLInputElement>('[data-flag="autoplay"]').checked).toBe(true);
  expect($<HTMLInputElement>('#layout-right li[data-name="fullscreen"] input').checked).toBe(false);
  expect($<HTMLInputElement>('[data-knob="skip-forward"]').value).toBe('15');
  expect($<HTMLSelectElement>('#language').value).toBe('ca');
  expect($$('mbx-skip-button', bar())[1]?.getAttribute('seconds')).toBe('15');
  expect($$('mbx-fullscreen-button', bar())).toHaveLength(0);

  // Reset forgets it all.
  await userEvent.click($('#reset-options'));
  expect($<HTMLInputElement>('[data-knob="skip-forward"]').value).toBe('10');
  expect($<HTMLInputElement>('#layout-right li[data-name="fullscreen"] input').checked).toBe(true);
  expect($<HTMLSelectElement>('#language').value).toBe('en');
  expect($$('mbx-fullscreen-button', bar())).toHaveLength(1);
});

it('the options fold by topic, count what changed, and remember what is open', async () => {
  const first = await mountPage({ row: 'none' });
  const section = (name: string) => first.$(`[data-section="${name}"]`);
  const details = (name: string) => first.$<HTMLDetailsElement>('details', section(name));
  // A first visit opens the bar's layout alone.
  expect(details('bar').open).toBe(true);
  expect(details('live-captions').open).toBe(false);
  // The count shows on the folded header too.
  const badge = first.$('.changed', section('live-captions'));
  expect(badge.hidden).toBe(true);
  await userEvent.click(first.$('summary', section('live-captions')));
  expect(details('live-captions').open).toBe(true);
  // The package's switch sits in the header and does not fold it. Off by default.
  expect(first.$$('mbx-live-captions')).toHaveLength(0);
  await userEvent.click(first.$('[data-screen="live-captions"]'));
  expect(details('live-captions').open).toBe(true);
  expect(first.$$('mbx-live-captions')).toHaveLength(1);
  // The menu leaves live captions out where they cannot work or are not needed.
  expect(first.$('mbx-live-captions').getAttribute('hide')).toBe('unavailable covered');
  expect(badge.textContent).toBe('1 changed');
  await userEvent.selectOptions(
    first.$<HTMLSelectElement>('[data-knob="live-captions-language"]'),
    'de',
  );
  await userEvent.click(first.$('[data-caption="hide-covered"]'));
  expect(first.$('mbx-live-captions').getAttribute('language')).toBe('de');
  expect(first.$('mbx-live-captions').getAttribute('hide')).toBe('unavailable');
  expect(first.$('#markup').textContent).toContain(
    '<mbx-live-captions language="de" hide="unavailable">',
  );
  expect(badge.hidden).toBe(false);
  expect(badge.textContent).toBe('3 changed');
  await userEvent.click(first.$('summary', section('bar')));
  const again = await first.remount();
  expect(again.$<HTMLDetailsElement>('[data-section="live-captions"] details').open).toBe(true);
  expect(again.$<HTMLDetailsElement>('[data-section="bar"] details').open).toBe(false);
  // Fold all, then Unfold all.
  await userEvent.click(again.$('#fold-all'));
  expect(again.$$<HTMLDetailsElement>('.section details').some((d) => d.open)).toBe(false);
  expect(again.$('#fold-all').textContent).toBe('Unfold all');
  await userEvent.click(again.$('#fold-all'));
  expect(again.$$<HTMLDetailsElement>('.section details').every((d) => d.open)).toBe(true);
});

it('the Broadcasters route lists the connectors, SRG SSR first with its units and search', async () => {
  const { $, $$ } = await mount({ row: 'none' });
  await userEvent.click($('#open-content'));
  await userEvent.click($('[data-route="connectors"]'));
  expect(visible($('#route-connectors'))).toBe(true);
  expect(visible($('#route-static'))).toBe(false);
  expect($$('#connector option').map((option) => option.textContent)).toEqual([
    'SRG SSR',
    'SVT',
    'ARD',
    '3Cat',
    'DW',
  ]);
  expect($$('#connector-unit option')).toHaveLength(5);
  expect(visible($('#connector-unit'))).toBe(true);
  expect(visible($('#connector-query'))).toBe(true);
  expect(visible($('#connector-data'))).toBe(false);
});

it('the spatial navigation switch adds the element, its import and its event to the markup', async () => {
  const { $, $$, player } = await mount({ row: 'none' });
  expect($$('mbx-spatial-nav', player())).toHaveLength(0);
  await userEvent.click($('[data-screen="spatial-nav"]'));
  const text = $('#markup').textContent ?? '';
  expect(text).toContain('<mbx-spatial-nav>');
  expect(text).toContain("import '@mattebox/player-spatial-nav'");
  expect(text).toContain("addEventListener('navigateout'");
  expect($$('mbx-spatial-nav', player())).toHaveLength(1);
  // A switch turned by hand: the composition is no longer a setup.
  expect($<HTMLSelectElement>('#setup').value).toBe('custom');
  await userEvent.selectOptions($<HTMLSelectElement>('#setup'), 'default');
  expect($('#markup').textContent).not.toContain('mbx-spatial-nav');
});

it('options saved under the TV setup, which has a page of its own now, come back as Custom', async () => {
  const first = await mount({ row: 'none' });
  const saved = JSON.parse(localStorage.getItem('mattebox.demo.options') ?? '{}');
  localStorage.setItem('mattebox.demo.options', JSON.stringify({ ...saved, setup: 'tv' }));
  const again = await first.remount();
  expect(again.$<HTMLSelectElement>('#setup').value).toBe('custom');
});

it('the side panel folds away, the page scrolls as a whole, and the choice is kept', async () => {
  const first = await mount({ row: 'none' });
  const panel = first.$('#options');
  const button = first.$('#panel-toggle');
  const wide = first.player().getBoundingClientRect().width;
  expect(visible(panel)).toBe(true);
  expect(button.getAttribute('aria-expanded')).toBe('true');
  expect(getComputedStyle(first.$('.frame')).overflowY).toBe('auto');
  await userEvent.click(button);
  expect(visible(panel)).toBe(false);
  expect(button.getAttribute('aria-expanded')).toBe('false');
  expect(button.getAttribute('aria-label')).toBe('Show the side panel');
  expect(first.player().getBoundingClientRect().width).toBeGreaterThan(wide);
  expect(getComputedStyle(first.$('.frame')).overflowY).toBe('visible');
  document.documentElement.removeAttribute('data-panel');
  // The head's script puts it back before the page draws.
  const again = await first.remount();
  expect(visible(again.$('#options'))).toBe(false);
  await userEvent.click(again.$('#panel-toggle'));
  expect(visible(again.$('#options'))).toBe(true);
});
