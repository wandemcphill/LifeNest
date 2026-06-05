import 'package:flutter/material.dart';

class SupportCircleScreen extends StatelessWidget {
  const SupportCircleScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Column(
        children: [
          Container(
            height: 120,
            alignment: Alignment.center,
            child: const Text(
              'Anonymous Support Circle',
              style: TextStyle(fontSize: 28, fontWeight: FontWeight.bold),
            ),
          ),
          Expanded(
            child: ListView.builder(
              itemCount: 18,
              itemBuilder: (_, index) {
                return ListTile(
                  title: Text('Anonymous Member ${index + 1}'),
                  subtitle: const Text('Thank you everyone for the support.'),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
