import 'package:flutter/material.dart';

import 'film_opener.dart';
import 'hero_film.dart';

class LifeNestVideoHero extends StatefulWidget {
  const LifeNestVideoHero({super.key, required this.child});

  final Widget child;

  static const posterAsset = 'assets/brand/hero-poster.png';
  static const markAsset = 'assets/brand/lifenest-mark.png';
  static const filmAsset = 'assets/video/hero-intro.mp4';

  @override
  State<LifeNestVideoHero> createState() => _LifeNestVideoHeroState();
}

class _LifeNestVideoHeroState extends State<LifeNestVideoHero> {
  HeroFilmSession? _film;
  bool _showPoster = true;
  bool _starting = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      return;
    }
    _start();
  }

  Future<void> _start() async {
    if (_film != null || _starting) {
      return;
    }
    _starting = true;
    final HeroFilmSession film;
    try {
      film = await openHeroFilm(LifeNestVideoHero.filmAsset);
    } catch (_) {
      _starting = false;
      return;
    }
    if (!mounted || MediaQuery.disableAnimationsOf(context)) {
      await film.dispose();
      _starting = false;
      return;
    }
    setState(() {
      _film = film;
      _showPoster = false;
      _starting = false;
    });
  }

  Future<void> _onPausePressed() async {
    if (MediaQuery.disableAnimationsOf(context)) {
      return;
    }
    final film = _film;
    if (film == null) {
      await _start();
      return;
    }
    if (film.isPlaying) {
      await film.pause();
      if (mounted) {
        setState(() => _showPoster = true);
      }
      return;
    }
    await film.play();
    if (mounted) {
      setState(() => _showPoster = false);
    }
  }

  @override
  void dispose() {
    _film?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        const ColoredBox(color: Color(0xFF14120F)),
        Image.asset(
          LifeNestVideoHero.posterAsset,
          key: const ValueKey('hero-poster'),
          fit: BoxFit.cover,
          width: double.infinity,
          height: double.infinity,
        ),
        if (_film != null && !_showPoster) _film!.buildPlayer(),
        widget.child,
        Positioned(
          left: 16,
          top: 8,
          child: const _LifeNestLockup(),
        ),
        Positioned(
          right: 8,
          top: 8,
          child: IconButton(
            tooltip: 'Pause',
            color: const Color(0xFFF6F6F2),
            onPressed: _onPausePressed,
            icon: const Icon(Icons.pause_rounded),
          ),
        ),
      ],
    );
  }
}

class _LifeNestLockup extends StatelessWidget {
  const _LifeNestLockup();

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Image.asset(
          LifeNestVideoHero.markAsset,
          width: 36,
          height: 36,
        ),
        const SizedBox(width: 8),
        const Text(
          'LifeNest',
          style: TextStyle(
            fontFamily: 'Georgia',
            fontSize: 22,
            fontWeight: FontWeight.w700,
            color: Color(0xFFF6F6F2),
          ),
        ),
      ],
    );
  }
}
