# Mattebox player guide

Each chapter explains one topic and ends with a working example. Read the
chapters in order the first time, then use the table.

| Chapter                                                 | Covers                                                                                                       |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| [01 Getting started](01-getting-started.md)             | Install, the element, the core, the engine as a peer                                                         |
| [02 Handlers](02-handlers.md)                           | The chain, the two handlers, native HLS, type inference, fallthrough                                         |
| [03 The element](03-the-element.md)                     | Attributes, properties, events, native HLS in Safari, the controls, styling                                  |
| [04 CDN](04-cdn.md)                                     | Script tags, the engine bundle first, pinning                                                                |
| [05 Diagnostics](05-diagnostics.md)                     | The stats panel, the charts, the browser, the report                                                         |
| [06 TV](06-tv.md)                                       | Spatial navigation with a remote, seek preview, Tizen and webOS key codes, gamepads                          |
| [07 Playlist](07-playlist.md)                           | `<mbx-playlist>` and `createPlaylist`, advance, repeat, shuffle, preload, the up next card                   |
| [08 Preferences](08-preferences.md)                     | Volume, tracks, rate and quality kept in localStorage, `preferences()`, custom keys                          |
| [09 Connectors](09-connectors.md)                       | The `Connector` interface, `createPlayer` and `define()`, load by id or by data, `preload()`, error codes    |
| [10 Localization (i18n)](10-languages.md)               | The shipped locales, `addLocale`, the label resolution order, `message()`                                    |
| [11 Blocks and markers](11-blocks-and-markers.md)       | `player.markers` for credits and blocked ranges, `player.block()` for a geoblock or an age restriction       |
| [12 Fallback and versions](12-fallback-and-versions.md) | Source fallback in order, video versions such as sign language with `<mbx-video-track>`                      |
| [13 Trackers](13-trackers.md)                           | The `Tracker` interface, `player.trackers`, `sessionId()` and `deviceId()`                                   |
| [14 Ads](14-ads.md)                                     | HLS interstitials, DASH alternative MPD, SCTE-35, VAST and VMAP, the ad controls, the beacons and the events |
| [15 Live captions](15-live-captions.md)                 | Captions generated from the audio by the browser's speech recognition (Web Speech API)                       |
| [16 360° video](16-360-video.md)                        | Equirectangular 360° and 180° video with WebGL, frame packing, device orientation, WebXR                     |
| [17 Transcript](17-transcript.md)                       | The cues of a subtitle track as a list, the search, a custom search function, blocked ranges                 |
| [18 Subtitle translation](18-subtitle-translation.md)   | Subtitles translated on the device with the browser's Translator API                                         |

The [architecture document](../architecture.md) lists the packages and the
rules between them.
