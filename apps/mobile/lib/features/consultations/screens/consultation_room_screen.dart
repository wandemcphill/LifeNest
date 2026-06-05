import 'package:flutter/material.dart';

import '../ui/healthcare_rooms_shell.dart';

class ConsultationRoomScreen extends StatelessWidget {
  const ConsultationRoomScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 1100),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 18, 16, 28),
              children: const [
                HealthcareConsentGate(),
                SizedBox(height: 14),
                HealthcareConsultationRoom(),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
