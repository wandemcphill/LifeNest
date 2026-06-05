import 'package:flutter/material.dart';

class AnonymousSupportScreen extends StatelessWidget {
  const AnonymousSupportScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: ListView.builder(
        padding: const EdgeInsets.all(24),
        itemCount: 12,
        itemBuilder: (_, index) {
          return Container(
            margin: const EdgeInsets.only(bottom: 16),
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(24),
            ),
            child: Text(
              'Anonymous Member ${index + 1}: Thank you everyone for the support.',
            ),
          );
        },
      ),
    );
  }
}
