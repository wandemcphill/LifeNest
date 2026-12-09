import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../../shells/shell_route_paths.dart';
import '../data/moderation_case_repository.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

class ModerationCaseDetailScreen extends StatefulWidget {
  const ModerationCaseDetailScreen({
    super.key,
    this.repository,
    this.caseId = '',
  });

  final ModerationCaseRepository? repository;
  final String caseId;

  @override
  State<ModerationCaseDetailScreen> createState() =>
      _ModerationCaseDetailScreenState();
}

class _ModerationCaseDetailScreenState
    extends State<ModerationCaseDetailScreen> {
  late Future<ModerationCaseSummary?>? _case = _load();

  @override
  void didUpdateWidget(covariant ModerationCaseDetailScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.caseId != widget.caseId) {
      _case = _load();
    }
  }

  Future<ModerationCaseSummary?>? _load() {
    final repository = widget.repository;
    final id = widget.caseId.trim();
    if (repository == null || id.isEmpty) {
      return null;
    }
    return repository.find(id);
  }

  void _open(String screenId) {
    final path = ShellRoutes.path(screenId);
    if (path == null) {
      return;
    }
    Navigator.of(context).pushNamed(path);
  }

  @override
  Widget build(BuildContext context) {
    final id = widget.caseId.trim();
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            const LifeNestPageHeader(
              title: 'Moderation case',
              line:
                  'Status for this case. The note body stays hidden, and this screen does not change the case.',
            ),
            const SizedBox(height: 16),
            if (id.isEmpty)
              const LifeNestStatusMessage(
                title: 'Case unavailable',
                body: 'This case needs an id.',
              )
            else
              _body(id),
            const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('case-queue'),
              label: 'Moderator queue',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.inbox_outlined,
              onPressed: () => _open(ShellRoutes.moderatorQueue),
            ),
            const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('case-report'),
              label: 'Report content',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.flag_outlined,
              onPressed: () => _open(ShellRoutes.reportContent),
            ),
            const SizedBox(height: 8),
            LifeNestButton(
              key: const ValueKey('case-crisis'),
              label: 'Crisis support',
              tone: LifeNestButtonTone.quiet,
              icon: Icons.health_and_safety_outlined,
              onPressed: () => _open(ShellRoutes.crisisSupport),
            ),
          ],
        ),
      ),
    );
  }

  Widget _body(String id) {
    final future = _case;
    if (future == null) {
      return const LifeNestStatusMessage(
        title: 'Case unavailable',
        body: 'Case detail was not loaded.',
      );
    }
    return FutureBuilder<ModerationCaseSummary?>(
      future: future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return const LifeNestStatusMessage(
            title: 'Case unavailable',
            body: 'Case detail could not be loaded.',
          );
        }
        final item = snapshot.data;
        if (item == null) {
          return LifeNestStatusMessage(
            title: 'Case unavailable',
            body: '$id is not in the queue returned for this session.',
          );
        }
        final history = item.history.isEmpty
            ? 'No status history.'
            : item.history.join(' → ');
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            LifeNestRecordCard(
              title: item.id,
              detail: [
                if (item.status.isNotEmpty) item.status,
                if (item.type.isNotEmpty) item.type,
                if (item.severity.isNotEmpty) item.severity,
                if (item.escalationStatus.isNotEmpty) item.escalationStatus,
              ].join(' · '),
            ),
            const SizedBox(height: 8),
            LifeNestRecordCard(title: 'Status history', detail: history),
            if (item.safeResponseRequired) ...[
              const SizedBox(height: 8),
              const LifeNestStatusMessage(
                title: 'Careful response',
                body:
                    'This case asks for a careful response. It does not give medical advice.',
              ),
            ],
          ],
        );
      },
    );
  }
}
