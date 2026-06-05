import 'package:flutter/material.dart';

class ReplayLibraryScreen extends StatelessWidget {
  const ReplayLibraryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Replay Library')),
      body: GridView.count(
        crossAxisCount: 3,
        padding: const EdgeInsets.all(24),
        children: List.generate(
          12,
          (index) => Container(
            margin: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(28),
              color: Colors.white,
            ),
          ),
        ),
      ),
    );
  }
}
