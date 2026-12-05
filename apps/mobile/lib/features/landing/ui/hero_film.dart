import 'package:flutter/widgets.dart';

abstract class HeroFilmSession {
  bool get isPlaying;

  Widget buildPlayer();

  Future<void> play();

  Future<void> pause();

  Future<void> dispose();
}
