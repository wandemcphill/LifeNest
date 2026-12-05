import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../data/member_verification_repository.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

class VerificationSubmitScreen extends StatefulWidget {
  const VerificationSubmitScreen({super.key, this.repository, this.subjectId});

  final MemberVerificationRepository? repository;
  final String? subjectId;

  @override
  State<VerificationSubmitScreen> createState() =>
      _VerificationSubmitScreenState();
}

class _VerificationSubmitScreenState extends State<VerificationSubmitScreen> {
  final _note = TextEditingController();
  bool _submitting = false;
  String? _statusTitle;
  String? _statusBody;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final repository = widget.repository;
    if (repository == null || _submitting) {
      setState(() {
        _statusTitle = 'Verification intake unavailable';
        _statusBody = 'The request could not be sent.';
      });
      return;
    }

    final note = _note.text.trim();
    if (note.isEmpty) {
      setState(() {
        _statusTitle = 'Verification intake';
        _statusBody = 'Write what you want reviewed.';
      });
      return;
    }

    setState(() {
      _submitting = true;
      _statusTitle = null;
      _statusBody = null;
    });

    try {
      final intake = await repository.submitIntake(
        note: note,
        subjectId: widget.subjectId,
      );
      if (!mounted) {
        return;
      }
      if (intake.id.trim().isEmpty) {
        setState(() {
          _statusTitle = 'Verification intake unavailable';
          _statusBody = 'The request came back without an id.';
        });
        return;
      }
      final status = intake.status.trim().isEmpty ? 'submitted' : intake.status;
      setState(() {
        _statusTitle = 'Request recorded';
        _statusBody =
            '${intake.id} is $status. This does not approve a credential.';
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _statusTitle = 'Verification intake unavailable';
        _statusBody = 'The request could not be sent.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _submitting = false;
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
              title: 'Verification submission',
              line:
                  'Member intake for a creator identity note. The request stays submitted until a reviewer acts. It does not approve a license or open clinical tools.',
            ),
            const SizedBox(height: 16),
            const Text('Subject type: creator'),
            const SizedBox(height: 12),
            TextField(
              key: const ValueKey('verification-note'),
              controller: _note,
              minLines: 3,
              maxLines: 6,
              style: const TextStyle(color: _ink),
              decoration: const InputDecoration(
                labelText: 'What should be reviewed',
                labelStyle: TextStyle(color: _ink),
              ),
            ),
            if (_statusTitle != null && _statusBody != null) ...[
              const SizedBox(height: 12),
              LifeNestStatusMessage(title: _statusTitle!, body: _statusBody!),
            ],
            const SizedBox(height: 16),
            LifeNestButton(
              key: const ValueKey('verification-submit'),
              label: _submitting ? 'Sending…' : 'Submit request',
              icon: Icons.assignment_outlined,
              loading: _submitting,
              onPressed: _submitting ? null : _submit,
            ),
          ],
        ),
      ),
    );
  }
}
