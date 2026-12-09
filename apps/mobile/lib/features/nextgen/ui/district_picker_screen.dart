import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../profile/data/member_profile_repository.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

/// District picker with every lane open, including NextGen.
class DistrictPickerScreen extends StatefulWidget {
  const DistrictPickerScreen({
    super.key,
    this.selectedDistrictId,
    this.onDistrictSelected,
    this.repository,
    this.userId,
  });

  final String? selectedDistrictId;
  final ValueChanged<LifeNestDistrict>? onDistrictSelected;
  final MemberProfileRepository? repository;
  final String? userId;

  @override
  State<DistrictPickerScreen> createState() => _DistrictPickerScreenState();

  static String pathFor(LifeNestDistrict district) {
    if (district.id == DistrictRegistry.vively.id) {
      return '/districts/wellness';
    }
    return '/districts/${district.routeSegment}';
  }
}

class _DistrictPickerScreenState extends State<DistrictPickerScreen> {
  String? _selectedDistrictId;
  String? _saveError;
  var _saving = false;

  @override
  void initState() {
    super.initState();
    _selectedDistrictId = widget.selectedDistrictId;
  }

  Future<void> _choose(LifeNestDistrict district) async {
    final repository = widget.repository;
    final userId = widget.userId?.trim() ?? '';
    if (repository == null || userId.isEmpty) {
      _applyLocalChoice(district);
      return;
    }

    setState(() {
      _saving = true;
      _saveError = null;
    });
    try {
      await repository.selectDistrict(userId, district.id);
      if (!mounted) {
        return;
      }
      _applyLocalChoice(district);
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _saving = false;
        _selectedDistrictId = district.id;
        _saveError = 'District choice was not saved.';
      });
    }
  }

  void _applyLocalChoice(LifeNestDistrict district) {
    setState(() {
      _saving = false;
      _selectedDistrictId = district.id;
      _saveError = null;
    });
    final callback = widget.onDistrictSelected;
    if (callback != null) {
      callback(district);
      return;
    }
    Navigator.of(context).pushNamed(DistrictPickerScreen.pathFor(district));
  }

  @override
  Widget build(BuildContext context) {
    final selected = _selectedDistrictId?.trim().toLowerCase();
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            const LifeNestPageHeader(
              title: 'Choose a district',
              line: 'Every district is open, including NextGen.',
            ),
            const SizedBox(height: 16),
            if (_saveError != null) ...[
              Text(
                _saveError!,
                key: const ValueKey('district-save-error'),
              ),
              const SizedBox(height: 12),
            ],
            for (final district in DistrictRegistry.districts)
              LifeNestDistrictCard(
                key: ValueKey('district-picker-${district.id}'),
                label: district.label,
                subtitle: district.subtitle,
                summary: district.summary,
                accent: Color(district.primaryColorValue),
                selected: selected == district.id,
                locked: false,
                onTap: _saving ? null : () => _choose(district),
              ),
          ],
        ),
      ),
    );
  }
}
