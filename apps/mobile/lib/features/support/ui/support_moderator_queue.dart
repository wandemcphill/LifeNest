import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../../moderation/data/moderation_case_repository.dart';
import '../../shells/shell_route_paths.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

class SupportModeratorQueueScreen extends StatefulWidget {
  const SupportModeratorQueueScreen({super.key, this.repository});

  final ModerationCaseRepository? repository;

  @override
  State<SupportModeratorQueueScreen> createState() =>
      _SupportModeratorQueueScreenState();
}

class _SupportModeratorQueueScreenState
    extends State<SupportModeratorQueueScreen> {
  late Future<List<ModerationCaseSummary>>? _cases = _load();

  @override
  void didUpdateWidget(covariant SupportModeratorQueueScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository) {
      _cases = _load();
    }
  }

  Future<List<ModerationCaseSummary>>? _load() {
    final repository = widget.repository;
    if (repository == null) {
      return null;
    }
    return repository.list();
  }

  void _open(String screenId, {Map<String, String> parameters = const {}}) {
    final path = ShellRoutes.path(screenId, parameters: parameters);
    if (path == null) {
      return;
    }
    Navigator.of(context).pushNamed(path);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<List<ModerationCaseSummary>>(
          future: _cases,
          builder: (context, snapshot) {
            final loading =
                widget.repository != null &&
                snapshot.connectionState != ConnectionState.done;
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                const LifeNestPageHeader(
                  title: 'Moderator queue',
                  line:
                      'Support cases returned for this session. Opening a case does not change its status.',
                ),
                const SizedBox(height: 16),
                if (widget.repository == null)
                  const LifeNestStatusMessage(
                    title: 'Queue unavailable',
                    body: 'The moderator queue could not be loaded.',
                  )
                else if (loading)
                  const Center(child: CircularProgressIndicator())
                else if (snapshot.hasError)
                  const LifeNestStatusMessage(
                    title: 'Queue unavailable',
                    body: 'The moderator queue could not be loaded.',
                  )
                else if ((snapshot.data ?? const []).isEmpty)
                  const LifeNestStatusMessage(
                    title: 'Queue empty',
                    body: 'No cases are in this queue.',
                  )
                else
                  for (final item in snapshot.data!)
                    LifeNestRecordCard(
                      key: ValueKey('queue-case-${item.id}'),
                      kicker: item.status.isEmpty ? 'Case' : item.status,
                      title: item.id,
                      detail: [
                        if (item.type.isNotEmpty) item.type,
                        if (item.severity.isNotEmpty) item.severity,
                      ].join(' · '),
                      onTap: () => _open(
                        ShellRoutes.moderationCase,
                        parameters: {'caseId': item.id},
                      ),
                    ),
                const SizedBox(height: 8),
                LifeNestButton(
                  key: const ValueKey('queue-report'),
                  label: 'Report content',
                  tone: LifeNestButtonTone.quiet,
                  icon: Icons.flag_outlined,
                  onPressed: () => _open(ShellRoutes.reportContent),
                ),
                const SizedBox(height: 8),
                LifeNestButton(
                  key: const ValueKey('queue-crisis'),
                  label: 'Crisis support',
                  tone: LifeNestButtonTone.quiet,
                  icon: Icons.health_and_safety_outlined,
                  onPressed: () => _open(ShellRoutes.crisisSupport),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}
