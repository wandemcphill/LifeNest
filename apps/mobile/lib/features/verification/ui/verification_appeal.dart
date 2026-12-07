import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../../shells/shell_route_paths.dart';
import '../data/verification_appeal_repository.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

class VerificationAppealScreen extends StatefulWidget {
  const VerificationAppealScreen({
    super.key,
    this.repository,
    this.appealId = '',
  });

  final VerificationAppealRepository? repository;
  final String appealId;

  @override
  State<VerificationAppealScreen> createState() =>
      _VerificationAppealScreenState();
}

class _VerificationAppealScreenState extends State<VerificationAppealScreen> {
  final _note = TextEditingController();
  late Future<VerificationAppealRecord?>? _record = _load();
  bool _busy = false;
  String? _statusTitle;
  String? _statusBody;

  @override
  void didUpdateWidget(covariant VerificationAppealScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.appealId != widget.appealId) {
      _record = _load();
    }
  }

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<VerificationAppealRecord?>? _load() {
    final repository = widget.repository;
    final id = widget.appealId.trim();
    if (repository == null || id.isEmpty) {
      return null;
    }
    return repository.findMine(id);
  }

  void _openSubmit() {
    final path = ShellRoutes.path(ShellRoutes.verificationSubmit);
    if (path == null) {
      return;
    }
    Navigator.of(context).pushNamed(path);
  }

  Future<void> _submit() async {
    final repository = widget.repository;
    final id = widget.appealId.trim();
    if (repository == null || _busy) {
      setState(() {
        _statusTitle = 'Appeal unavailable';
        _statusBody = 'The follow-up could not be sent.';
      });
      return;
    }
    final note = _note.text.trim();
    if (note.isEmpty) {
      setState(() {
        _statusTitle = 'Verification appeal';
        _statusBody = 'Write what you want reviewed.';
      });
      return;
    }

    setState(() {
      _busy = true;
      _statusTitle = null;
      _statusBody = null;
    });
    final record = await _record;
    final subjectType = record?.subjectType.trim() ?? '';
    final credentialType = record?.credentialType.trim() ?? '';
    if (record == null || subjectType.isEmpty || credentialType.isEmpty) {
      setState(() {
        _busy = false;
        _statusTitle = 'Appeal unavailable';
        _statusBody = 'This follow-up needs the original subject and credential.';
      });
      return;
    }

    try {
      final created = await repository.submitFollowUp(
        appealId: id,
        note: note,
        subjectType: subjectType,
        credentialType: credentialType,
      );
      if (!mounted) {
        return;
      }
      if (created.id.isEmpty) {
        setState(() {
          _statusTitle = 'Appeal unavailable';
          _statusBody = 'The follow-up came back without an id.';
        });
        return;
      }
      final status = created.status.isEmpty ? 'submitted' : created.status;
      setState(() {
        _statusTitle = 'Follow-up recorded';
        _statusBody =
            '${created.id} is $status. The original appeal was not changed, and this does not approve a credential.';
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _statusTitle = 'Appeal unavailable';
        _statusBody = 'The follow-up could not be sent.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final id = widget.appealId.trim();
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            const LifeNestPageHeader(
              title: 'Verification appeal',
              line:
                  'A follow-up request for this verification id. It does not reverse a rejection or approve a credential.',
            ),
            const SizedBox(height: 16),
            if (id.isEmpty)
              const LifeNestStatusMessage(
                title: 'Appeal unavailable',
                body: 'This appeal needs an id.',
              )
            else ...[
              LifeNestRecordCard(title: 'Appeal', detail: id),
              const SizedBox(height: 12),
              _recordStatus(),
              const SizedBox(height: 12),
              TextField(
                key: const ValueKey('appeal-note'),
                controller: _note,
                minLines: 3,
                maxLines: 6,
                style: const TextStyle(color: _ink),
                decoration: const InputDecoration(
                  labelText: 'What should be reviewed',
                  labelStyle: TextStyle(color: _ink),
                ),
              ),
            ],
            if (_statusTitle != null && _statusBody != null) ...[
              const SizedBox(height: 12),
              LifeNestStatusMessage(title: _statusTitle!, body: _statusBody!),
            ],
            const SizedBox(height: 16),
            if (id.isNotEmpty)
              LifeNestButton(
                key: const ValueKey('appeal-submit'),
                label: _busy ? 'Sending…' : 'Send follow-up',
                icon: Icons.gavel_outlined,
                loading: _busy,
                onPressed: _busy ? null : _submit,
              ),
            if (id.isNotEmpty) const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('appeal-new-request'),
              label: 'Verification submission',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.assignment_outlined,
              onPressed: _openSubmit,
            ),
          ],
        ),
      ),
    );
  }

  Widget _recordStatus() {
    final future = _record;
    if (future == null) {
      return const LifeNestStatusMessage(
        title: 'Appeal status unavailable',
        body: 'Verification requests were not loaded.',
      );
    }
    return FutureBuilder<VerificationAppealRecord?>(
      future: future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return const LifeNestStatusMessage(
            title: 'Appeal status unavailable',
            body: 'Verification requests could not be loaded.',
          );
        }
        final record = snapshot.data;
        if (record == null) {
          return const LifeNestStatusMessage(
            title: 'Appeal status',
            body: 'This id is not in your verification requests.',
          );
        }
        final status = record.status.isEmpty ? 'submitted' : record.status;
        return LifeNestStatusMessage(
          title: 'Current status',
          body: '$status. A follow-up does not change this status.',
        );
      },
    );
  }
}
