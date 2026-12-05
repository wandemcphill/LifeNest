import 'package:flutter/material.dart';

/// Quarantined preview. Not registered in the route dispatcher.
///
/// Direct messages use the Nest `/messages` inbox.
/// This screen must not render invented Anonymous User rows.
class ChatScreen extends StatelessWidget {
  const ChatScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: Center(
        child: Text(
          'This chat preview is quarantined. It does not list direct messages.',
        ),
      ),
    );
  }
}
