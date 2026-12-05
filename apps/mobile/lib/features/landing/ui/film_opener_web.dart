import 'package:flutter/widgets.dart';
import 'package:video_player_platform_interface/video_player_platform_interface.dart';

import 'hero_film.dart';

Future<HeroFilmSession> openHeroFilm(String asset) async {
  final platform = VideoPlayerPlatform.instance;
  final playerId = await platform.createWithOptions(
    VideoCreationOptions(
      dataSource: DataSource(
        sourceType: DataSourceType.asset,
        asset: asset,
      ),
      viewType: VideoViewType.platformView,
    ),
  );
  if (playerId == null) {
    throw StateError('The film player did not start.');
  }
  await platform.setVolume(playerId, 0);
  await platform.setLooping(playerId, true);
  await platform
      .videoEventsFor(playerId)
      .firstWhere((event) => event.eventType == VideoEventType.initialized);
  await platform.play(playerId);
  return _WebHeroFilm(platform, playerId);
}

class _WebHeroFilm implements HeroFilmSession {
  _WebHeroFilm(this._platform, this._playerId);

  final VideoPlayerPlatform _platform;
  final int _playerId;
  bool _playing = true;

  @override
  bool get isPlaying => _playing;

  @override
  Widget buildPlayer() {
    return _platform.buildViewWithOptions(
      VideoViewOptions(playerId: _playerId),
    );
  }

  @override
  Future<void> play() async {
    await _platform.play(_playerId);
    _playing = true;
  }

  @override
  Future<void> pause() async {
    await _platform.pause(_playerId);
    _playing = false;
  }

  @override
  Future<void> dispose() => _platform.dispose(_playerId);
}
