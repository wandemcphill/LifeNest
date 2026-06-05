import 'package:flutter/material.dart';

class AnonymousChip extends StatelessWidget {
  final String alias;

  const AnonymousChip({super.key, required this.alias});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      decoration: BoxDecoration(
        color: const Color(0xFFE9F0EC),
        borderRadius: BorderRadius.circular(100),
      ),
      child: Text(alias),
    );
  }
}
