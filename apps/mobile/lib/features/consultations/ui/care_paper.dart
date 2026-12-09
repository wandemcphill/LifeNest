import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../data/care_record_source.dart';

const carePaper = Color(0xFFF6F6F2);
const careInk = Color(0xFF121C17);
const carePine = Color(0xFF0F3D2E);
const careMuted = Color(0xFF5E6B64);

const careSafetyLine =
    'These records help you reach a professional. They do not diagnose, prescribe, or replace emergency care.';

class CarePaperPage extends StatelessWidget {
  const CarePaperPage({
    super.key,
    required this.children,
    this.pageKey,
  });

  final Key? pageKey;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      key: pageKey,
      backgroundColor: carePaper,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: children,
        ),
      ),
    );
  }
}

Widget careSourceStatus(CareRecordSource source, {bool loading = false}) {
  return LifeNestStatusMessage(
    title: loading ? 'Refreshing' : source.label,
    body: loading ? 'Loading the latest records.' : source.detail,
  );
}

Widget careSafetyNote() {
  return const LifeNestStatusMessage(
    title: 'Care note',
    body: careSafetyLine,
  );
}

Widget careRecordColumn(List<Widget> cards, {required String emptyTitle, required String emptyBody}) {
  if (cards.isEmpty) {
    return LifeNestStatusMessage(title: emptyTitle, body: emptyBody);
  }
  return Column(
    children: [
      for (var index = 0; index < cards.length; index++) ...[
        if (index > 0) const SizedBox(height: 10),
        cards[index],
      ],
    ],
  );
}

ButtonStyle get careTextButton => TextButton.styleFrom(foregroundColor: carePine);

ButtonStyle get careFilledButton => FilledButton.styleFrom(
  backgroundColor: carePine,
  foregroundColor: carePaper,
  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
);

void openCareRoute(BuildContext context, String path) {
  Navigator.of(context).pushNamed(path);
}

String carePath(String path, [Map<String, String> query = const <String, String>{}]) {
  return Uri(path: path, queryParameters: query.isEmpty ? null : query).toString();
}
