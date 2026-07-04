import 'package:flutter/material.dart';

import '../data/life_network_repository.dart';
import 'eligibility_checker_screen.dart';

/// The donor's card: blood type, responder status, lifetime impact, next-eligible
/// date, and the (non-cashable) Life Credits balance.
class DonorCardScreen extends StatefulWidget {
  const DonorCardScreen({super.key, required this.repository});

  final LifeNetworkRepository repository;

  @override
  State<DonorCardScreen> createState() => _DonorCardScreenState();
}

class _DonorCardScreenState extends State<DonorCardScreen> {
  DonorProfile? _profile;
  int? _credits;
  bool _loading = true;
  String? _error;
  bool _saving = false;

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
      final profile = await widget.repository.fetchDonorProfile();
      int? credits;
      try {
        credits = await widget.repository.fetchCreditBalance();
      } catch (_) {
        credits = null; // credits are optional to display
      }
      if (!mounted) return;
      setState(() {
        _profile = profile;
        _credits = credits;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not load your donor card.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _toggleResponder(bool value) async {
    setState(() => _saving = true);
    try {
      final updated = await widget.repository.updateDonorProfile({
        'isEmergencyResponder': value,
        'consentedEmergencyMatching': value,
      });
      if (!mounted) return;
      setState(() => _profile = updated);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not update your preference.')),
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF7F6F1),
      appBar: AppBar(
        title: const Text('My donor card'),
        backgroundColor: const Color(0xFFFDFCF7),
        foregroundColor: const Color(0xFF7A1E1E),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(_error!, textAlign: TextAlign.center),
                        const SizedBox(height: 12),
                        FilledButton(onPressed: _load, child: const Text('Retry')),
                      ],
                    ),
                  ),
                )
              : _body(),
    );
  }

  Widget _body() {
    final profile = _profile!;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        _CardHeader(profile: profile),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: _stat('Lifetime donations', '${profile.lifetimeDonations}'),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _stat('Life Credits', _credits?.toString() ?? '—'),
            ),
          ],
        ),
        const SizedBox(height: 16),
        Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: const Color(0xFFE7EBE7)),
          ),
          child: SwitchListTile(
            value: profile.isEmergencyResponder,
            onChanged: _saving ? null : _toggleResponder,
            activeThumbColor: const Color(0xFF7A1E1E),
            title: const Text('Emergency responder'),
            subtitle: const Text(
              'Get notified when someone nearby urgently needs your blood type.',
            ),
          ),
        ),
        if (profile.nextEligibleAt != null) ...[
          const SizedBox(height: 12),
          _infoRow(
            Icons.schedule_rounded,
            'Next eligible from',
            profile.nextEligibleAt!.split('T').first,
          ),
        ],
        const SizedBox(height: 16),
        SizedBox(
          width: double.infinity,
          child: OutlinedButton.icon(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) =>
                    EligibilityCheckerScreen(repository: widget.repository),
              ),
            ),
            icon: const Icon(Icons.health_and_safety_outlined),
            label: const Text('Check my eligibility'),
            style: OutlinedButton.styleFrom(
              foregroundColor: const Color(0xFF7A1E1E),
              side: const BorderSide(color: Color(0xFF7A1E1E)),
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
          ),
        ),
      ],
    );
  }

  Widget _stat(String label, String value) {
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
          Text(value,
              style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900)),
          const SizedBox(height: 4),
          Text(label, style: const TextStyle(color: Color(0xFF5F6F69))),
        ],
      ),
    );
  }

  Widget _infoRow(IconData icon, String label, String value) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFE7EBE7)),
      ),
      child: Row(
        children: [
          Icon(icon, color: const Color(0xFF5F6F69)),
          const SizedBox(width: 12),
          Expanded(child: Text(label)),
          Text(value, style: const TextStyle(fontWeight: FontWeight.w800)),
        ],
      ),
    );
  }
}

class _CardHeader extends StatelessWidget {
  const _CardHeader({required this.profile});
  final DonorProfile profile;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF7A1E1E), Color(0xFF9B2C2C)],
        ),
      ),
      child: Row(
        children: [
          Container(
            width: 64,
            height: 64,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.18),
              shape: BoxShape.circle,
            ),
            child: Text(
              profile.bloodType ?? '?',
              style: const TextStyle(
                color: Colors.white,
                fontSize: 22,
                fontWeight: FontWeight.w900,
              ),
            ),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'LifeNest Donor',
                  style: TextStyle(
                    color: Colors.white,
                    fontSize: 18,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  profile.bloodType == null
                      ? 'Add your blood type to complete your card'
                      : 'Blood type ${profile.bloodType}',
                  style: TextStyle(color: Colors.white.withValues(alpha: 0.9)),
                ),
                if (profile.isEmergencyResponder) ...[
                  const SizedBox(height: 8),
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.2),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: const Text(
                      'Emergency responder',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
