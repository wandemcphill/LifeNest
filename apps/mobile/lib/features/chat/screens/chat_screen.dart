import 'package:flutter/material.dart';

class ChatScreen extends StatelessWidget {
  const ChatScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Community Chat')),
      body: ListView.builder(
        itemCount: 30,
        itemBuilder: (_, index) {
          return ListTile(
            title: Text('Anonymous User ${index + 1}'),
            subtitle: const Text('Supportive message...'),
          );
        },
      ),
    );
  }
}
