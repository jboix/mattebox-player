/**
 * @mattebox/player: the <mattebox-player> custom element and every control
 * that goes inside it. Importing this module registers them all; that is
 * the package's one side effect. A page that wants only some takes
 * `@mattebox/player/element` and the `@mattebox/player/elements/*` entries.
 */
import type { MatteboxPlayerElement } from './element-entry.js';
import type { MbxAirplayButton } from './entries/airplay-button.js';
import type { MbxAudioMenu } from './entries/audio-menu.js';
import type { MbxCasting } from './entries/casting.js';
import type { MbxChaptersMenu } from './entries/chapters-menu.js';
import type { MbxControlBar } from './entries/control-bar.js';
import type { MbxCurrentTime } from './entries/current-time.js';
import type { MbxDrmBadge } from './entries/drm-badge.js';
import type { MbxDuration } from './entries/duration.js';
import type { MbxErrorScreen } from './entries/error-screen.js';
import type { MbxFullscreenButton } from './entries/fullscreen-button.js';
import type { MbxLiveButton } from './entries/live-button.js';
import type { MbxMarkerButton } from './entries/marker-button.js';
import type { MbxMuteButton } from './entries/mute-button.js';
import type { MbxPipButton } from './entries/pip-button.js';
import type { MbxPlayButton } from './entries/play-button.js';
import type { MbxQualityMenu } from './entries/quality-menu.js';
import type { MbxRemainingTime } from './entries/remaining-time.js';
import type { MbxScanButton } from './entries/scan-button.js';
import type { MbxSeekBar } from './entries/seek-bar.js';
import type { MbxSettingsMenu } from './entries/settings-menu.js';
import type { MbxSkipButton } from './entries/skip-button.js';
import type { MbxSpacer } from './entries/spacer.js';
import type { MbxSpeedMenu } from './entries/speed-menu.js';
import type { MbxSpinner } from './entries/spinner.js';
import type { MbxStartButton } from './entries/start-button.js';
import type { MbxSubtitlesMenu } from './entries/subtitles-menu.js';
import type { MbxTitle } from './entries/title.js';
import type { MbxVideoMenu } from './entries/video-menu.js';
import type { MbxVolume } from './entries/volume.js';
import type { MbxVolumeSlider } from './entries/volume-slider.js';

export type {
  Connector,
  ConnectorSource,
  FramePacking,
  Programme,
  ProgrammeMetadata,
  ProgrammeSource,
  Projection,
  Resolution,
  Source,
  SourceDrm,
} from '@mattebox/player-core';
export type { BreakMark, BreakMarks } from './controls/breaks.js';
export type { Caption, Captions } from './controls/captions.js';
export type { Marker, Markers } from './controls/markers.js';
export type { DataSaver, SaverLevel } from './controls/saver.js';
export type { Spot, Spots } from './controls/spots.js';
export type { MatteboxPlayerOptions } from './element-entry.js';
export { MatteboxPlayerElement } from './element-entry.js';
export { MbxAirplayButton } from './entries/airplay-button.js';
export { MbxAudioMenu } from './entries/audio-menu.js';
export { MbxCasting } from './entries/casting.js';
export { MbxChaptersMenu } from './entries/chapters-menu.js';
export { MbxControlBar } from './entries/control-bar.js';
export { MbxCurrentTime } from './entries/current-time.js';
export { MbxDrmBadge } from './entries/drm-badge.js';
export { MbxDuration } from './entries/duration.js';
export { MbxErrorScreen } from './entries/error-screen.js';
export { MbxFullscreenButton } from './entries/fullscreen-button.js';
export { MbxLiveButton } from './entries/live-button.js';
export { MbxMarkerButton } from './entries/marker-button.js';
export { MbxMuteButton } from './entries/mute-button.js';
export { MbxPipButton } from './entries/pip-button.js';
export { MbxPlayButton } from './entries/play-button.js';
export { MbxQualityMenu } from './entries/quality-menu.js';
export { MbxRemainingTime } from './entries/remaining-time.js';
export { MbxScanButton } from './entries/scan-button.js';
export { MbxSeekBar } from './entries/seek-bar.js';
export { MbxSettingsMenu } from './entries/settings-menu.js';
export { MbxSkipButton } from './entries/skip-button.js';
export { MbxSpacer } from './entries/spacer.js';
export { MbxSpeedMenu } from './entries/speed-menu.js';
export { MbxSpinner } from './entries/spinner.js';
export { MbxStartButton } from './entries/start-button.js';
export { MbxSubtitlesMenu } from './entries/subtitles-menu.js';
export { MbxTitle } from './entries/title.js';
export { MbxVideoMenu } from './entries/video-menu.js';
export { MbxVolume } from './entries/volume.js';
export { MbxVolumeSlider } from './entries/volume-slider.js';
export type { Block, Chapter, PlayerAddon, PlayerHost } from './host.js';
export type { DeviceIdOptions } from './ids.js';
export { deviceId, sessionId } from './ids.js';
export type { LocaleSource } from './locales.js';
export type {
  MenuAction,
  MenuAddition,
  MenuBadge,
  MenuChild,
  MenuItem,
  MenuLink,
  MenuList,
} from './menu-children.js';
export type { Messages, PlayerMessages, Words } from './messages.js';
export type {
  CastOptions,
  CastTarget,
  Ranges,
  Remote,
  RemoteLoad,
  RemoteMedia,
  TextFile,
} from './remote.js';
export type { Text } from './text.js';
export type { Tracker, Trackers } from './trackers.js';

declare global {
  interface HTMLElementTagNameMap {
    'mattebox-player': MatteboxPlayerElement;
    'mbx-control-bar': MbxControlBar;
    'mbx-spacer': MbxSpacer;
    'mbx-play-button': MbxPlayButton;
    'mbx-mute-button': MbxMuteButton;
    'mbx-volume-slider': MbxVolumeSlider;
    'mbx-volume': MbxVolume;
    'mbx-skip-button': MbxSkipButton;
    'mbx-scan-button': MbxScanButton;
    'mbx-pip-button': MbxPipButton;
    'mbx-fullscreen-button': MbxFullscreenButton;
    'mbx-start-button': MbxStartButton;
    'mbx-marker-button': MbxMarkerButton;
    'mbx-error-screen': MbxErrorScreen;
    'mbx-spinner': MbxSpinner;
    'mbx-title': MbxTitle;
    'mbx-casting': MbxCasting;
    'mbx-current-time': MbxCurrentTime;
    'mbx-duration': MbxDuration;
    'mbx-remaining-time': MbxRemainingTime;
    'mbx-seek-bar': MbxSeekBar;
    'mbx-live-button': MbxLiveButton;
    'mbx-speed-menu': MbxSpeedMenu;
    'mbx-quality-menu': MbxQualityMenu;
    'mbx-airplay-button': MbxAirplayButton;
    'mbx-audio-menu': MbxAudioMenu;
    'mbx-video-menu': MbxVideoMenu;
    'mbx-subtitles-menu': MbxSubtitlesMenu;
    'mbx-drm-badge': MbxDrmBadge;
    'mbx-chapters-menu': MbxChaptersMenu;
    'mbx-settings-menu': MbxSettingsMenu;
  }
}
