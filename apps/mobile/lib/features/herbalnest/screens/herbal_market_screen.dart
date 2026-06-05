import 'package:flutter/material.dart';

class HerbalMarketScreen extends StatelessWidget {
  const HerbalMarketScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('HerbalNest')),
      body: ListView(
        padding: const EdgeInsets.all(24),
        children: [
          _item('Malaria Wellness Blend'),
          _item('Weight Loss Herbs'),
          _item('Immune Booster'),
        ],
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
