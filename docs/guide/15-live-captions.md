# 15 Live captions

`@mattebox/player-live-captions` generates captions from the video's audio
and draws them over the video. It uses the browser's speech recognition
([Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API)),
which runs on the device. The browser sends the audio to a server only
when you set `cloud`.

## Elements

```html
<mattebox-player src="https://example.com/vod/master.m3u8" controls="custom">
  <mbx-live-captions></mbx-live-captions>
  <mbx-control-bar>
    <mbx-subtitles-menu>
      <mbx-live-captions-item></mbx-live-captions-item>
    </mbx-subtitles-menu>
  </mbx-control-bar>
</mattebox-player>

<script type="module">
  import '@mattebox/player';
  import '@mattebox/player-live-captions';
</script>
```

| Element                  | What it does                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------- |
| `mbx-live-captions`      | Runs the speech recognition and draws the captions over the video. Place it as a child of the player |
| `mbx-live-captions-item` | Adds the Live captions item to the subtitles menu, after Off. Place it inside `mbx-subtitles-menu`   |

The package needs both elements. Without `mbx-live-captions-item`, the
menu has no Live captions item, and live captions start only when you set
`live-captions="on"` on the player.

The menu item has a badge with the label "Generated automatically from
speech".

## Caption rendering

The captions are roll-up captions:

- Two lines at most, five words per line, the newest line at the bottom.
- A full line does not change again. Only the last line changes while the
  recognizer revises its interim result.
- The captions clear after six seconds without speech.

The element draws nothing itself. It writes the captions through
`player.captions`, under the owner name `live-captions`, and the player
draws them
([chapter 03](03-the-element.md#text-over-the-picture-playercaptions)):

- The captions sit above the control bar while it shows. When the bar
  hides, they rest one line above the picture's bottom edge, as subtitles
  do.
- `subtitle-size` and `subtitle-background` on the player apply, as for
  subtitles.
- A notice, such as "Preparing live captions", shows in italics.
- The page styles the text through the player's parts:
  `mattebox-player::part(caption-text)`.

## The live-captions attribute

`<mbx-live-captions>` sets `live-captions` on the player where the browser
can recognize speech from the video.

| Value    | Meaning                                                                        |
| -------- | ------------------------------------------------------------------------------ |
| (absent) | Not available: no element, no browser support, or hidden by `hide` (see below) |
| `off`    | Available and off                                                              |
| `on`     | On. Set it yourself to turn live captions on                                   |

Choosing Live captions in the subtitles menu deselects the subtitle track.
Choosing a subtitle track or Off turns live captions off.

## The live-captions-language attribute

While live captions run, the player has `live-captions-language`, such as
`live-captions-language="de"`. It is the spoken language they were turned
on for. The attribute stays on the player when the source changes:

| The new source                                        | Result                           |
| ----------------------------------------------------- | -------------------------------- |
| Has subtitles in that language                        | The subtitle track shows instead |
| Has no such subtitles, and its audio in that language | Live captions turn on            |
| Has its audio in another language                     | Live captions turn off           |

- Choosing Off in the menu removes `live-captions-language`.
- Live captions turn on without a click only when the device already has
  the language pack. See
  [Language pack download](#language-pack-download).
- Set `live-captions-language` yourself to request live captions in a
  language on the next source.
- `<mbx-preferences>` writes the attribute to restore the choice on the
  next visit (chapter 08). The two packages do not import each other.

## Attributes

| Attribute                  | On                       | What it does                                                                                                                                                    |
| -------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `language`                 | `mbx-live-captions`      | The spoken language. It overrides the audio track's language. See [Spoken language](#spoken-language)                                                           |
| `cloud`                    | `mbx-live-captions`      | Allows the browser to send the audio to a server when the device cannot recognize the language                                                                  |
| `hide`                     | `mbx-live-captions`      | Removes the menu item in the states it lists: `unavailable`, `covered` or both. See [The unavailable attribute and event](#the-unavailable-attribute-and-event) |
| `live-captions-language`   | the player               | The language to run live captions in. See [The live-captions-language attribute](#the-live-captions-language-attribute)                                         |
| `label-*`                  | `mbx-live-captions`      | The notices: `label-preparing`, `label-language`, `label-download`, `label-source`, `label-error`                                                               |
| `label`, `label-generated` | `mbx-live-captions-item` | `label` is the item's label, and `label-generated` is the label of its badge                                                                                    |

## Spoken language

The element picks the spoken language in this order:

1. Its `language` attribute.
2. The playing audio track's language, as the stream labels it. A new audio
   track restarts recognition in its language.
3. The page's `<html lang>`.
4. The viewer's browser language.

- The element waits for the engine to report the active audio track
  before it uses steps 3 and 4.
- A three-letter code, such as `deu` or `ger`, is converted to its
  two-letter code, `de`.

The set of recognized languages depends on the browser and on the device.
No list is published. The element checks each language with
[`SpeechRecognition.available()`](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition).

## The unavailable attribute and event

The element sets `unavailable` on itself when live captions cannot or
should not run. It also fires an `unavailable` event, which bubbles to the
player. `event.detail.reason` is the same value.

| `unavailable` | Why                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------- |
| `browser`     | The browser has no speech recognition on a media track. The menu never has the item                 |
| `language`    | The browser cannot recognize the spoken language. Set `language` if it is wrong, or set `cloud`     |
| `source`      | The browser cannot capture the audio: cross-origin media without `crossorigin` and CORS headers     |
| `covered`     | The source has subtitles in the spoken language. Live captions still run if the viewer chooses them |

By default, the menu has the Live captions item wherever the browser
supports it. If the viewer chooses it under `language` or `source`, the
element shows a notice with the reason and turns live captions off. `hide`
removes the item instead:

| `hide`                | The menu has no Live captions item                    |
| --------------------- | ----------------------------------------------------- |
| `unavailable`         | While they cannot work: `language` or `source`        |
| `covered`             | While the source has subtitles in the spoken language |
| `unavailable covered` | In both cases                                         |

```js
player.addEventListener('unavailable', (event) => {
  console.warn('Live captions should not run here:', event.detail.reason);
});
```

## The transcript event

`<mbx-live-captions>` fires a `transcript` event for each final result of
the recognizer. It bubbles to the player.

```js
player.addEventListener('transcript', (event) => {
  console.log(event.detail.time, event.detail.text);
});
```

| `detail` | Value                                                                                 |
| -------- | ------------------------------------------------------------------------------------- |
| `text`   | The recognized text                                                                   |
| `time`   | The media time, in seconds, when the result became final. It is later than the speech |

## Language pack download

The browser downloads a language pack the first time a language is used.

- The element shows the notice "Preparing live captions" during the
  download.
- The browser starts a download only after a user activation, such as a
  click. Live captions therefore do not turn on without a click the first
  time.

## Browser support and limits

- Chrome is the only browser that recognizes speech from a media track
  today. In other browsers the menu has no Live captions item.
- The element reads the audio with `HTMLMediaElement.captureStream()`.
  Playback is not affected, and a muted video still gets captions.
- Cross-origin media needs `crossorigin` on the player and CORS headers.
  Without them the browser blocks the capture, and `unavailable` is
  `source`.
- A stream with DRM gives no audio to `captureStream()`, so it gets no
  captions.
- The captions lag the speech by the recognition time.
- The captions are not text track cues. A seek clears them, and a seek
  back does not show them again.

## Localization

The package ships its labels in the same languages as the player. Register
them with the player's:

```js
import { MatteboxPlayerElement } from '@mattebox/player';
import fr from '@mattebox/player/locales/fr';
import liveFr from '@mattebox/player-live-captions/locales/fr';

MatteboxPlayerElement.addLocale('fr', fr, liveFr);
```

The message ids are in the `LiveCaptionsMessages` type. See
[chapter 10](10-languages.md).
