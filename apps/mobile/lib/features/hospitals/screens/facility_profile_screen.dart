import 'package:flutter/material.dart';

import '../data/hospital_facility_repository.dart';

class FacilityProfileScreen extends StatefulWidget {
  const FacilityProfileScreen({
    super.key,
    required this.repository,
    required this.facilityId,
  });

  final HospitalFacilityRepository repository;
  final String facilityId;

  @override
  State<FacilityProfileScreen> createState() => _FacilityProfileScreenState();
}

class _FacilityProfileScreenState extends State<FacilityProfileScreen> {
  bool _loading = true;
  String? _error;
  HospitalFacility? _facility;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final facility = await widget.repository.getFacility(widget.facilityId);
      if (!mounted) return;
      setState(() => _facility = facility);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'This facility could not be found.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final facility = _facility;
    return Scaffold(
      appBar: AppBar(title: Text(facility?.name ?? 'Facility')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
            ? _ErrorState(message: _error!, onRetry: _load)
            : facility == null
            ? const SizedBox.shrink()
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Text(
                    facility.name,
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                  if (facility.address != null) ...[
                    const SizedBox(height: 4),
                    Text(facility.address!),
                  ],
                  const SizedBox(height: 16),
                  Chip(label: Text(facility.verificationStatus)),
                  const Divider(height: 32),
                  Text(
                    'Services',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 8),
                  if (facility.services.isEmpty)
                    const Text('No services listed yet.')
                  else
                    for (final service in facility.services)
                      ListTile(
                        dense: true,
                        leading: const Icon(Icons.local_hospital_outlined),
                        title: Text(service),
                      ),
                ],
              ),
      ),
    );
  }
}

class _ErrorState extends StatelessWidget {
  const _ErrorState({required this.message, required this.onRetry});
  final String message;
  final Future<void> Function() onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(message, style: const TextStyle(color: Color(0xFFB91C1C))),
          const SizedBox(height: 12),
          TextButton(onPressed: () => onRetry(), child: const Text('Retry')),
        ],
      ),
    );
  }
}
