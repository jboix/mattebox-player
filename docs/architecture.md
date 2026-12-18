# Architecture

The Mattebox player is nine packages over the `mattebox` engine. This
document lists what each package owns and the rules between the packages.
The [guide](guide/README.md) explains how to use them.

## The packages

| Package                                 | Owns                                                                                                                                                                          | Imports                                                      |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `@mattebox/player-core`                 | Source resolution and connectors, the handler chain, the two handlers, the errors                                                                                             | The engine (peer)                                            |
| `@mattebox/player`                      | `<mattebox-player>`, the controls over the engine's namespaces                                                                                                                | The core, the engine (peer)                                  |
| `@mattebox/player-diagnostics`          | `<mbx-diagnostics>`, the stats, the charts, the browser's support and the report                                                                                              | The player (peer, types only), the engine (peer)             |
| `@mattebox/player-cast`                 | `<mbx-cast-button>`, Chromecast over Google's sender SDK                                                                                                                      | The player (peer, types only), the engine (peer)             |
| `@mattebox/player-spatial-nav`          | `<mbx-spatial-nav>`, focus moved by a remote, the TV key codes, Back                                                                                                          | The player (peer, types only)                                |
| `@mattebox/player-playlist`             | The playlist, its controls and the up next card                                                                                                                               | The player (peer, types only)                                |
| `@mattebox/player-preferences`          | `<mbx-preferences>` and the store of the viewer's preferences                                                                                                                 | The player (peer, types only), the engine (peer)             |
| `@mattebox/player-ads`                  | The ads of each player, VAST and VMAP, the beacons, the three ad elements                                                                                                     | The player (peer, types only), the engine (peer)             |
| `@mattebox/player-live-captions`        | `<mbx-live-captions>`, the captions the browser's speech recognition generates from the video's audio, and `<mbx-live-captions-item>`, their item in the subtitles menu       | The player (peer, types only), the engine (peer, types only) |
| `@mattebox/player-subtitle-translation` | `<mbx-subtitle-translation>`, the subtitles translated by the browser into a language the stream lacks, and `<mbx-subtitle-translation-items>`, its row in the subtitles menu | The player (peer, types only), the engine (peer, types only) |
| `@mattebox/player-360`                  | `<mbx-360>`, a 360° picture drawn on the inside of a sphere with WebGL                                                                                                        | The player (peer, types only), the engine (peer, types only) |
| `@mattebox/player-transcript`           | `<mbx-transcript>`, the subtitles of a programme as a list of lines with a search                                                                                             | The player (peer), the engine (peer)                         |

The packages follow four rules:

- The core never imports the UI. A page with its own UI takes the core alone.
- The UI never asks the engine which source to play. It asks the core.
- The video stays native. No package forwards or wraps an `HTMLMediaElement` member.
- The diagnostics element uses the player's public types only, like a control of the page's own. The player never imports it.

## The core

The core has three concepts, in `packages/core/src/types.ts`.

| Concept   | What it is                                                                                                                                                        |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Source`  | A URL and, when known, a MIME type                                                                                                                                |
| `Handler` | A name, a `canHandle` that answers like `canPlayType`, an optional `prefers` that moves it first, and a `handle` that returns a session                           |
| `Session` | The name of the handler that plays the source, the engine that feeds the video (null for a native session), the DRM attachment of a native session, and `dispose` |

`createPlayer(video, { handlers })` returns one `Player` per video. `load`
reads the type from the URL's extension when none is given. It then asks
the handlers in order. The first handler with a non-empty `canHandle` plays
the source.

The order of the handlers is the page's policy. A `probably` from a later
handler does not win over a `maybe` from an earlier handler. A handler that
`prefers` the source is asked first. The element's native handler prefers
HLS on Apple's WebKit.

The core ships two handlers:

| Handler    | `canHandle`                                                                                 | `handle`                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `mattebox` | Returns `engine.accepts(type)`. Returns empty without `MediaSource` or `ManagedMediaSource` | Attaches the engine and calls `load(url, { mimeType })`. `dispose` unloads and detaches                      |
| `native`   | Returns `video.canPlayType(type)`                                                           | Disposes whatever holds the video, attaches the engine's DRM with `attachEme` when given, then assigns `src` |

The engine can report `MANIFEST_UNSUPPORTED` after the mattebox handler
took the source. The core then disposes the session and asks the next
handler. Any other fatal error is the session's error.

## The element

`<mattebox-player>` creates a real `<video>` as a child in light DOM, so
the page can reach it. It draws its error surface in shadow DOM. The video
shows its native controls by default.

The player also draws the caption layer in shadow DOM: the text a package
or the page gives through `player.captions`, by owner. The size, the
background and the place above the bar are written there once, and agree
with the native cues. Live captions, the 360° view and the notices of the
subtitle translation write through it.
The stream's own subtitles stay native cues.

The controls are custom elements placed inside the player, next to the
video. Under `controls="custom"` the bar and the screens show over the
picture. The player appends nothing in any mode: `native` is the video with
the browser's controls and nothing else, and `none` hides every child but
the video.

Each control finds the nearest player above it, or the one its `for`
attribute names when the page places it outside the player. It reads `video`, `engine`,
`player` and `error` from the player, and listens to `sourcechange`. It
uses nothing else. A page's own element inside the bar is a control in the
same way.

Each control tests for its namespace on `session.engine`, and hides for a
native session. The audio and subtitles menus read the video's own track
lists in a native session, and the DRM badge reads `session.eme`. The player reflects its state as attributes on itself. A
control takes its parameters and its labels as attributes, and its icon
through a slot.

A label the page did not set comes from the player's locale:
`player.message(id)`, from the locales a page registered with
`MatteboxPlayerElement.addLocale`. The registry is one per page, inside the
player. Each package ships its own locales as `locales/<language>` entries, so
the extensions need no runtime import of the player. A control renders again
on `localechange`.

A menu draws what its children add. An element inside a menu with a
`menuAddition()` method adds items to the menu's main list, and lists,
links and actions after it. It dispatches `menuchange` when its answer
changes. The seven menus share this through `MenuElement`. The player's
menus know no package: live captions and the translated subtitles reach the
subtitles menu as elements of their own packages, placed inside it by the
page.

A menu is a child of a menu in the same way. Inside another menu, a menu
adds one link: its name, its glyph and its choice, with its own entries as
the link's page. `<mbx-settings-menu>` is the menu with no list of its own,
which holds the others. The button of a panel, from the transcript or the
playlist package, adds one action there.

| Control                                                               | What it reads                                                                                           |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `mbx-quality-menu`                                                    | `engine.quality`, and the player's `saver` attribute for the level of the data saver                    |
| `mbx-audio-menu`, `mbx-subtitles-menu`                                | `engine.tracks`, or `video.audioTracks` and `video.textTracks` in a native session                      |
| `mbx-video-menu`                                                      | `engine.tracks`, or `video.videoTracks` in a native session, and the player's `videoSources`            |
| `mbx-live-button`, `mbx-seek-bar`, `mbx-current-time`, `mbx-duration` | `engine.live`, `engine.pdt`                                                                             |
| `mbx-drm-badge`                                                       | `engine.drm`, or `session.eme.drm` in a native session                                                  |
| `mbx-seek-bar`                                                        | `engine.thumbnails`                                                                                     |
| `mbx-seek-bar`, `mbx-chapters-menu`                                   | The chapters track of the video. No namespace                                                           |
| `mbx-diagnostics`                                                     | `engine.stats`, `engine.quality`, `engine.tracks`, `engine.capabilities()`, `engine.live`, `engine.drm` |
| `mbx-airplay-button`                                                  | The WebKit AirPlay API of the video. No namespace                                                       |
| `mbx-cast-button` (`@mattebox/player-cast`)                           | The Cast sender SDK on the page, and `player.cast()` for the handoff. No namespace                      |
| `mbx-error-screen`, the error surface                                 | The `error` event of the core                                                                           |
| `mbx-title`, `mbx-spinner`                                            | The events of the video. No namespace                                                                   |

## Builds

Every package has the same builds as the engine:

- Modern ESM under `dist/`, from Rolldown, with the declarations from `tsc`.
- ES2015 ESM under `dist/es2015/`, from Rolldown. This is the default export condition.
- A minified IIFE under `dist/cdn/`, for the element, the diagnostics, the cast and the TV navigation.

The CSS of the player, the cast and the diagnostics is in `.css` files, one
per element. Every build inlines each one into the module that imports it,
minified by Lightning CSS for Chromium 76, so the published JavaScript
carries no CSS import.

The IIFE globals are `matteboxPlayer`, `matteboxPlayerDiagnostics`,
`matteboxPlayerCast` and `matteboxPlayerSpatialNav`.

The player's CDN bundle contains the core and reads the engine from the
`mattebox` global. The page picks the engine bundle, and with it the size
of the engine.

## Deliverables

The player was built in five deliverables:

1. The workspace with both packages, and every gate passing on an empty core.
2. The core with the two handlers and the fallthrough, tested in three browsers.
3. The element with native controls and the menus over the engine's namespaces, with its tests.
4. The demo page, which plays every kind of source and shows which handler played each one.
5. The engine gaps: a list of every place where the engine's API forced a workaround in the player, ordered by cost.

Later work added:

- Custom controls, first as one fixed bar and then, in v3, as the elements above. Guide chapter 03 covers them.
- The chapters and the diagnostics. Guide chapter 05 covers the diagnostics.
- Three findings from the theme editor, a repository of its own (`mattebox-player-editor`): an element for the time left, a bar that collapses its buttons by priority, and a black box that centres and contains the picture outside fullscreen too.
