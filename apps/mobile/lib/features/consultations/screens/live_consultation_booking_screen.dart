import 'dart:io';

import 'package:flutter/material.dart';

import '../../protected_transactions/protected_transactions.dart';
import '../data/consultation_booking_repository.dart';

class LiveConsultationBookingScreen extends StatefulWidget {
  const LiveConsultationBookingScreen({
    super.key,
    required this.consultationRepository,
    required this.protectedTransactionsRepository,
    required this.patientId,
    required this.professionalId,
  });

  final ConsultationBookingRepository consultationRepository;
  final ProtectedTransactionsRepository protectedTransactionsRepository;
  final String patientId;
  final String professionalId;

  @override
  State<LiveConsultationBookingScreen> createState() =>
      _LiveConsultationBookingScreenState();
}

class _LiveConsultationBookingScreenState
    extends State<LiveConsultationBookingScreen> {
  final _reason = TextEditingController(text: 'Consultation request');
  final _amount = TextEditingController(text: '5000');
  ConsultationBooking? _booking;
  ProtectedCheckoutResult? _checkout;
  ProtectedTransaction? _transaction;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _reason.dispose();
    _amount.dispose();
    super.dispose();
  }

  Future<void> _book() async {
    final amount = double.tryParse(_amount.text.trim());
    if (amount == null || amount <= 0) {
      setState(() => _error = 'Enter a valid consultation amount.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
      _booking = null;
      _checkout = null;
      _transaction = null;
    });
    try {
      final scheduledAt = DateTime.now()
          .add(const Duration(days: 1))
          .toUtc()
          .toIso8601String();
      final booking = await widget.consultationRepository.create(
        ConsultationBookingRequest(
          patientId: widget.patientId,
          professionalId: widget.professionalId,
          reason: _reason.text.trim(),
          scheduledAt: scheduledAt,
          amount: amount,
        ),
      );
      final checkout = await widget.protectedTransactionsRepository.checkout({
        'entityType': 'consultation',
        'entityId': booking.id,
        'recipientId': widget.professionalId,
        'buyerId': widget.patientId,
        'amount': amount,
        'currency': booking.currency,
        'protectionMode': 'escrow',
        'useEscrow': true,
        'purpose': 'consultation_payment',
        'metadata': {'surface': 'mobile_consultation_booking'},
      });
      if (!mounted) return;
      setState(() {
        _busy = false;
        _booking = booking;
        _checkout = checkout;
        _transaction = checkout.transaction;
      });
    } on SocketException {
      _fail('Booking is offline. Check your connection and retry.');
    } catch (error) {
      _fail('Consultation booking failed. ${error.toString()}');
    }
  }

  Future<void> _refreshTransaction() async {
    final id = _transaction?.id;
    if (id == null || id.isEmpty) return;
    setState(() => _busy = true);
    try {
      final transaction = await widget.protectedTransactionsRepository
          .getTransaction(id);
      if (!mounted) return;
      setState(() {
        _busy = false;
        _transaction = transaction;
      });
    } catch (_) {
      _fail('Protected payment status could not be refreshed.');
    }
  }

  void _fail(String message) {
    if (!mounted) return;
    setState(() {
      _busy = false;
      _error = message;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Book consultation')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(24),
          children: [
            TextField(
              controller: _reason,
              enabled: !_busy,
              decoration: const InputDecoration(labelText: 'Reason'),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _amount,
              enabled: !_busy,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Protected payment amount',
                prefixText: 'NGN ',
              ),
            ),
            const SizedBox(height: 16),
            FilledButton.icon(
              onPressed: _busy ? null : _book,
              icon: _busy
                  ? const SizedBox.square(
                      dimension: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.health_and_safety_outlined),
              label: const Text('Book with protected payment'),
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              _Panel(title: 'Status', body: _error!),
            ],
            if (_booking != null) ...[
              const SizedBox(height: 12),
              _Panel(
                title: 'Consultation ${_booking!.status}',
                body: 'Consultation id: ${_booking!.id}',
              ),
            ],
            if (_transaction != null) ...[
              const SizedBox(height: 12),
              _Panel(
                title: 'Protected payment ${_transaction!.status}',
                body: [
                  'Transaction id: ${_transaction!.id}',
                  'Payment reference: ${_transaction!.paymentReference ?? 'pending'}',
                ].join('\n'),
                action: TextButton(
                  onPressed: _refreshTransaction,
                  child: const Text('Refresh protected payment'),
                ),
              ),
            ] else if (_checkout != null) ...[
              const SizedBox(height: 12),
              _Panel(
                title: 'Checkout ${_checkout!.mode}',
                body: 'Protected checkout returned without a transaction yet.',
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _Panel extends StatelessWidget {
  const _Panel({required this.title, required this.body, this.action});
  final String title;
  final String body;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 4),
            Text(body),
            if (action != null) action!,
          ],
        ),
      ),
    );
  }
}
