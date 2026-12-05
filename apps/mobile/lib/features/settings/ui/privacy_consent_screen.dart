import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../profile/data/member_profile_repository.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

class PrivacyConsentScreen extends StatefulWidget {
  const PrivacyConsentScreen({super.key, this.profileRepository, this.userId});

  final MemberProfileRepository? profileRepository;
  final String? userId;

  @override
  State<PrivacyConsentScreen> createState() => _PrivacyConsentScreenState();
}

class _PrivacyConsentScreenState extends State<PrivacyConsentScreen> {
  bool _loading = true;
  bool _saving = false;
  bool _unavailable = false;
  bool _safetyConsentAccepted = false;
  String? _status;

  @override
  void initState() {
    super.initState();
    final repository = widget.profileRepository;
    final userId = _userId;
    if (repository == null || userId == null) {
      _loading = false;
      _unavailable = true;
      _status = repository == null
          ? 'Privacy preferences are not connected on this screen.'
          : 'Privacy preferences need a signed-in member.';
      return;
    }
    _load(repository, userId);
  }

  String? get _userId {
    final userId = widget.userId?.trim() ?? '';
    return userId.isEmpty ? null : userId;
  }

  Future<void> _load(MemberProfileRepository repository, String userId) async {
    try {
      final profile = await repository.getProfile(userId);
      if (!mounted) {
        return;
      }
      setState(() {
        _loading = false;
        _safetyConsentAccepted = profile.safetyConsentAccepted;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _loading = false;
        _unavailable = true;
        _status = 'Privacy preferences unavailable.';
      });
    }
  }

  Future<void> _save(bool value) async {
    final repository = widget.profileRepository;
    final userId = _userId;
    if (repository == null || userId == null || _saving) {
      return;
    }

    setState(() {
      _saving = true;
      _status = null;
    });

    try {
      final profile = await repository.updateProfile(
        userId,
        safetyConsentAccepted: value,
      );
      if (!mounted) {
        return;
      }
      setState(() {
        _safetyConsentAccepted = profile.safetyConsentAccepted;
        _status = profile.safetyConsentAccepted
            ? 'Safety consent is recorded on this member profile.'
            : 'Safety consent is off on this member profile.';
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _unavailable = true;
        _status = 'Privacy preferences unavailable.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _saving = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : ListView(
                padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
                children: [
                  const LifeNestPageHeader(
                    title: 'Privacy and consent',
                    line:
                        'Member preferences on your profile. This does not record parent or guardian consent and does not open NextGen.',
                  ),
                  const SizedBox(height: 16),
                  if (_unavailable)
                    LifeNestStatusMessage(
                      title: 'Privacy preferences unavailable',
                      body: _status ?? 'Privacy preferences unavailable.',
                    )
                  else ...[
                    SwitchListTile(
                      key: const ValueKey('member-safety-consent'),
                      contentPadding: EdgeInsets.zero,
                      title: const Text(
                        'Safety consent',
                        style: TextStyle(
                          color: _ink,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      subtitle: const Text(
                        'Records safetyConsentAccepted on this member profile only.',
                        style: TextStyle(color: _ink),
                      ),
                      value: _safetyConsentAccepted,
                      onChanged: _saving ? null : _save,
                    ),
                    if (_status != null) ...[
                      const SizedBox(height: 12),
                      LifeNestStatusMessage(
                        title: 'Member preference',
                        body: _status!,
                      ),
                    ],
                  ],
                ],
              ),
      ),
    );
  }
}
