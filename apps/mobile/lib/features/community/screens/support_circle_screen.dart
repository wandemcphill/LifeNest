import 'package:flutter/material.dart';

class SupportCircleScreen extends StatelessWidget {
  const SupportCircleScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Column(
        children: [
          Container(
            height: 220,
            decoration: const BoxDecoration(color: Color(0xFFFFEFE7)),
            child: const Center(child: Text('Support Circle')),
          ),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(20),
              children: List.generate(
                20,
                (index) => Container(
                  margin: const EdgeInsets.only(bottom: 14),
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(22),
                    color: Colors.white,
                  ),
                  child: Text('Anonymous message ${index + 1}'),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
