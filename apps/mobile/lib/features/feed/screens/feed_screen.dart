// Preview-only stub. The routed feed is features/feed/ui/fyp_reels_shell.dart.
// See lib/features/preview/PREVIEW_ONLY.md.
import 'package:flutter/material.dart';

class FeedScreen extends StatelessWidget {
  const FeedScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF7F5F2),
      body: ListView(
        padding: const EdgeInsets.all(28),
        children: [
          Text('Care Feed', style: Theme.of(context).textTheme.headlineMedium),
          const SizedBox(height: 24),
          _room('Live Antenatal Class'),
          _room('Men Mental Health Circle'),
          _room('Live Cardio Session'),
        ],
      ),
    );
  }

  Widget _room(String title) {
    return Container(
      margin: const EdgeInsets.only(bottom: 18),
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(28),
        color: Colors.white,
      ),
      child: Text(title),
    );
  }
}
