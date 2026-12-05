import 'package:flutter/widgets.dart';
import 'package:video_player/video_player.dart';

import 'hero_film.dart';

Future<HeroFilmSession> openHeroFilm(String asset) async {
  final controller = VideoPlayerController.asset(asset);
  await controller.initialize();
  await controller.setVolume(0);
  await controller.setLooping(true);
  await controller.play();
  return _IoHeroFilm(controller);
}

class _IoHeroFilm implements HeroFilmSession {
  _IoHeroFilm(this._controller);

  final VideoPlayerController _controller;

  @override
  bool get isPlaying => _controller.value.isPlaying;

  @override
  Widget buildPlayer() {
    final size = _controller.value.size;
    return FittedBox(
      fit: BoxFit.cover,
      clipBehavior: Clip.hardEdge,
      child: SizedBox(
        width: size.width == 0 ? 1280 : size.width,
        height: size.height == 0 ? 720 : size.height,
        child: VideoPlayer(_controller),
      ),
    );
  }

  @override
  Future<void> play() => _controller.play();

  @override
  Future<void> pause() => _controller.pause();

  @override
  Future<void> dispose() => _controller.dispose();
}
