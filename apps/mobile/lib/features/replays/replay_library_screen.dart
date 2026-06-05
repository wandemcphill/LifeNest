import 'package:flutter/material.dart';

class ReplayLibraryScreen extends StatelessWidget {
  const ReplayLibraryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return GridView.count(
      crossAxisCount: 2,
      padding: const EdgeInsets.all(24),
      crossAxisSpacing: 18,
      mainAxisSpacing: 18,
      children: List.generate(
        10,
        (index) => Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(28),
          ),
          child: Center(child: Text('Replay ${index + 1}')),
        ),
      ),
    );
  }
}
