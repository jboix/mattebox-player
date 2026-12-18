# 18 Subtitle translation

`@mattebox/player-subtitle-translation` translates the subtitle track that
shows into another language. It uses the browser's
[Translator API](https://developer.mozilla.org/en-US/docs/Web/API/Translator),
which runs on the device. The page sends no subtitle text to a server.

## Elements

```html
<mattebox-player src="https://example.com/vod/master.m3u8" controls="custom">
  <mbx-subtitle-translation></mbx-subtitle-translation>
  <mbx-control-bar>
    <mbx-subtitles-menu>
      <mbx-subtitle-translation-items></mbx-subtitle-translation-items>
    </mbx-subtitles-menu>
  </mbx-control-bar>
</mattebox-player>

<script type="module">
  import '@mattebox/player';
  import '@mattebox/player-subtitle-translation';
</script>
```

| Element                          | What it does                                                                                                     |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `mbx-subtitle-translation`       | Translates the cues of the showing track and lists the target languages. Place it as a child of the player       |
| `mbx-subtitle-translation-items` | Adds the Translate row to the subtitles menu. Place it inside `mbx-subtitles-menu`. It adds no button to the bar |

The package needs both elements. Without
`mbx-subtitle-translation-items`, the menu has no Translate row, and a
translation starts only when you set `subtitle-translation` on the player.

## Subtitles menu row

The menu shows one Translate row after the tracks while the showing track
can be translated. The row's label contains the language of that track.

| Row                              | State                                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| Translate from English, Off      | The English track shows untranslated                                                    |
| Translate from English, Français | The English track shows, translated into French                                         |
| No row                           | No translatable track shows: Off, live captions, or in-band captions (CEA-608, CEA-708) |

The row opens a page with three lists:

1. Original, which turns the translation off.
2. The viewer's browser languages that the stream has no subtitles in.
3. The other target languages, sorted by name.

- The track stays checked in the menu while it is translated.
- Choosing another track, Off or Live captions turns the translation off.
- The element never selects a track. With subtitles off, the menu has no
  Translate row.

When a translation starts, the element shows the notice "Translated
automatically by your browser" over the video for five seconds. The
notices go to `player.captions` under the owner name
`subtitle-translation`. The player draws them in the look of the
subtitles, and the subtitles rest above them
([chapter 03](03-the-element.md#text-over-the-picture-playercaptions)).
The element has no box and no part of its own.

## Player attributes

`<mbx-subtitle-translation>` sets four attributes on the player.
`<mbx-subtitle-translation-items>` reads them and writes
`subtitle-translation`.

| Attribute                        | Value                                                                                           |
| -------------------------------- | ----------------------------------------------------------------------------------------------- |
| `subtitle-translation`           | `off`, or the target language tag, such as `fr`. Set it yourself to start or stop a translation |
| `subtitle-translation-source`    | The language tag of the showing track, which is the source language                             |
| `subtitle-translation-languages` | The target languages on offer, separated by spaces                                              |
| `subtitle-translation-progress`  | The download progress of the chosen language, from 0 to 100. Present only during the download   |

The four attributes are present only while both of these hold:

- The browser has the Translator API.
- A subtitle track with a language shows.

## Cue translation

The element translates the cues of the showing subtitle track, in place.
It adds no text track.

- It translates from the playhead to one minute ahead, one cue at a time.
- A cue that is not translated in time shows its original text.
- Turning the translation off restores the original text of every cue.
- The cues are still the browser's `VTTCue` objects. `subtitle-size`,
  `subtitle-background` and the position above the bar apply as for any
  subtitle (chapter 03).

| Cue content                              | Translation                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------------------- |
| Several lines                            | The lines are joined and translated as one sentence, then split near the middle |
| Lines that each start with a dash        | Each line is translated separately: one speaker per line                        |
| Tags, such as `<c.yellow>` or `<v Anna>` | The tags are removed. Italics around the whole cue are kept                     |
| Music notes or punctuation only          | Not translated                                                                  |

## Target language at a source change

The element keeps the target language when the source changes. It applies
the language to the first translatable track that shows on the new source.

| The new source                               | Result                                                          |
| -------------------------------------------- | --------------------------------------------------------------- |
| Shows a track in another language            | The track is translated into the target language                |
| Has its own subtitles in the target language | No translation. The target language is not offered              |
| Shows no subtitles                           | No translation. The target language is kept until a track shows |

The element drops the kept language when the viewer chooses a track, Off
or Original in the menu.

## Element attributes

| Attribute                                       | On                               | What it does                                                                                    |
| ----------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------- |
| `languages`                                     | `mbx-subtitle-translation`       | The target languages to offer, separated by spaces. See [Target languages](#target-languages)   |
| `unavailable`                                   | `mbx-subtitle-translation`       | Set by the element: `browser` where the browser has no Translator API                           |
| `label-*`                                       | `mbx-subtitle-translation`       | The notices: `label-preparing`, `label-note`, `label-language`, `label-download`, `label-error` |
| `label`                                         | `mbx-subtitle-translation-items` | The row's label. `{language}` is replaced by the name of the source language                    |
| `label-off`                                     | `mbx-subtitle-translation-items` | The row's value while the translation is off                                                    |
| `label-original`                                | `mbx-subtitle-translation-items` | The first item of the page                                                                      |
| `label-your-languages`, `label-other-languages` | `mbx-subtitle-translation-items` | The headings of the two language lists                                                          |

## Target languages

The Translator API has no method that lists its languages. The element
starts from the list in
[Chrome's documentation](https://developer.chrome.com/docs/ai/translator-api)
and checks each language pair with
[`Translator.availability()`](https://developer.mozilla.org/en-US/docs/Web/API/Translator/availability_static).
It offers only the pairs the browser supports.

`languages` replaces the list:

```html
<mbx-subtitle-translation languages="de es fr it"></mbx-subtitle-translation>
```

- The element never offers the source language.
- The element never offers a language the stream has subtitles in.
- A language tag is reduced to its language subtag: `deu` and `de-CH`
  become `de`.
- Traditional Chinese, `zh-TW` or `zh-Hant`, becomes `zh-Hant`.

## Language pack download

The browser downloads a language pack the first time a language pair is
used.

- The element shows "Preparing the translation" with the percentage.
- The Translate row shows the same percentage.
- The subtitles show untranslated during the download.
- The browser starts a download only after a user activation, such as a
  click. A target language kept from another source starts without a
  click only where the browser allows it.
- `Translator.availability()` reports a pack as not downloaded until your
  page has used it. A page cannot list the packs a device holds.

## Browser support and limits

- Chrome 138 and Edge 148 have the Translator API, on desktop only. In
  other browsers the menu has no Translate row.
- In an `<iframe>` from another origin, the API needs
  `allow="translator"` on the `<iframe>`.
- A sentence split across two cues is translated as two separate texts.
- In-band captions (CEA-608 and CEA-708) are not translated.
- Image subtitles (IMSC1 image profile) are not translated.
- The browser's native caption menu and the transcript panel (chapter 17)
  show the original text.

## Localization

The package ships its labels in the same languages as the player. Register
them with the player's:

```js
import { MatteboxPlayerElement } from '@mattebox/player';
import fr from '@mattebox/player/locales/fr';
import translationFr from '@mattebox/player-subtitle-translation/locales/fr';

MatteboxPlayerElement.addLocale('fr', fr, translationFr);
```

The message ids are in the `SubtitleTranslationMessages` type. See
[chapter 10](10-languages.md).
