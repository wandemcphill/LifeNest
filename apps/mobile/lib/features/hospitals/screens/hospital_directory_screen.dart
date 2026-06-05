import 'package:flutter/material.dart';

class HospitalDirectoryScreen extends StatelessWidget {
  const HospitalDirectoryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Hospital Directory')),
      body: ListView(
        padding: const EdgeInsets.all(24),
        children: const [
          ListTile(
            title: Text('Maternity service placeholder'),
            subtitle: Text('Pricing hidden pending clinical review'),
          ),
          ListTile(
            title: Text('General care placeholder'),
            subtitle: Text('Service details hidden pending clinical review'),
          ),
        ],
      ),
    );
  }
}
