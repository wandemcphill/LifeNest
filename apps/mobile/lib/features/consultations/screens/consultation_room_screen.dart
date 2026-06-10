import 'package:flutter/material.dart';

import '../ui/healthcare_rooms_shell.dart';

class ConsultationRoomScreen extends StatelessWidget {
  const ConsultationRoomScreen({
    super.key,
    this.consultationId,
    this.protectedTransactionId,
    this.paymentReference,
    this.providerName,
  });

  final String? consultationId;
  final String? protectedTransactionId;
  final String? paymentReference;
  final String? providerName;

  @override
  Widget build(BuildContext context) {
    final provider = providerName == null || providerName!.trim().isEmpty
        ? HealthcareRoomsShell.sampleProvider
        : HealthcareProviderSummary(
            name: providerName!.trim(),
            role: HealthcareRoomsShell.sampleProvider.role,
            credentialLabel:
                HealthcareRoomsShell.sampleProvider.credentialLabel,
          );

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      appBar: AppBar(
        title: const Text('Consultation room'),
        backgroundColor: const Color(0xFFF8FAF7),
        foregroundColor: const Color(0xFF163229),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 1100),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 18, 16, 28),
              children: [
                if (_hasBookingContext) ...[
                  _RoomContextPanel(
                    consultationId: consultationId,
                    protectedTransactionId: protectedTransactionId,
                    paymentReference: paymentReference,
                  ),
                  const SizedBox(height: 14),
                ],
                const HealthcareConsentGate(),
                const SizedBox(height: 14),
                HealthcareConsultationRoom(provider: provider),
              ],
            ),
          ),
        ),
      ),
    );
  }

  bool get _hasBookingContext =>
      _hasText(consultationId) ||
      _hasText(protectedTransactionId) ||
      _hasText(paymentReference);

  bool _hasText(String? value) => value != null && value.trim().isNotEmpty;
}

class _RoomContextPanel extends StatelessWidget {
  const _RoomContextPanel({
    required this.consultationId,
    required this.protectedTransactionId,
    required this.paymentReference,
  });

  final String? consultationId;
  final String? protectedTransactionId;
  final String? paymentReference;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0xFFE0E8E4)),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Session context',
              style: TextStyle(
                color: Color(0xFF163229),
                fontSize: 18,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 10),
            if (_hasText(consultationId))
              _ContextRow('Consultation ID', consultationId!),
            if (_hasText(protectedTransactionId))
              _ContextRow('Protected transaction', protectedTransactionId!),
            if (_hasText(paymentReference))
              _ContextRow('Payment reference', paymentReference!),
          ],
        ),
      ),
    );
  }

  bool _hasText(String? value) => value != null && value.trim().isNotEmpty;
}

class _ContextRow extends StatelessWidget {
  const _ContextRow(this.label, this.value);

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 180,
            child: Text(
              label,
              style: const TextStyle(
                color: Color(0xFF5E756E),
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          Expanded(
            child: SelectableText(
              value,
              style: const TextStyle(color: Color(0xFF163229)),
            ),
          ),
        ],
      ),
    );
  }
}
