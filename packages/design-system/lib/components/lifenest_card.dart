import 'package:flutter/material.dart';

class LifeNestCard extends StatelessWidget {
  final Widget child;

  const LifeNestCard({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFE3E6E0)),
      ),
      child: child,
    );
  }
}
