// Preview-only stub. Not a routed LifeNest surface.
// See lib/features/preview/PREVIEW_ONLY.md.
import 'package:flutter/material.dart';

class ThriveMenHome extends StatelessWidget {
  const ThriveMenHome({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: ListView(
        padding: const EdgeInsets.all(28),
        children: [
          Text('ThriveMen', style: Theme.of(context).textTheme.headlineMedium),
          const SizedBox(height: 20),
          _card('Mental Health'),
          _card('Fitness'),
          _card('Fatherhood'),
          _card('Nutrition'),
        ],
      ),
    );
  }

  Widget _card(String title) {
    return Container(
      margin: const EdgeInsets.only(bottom: 18),
      padding: const EdgeInsets.all(28),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(28),
        color: Colors.white,
      ),
      child: Text(title),
    );
  }
}
