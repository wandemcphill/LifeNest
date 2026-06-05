import 'package:flutter/material.dart';

class ParticipantCount extends StatelessWidget {
  final int count;

  const ParticipantCount({super.key, required this.count});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(100),
      ),
      child: const Text('Room access managed'),
    );
  }
}
