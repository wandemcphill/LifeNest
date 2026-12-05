import 'package:flutter/material.dart';

class VerificationScreen extends StatelessWidget {
  const VerificationScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Verification placeholder')),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: const [
            Text(
              'Practitioner verification is review-gated. Credential fields are disabled until the approved workflow and compliance policy are connected.',
            ),
            SizedBox(height: 20),
            TextField(
              enabled: false,
              decoration: InputDecoration(labelText: 'License reference'),
            ),
            SizedBox(height: 20),
            TextField(
              enabled: false,
              decoration: InputDecoration(labelText: 'Clinical affiliation'),
            ),
          ],
        ),
      ),
    );
  }
}
