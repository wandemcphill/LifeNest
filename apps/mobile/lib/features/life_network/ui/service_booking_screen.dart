import 'package:flutter/material.dart';

import '../data/life_network_repository.dart';

/// Consumer service booking. Enter an institution, pick a service and date, and
/// pay over the protected (escrow) rails — funds are held until the service is
/// delivered. The final settlement always happens on the backend escrow record.
class ServiceBookingScreen extends StatefulWidget {
  const ServiceBookingScreen({super.key, required this.repository});

  final LifeNetworkRepository repository;

  @override
  State<ServiceBookingScreen> createState() => _ServiceBookingScreenState();
}

class _ServiceBookingScreenState extends State<ServiceBookingScreen> {
  final _orgController = TextEditingController();

  bool _loadingCatalog = false;
  bool _booking = false;
  String? _error;

  OrgCatalog? _catalog;
  ServiceListing? _selected;
  DateTime _scheduledFor = DateTime.now().add(const Duration(days: 1));
  BookingResult? _result;

  @override
  void dispose() {
    _orgController.dispose();
    super.dispose();
  }

  Future<void> _loadCatalog() async {
    final orgId = _orgController.text.trim();
    if (orgId.isEmpty) {
      setState(() => _error = 'Enter an institution ID to see its services.');
      return;
    }
    setState(() {
      _loadingCatalog = true;
      _error = null;
      _catalog = null;
      _selected = null;
      _result = null;
    });
    try {
      final catalog = await widget.repository.fetchCatalog(orgId);
      setState(() {
        _catalog = catalog;
        _loadingCatalog = false;
      });
    } catch (error) {
      setState(() {
        _loadingCatalog = false;
        _error = _messageFor(error);
      });
    }
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _scheduledFor,
      firstDate: now,
      lastDate: now.add(const Duration(days: 365)),
    );
    if (picked != null) {
      setState(() => _scheduledFor = picked);
    }
  }

  Future<void> _book() async {
    final catalog = _catalog;
    final service = _selected;
    if (catalog == null || service == null) {
      return;
    }
    setState(() {
      _booking = true;
      _error = null;
      _result = null;
    });
    try {
      // Idempotency key so a retried tap never double-books.
      final reference =
          'mob-${service.id}-${_scheduledFor.millisecondsSinceEpoch}';
      final result = await widget.repository.bookService(
        organizationId: catalog.organizationId,
        serviceId: service.id,
        scheduledFor: _scheduledFor.toUtc().toIso8601String(),
        reference: reference,
      );
      setState(() {
        _result = result;
        _booking = false;
      });
    } catch (error) {
      setState(() {
        _booking = false;
        _error = _messageFor(error);
      });
    }
  }

  String _messageFor(Object error) {
    final text = error.toString();
    return text.isEmpty ? 'Something went wrong. Please try again.' : text;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Book a service')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'Book care from a verified institution. Payment is protected — funds '
            'are held in escrow until the service is delivered.',
            style: theme.textTheme.bodyMedium,
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _orgController,
            decoration: const InputDecoration(
              labelText: 'Institution ID',
              hintText: 'Paste the institution you want to book',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 10),
          FilledButton.tonal(
            onPressed: _loadingCatalog ? null : _loadCatalog,
            child: Text(_loadingCatalog ? 'Loading…' : 'Find services'),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            _ErrorBanner(message: _error!),
          ],
          if (_catalog != null) ...[
            const SizedBox(height: 20),
            Text(_catalog!.organizationName, style: theme.textTheme.titleMedium),
            const SizedBox(height: 8),
            if (_catalog!.services.isEmpty)
              Text(
                'This institution has no bookable services yet.',
                style: theme.textTheme.bodyMedium,
              )
            else
              ..._catalog!.services.map(_buildServiceTile),
          ],
          if (_selected != null) ...[
            const SizedBox(height: 20),
            _buildScheduleAndBook(theme),
          ],
          if (_result != null) ...[
            const SizedBox(height: 20),
            _BookingReceipt(result: _result!),
          ],
        ],
      ),
    );
  }

  Widget _buildServiceTile(ServiceListing service) {
    final selected = _selected?.id == service.id;
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      color: selected ? Theme.of(context).colorScheme.secondaryContainer : null,
      child: ListTile(
        title: Text(service.name),
        subtitle: Text(
          [
            service.category,
            if (service.durationMinutes != null) '${service.durationMinutes} min',
            if (service.description != null && service.description!.isNotEmpty)
              service.description!,
          ].join(' · '),
        ),
        trailing: Text(
          '₦${service.priceNgn}',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        selected: selected,
        onTap: () => setState(() {
          _selected = service;
          _result = null;
        }),
      ),
    );
  }

  Widget _buildScheduleAndBook(ThemeData theme) {
    final date = _scheduledFor;
    final label =
        '${date.year}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Schedule', style: theme.textTheme.titleMedium),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(child: Text('Date: $label')),
            TextButton(onPressed: _pickDate, child: const Text('Change')),
          ],
        ),
        const SizedBox(height: 12),
        FilledButton(
          onPressed: _booking ? null : _book,
          child: Text(
            _booking ? 'Booking…' : 'Book & pay ₦${_selected!.priceNgn}',
          ),
        ),
      ],
    );
  }
}

class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: scheme.errorContainer,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        message,
        style: TextStyle(color: scheme.onErrorContainer),
      ),
    );
  }
}

class _BookingReceipt extends StatelessWidget {
  const _BookingReceipt({required this.result});

  final BookingResult result;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      color: theme.colorScheme.primaryContainer,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Booking created', style: theme.textTheme.titleMedium),
            const SizedBox(height: 8),
            Text('Amount: ₦${result.amountNgn}'),
            Text('Status: ${result.status}'),
            if (result.isEscrowProtected)
              Text('Escrow reference: ${result.protectedReference}')
            else
              const Text('Payment is direct (no escrow protection).'),
            const SizedBox(height: 8),
            Text(
              result.authorizationUrl != null
                  ? 'Complete payment to fund the escrow — the institution is '
                      'paid only after the service is delivered.'
                  : 'Funds are held in escrow and released to the institution '
                      'once the service is delivered.',
              style: theme.textTheme.bodySmall,
            ),
          ],
        ),
      ),
    );
  }
}
