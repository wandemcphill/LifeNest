import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

/// District picker with every lane open, including NextGen.
class DistrictPickerScreen extends StatelessWidget {
  const DistrictPickerScreen({
    super.key,
    this.selectedDistrictId,
    this.onDistrictSelected,
  });

  final String? selectedDistrictId;
  final ValueChanged<LifeNestDistrict>? onDistrictSelected;

  static String pathFor(LifeNestDistrict district) {
    if (district.id == DistrictRegistry.vively.id) {
      return '/districts/wellness';
    }
    return '/districts/${district.routeSegment}';
  }

  @override
  Widget build(BuildContext context) {
    final selected = selectedDistrictId?.trim().toLowerCase();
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
            for (final district in DistrictRegistry.districts)
              LifeNestDistrictCard(
                key: ValueKey('district-picker-${district.id}'),
                label: district.label,
                subtitle: district.subtitle,
                summary: district.summary,
                accent: Color(district.primaryColorValue),
                selected: selected == district.id,
                locked: false,
                onTap: () {
                  final callback = onDistrictSelected;
                  if (callback != null) {
                    callback(district);
                    return;
                  }
                  Navigator.of(context).pushNamed(pathFor(district));
                },
              ),
          ],
        ),
      ),
    );
  }
}
