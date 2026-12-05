// Preview-only stub. The routed home is features/home/ui/home_feed_shell.dart.
// See lib/features/preview/PREVIEW_ONLY.md.
import 'package:flutter/material.dart';

class LifeNestHomeScreen extends StatelessWidget {
  const LifeNestHomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: ListView(
        padding: const EdgeInsets.all(24),
        children: [
          const Text(
            'LifeNest',
            style: TextStyle(fontSize: 42, fontWeight: FontWeight.bold),
          ),

          const SizedBox(height: 24),

          _liveCard(
            title: 'Hormonal Balance Masterclass',
            host: 'Dr. Funke Okafor',
            district: 'LifeNest Wellness',
          ),

          _liveCard(
            title: 'Traditional Malaria Remedies',
            host: 'Herbalist Chioma',
            district: 'HerbalNest',
          ),
        ],
      ),
    );
  }

  Widget _liveCard({
    required String title,
    required String host,
    required String district,
  }) {
    return Container(
      margin: const EdgeInsets.only(bottom: 20),
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(28),
        gradient: const LinearGradient(
          colors: [Color(0xFF4A1828), Color(0xFF8A3258)],
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('LIVE', style: TextStyle(color: Colors.white)),
          const SizedBox(height: 16),
          Text(
            title,
            style: const TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.bold,
              color: Colors.white,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            '$host - $district',
            style: const TextStyle(color: Colors.white70),
          ),
        ],
      ),
    );
  }
}
