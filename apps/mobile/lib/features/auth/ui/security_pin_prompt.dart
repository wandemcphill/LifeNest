import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Asks for the account security PIN used by protected actions.
///
/// Returns null when the member cancels. The PIN is not stored.
Future<String?> askSecurityPin(
  BuildContext context, {
  required String purpose,
}) {
  return showDialog<String>(
    context: context,
    builder: (context) => _SecurityPinDialog(purpose: purpose),
  );
}

class _SecurityPinDialog extends StatefulWidget {
  const _SecurityPinDialog({required this.purpose});

  final String purpose;

  @override
  State<_SecurityPinDialog> createState() => _SecurityPinDialogState();
}

class _SecurityPinDialogState extends State<_SecurityPinDialog> {
  final _pin = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _pin.dispose();
    super.dispose();
  }

  void _submit() {
    final value = _pin.text.trim();
    if (!RegExp(r'^\d{4}$').hasMatch(value)) {
      setState(() => _error = 'Enter the 4-digit security PIN.');
      return;
    }
    Navigator.of(context).pop(value);
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Security PIN'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(widget.purpose),
          const SizedBox(height: 12),
          TextField(
            key: const ValueKey('security-pin-field'),
            controller: _pin,
            autofocus: true,
            obscureText: true,
            keyboardType: TextInputType.number,
            maxLength: 4,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            decoration: const InputDecoration(
              labelText: '4-digit PIN',
              counterText: '',
            ),
            onSubmitted: (_) => _submit(),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(_error!, key: const ValueKey('security-pin-error')),
          ],
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        FilledButton(
          key: const ValueKey('security-pin-confirm'),
          onPressed: _submit,
          child: const Text('Continue'),
        ),
      ],
    );
  }
}
