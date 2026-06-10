import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';

import '../../../core/network/api_client.dart';
import '../../protected_transactions/data/protected_transactions_repository.dart';
import '../data/consultation_booking_repository.dart';
import 'consultation_room_screen.dart';

class LiveConsultationBookingScreen extends StatefulWidget {
  final ConsultationBookingRepository consultationRepository;
  final ProtectedTransactionsRepository protectedTransactionsRepository;
  final String? patientId;
  final String? professionalId;

  const LiveConsultationBookingScreen({
    super.key,
    required this.consultationRepository,
    required this.protectedTransactionsRepository,
    this.patientId,
    this.professionalId,
  });

  @override
  State<LiveConsultationBookingScreen> createState() =>
      _LiveConsultationBookingScreenState();
}

class _LiveConsultationBookingScreenState
    extends State<LiveConsultationBookingScreen> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _patientIdController;
  late final TextEditingController _professionalIdController;
  final _reasonController = TextEditingController(
    text: 'Clinical consultation request',
  );
  final _amountController = TextEditingController();
  final _scheduledAtController = TextEditingController(
    text: DateTime.now().add(const Duration(days: 1)).toIso8601String(),
  );

  ConsultationBooking? _consultation;
  ProtectedTransaction? _transaction;
  ProtectedCheckoutResult? _checkoutResult;
  String? _message;
  String? _error;
  var _busy = false;

  @override
  void initState() {
    super.initState();
    _patientIdController = TextEditingController(text: widget.patientId ?? '');
    _professionalIdController = TextEditingController(
      text: widget.professionalId ?? '',
    );
  }

  @override
  void dispose() {
    _patientIdController.dispose();
    _professionalIdController.dispose();
    _reasonController.dispose();
    _amountController.dispose();
    _scheduledAtController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      appBar: AppBar(
        title: const Text('Book consultation'),
        backgroundColor: const Color(0xFFF8FAF7),
        foregroundColor: const Color(0xFF163229),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 720),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(18, 18, 18, 32),
              children: [
                const Text(
                  'Create a consultation and start protected payment',
                  style: TextStyle(
                    color: Color(0xFF163229),
                    fontSize: 22,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 8),
                const Text(
                  'LifeNest will create the consultation first, then ask the server to prepare escrow-protected payment for the same consultation.',
                  style: TextStyle(color: Color(0xFF5E756E), height: 1.4),
                ),
                const SizedBox(height: 18),
                _buildForm(),
                const SizedBox(height: 18),
                if (_busy) _buildProgress(),
                if (_error != null) _StatusPanel.error(_error!),
                if (_message != null) _StatusPanel.info(_message!),
                if (_consultation != null || _transaction != null)
                  _buildResultPanel(),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildForm() {
    return Form(
      key: _formKey,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: Colors.white,
          border: Border.all(color: const Color(0xFFE0E8E4)),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _TextInput(
                controller: _patientIdController,
                label: 'Patient ID',
                validator: _required,
              ),
              const SizedBox(height: 12),
              _TextInput(
                controller: _professionalIdController,
                label: 'Professional ID',
                validator: _required,
              ),
              const SizedBox(height: 12),
              _TextInput(
                controller: _reasonController,
                label: 'Reason',
                minLines: 2,
                validator: _required,
              ),
              const SizedBox(height: 12),
              _TextInput(
                controller: _scheduledAtController,
                label: 'Scheduled time',
                helperText: 'ISO-8601 timestamp',
                validator: _required,
              ),
              const SizedBox(height: 12),
              _TextInput(
                controller: _amountController,
                label: 'Amount',
                helperText: 'NGN amount. The server applies payment rules.',
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                validator: _amount,
              ),
              const SizedBox(height: 16),
              FilledButton.icon(
                onPressed: _busy ? null : _bookAndCheckout,
                icon: const Icon(Icons.shield_outlined),
                label: const Text('Create protected booking'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildProgress() {
    return const Padding(
      padding: EdgeInsets.only(bottom: 12),
      child: LinearProgressIndicator(color: Color(0xFF2D6A4F)),
    );
  }

  Widget _buildResultPanel() {
    final consultation = _consultation;
    final transaction = _transaction;
    final paymentIntent = _checkoutResult?.paymentIntent;
    final paymentReference =
        transaction?.paymentReference ??
        paymentIntent?['reference']?.toString() ??
        paymentIntent?['paymentReference']?.toString();

    return DecoratedBox(
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0xFFE0E8E4)),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Booking status',
              style: TextStyle(
                color: Color(0xFF163229),
                fontSize: 18,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 12),
            if (consultation != null) ...[
              _DetailRow('Consultation ID', consultation.id),
              _DetailRow('Consultation status', consultation.status),
            ],
            if (transaction != null) ...[
              _DetailRow('Protected transaction ID', transaction.id),
              _DetailRow('Protected status', transaction.status),
              _DetailRow('Protected reference', transaction.protectedReference),
              _DetailRow('Payment reference', paymentReference ?? 'Pending'),
              _DetailRow(
                'Amount',
                '${transaction.currency} ${transaction.totalPaymentAmount.toStringAsFixed(2)}',
              ),
            ] else if (_checkoutResult != null) ...[
              _DetailRow('Checkout mode', _checkoutResult!.mode),
              _DetailRow(
                'Payment reference',
                paymentReference ?? 'Awaiting server reference',
              ),
            ],
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: _busy || transaction == null
                  ? null
                  : _refreshTransactionStatus,
              icon: const Icon(Icons.refresh_outlined),
              label: const Text('Refresh protected payment status'),
            ),
            const SizedBox(height: 8),
            FilledButton.icon(
              onPressed: consultation == null ? null : _openConsultationRoom,
              icon: const Icon(Icons.video_call_outlined),
              label: const Text('Enter consultation room'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _bookAndCheckout() async {
    if (!_formKey.currentState!.validate()) {
      return;
    }

    await _run(() async {
      final amount = double.parse(_amountController.text.trim());
      final request = ConsultationBookingRequest(
        patientId: _patientIdController.text.trim(),
        professionalId: _professionalIdController.text.trim(),
        reason: _reasonController.text.trim(),
        scheduledAt: _scheduledAtController.text.trim(),
        amount: amount,
        currency: 'NGN',
        metadata: const <String, Object?>{
          'source': 'mobile_live_consultation_booking',
        },
      );

      final consultation = await widget.consultationRepository.create(request);
      final checkout = await widget.protectedTransactionsRepository.checkout(
        _checkoutInput(consultation, amount),
      );

      setState(() {
        _consultation = consultation;
        _checkoutResult = checkout;
        _transaction = checkout.transaction;
        _message = checkout.transaction == null
            ? 'Consultation created. Protected checkout returned without a transaction record yet.'
            : 'Consultation created and protected payment started.';
      });
    });
  }

  Future<void> _refreshTransactionStatus() async {
    final transactionId = _transaction?.id;
    if (transactionId == null || transactionId.isEmpty) {
      setState(() => _message = 'No protected transaction is available yet.');
      return;
    }

    await _run(() async {
      final transaction = await widget.protectedTransactionsRepository
          .getTransaction(transactionId);
      setState(() {
        _transaction = transaction;
        _message = 'Protected payment status refreshed.';
      });
    });
  }

  void _openConsultationRoom() {
    final consultation = _consultation;
    if (consultation == null) {
      return;
    }

    final paymentIntent = _checkoutResult?.paymentIntent;
    final paymentReference =
        _transaction?.paymentReference ??
        paymentIntent?['reference']?.toString() ??
        paymentIntent?['paymentReference']?.toString();

    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ConsultationRoomScreen(
          consultationId: consultation.id,
          protectedTransactionId: _transaction?.id,
          paymentReference: paymentReference,
        ),
      ),
    );
  }

  JsonMap _checkoutInput(ConsultationBooking consultation, double amount) {
    final professionalId = consultation.professionalId.isNotEmpty
        ? consultation.professionalId
        : _professionalIdController.text.trim();

    return <String, Object?>{
      'amount': consultation.amount > 0 ? consultation.amount : amount,
      'currency': consultation.currency.isNotEmpty
          ? consultation.currency
          : 'NGN',
      'requestedMode': 'escrow_required',
      'protectionPreference': 'escrow',
      'recipientId': professionalId,
      'recipientType': 'professional',
      'entityType': 'consultation',
      'entityId': consultation.id,
      'purpose': 'consultation',
      'metadata': <String, Object?>{
        'source': 'mobile_live_consultation_booking',
        'consultationId': consultation.id,
        'patientId': consultation.patientId,
        'professionalId': professionalId,
      },
    };
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
      _message = null;
    });

    try {
      await action();
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _error = _messageForError(error));
    } finally {
      if (mounted) {
        setState(() => _busy = false);
      }
    }
  }

  String? _required(String? value) {
    if (value == null || value.trim().isEmpty) {
      return 'Required';
    }
    return null;
  }

  String? _amount(String? value) {
    final parsed = double.tryParse(value?.trim() ?? '');
    if (parsed == null || parsed <= 0) {
      return 'Enter a valid amount';
    }
    return null;
  }

  String _messageForError(Object error) {
    if (error is SocketException ||
        error is TimeoutException ||
        error is HandshakeException) {
      return 'Network unavailable. Check connectivity and try again.';
    }
    if (error is ApiRequestException) {
      final body = error.response.body;
      if (body is Map && body['message'] != null) {
        return body['message'].toString();
      }
      return 'Server returned ${error.response.statusCode}. Try again when the booking can be reviewed.';
    }
    return 'Unable to complete booking. Try again when connectivity is stable.';
  }
}

class _TextInput extends StatelessWidget {
  final TextEditingController controller;
  final String label;
  final String? helperText;
  final TextInputType? keyboardType;
  final int minLines;
  final String? Function(String?)? validator;

  const _TextInput({
    required this.controller,
    required this.label,
    this.helperText,
    this.keyboardType,
    this.minLines = 1,
    this.validator,
  });

  @override
  Widget build(BuildContext context) {
    return TextFormField(
      controller: controller,
      keyboardType: keyboardType,
      minLines: minLines,
      maxLines: minLines > 1 ? 4 : 1,
      validator: validator,
      decoration: InputDecoration(
        labelText: label,
        helperText: helperText,
        border: const OutlineInputBorder(),
      ),
    );
  }
}

class _StatusPanel extends StatelessWidget {
  final String message;
  final Color borderColor;
  final Color backgroundColor;
  final Color textColor;
  final IconData icon;

  const _StatusPanel._({
    required this.message,
    required this.borderColor,
    required this.backgroundColor,
    required this.textColor,
    required this.icon,
  });

  factory _StatusPanel.info(String message) {
    return _StatusPanel._(
      message: message,
      borderColor: const Color(0xFFB8D8C8),
      backgroundColor: const Color(0xFFEFF8F3),
      textColor: const Color(0xFF1B5E43),
      icon: Icons.info_outline,
    );
  }

  factory _StatusPanel.error(String message) {
    return _StatusPanel._(
      message: message,
      borderColor: const Color(0xFFE7B8B8),
      backgroundColor: const Color(0xFFFFF4F4),
      textColor: const Color(0xFF8B2D2D),
      icon: Icons.error_outline,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: backgroundColor,
          border: Border.all(color: borderColor),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, color: textColor, size: 20),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  message,
                  style: TextStyle(color: textColor, height: 1.35),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _DetailRow extends StatelessWidget {
  final String label;
  final String value;

  const _DetailRow(this.label, this.value);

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
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          Expanded(
            child: SelectableText(
              value.isEmpty ? 'Pending' : value,
              style: const TextStyle(color: Color(0xFF163229)),
            ),
          ),
        ],
      ),
    );
  }
}
