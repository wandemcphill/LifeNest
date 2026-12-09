import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../profile/data/member_profile_repository.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

/// Optional parent or guardian review preference.
///
/// NextGen stays open either way. The preference is saved on the member
/// profile when that contract is available, and it is not legal consent.
class ParentGuardianConsentScreen extends StatefulWidget {
  const ParentGuardianConsentScreen({
    super.key,
    this.accountId,
    this.profiles,
    this.onContinue,
  });

  final String? accountId;
  final MemberProfileRepository? profiles;
  final VoidCallback? onContinue;

  @override
  State<ParentGuardianConsentScreen> createState() =>
      _ParentGuardianConsentScreenState();
}

class _ParentGuardianConsentScreenState
    extends State<ParentGuardianConsentScreen> {
  bool _requested = false;
  bool _loading = false;
  bool _saving = false;
  bool _canSave = false;
  String? _statusTitle;
  String? _status;

  @override
  void initState() {
    super.initState();
    final profiles = widget.profiles;
    final accountId = widget.accountId?.trim() ?? '';
    if (profiles == null || accountId.isEmpty) {
      _canSave = false;
      _statusTitle = 'Optional';
      _status =
          'Parent or guardian review is optional and does not lock NextGen. It is not saved until an account profile is available.';
      return;
    }
    _loading = true;
    _canSave = true;
    _load(profiles, accountId);
  }

  Future<void> _load(MemberProfileRepository profiles, String accountId) async {
    try {
      final profile = await profiles.getProfile(accountId);
      if (!mounted) {
        return;
      }
      setState(() {
        _requested = profile.parentGuardianReviewRequested;
        _statusTitle = 'Optional';
        _status =
            'This preference is stored on the member profile. It does not record legal consent or close NextGen.';
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _canSave = false;
        _statusTitle = 'Preference not loaded';
        _status =
            'The profile could not be read. Nothing was saved, and NextGen stays open.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
        });
      }
    }
  }

  Future<void> _save() async {
    final profiles = widget.profiles;
    final accountId = widget.accountId?.trim() ?? '';
    if (profiles == null || accountId.isEmpty || _saving || !_canSave) {
      return;
    }

    setState(() {
      _saving = true;
    });
    try {
      final saved = await profiles.updateProfile(
        accountId,
        parentGuardianReviewRequested: _requested,
      );
      if (!mounted) {
        return;
      }
      setState(() {
        _requested = saved.parentGuardianReviewRequested;
        _statusTitle = 'Preference saved';
        _status = saved.parentGuardianReviewRequested
            ? 'A guardian review was requested and is pending. Consent is not granted until a guardian accepts it. This is not legal consent by itself, and NextGen stays open.'
            : 'No guardian review is pending. This is not legal consent, and NextGen stays open.';
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _statusTitle = 'Preference was not saved';
        _status =
            'The profile did not accept this preference. NextGen stays open.';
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
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            const LifeNestPageHeader(
              title: 'Parent or guardian',
              line:
                  'Optional review for NextGen. Education stays open either way.',
            ),
            const SizedBox(height: 16),
            const LifeNestStatusMessage(
              title: 'Does not lock NextGen',
              body:
                  'This page can store a pending guardian review. It does not '
                  'collect a young person\'s private details, and the switch does not grant consent.',
            ),
            if (_status != null && _statusTitle != null) ...[
              const SizedBox(height: 12),
              LifeNestStatusMessage(title: _statusTitle!, body: _status!),
            ],
            const SizedBox(height: 16),
            const LifeNestSection(
              title: 'What a parent can review',
              child: Column(
                children: [
                  LifeNestRecordCard(
                    title: 'Body literacy',
                    detail:
                        'Puberty, hygiene, boundaries, and when to ask a trusted adult.',
                  ),
                  LifeNestRecordCard(
                    title: 'Wellbeing',
                    detail:
                        'Mood, friendships, online choices, sleep, and asking for help.',
                  ),
                  LifeNestRecordCard(
                    title: 'Study support',
                    detail:
                        'Planning, exam pressure, focus breaks, and healthy routines.',
                  ),
                ],
              ),
            ),
            const SizedBox(height: 8),
            SwitchListTile(
              key: const ValueKey('parent-review-preference'),
              contentPadding: EdgeInsets.zero,
              title: const Text(
                'Ask a parent or guardian to review',
                style: TextStyle(color: _ink, fontWeight: FontWeight.w700),
              ),
              subtitle: Text(
                _canSave
                    ? 'Optional. Saved on this profile when you choose Save.'
                    : 'Optional. Not saved without an account profile.',
                style: const TextStyle(color: _ink),
              ),
              value: _requested,
              onChanged: !_canSave || _loading || _saving
                  ? null
                  : (value) {
                      setState(() {
                        _requested = value;
                      });
                    },
            ),
            if (_canSave) ...[
              const SizedBox(height: 8),
              OutlinedButton(
                key: const ValueKey('parent-review-save'),
                style: OutlinedButton.styleFrom(foregroundColor: _ink),
                onPressed: _saving || _loading ? null : _save,
                child: Text(_saving ? 'Saving' : 'Save optional preference'),
              ),
            ],
            const SizedBox(height: 12),
            OutlinedButton(
              style: OutlinedButton.styleFrom(foregroundColor: _ink),
              onPressed:
                  widget.onContinue ??
                  () {
                    final navigator = Navigator.of(context);
                    if (navigator.canPop()) {
                      navigator.pop();
                    }
                  },
              child: const Text('Continue with NextGen open'),
            ),
          ],
        ),
      ),
    );
  }
}
