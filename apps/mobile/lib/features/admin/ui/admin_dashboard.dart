import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../../medical/data/hospital_review_queue_repository.dart';
import '../../moderation/data/moderation_case_repository.dart';
import '../../protected_transactions/data/protected_transactions_repository.dart';
import '../../shells/shell_route_paths.dart';
import '../../verification/data/verification_appeal_repository.dart';
import '../admin_console_links.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

class _QueueRead<T> {
  const _QueueRead({this.value, this.error});

  final T? value;
  final String? error;
}

class _AdminBoard {
  const _AdminBoard({
    required this.cases,
    required this.appeals,
    required this.disputes,
    required this.hospitals,
  });

  final _QueueRead<List<ModerationCaseSummary>> cases;
  final _QueueRead<List<VerificationAppealRecord>> appeals;
  final _QueueRead<List<ProtectedDisputeSummary>> disputes;
  final _QueueRead<List<HospitalReviewRecord>> hospitals;
}

class AdminDashboardScreen extends StatefulWidget {
  const AdminDashboardScreen({
    super.key,
    this.cases,
    this.appeals,
    this.protectedTransactions,
    this.hospitals,
    this.adminConsoleBaseUrl = lifenestAdminConsoleBaseUrl,
  });

  final ModerationCaseRepository? cases;
  final VerificationAppealRepository? appeals;
  final ProtectedTransactionsRepository? protectedTransactions;
  final HospitalReviewQueueRepository? hospitals;
  final String adminConsoleBaseUrl;

  @override
  State<AdminDashboardScreen> createState() => _AdminDashboardScreenState();
}

class _AdminDashboardScreenState extends State<AdminDashboardScreen> {
  late Future<_AdminBoard> _board = _load();

  @override
  void didUpdateWidget(covariant AdminDashboardScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.cases != widget.cases ||
        oldWidget.appeals != widget.appeals ||
        oldWidget.protectedTransactions != widget.protectedTransactions ||
        oldWidget.hospitals != widget.hospitals ||
        oldWidget.adminConsoleBaseUrl != widget.adminConsoleBaseUrl) {
      _board = _load();
    }
  }

  Future<_AdminBoard> _load() async {
    final results = await Future.wait<Object>([
      _read(
        available: widget.cases != null,
        unavailable: 'Moderation cases were not loaded.',
        failed: 'Moderation cases could not be loaded.',
        load: () => widget.cases!.list(status: 'open'),
      ),
      _read(
        available: widget.appeals != null,
        unavailable: 'Verification requests were not loaded.',
        failed: 'Verification requests could not be loaded.',
        load: () => widget.appeals!.listReviewQueue(),
      ),
      _read(
        available: widget.protectedTransactions != null,
        unavailable: 'Protected disputes were not loaded.',
        failed: 'Protected disputes could not be loaded.',
        load: () => widget.protectedTransactions!.listDisputes(),
      ),
      _read(
        available: widget.hospitals != null,
        unavailable: 'Hospital reviews were not loaded.',
        failed: 'Hospital reviews could not be loaded.',
        load: () => widget.hospitals!.list(),
      ),
    ]);
    return _AdminBoard(
      cases: results[0] as _QueueRead<List<ModerationCaseSummary>>,
      appeals: results[1] as _QueueRead<List<VerificationAppealRecord>>,
      disputes: results[2] as _QueueRead<List<ProtectedDisputeSummary>>,
      hospitals: results[3] as _QueueRead<List<HospitalReviewRecord>>,
    );
  }

  Future<_QueueRead<T>> _read<T>({
    required bool available,
    required String unavailable,
    required String failed,
    required Future<T> Function() load,
  }) async {
    if (!available) {
      return _QueueRead<T>(error: unavailable);
    }
    try {
      return _QueueRead<T>(value: await load());
    } catch (_) {
      return _QueueRead<T>(error: failed);
    }
  }

  void _open(String screenId) {
    final path = ShellRoutes.path(screenId);
    if (path == null) {
      return;
    }
    Navigator.of(context).pushNamed(path);
  }

  Future<void> _copy(String link) async {
    await Clipboard.setData(ClipboardData(text: link));
    if (!mounted) {
      return;
    }
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text('Copied $link')));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<_AdminBoard>(
          future: _board,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            final board = snapshot.data!;
            return SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const LifeNestPageHeader(
                    title: 'Admin',
                    line:
                        'Read-only queue counts. Approve, reject, and suspend stay in the admin console.',
                  ),
                  const SizedBox(height: 16),
                  _queue(
                    title: 'Moderation',
                    read: board.cases,
                    metricKey: 'admin-moderation-open',
                    metricLabel: 'Moderation open',
                    count: (cases) =>
                        cases.where((item) => item.isOpenQueue).length,
                    copyKey: 'admin-copy-moderation',
                    path: adminConsoleModerationPath,
                  ),
                  const SizedBox(height: 16),
                  _queue(
                    title: 'Verification',
                    read: board.appeals,
                    metricKey: 'admin-verification-pending',
                    metricLabel: 'Verification pending',
                    count: (appeals) =>
                        appeals.where((item) => item.isPendingReview).length,
                    copyKey: 'admin-copy-verifications',
                    path: adminConsoleVerificationsPath,
                  ),
                  const SizedBox(height: 16),
                  _queue(
                    title: 'Protected disputes',
                    read: board.disputes,
                    metricKey: 'admin-protected-disputes',
                    metricLabel: 'Protected disputes',
                    count: (disputes) => disputes.length,
                    copyKey: 'admin-copy-disputes',
                    path: adminConsoleProtectedTransactionsPath,
                  ),
                  const SizedBox(height: 16),
                  _queue(
                    title: 'Hospitals',
                    read: board.hospitals,
                    metricKey: 'admin-hospital-pending',
                    metricLabel: 'Hospital pending',
                    count: (hospitals) =>
                        hospitals.where((item) => item.isPending).length,
                    copyKey: 'admin-copy-hospitals',
                    path: adminConsoleHospitalsPath,
                  ),
                  const SizedBox(height: 20),
                  LifeNestButton(
                    key: const ValueKey('admin-queue'),
                    label: 'Moderator queue',
                    icon: Icons.inbox_outlined,
                    onPressed: () => _open(ShellRoutes.moderatorQueue),
                  ),
                  const SizedBox(height: 8),
                  LifeNestButton(
                    key: const ValueKey('admin-verification'),
                    label: 'Verification submission',
                    tone: LifeNestButtonTone.quiet,
                    icon: Icons.assignment_outlined,
                    onPressed: () => _open(ShellRoutes.verificationSubmit),
                  ),
                  const SizedBox(height: 8),
                  LifeNestButton(
                    key: const ValueKey('admin-reports'),
                    label: 'Report content',
                    tone: LifeNestButtonTone.quiet,
                    icon: Icons.flag_outlined,
                    onPressed: () => _open(ShellRoutes.reportContent),
                  ),
                  const SizedBox(height: 8),
                  LifeNestButton(
                    key: const ValueKey('admin-payouts'),
                    label: 'Payouts',
                    tone: LifeNestButtonTone.quiet,
                    icon: Icons.payments_outlined,
                    onPressed: () => _open(ShellRoutes.payouts),
                  ),
                  const SizedBox(height: 8),
                  LifeNestButton(
                    key: const ValueKey('admin-analytics'),
                    label: 'Analytics',
                    tone: LifeNestButtonTone.quiet,
                    icon: Icons.insights_outlined,
                    onPressed: () => _open(ShellRoutes.analytics),
                  ),
                  const SizedBox(height: 8),
                  LifeNestButton(
                    key: const ValueKey('admin-settings'),
                    label: 'Settings',
                    tone: LifeNestButtonTone.quiet,
                    icon: Icons.settings_outlined,
                    onPressed: () => _open(ShellRoutes.settings),
                  ),
                  const SizedBox(height: 8),
                  LifeNestButton(
                    key: const ValueKey('admin-crisis'),
                    label: 'Crisis support',
                    tone: LifeNestButtonTone.quiet,
                    icon: Icons.health_and_safety_outlined,
                    onPressed: () => _open(ShellRoutes.crisisSupport),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _queue<T>({
    required String title,
    required _QueueRead<List<T>> read,
    required String metricKey,
    required String metricLabel,
    required int Function(List<T> records) count,
    required String copyKey,
    required String path,
  }) {
    final link = adminConsoleLink(path, baseUrl: widget.adminConsoleBaseUrl);
    final error = read.error;
    final records = read.value;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (error != null)
          LifeNestStatusMessage(title: title, body: error)
        else
          LifeNestMetric(
            key: ValueKey(metricKey),
            label: metricLabel,
            value: '${count(records!)}',
          ),
        const SizedBox(height: 8),
        SelectableText(link, key: ValueKey('$metricKey-url')),
        const SizedBox(height: 8),
        LifeNestButton(
          key: ValueKey(copyKey),
          label: 'Copy $title link',
          tone: LifeNestButtonTone.quiet,
          icon: Icons.link_outlined,
          onPressed: () => _copy(link),
        ),
      ],
    );
  }
}
