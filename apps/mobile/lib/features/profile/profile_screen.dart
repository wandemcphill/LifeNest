import 'package:flutter/material.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Column(
        children: [
          Container(
            height: 260,
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [Color(0xFFC05678), Color(0xFFE8A8B8)],
              ),
            ),
          ),

          const SizedBox(height: 20),

          const CircleAvatar(radius: 52, child: Text('FO')),

          const SizedBox(height: 20),

          const Text(
            'Dr. Funke Okafor',
            style: TextStyle(fontSize: 28, fontWeight: FontWeight.bold),
          ),

          const Text('LifeNest Verified Creator'),
        ],
      ),
    );
  }
}
