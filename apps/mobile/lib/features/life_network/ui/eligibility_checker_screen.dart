import 'package:flutter/material.dart';

import '../data/life_network_repository.dart';

/// A guided blood-donation eligibility checker. Educational only — the result
/// always defers the final decision to a verified facility.
class EligibilityCheckerScreen extends StatefulWidget {
  const EligibilityCheckerScreen({super.key, required this.repository});

  final LifeNetworkRepository repository;

  @override
  State<EligibilityCheckerScreen> createState() =>
      _EligibilityCheckerScreenState();
}

class _EligibilityCheckerScreenState extends State<EligibilityCheckerScreen> {
  final _ageController = TextEditingController();
  final _weightController = TextEditingController();
  final _daysController = TextEditingController();

  bool _malaria = false;
  bool _tattoo = false;
  bool _pregnant = false;
  bool _surgery = false;
  bool _travel = false;
  bool _unwell = false;
  bool _hiv = false;
  bool _hepatitis = false;

  bool _loading = false;
  EligibilityResult? _result;
  String? _error;

  @override
  void dispose() {
    _ageController.dispose();
    _weightController.dispose();
    _daysController.dispose();
    super.dispose();
  }

  Future<void> _check() async {
    setState(() {
      _loading = true;
      _error = null;
      _result = null;
    });
    final answers = <String, Object?>{
      if (_ageController.text.trim().isNotEmpty)
        'ageYears': int.tryParse(_ageController.text.trim()),
      if (_weightController.text.trim().isNotEmpty)
        'weightKg': int.tryParse(_weightController.text.trim()),
      if (_daysController.text.trim().isNotEmpty)
        'daysSinceLastDonation': int.tryParse(_daysController.text.trim()),
      if (_malaria) 'hadMalariaRecently': true,
      if (_tattoo) 'recentTattooOrPiercing': true,
      if (_pregnant) 'isPregnantOrRecentlyPostpartum': true,
      if (_surgery) 'recentSurgery': true,
      if (_travel) 'recentHighRiskTravel': true,
      if (_unwell) 'feelingUnwellToday': true,
      if (_hiv) 'hivPositive': true,
      if (_hepatitis) 'hepatitisPositive': true,
    };
    try {
      final result = await widget.repository.checkEligibility(
        donationKind: 'blood',
        answers: answers,
      );
      if (!mounted) return;
      setState(() => _result = result);
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = 'Could not check eligibility. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF7F6F1),
      appBar: AppBar(
        title: const Text('Can I donate?'),
        backgroundColor: const Color(0xFFFDFCF7),
        foregroundColor: const Color(0xFF7A1E1E),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const Text(
              'Answer a few quick questions to see if you may be able to donate '
              'blood. A verified blood bank will always confirm before you donate.',
              style: TextStyle(color: Color(0xFF5F6F69)),
            ),
            const SizedBox(height: 16),
            _card(
              'About you',
              Column(
                children: [
                  _numberField(_ageController, 'Age (years)'),
                  const SizedBox(height: 10),
                  _numberField(_weightController, 'Weight (kg)'),
                  const SizedBox(height: 10),
                  _numberField(_daysController, 'Days since your last donation'),
                ],
              ),
            ),
            const SizedBox(height: 12),
            _card(
              'In the last few months',
              Column(
                children: [
                  _toggle('I had malaria recently', _malaria, (v) => _malaria = v),
                  _toggle('A recent tattoo or piercing', _tattoo, (v) => _tattoo = v),
                  _toggle('Pregnant or recently gave birth', _pregnant, (v) => _pregnant = v),
                  _toggle('Recent surgery', _surgery, (v) => _surgery = v),
                  _toggle('Travelled to a high-risk area', _travel, (v) => _travel = v),
                  _toggle('Feeling unwell today', _unwell, (v) => _unwell = v),
                ],
              ),
            ),
            const SizedBox(height: 12),
            _card(
              'Health status (kept private)',
              Column(
                children: [
                  _toggle('HIV positive', _hiv, (v) => _hiv = v),
                  _toggle('Hepatitis B or C positive', _hepatitis, (v) => _hepatitis = v),
                ],
              ),
            ),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: _loading ? null : _check,
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFF7A1E1E),
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
                child: _loading
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                            strokeWidth: 2, color: Colors.white),
                      )
                    : const Text('Check eligibility'),
              ),
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!, style: const TextStyle(color: Color(0xFFB91C1C))),
            ],
            if (_result != null) ...[
              const SizedBox(height: 16),
              _ResultCard(result: _result!),
            ],
          ],
        ),
      ),
    );
  }

  Widget _card(String title, Widget child) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFE7EBE7)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title,
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900)),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }

  Widget _numberField(TextEditingController controller, String label) {
    return TextField(
      controller: controller,
      keyboardType: TextInputType.number,
      decoration: InputDecoration(
        labelText: label,
        border: const OutlineInputBorder(),
        isDense: true,
      ),
    );
  }

  Widget _toggle(String label, bool value, ValueChanged<bool> onChanged) {
    return SwitchListTile(
      value: value,
      onChanged: (v) => setState(() => onChanged(v)),
      contentPadding: EdgeInsets.zero,
      dense: true,
      activeThumbColor: const Color(0xFF7A1E1E),
      title: Text(label),
    );
  }
}

class _ResultCard extends StatelessWidget {
  const _ResultCard({required this.result});
  final EligibilityResult result;

  @override
  Widget build(BuildContext context) {
    final (color, icon, headline) = switch (result.result) {
      'eligible' => (
          const Color(0xFF15803D),
          Icons.check_circle_rounded,
          'You may be eligible to donate',
        ),
      'deferred_permanent' => (
          const Color(0xFFB91C1C),
          Icons.block_rounded,
          'Donation is not advised',
        ),
      'deferred_temporary' => (
          const Color(0xFFB45309),
          Icons.schedule_rounded,
          'Please wait before donating',
        ),
      _ => (
          const Color(0xFF0369A1),
          Icons.info_rounded,
          'A facility should review your case',
        ),
    };

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withValues(alpha: 0.4)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, color: color),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  headline,
                  style: TextStyle(
                    color: color,
                    fontWeight: FontWeight.w900,
                    fontSize: 16,
                  ),
                ),
              ),
            ],
          ),
          if (result.reasons.isNotEmpty) ...[
            const SizedBox(height: 10),
            for (final reason in result.reasons)
              Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Text('• $reason'),
              ),
          ],
          if (result.nextEligibleAt != null) ...[
            const SizedBox(height: 8),
            Text(
              'Estimated eligible from: ${result.nextEligibleAt!.split('T').first}',
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
          ],
          const SizedBox(height: 10),
          Text(
            result.educational,
            style: const TextStyle(color: Color(0xFF5F6F69), fontSize: 13),
          ),
        ],
      ),
    );
  }
}
