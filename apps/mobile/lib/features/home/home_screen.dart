// Preview-only stub. The routed home is features/home/ui/home_feed_shell.dart.
// See lib/features/preview/PREVIEW_ONLY.md.
import 'package:flutter/material.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(28),
      children: [
        const Text(
          'Live Right Now',
          style: TextStyle(fontSize: 28, fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 24),
        _card('3rd Trimester Antenatal'),
        _card('Men Mental Wellness'),
        _card('Traditional Weight Loss Class'),
      ],
    );
  }

  Widget _card(String title) {
    return Container(
      margin: const EdgeInsets.only(bottom: 20),
      padding: const EdgeInsets.all(28),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(28),
      ),
      child: Text(title),
    );
  }
}
