import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../data/member_report_repository.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

class ReportContentScreen extends StatefulWidget {
  const ReportContentScreen({super.key, this.repository});

  final MemberReportRepository? repository;

  @override
  State<ReportContentScreen> createState() => _ReportContentScreenState();
}

class _ReportContentScreenState extends State<ReportContentScreen> {
  final _target = TextEditingController();
  final _details = TextEditingController();
  bool _submitting = false;
  String? _statusTitle;
  String? _statusBody;

  @override
  void dispose() {
    _target.dispose();
    _details.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final repository = widget.repository;
    if (repository == null || _submitting) {
      setState(() {
        _statusTitle = 'Report unavailable';
        _statusBody = 'Reports could not be sent.';
      });
      return;
    }

    final details = _details.text.trim();
    if (details.isEmpty) {
      setState(() {
        _statusTitle = 'Report';
        _statusBody = 'Describe what you want reviewed.';
      });
      return;
    }

    setState(() {
      _submitting = true;
      _statusTitle = null;
      _statusBody = null;
    });

    try {
      final result = await repository.submit(
        details: details,
        target: _target.text.trim(),
      );
      if (!mounted) {
        return;
      }
      final caseId = result.caseId?.trim() ?? '';
      if (result.caseCreated && caseId.isNotEmpty) {
        setState(() {
          _statusTitle = 'Report received';
          _statusBody = 'A moderation case was opened: $caseId.';
        });
      } else {
        setState(() {
          _statusTitle = 'Report analyzed';
          _statusBody = 'No moderation case was opened.';
        });
      }
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _statusTitle = 'Report unavailable';
        _statusBody = 'Reports could not be sent.';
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
              title: 'Report content',
              line:
                  'Sends the note to moderation analyze. A case is listed only when the service opens one.',
            ),
            const SizedBox(height: 16),
            TextField(
              key: const ValueKey('report-target'),
              controller: _target,
              style: const TextStyle(color: _ink),
              decoration: const InputDecoration(
                labelText: 'Target',
                labelStyle: TextStyle(color: _ink),
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              key: const ValueKey('report-details'),
              controller: _details,
              minLines: 3,
              maxLines: 6,
              style: const TextStyle(color: _ink),
              decoration: const InputDecoration(
                labelText: 'What happened',
                labelStyle: TextStyle(color: _ink),
              ),
            ),
            if (_statusTitle != null && _statusBody != null) ...[
              const SizedBox(height: 12),
              LifeNestStatusMessage(title: _statusTitle!, body: _statusBody!),
            ],
            const SizedBox(height: 16),
            LifeNestButton(
              key: const ValueKey('report-submit'),
              label: _submitting ? 'Sending…' : 'Submit report',
              icon: Icons.flag_outlined,
              loading: _submitting,
              onPressed: _submitting ? null : _submit,
            ),
          ],
        ),
      ),
    );
  }
}
