import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../data/care_record_source.dart';

const carePaper = Color(0xFFF6F4F0);
const careInk = Color(0xFF18181B);
const careMuted = Color(0xFF71717A);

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

ButtonStyle get careTextButton => TextButton.styleFrom(foregroundColor: careInk);

ButtonStyle get careFilledButton => FilledButton.styleFrom(
  backgroundColor: careInk,
  foregroundColor: carePaper,
);

void openCareRoute(BuildContext context, String path) {
  Navigator.of(context).pushNamed(path);
}

String carePath(String path, [Map<String, String> query = const <String, String>{}]) {
  return Uri(path: path, queryParameters: query.isEmpty ? null : query).toString();
}
