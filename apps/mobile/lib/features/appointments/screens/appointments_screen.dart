import 'package:flutter/material.dart';

class AppointmentsScreen extends StatelessWidget {
  const AppointmentsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Appointments')),
      body: ListView(
        padding: const EdgeInsets.all(24),
        children: const [
          ListTile(
            title: Text('Dr. Amaka'),
            subtitle: Text('Tomorrow - 10:30 AM'),
          ),
          ListTile(title: Text('Lab Scan'), subtitle: Text('Friday - 2:00 PM')),
        ],
      ),
    );
  }
}
