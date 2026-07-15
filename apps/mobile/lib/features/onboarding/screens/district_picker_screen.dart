import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../profile/data/user_profile_repository.dart';

/// Backed by UserProfileRepository.selectDistrict (POST
/// /users/:id/districts/:district), which sets the caller's primary
/// district and records onboarding progress. NextGen carries no special
/// handling here -- entitlement/consent policy for it is enforced
/// elsewhere, not by this picker.
class DistrictPickerScreen extends StatefulWidget {
  const DistrictPickerScreen({
    super.key,
    required this.repository,
    required this.userId,
  });

  final UserProfileRepository repository;
  final String userId;

  @override
  State<DistrictPickerScreen> createState() => _DistrictPickerScreenState();
}

class _DistrictPickerScreenState extends State<DistrictPickerScreen> {
  bool _saving = false;
  String? _error;
  String? _selectedDistrictId;

  Future<void> _selectDistrict(LifeNestDistrict district) async {
    setState(() {
      _saving = true;
      _error = null;
      _selectedDistrictId = district.id;
    });
    try {
      await widget.repository.selectDistrict(widget.userId, district.id);
      if (!mounted) return;
      Navigator.of(context).pushReplacementNamed('/districts/${district.id}');
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not save your district. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Choose your district')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const Text(
              'Pick the community that fits you best. You can change this later.',
            ),
            const SizedBox(height: 16),
            if (_error != null) ...[
              Text(_error!, style: const TextStyle(color: Color(0xFFB91C1C))),
              const SizedBox(height: 12),
            ],
            for (final district in DistrictRegistry.districts)
              Card(
                margin: const EdgeInsets.only(bottom: 10),
                color: Color(district.softColorValue),
                child: ListTile(
                  title: Text(
                    district.label,
                    style: const TextStyle(fontWeight: FontWeight.w800),
                  ),
                  subtitle: Text(district.subtitle),
                  trailing: _saving && _selectedDistrictId == district.id
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : Icon(
                          Icons.chevron_right_rounded,
                          color: Color(district.primaryColorValue),
                        ),
                  onTap: _saving ? null : () => _selectDistrict(district),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
