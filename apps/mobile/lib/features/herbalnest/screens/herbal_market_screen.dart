import 'package:flutter/material.dart';

class HerbalNestEducationScreen extends StatelessWidget {
  const HerbalNestEducationScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('HerbalNest education')),
      body: ListView(
        padding: const EdgeInsets.all(24),
        children: [
          _safetyNote(),
          _item('Traditional practice literacy'),
          _item('Herb identification questions'),
          _item('Medication interaction awareness'),
          _item('Qualified professional checklist'),
        ],
      ),
    );
  }

  Widget _safetyNote() {
    return Container(
      margin: const EdgeInsets.only(bottom: 18),
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        color: const Color(0xFFFFFBEB),
        border: Border.all(color: const Color(0xFF5E7D22)),
      ),
      child: const Text(
        'Educational only — not medical advice. Some remedies interact with '
        'medication. Consult a qualified professional.',
        style: TextStyle(fontWeight: FontWeight.w700, height: 1.35),
      ),
    );
  }

  Widget _item(String title) {
    return Container(
      margin: const EdgeInsets.only(bottom: 18),
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        color: const Color(0xFFF3EFE8),
      ),
      child: Text(title),
    );
  }
}
