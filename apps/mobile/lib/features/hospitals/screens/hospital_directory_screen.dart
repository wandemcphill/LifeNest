import 'package:flutter/material.dart';

import '../data/hospital_facility_repository.dart';

class HospitalDirectoryScreen extends StatefulWidget {
  const HospitalDirectoryScreen({super.key, this.repository});

  final HospitalFacilityRepository? repository;

  @override
  State<HospitalDirectoryScreen> createState() =>
      _HospitalDirectoryScreenState();
}

class _HospitalDirectoryScreenState extends State<HospitalDirectoryScreen> {
  bool _loading = true;
  String? _error;
  List<HospitalFacility> _facilities = const [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final repository = widget.repository;
    if (repository == null) {
      setState(() {
        _loading = false;
        _error = null;
        _facilities = const [];
      });
      return;
    }

    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final facilities = await repository.listFacilities();
      if (!mounted) return;
      setState(() => _facilities = facilities);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not load facilities. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Hospital Directory')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
            ? _ErrorState(message: _error!, onRetry: _load)
            : _facilities.isEmpty
            ? const Center(child: Text('No approved facilities yet.'))
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: _facilities.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                  itemBuilder: (context, index) {
                    final facility = _facilities[index];
                    return Card(
                      child: ListTile(
                        title: Text(facility.name),
                        subtitle: Text(
                          facility.services.isEmpty
                              ? (facility.address ?? 'Facility')
                              : facility.services.join(', '),
                        ),
                        onTap: () => Navigator.of(context).pushNamed(
                          '/healthcare/facilities/${facility.id}',
                        ),
                      ),
                    );
                  },
                ),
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
