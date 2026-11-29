# 18 Subtitle translation

`@mattebox/player-subtitle-translation` shows the subtitles in a language
the stream does not have. The browser's
[Translator API](https://developer.mozilla.org/en-US/docs/Web/API/Translator)
translates them on the device: no text leaves it.

## The element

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

| Element                          | What it does                                                                                                         |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `mbx-subtitle-translation`       | Translates the subtitles that show and says which languages it offers. Place it inside the player, next to the video |
| `mbx-subtitle-translation-items` | The row that offers them. Place it inside `mbx-subtitles-menu`. The bar gains no button                              |

The package needs both elements. Without the second, the menu offers no
language, and a translation starts only when you set
`subtitle-translation` yourself.

## In the menu

The translation belongs to the subtitle track that shows. While that track
can be translated, the menu has one more row after the tracks. The row
names the track's language.

| The viewer sees                  | What it means                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| Translate from English, Off      | English subtitles show, in their own words                                                 |
| Translate from English, Français | English subtitles show, translated into French                                             |
| No row                           | Nothing that can be translated shows: Off, live captions, or captions carried in the video |

The row opens a page. Original comes first, then the viewer's browser
languages that the stream lacks, then the other languages by name.

- The track stays checked while it is translated.
- Choosing a track, Off or Live captions in the menu turns the translation
  off. A row of the menu shows as it is written.
- The element never shows a track itself. With the subtitles off, there is
  nothing to translate, and the menu has no row.

When the translated subtitles start, the element shows "Translated
automatically by your browser" over the picture for five seconds.

## How the player knows

`<mbx-subtitle-translation>` sets four attributes on the player.
`<mbx-subtitle-translation-items>` reads them, and writes the first.

| Attribute                        | Value                                                                                                                              |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `subtitle-translation`           | Absent while no track that can be translated shows, `off`, or the language translated into. Set it yourself to start a translation |
| `subtitle-translation-source`    | The language of the track that shows, which is translated from                                                                     |
| `subtitle-translation-languages` | The languages to translate into, separated by spaces                                                                               |
| `subtitle-translation-progress`  | The download of the chosen language, from 0 to 100, while it runs                                                                  |

The translation is offered where the browser has the Translator API, while
a subtitle track with a language shows. The four attributes are absent the
rest of the time.

## The words that show

The element translates the subtitle track that shows. With no track
showing, it translates nothing.

Each cue gets its translation before it shows: the element works from the
playhead to a minute ahead, one cue at a time. A cue it did not reach in
time shows its own words. Turning the translation off gives every cue its
own words back.

The cues stay the browser's own. The size, the background and the place
above the bar are the ones of any subtitle (chapter 03).

| In the cue                               | What is translated                                               |
| ---------------------------------------- | ---------------------------------------------------------------- |
| Several lines                            | One sentence. A long translation is broken again near its middle |
| Lines that each start with a dash        | Each line by itself: one speaker per line                        |
| Tags, such as `<c.yellow>` or `<v Anna>` | The words without them. Italics around the whole cue are kept    |
| Music notes or punctuation alone         | Nothing. The cue stays as it is                                  |

## From one source to the next

The element keeps the language the viewer chose from one source to the
next. The first track of the next source that shows gets it:

| The next source                   | What happens                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------- |
| Shows a track in another language | The track is translated into the language                                    |
| Has subtitles in that language    | Nothing. The language is not offered, because a person wrote those subtitles |
| Shows no subtitles                | Nothing. The language is kept until a track shows                            |

The viewer's own choice of a track, of Off or of Original forgets the
language.

## Attributes

| Attribute     | On                               | What it does                                                                                                                                                                                                                                             |
| ------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `languages`   | `mbx-subtitle-translation`       | The languages to offer, separated by spaces. See [The languages](#the-languages)                                                                                                                                                                         |
| `unavailable` | `mbx-subtitle-translation`       | Set by the element: `browser` where the browser has no Translator API                                                                                                                                                                                    |
| `label-*`     | `mbx-subtitle-translation`       | `label-preparing`, `label-note`, `label-language`, `label-download`, `label-error`: the notices                                                                                                                                                          |
| `label-*`     | `mbx-subtitle-translation-items` | `label` names the row, with `{language}` where the track's language goes. `label-off` is the row's end while nothing is translated, `label-original` names the page's first item, and `label-your-languages`, `label-other-languages` name its two lists |

## The languages

The API has no call that lists its languages. The element starts from the
list in
[Chrome's documentation](https://developer.chrome.com/docs/ai/translator-api),
and asks the browser about each one with
[`Translator.availability()`](https://developer.mozilla.org/en-US/docs/Web/API/Translator/availability_static).
A language the browser lacks is not offered.

`languages` replaces the list:

```html
<mbx-subtitle-translation languages="de es fr it"></mbx-subtitle-translation>
```

The element never offers the language of the subtitles it translates, or a
language the stream has subtitles in.

A stream's tag becomes the language alone: `deu` and `de-CH` are `de`.
Chinese in the traditional script, `zh-TW` or `zh-Hant`, is `zh-Hant`.

## The first time

The first time a viewer chooses a language, the browser downloads it. The
element shows "Preparing the translation" with the percentage, and the
menu shows the percentage at the end of its row. The subtitles keep their
own words meanwhile.

The download needs the viewer's click. A language kept from another source
starts by itself only where the browser allows it without one.

The browser reports every language as not downloaded until your page has
used it. A page cannot read which languages a device holds.

## Limits

- Chrome 138 and Edge 148 have the Translator API, on a desktop. Elsewhere
  the menu shows no row.
- A sentence split across two cues is translated in two halves.
- Captions carried in the video (CEA-608 and CEA-708) are not translated:
  their words roll up one by one.
- Subtitles drawn as images have no words to translate.
- The browser's own caption menu and the transcript panel (chapter 17)
  show the stream's own words.
- In a frame from another origin, the API needs
  `allow="translator"` on the `<iframe>`.

## Languages

The package's words come in the same languages as the player's. Load them
with the player's:

```js
import { MatteboxPlayerElement } from '@mattebox/player';
import fr from '@mattebox/player/locales/fr';
import translationFr from '@mattebox/player-subtitle-translation/locales/fr';

MatteboxPlayerElement.addLocale('fr', fr, translationFr);
```
