import 'package:flutter/material.dart';

import 'ui/healthcare_rooms_shell.dart';

class ConsultationScreen extends StatelessWidget {
  const ConsultationScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 18, 16, 28),
          children: const [
            HealthcareConsultationRoom(),
            SizedBox(height: 14),
            HealthcareSessionSummaryShell(),
          ],
        ),
      ),
    );
  }
}
