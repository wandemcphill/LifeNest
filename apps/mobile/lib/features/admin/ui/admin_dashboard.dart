import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../../analytics/data/analytics_repository.dart';
import '../../medical/data/hospital_review_queue_repository.dart';
import '../../moderation/data/moderation_case_repository.dart';
import '../../protected_transactions/data/protected_transactions_repository.dart';
import '../../shells/shell_route_paths.dart';
import '../../verification/data/verification_appeal_repository.dart';
import '../../wallet/data/wallet_repository.dart';
import '../admin_console_links.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

enum _QueueIssue { unavailable, failed }

class _QueueRead<T> {
  const _QueueRead.ready(this.value) : issue = null;

  const _QueueRead.issue(this.issue) : value = null;

  final T? value;
  final _QueueIssue? issue;

  String? message({required String unavailable, required String failed}) {
    return switch (issue) {
      null => null,
      _QueueIssue.unavailable => unavailable,
      _QueueIssue.failed => failed,
    };
  }
}

class _AdminBoard {
  const _AdminBoard({
    required this.cases,
    required this.catalog,
    required this.appeals,
    required this.disputes,
    required this.hospitals,
    required this.payouts,
    required this.rooms,
  });

  final _QueueRead<List<ModerationCaseSummary>> cases;
  final _QueueRead<List<ModerationCaseSummary>> catalog;
  final _QueueRead<List<VerificationAppealRecord>> appeals;
  final _QueueRead<List<ProtectedDisputeSummary>> disputes;
  final _QueueRead<List<HospitalReviewRecord>> hospitals;
  final _QueueRead<List<WalletPayout>> payouts;
  final _QueueRead<List<AnalyticsActiveEntity>> rooms;
}

class AdminDashboardScreen extends StatefulWidget {
  const AdminDashboardScreen({
    super.key,
    this.cases,
    this.appeals,
    this.protectedTransactions,
    this.hospitals,
    this.payouts,
    this.rooms,
    this.adminConsoleBaseUrl = lifenestAdminConsoleBaseUrl,
  });

  final ModerationCaseRepository? cases;
  final VerificationAppealRepository? appeals;
  final ProtectedTransactionsRepository? protectedTransactions;
  final HospitalReviewQueueRepository? hospitals;
  final WalletRepository? payouts;
  final AnalyticsRepository? rooms;
  final String adminConsoleBaseUrl;

  @override
  State<AdminDashboardScreen> createState() => _AdminDashboardScreenState();
}

class _AdminDashboardScreenState extends State<AdminDashboardScreen> {
  late Future<_AdminBoard> _board = _load();
  WalletLedgerIntegrityReport? _ledgerIntegrity;
  String? _ledgerIntegrityError;
  bool _ledgerIntegrityBusy = false;

  @override
  void didUpdateWidget(covariant AdminDashboardScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.cases != widget.cases ||
        oldWidget.appeals != widget.appeals ||
        oldWidget.protectedTransactions != widget.protectedTransactions ||
        oldWidget.hospitals != widget.hospitals ||
        oldWidget.payouts != widget.payouts ||
        oldWidget.rooms != widget.rooms ||
        oldWidget.adminConsoleBaseUrl != widget.adminConsoleBaseUrl) {
      _board = _load();
      _ledgerIntegrity = null;
      _ledgerIntegrityError = null;
    }
  }

  Future<void> _verifyLedgerIntegrity() async {
    final wallet = widget.payouts;
    if (wallet == null) {
      setState(() {
        _ledgerIntegrity = null;
        _ledgerIntegrityError =
            'Ledger integrity is unavailable until a wallet repository is connected.';
      });
      return;
    }

    setState(() {
      _ledgerIntegrityBusy = true;
      _ledgerIntegrityError = null;
    });
    try {
      final report = await wallet.verifyLedgerIntegrity();
      if (!mounted) {
        return;
      }
      setState(() {
        _ledgerIntegrity = report;
        _ledgerIntegrityError = null;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _ledgerIntegrity = null;
        _ledgerIntegrityError = 'Ledger integrity could not be loaded.';
      });
    } finally {
      if (mounted) {
        setState(() => _ledgerIntegrityBusy = false);
      }
    }
  }

  Future<_AdminBoard> _load() async {
    final results = await Future.wait<Object>([
      _read(
        available: widget.cases != null,
        load: () => widget.cases!.list(status: 'open'),
      ),
      _read(available: widget.cases != null, load: () => widget.cases!.list()),
      _read(
        available: widget.appeals != null,
        load: () => widget.appeals!.listReviewQueue(),
      ),
      _read(
        available: widget.protectedTransactions != null,
        load: () => widget.protectedTransactions!.listDisputes(),
      ),
      _read(
        available: widget.hospitals != null,
        load: () => widget.hospitals!.list(),
      ),
      _read(
        available: widget.payouts != null,
        load: () => widget.payouts!.listPayouts(),
      ),
      _read(
        available: widget.rooms != null,
        load: () => widget.rooms!.activeRooms(),
      ),
    ]);
    return _AdminBoard(
      cases: results[0] as _QueueRead<List<ModerationCaseSummary>>,
      catalog: results[1] as _QueueRead<List<ModerationCaseSummary>>,
      appeals: results[2] as _QueueRead<List<VerificationAppealRecord>>,
      disputes: results[3] as _QueueRead<List<ProtectedDisputeSummary>>,
      hospitals: results[4] as _QueueRead<List<HospitalReviewRecord>>,
      payouts: results[5] as _QueueRead<List<WalletPayout>>,
      rooms: results[6] as _QueueRead<List<AnalyticsActiveEntity>>,
    );
  }

  Future<_QueueRead<T>> _read<T>({
    required bool available,
    required Future<T> Function() load,
  }) async {
    if (!available) {
      return _QueueRead<T>.issue(_QueueIssue.unavailable);
    }
    try {
      return _QueueRead<T>.ready(await load());
    } catch (_) {
      return _QueueRead<T>.issue(_QueueIssue.failed);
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
    final consoleReady = adminConsoleBaseUrlIsShareable(
      widget.adminConsoleBaseUrl,
    );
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
                  if (!consoleReady) ...[
                    const SizedBox(height: 16),
                    const LifeNestStatusMessage(
                      title: 'Admin console',
                      body: adminConsoleLinkUnavailableMessage,
                    ),
                  ],
                  const SizedBox(height: 16),
                  _queue(
                    title: 'Moderation',
                    read: board.cases,
                    unavailable: 'Moderation cases were not loaded.',
                    failed: 'Moderation cases could not be loaded.',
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
                    unavailable: 'Verification requests were not loaded.',
                    failed: 'Verification requests could not be loaded.',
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
                    unavailable: 'Protected disputes were not loaded.',
                    failed: 'Protected disputes could not be loaded.',
                    metricKey: 'admin-protected-disputes',
                    metricLabel: 'Open protected disputes',
                    count: (disputes) => disputes
                        .where((item) {
                          final status = item.status.trim().toLowerCase();
                          return status.isNotEmpty &&
                              status != 'resolved' &&
                              status != 'closed' &&
                              status != 'cancelled' &&
                              status != 'canceled';
                        })
                        .length,
                    copyKey: 'admin-copy-disputes',
                    path: adminConsoleProtectedTransactionsPath,
                  ),
                  const SizedBox(height: 16),
                  _queue(
                    title: 'Hospitals',
                    read: board.hospitals,
                    unavailable: 'Hospital reviews were not loaded.',
                    failed: 'Hospital reviews could not be loaded.',
                    metricKey: 'admin-hospital-pending',
                    metricLabel: 'Hospital pending',
                    count: (hospitals) =>
                        hospitals.where((item) => item.isPending).length,
                    copyKey: 'admin-copy-hospitals',
                    path: adminConsoleHospitalsPath,
                  ),
                  const SizedBox(height: 16),
                  _queue(
                    title: 'Finance',
                    read: board.payouts,
                    unavailable: 'Finance payouts were not loaded.',
                    failed: 'Finance payouts could not be loaded.',
                    metricKey: 'admin-finance-open',
                    metricLabel: 'Visible finance payouts',
                    count: _openPayoutCount,
                    copyKey: 'admin-copy-finance',
                    path: adminConsoleFinancePath,
                  ),
                  const SizedBox(height: 16),
                  LifeNestButton(
                    key: const ValueKey('admin-ledger-integrity'),
                    label: _ledgerIntegrityBusy
                        ? 'Checking ledger...'
                        : 'Verify ledger integrity',
                    tone: LifeNestButtonTone.quiet,
                    icon: Icons.verified_outlined,
                    onPressed:
                        _ledgerIntegrityBusy ? null : _verifyLedgerIntegrity,
                  ),
                  if (_ledgerIntegrityError != null) ...[
                    const SizedBox(height: 8),
                    LifeNestStatusMessage(
                      title: 'Ledger integrity',
                      body: _ledgerIntegrityError!,
                    ),
                  ],
                  if (_ledgerIntegrity != null) ...[
                    const SizedBox(height: 8),
                    LifeNestMetric(
                      key: const ValueKey('admin-ledger-valid'),
                      label: 'Ledger valid',
                      value: _ledgerIntegrity!.valid ? 'yes' : 'no',
                    ),
                    const SizedBox(height: 8),
                    LifeNestMetric(
                      key: const ValueKey('admin-ledger-checked-at'),
                      label: 'Ledger checked at',
                      value: _ledgerIntegrity!.checkedAt.isEmpty
                          ? 'not provided'
                          : _ledgerIntegrity!.checkedAt,
                    ),
                    const SizedBox(height: 8),
                    LifeNestMetric(
                      key: const ValueKey('admin-ledger-failures'),
                      label: 'Ledger failures',
                      value: '${_ledgerIntegrity!.failures.length}',
                    ),
                  ],
                  const SizedBox(height: 16),
                  _queue(
                    title: 'Rooms',
                    read: board.rooms,
                    unavailable:
                        'Active rooms were not loaded from a durable source.',
                    failed: 'Active rooms could not be loaded.',
                    metricKey: 'admin-active-rooms',
                    metricLabel: 'Active rooms',
                    count: (rooms) =>
                        rooms.where((room) => room.id.trim().isNotEmpty).length,
                    copyKey: 'admin-copy-rooms',
                    path: adminConsoleRoomsPath,
                  ),
                  const SizedBox(height: 16),
                  _queue(
                    title: 'Escalations',
                    read: _matching(
                      board.catalog,
                      (item) => item.hasEscalationSignal,
                    ),
                    unavailable: 'Escalations were not loaded.',
                    failed: 'Escalations could not be loaded.',
                    metricKey: 'admin-escalations',
                    metricLabel: 'Escalations',
                    count: (cases) => cases.length,
                    copyKey: 'admin-copy-escalations',
                    path: adminConsoleEscalationsPath,
                  ),
                  const SizedBox(height: 16),
                  _queue(
                    title: 'Reports',
                    read: _matching(
                      board.catalog,
                      (item) => item.hasMemberReport,
                    ),
                    unavailable: 'Member reports were not loaded.',
                    failed: 'Member reports could not be loaded.',
                    metricKey: 'admin-member-reports',
                    metricLabel: 'Member reports',
                    count: (cases) => cases.length,
                    copyKey: 'admin-copy-reports',
                    path: adminConsoleReportsPath,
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
    required String unavailable,
    required String failed,
    required String metricKey,
    required String metricLabel,
    required int Function(List<T> records) count,
    required String copyKey,
    required String path,
  }) {
    final link = adminConsoleLink(path, baseUrl: widget.adminConsoleBaseUrl);
    final error = read.message(unavailable: unavailable, failed: failed);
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
        if (link != null) ...[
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
      ],
    );
  }
}

_QueueRead<List<ModerationCaseSummary>> _matching(
  _QueueRead<List<ModerationCaseSummary>> source,
  bool Function(ModerationCaseSummary item) include,
) {
  final issue = source.issue;
  if (issue != null) {
    return _QueueRead<List<ModerationCaseSummary>>.issue(issue);
  }
  return _QueueRead<List<ModerationCaseSummary>>.ready(
    source.value!.where(include).toList(growable: false),
  );
}

int _openPayoutCount(List<WalletPayout> payouts) {
  return payouts.where((payout) {
    final id = payout.id.trim();
    final status = payout.status.trim().toLowerCase();
    return id.isNotEmpty &&
        (status == WalletPayoutStatuses.requested ||
            status == WalletPayoutStatuses.approved ||
            status == WalletPayoutStatuses.processing);
  }).length;
}
