import 'package:flutter/material.dart';

import '../../auth/ui/security_pin_prompt.dart';
import '../data/protected_transactions_repository.dart';

enum ProtectedTransactionSurface {
  all,
  checkout,
  detail,
  release,
  dispute,
  visitSafety,
}

class ProtectedTransactionScreen extends StatefulWidget {
  final ProtectedTransactionsRepository? repository;
  final String? transactionId;
  final ProtectedTransactionSurface surface;

  const ProtectedTransactionScreen({
    super.key,
    this.repository,
    this.transactionId,
    this.surface = ProtectedTransactionSurface.all,
  });

  @override
  State<ProtectedTransactionScreen> createState() =>
      _ProtectedTransactionScreenState();
}

class ProtectedCheckoutScreen extends StatelessWidget {
  final ProtectedTransactionsRepository? repository;

  const ProtectedCheckoutScreen({super.key, this.repository});

  @override
  Widget build(BuildContext context) {
    return ProtectedTransactionScreen(
      repository: repository,
      surface: ProtectedTransactionSurface.checkout,
    );
  }
}

class EscrowDetailScreen extends StatelessWidget {
  final ProtectedTransactionsRepository? repository;
  final String? transactionId;

  const EscrowDetailScreen({super.key, this.repository, this.transactionId});

  @override
  Widget build(BuildContext context) {
    return ProtectedTransactionScreen(
      repository: repository,
      transactionId: transactionId,
      surface: ProtectedTransactionSurface.detail,
    );
  }
}

class EscrowReleaseScreen extends StatelessWidget {
  final ProtectedTransactionsRepository? repository;
  final String? transactionId;

  const EscrowReleaseScreen({super.key, this.repository, this.transactionId});

  @override
  Widget build(BuildContext context) {
    return ProtectedTransactionScreen(
      repository: repository,
      transactionId: transactionId,
      surface: ProtectedTransactionSurface.release,
    );
  }
}

class ProtectedDisputeScreen extends StatelessWidget {
  final ProtectedTransactionsRepository? repository;
  final String? transactionId;

  const ProtectedDisputeScreen({
    super.key,
    this.repository,
    this.transactionId,
  });

  @override
  Widget build(BuildContext context) {
    return ProtectedTransactionScreen(
      repository: repository,
      transactionId: transactionId,
      surface: ProtectedTransactionSurface.dispute,
    );
  }
}

class VisitSafetyScreen extends StatelessWidget {
  final ProtectedTransactionsRepository? repository;

  const VisitSafetyScreen({super.key, this.repository});

  @override
  Widget build(BuildContext context) {
    return ProtectedTransactionScreen(
      repository: repository,
      surface: ProtectedTransactionSurface.visitSafety,
    );
  }
}

class _ProtectedTransactionScreenState
    extends State<ProtectedTransactionScreen> {
  final _amountController = TextEditingController();
  final _recipientController = TextEditingController();
  final _pinController = TextEditingController();
  final _disputeController = TextEditingController();
  final _disputeIdController = TextEditingController();
  final _evidenceShaController = TextEditingController();
  final _evidenceTypeController = TextEditingController(text: 'document');
  final _gpsLatitudeController = TextEditingController();
  final _gpsLongitudeController = TextEditingController();
  final _gpsAccuracyController = TextEditingController();
  var _mode = 'escrow_optional';
  var _preference = 'escrow';
  var _releaseMethod = 'pin';
  ProtectedTransactionQuote? _quote;
  ProtectedTransaction? _transaction;
  EscrowReleaseChallenge? _challenge;
  VisitSafetySession? _visitSession;
  VisitSafetyLog? _gpsLog;
  List<VisitSafetyLog> _visitLogs = const <VisitSafetyLog>[];
  String? _visitLogsError;
  List<TrustSignal> _trustSignals = const <TrustSignal>[];
  bool _busy = false;
  String? _notice;

  @override
  void dispose() {
    _amountController.dispose();
    _recipientController.dispose();
    _pinController.dispose();
    _disputeController.dispose();
    _disputeIdController.dispose();
    _evidenceShaController.dispose();
    _evidenceTypeController.dispose();
    _gpsLatitudeController.dispose();
    _gpsLongitudeController.dispose();
    _gpsAccuracyController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.repository == null) {
      return const Scaffold(
        body: Center(
          child: Padding(
            padding: EdgeInsets.all(24),
            child: Text(
              'Protected checkout is unavailable until a transactions repository is connected.',
              textAlign: TextAlign.center,
            ),
          ),
        ),
      );
    }

    final quote = _quote;
    final transaction = _transaction;
    final trustSignals = _trustSignals.isEmpty
        ? (quote?.trustSignals ?? const <String>[])
              .map((signal) => TrustSignal(signal: signal, active: true))
              .toList(growable: false)
        : _trustSignals;
    bool trustActive(String signal, {bool fallback = false}) {
      return trustSignals
          .where((entry) => entry.signal == signal)
          .map((entry) => entry.active)
          .fold(fallback, (previous, active) => previous || active);
    }

    final theme = Theme.of(context);
    final showCheckout =
        widget.surface == ProtectedTransactionSurface.all ||
        widget.surface == ProtectedTransactionSurface.checkout;
    final showDetail =
        widget.surface == ProtectedTransactionSurface.all ||
        widget.surface == ProtectedTransactionSurface.detail ||
        widget.surface == ProtectedTransactionSurface.checkout;
    final showRelease =
        widget.surface == ProtectedTransactionSurface.all ||
        widget.surface == ProtectedTransactionSurface.release;
    final showDispute =
        widget.surface == ProtectedTransactionSurface.all ||
        widget.surface == ProtectedTransactionSurface.dispute;
    final showVisitSafety =
        widget.surface == ProtectedTransactionSurface.all ||
        widget.surface == ProtectedTransactionSurface.visitSafety;

    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Row(
              children: [
                Icon(
                  Icons.verified_user_outlined,
                  color: theme.colorScheme.primary,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Protected checkout',
                    style: theme.textTheme.headlineSmall,
                  ),
                ),
                IconButton(
                  tooltip: 'Refresh',
                  onPressed: _busy ? null : _refreshTransaction,
                  icon: const Icon(Icons.refresh),
                ),
              ],
            ),
            const SizedBox(height: 16),
            if (showDetail) ...[
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _TrustChip(
                    label: 'Escrow available',
                    active: trustActive(
                      'escrow_available',
                      fallback: quote?.useEscrow ?? false,
                    ),
                  ),
                  _TrustChip(
                    label: 'Protected checkout',
                    active: trustActive(
                      'protected_checkout',
                      fallback: quote?.useEscrow ?? false,
                    ),
                  ),
                  _TrustChip(
                    label: 'Verified transaction',
                    active: trustActive(
                      'verified_transaction',
                      fallback:
                          transaction?.status == 'funded_held' ||
                          transaction?.status == 'released',
                    ),
                  ),
                  _TrustChip(
                    label: 'Trusted provider',
                    active: trustActive('trusted_provider'),
                  ),
                ],
              ),
              const SizedBox(height: 16),
            ],
            if (showCheckout) ...[
              _Section(
                title: 'Checkout',
                icon: Icons.shopping_bag_outlined,
                child: Column(
                  children: [
                    TextField(
                      controller: _amountController,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Amount',
                        prefixText: 'NGN ',
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _recipientController,
                      decoration: const InputDecoration(
                        labelText: 'Provider or storefront',
                      ),
                    ),
                    const SizedBox(height: 12),
                    SegmentedButton<String>(
                      segments: const [
                        ButtonSegment(
                          value: 'direct',
                          icon: Icon(Icons.flash_on_outlined),
                          label: Text('Direct'),
                        ),
                        ButtonSegment(
                          value: 'escrow_optional',
                          icon: Icon(Icons.shield_outlined),
                          label: Text('Optional'),
                        ),
                        ButtonSegment(
                          value: 'escrow_required',
                          icon: Icon(Icons.lock_outline),
                          label: Text('Required'),
                        ),
                      ],
                      selected: {_mode},
                      onSelectionChanged: (value) {
                        setState(() => _mode = value.first);
                      },
                    ),
                    const SizedBox(height: 12),
                    SwitchListTile(
                      value: _preference == 'escrow',
                      onChanged: (value) {
                        setState(
                          () => _preference = value ? 'escrow' : 'direct',
                        );
                      },
                      title: const Text('Use escrow protection'),
                      secondary: const Icon(Icons.security_outlined),
                      contentPadding: EdgeInsets.zero,
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: FilledButton.icon(
                            onPressed: _busy ? null : _quoteCheckout,
                            icon: const Icon(Icons.request_quote_outlined),
                            label: const Text('Quote'),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: FilledButton.tonalIcon(
                            onPressed: _busy ? null : _startCheckout,
                            icon: const Icon(Icons.payments_outlined),
                            label: const Text('Checkout'),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
            ],
            if (showDetail) ...[
              if (quote == null || transaction == null)
                const _StatusTile(
                  icon: Icons.account_balance_wallet_outlined,
                  title: 'No funded transaction yet',
                  subtitle:
                      'Quote and checkout a real protected amount to see totals here.',
                )
              else
                _MoneySummary(quote: quote, transaction: transaction),
              const SizedBox(height: 12),
            ],
            if (showRelease) ...[
              _Section(
                title: 'Release',
                icon: Icons.qr_code_2_outlined,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    SegmentedButton<String>(
                      segments: const [
                        ButtonSegment(
                          value: 'pin',
                          icon: Icon(Icons.pin_outlined),
                          label: Text('PIN'),
                        ),
                        ButtonSegment(
                          value: 'qr',
                          icon: Icon(Icons.qr_code_scanner_outlined),
                          label: Text('QR'),
                        ),
                      ],
                      selected: {_releaseMethod},
                      onSelectionChanged: (value) {
                        setState(() => _releaseMethod = value.first);
                      },
                    ),
                    const SizedBox(height: 12),
                    FilledButton.tonalIcon(
                      onPressed: _busy ? null : _createReleaseChallenge,
                      icon: const Icon(Icons.key_outlined),
                      label: const Text('Create release'),
                    ),
                    if (_challenge != null) ...[
                      const SizedBox(height: 12),
                      SelectableText(
                        _releaseMethod == 'qr'
                            ? _challenge!.qrPayload ?? ''
                            : _challenge!.secret ?? '',
                        style: theme.textTheme.titleMedium,
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        key: const ValueKey('escrow-release-code'),
                        controller: _pinController,
                        decoration: const InputDecoration(
                          labelText: 'Release code',
                        ),
                      ),
                      const SizedBox(height: 12),
                      FilledButton.icon(
                        onPressed: _busy ? null : _releaseEscrow,
                        icon: const Icon(Icons.lock_open_outlined),
                        label: const Text('Release escrow'),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 12),
            ],
            if (showDispute) ...[
              _Section(
                title: 'Dispute',
                icon: Icons.report_problem_outlined,
                child: Column(
                  children: [
                    TextField(
                      controller: _disputeController,
                      maxLines: 2,
                      decoration: const InputDecoration(labelText: 'Reason'),
                    ),
                    const SizedBox(height: 12),
                    Align(
                      alignment: Alignment.centerRight,
                      child: OutlinedButton.icon(
                        onPressed: _busy ? null : _openDispute,
                        icon: const Icon(Icons.gavel_outlined),
                        label: const Text('Open dispute'),
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: _disputeIdController,
                      decoration: const InputDecoration(
                        labelText: 'Dispute id',
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _evidenceShaController,
                      decoration: const InputDecoration(
                        labelText: 'Evidence SHA-256',
                        hintText: '64-character hex digest',
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _evidenceTypeController,
                      decoration: const InputDecoration(
                        labelText: 'Evidence type',
                      ),
                    ),
                    const SizedBox(height: 12),
                    Align(
                      alignment: Alignment.centerRight,
                      child: OutlinedButton.icon(
                        onPressed: _busy ? null : _createEvidenceIntent,
                        icon: const Icon(Icons.upload_file_outlined),
                        label: const Text('Create evidence upload intent'),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
            ],
            if (showVisitSafety) ...[
              _Section(
                title: 'Visit safety',
                icon: Icons.location_on_outlined,
                child: Column(
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: FilledButton.tonalIcon(
                            onPressed: _busy ? null : _checkIn,
                            icon: const Icon(Icons.login_outlined),
                            label: const Text('Check in'),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: _busy ? null : _checkOut,
                            icon: const Icon(Icons.logout_outlined),
                            label: const Text('Check out'),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    const _StatusTile(
                      icon: Icons.privacy_tip_outlined,
                      title: 'Location events stay permissioned',
                      subtitle:
                          'Detailed logs and no-checkout scans are handled by review teams.',
                    ),
                  ],
                ),
              ),
              if (_visitSession != null) ...[
                const SizedBox(height: 12),
                _StatusTile(
                  icon: Icons.health_and_safety_outlined,
                  title: 'Visit ${_visitSession!.status}',
                  subtitle: _visitSession!.suspiciousReasons.join(', '),
                ),
                const SizedBox(height: 12),
                _Section(
                  title: 'Visit GPS log',
                  icon: Icons.my_location_outlined,
                  child: Column(
                    children: [
                      TextField(
                        controller: _gpsLatitudeController,
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                          signed: true,
                        ),
                        decoration: const InputDecoration(
                          labelText: 'Latitude (optional)',
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _gpsLongitudeController,
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                          signed: true,
                        ),
                        decoration: const InputDecoration(
                          labelText: 'Longitude (optional)',
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _gpsAccuracyController,
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                        ),
                        decoration: const InputDecoration(
                          labelText: 'Accuracy meters (optional)',
                        ),
                      ),
                      const SizedBox(height: 12),
                      Align(
                        alignment: Alignment.centerRight,
                        child: OutlinedButton.icon(
                          onPressed: _busy ? null : _logGps,
                          icon: const Icon(Icons.upload_outlined),
                          label: const Text('Log GPS event'),
                        ),
                      ),
                      if (_gpsLog != null) ...[
                        const SizedBox(height: 12),
                        _StatusTile(
                          icon: Icons.check_circle_outline,
                          title: 'GPS log ${_gpsLog!.id}',
                          subtitle:
                              '${_gpsLog!.eventType} · ${_gpsLog!.createdAt ?? 'time not provided'}',
                        ),
                      ],
                      const SizedBox(height: 12),
                      Align(
                        alignment: Alignment.centerRight,
                        child: OutlinedButton.icon(
                          onPressed: _busy ? null : _loadVisitLogs,
                          icon: const Icon(Icons.list_alt_outlined),
                          label: const Text('Load logs'),
                        ),
                      ),
                      if (_visitLogsError != null) ...[
                        const SizedBox(height: 12),
                        _StatusTile(
                          icon: Icons.error_outline,
                          title: 'Visit logs unavailable',
                          subtitle: _visitLogsError!,
                        ),
                      ],
                      if (_visitLogs.isNotEmpty) ...[
                        const SizedBox(height: 12),
                        for (final log in _visitLogs)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: _StatusTile(
                              icon: Icons.timeline_outlined,
                              title: log.eventType.isEmpty
                                  ? (log.id.isEmpty ? 'Log' : log.id)
                                  : log.eventType,
                              subtitle: [
                                if (log.createdAt != null &&
                                    log.createdAt!.isNotEmpty)
                                  log.createdAt!,
                                if (log.latitude != null &&
                                    log.longitude != null)
                                  '${log.latitude}, ${log.longitude}',
                                if (log.accuracyMeters != null)
                                  '±${log.accuracyMeters}m',
                                if (log.id.isNotEmpty) log.id,
                              ].where((part) => part.isNotEmpty).join(' · '),
                            ),
                          ),
                      ],
                    ],
                  ),
                ),
              ],
            ],
            if (!showCheckout &&
                !showRelease &&
                !showDispute &&
                !showVisitSafety) ...[
              if (transaction == null)
                const _StatusTile(
                  icon: Icons.receipt_long_outlined,
                  title: 'No transaction loaded',
                  subtitle: 'Open a real protected transaction id to continue.',
                )
              else
                _StatusTile(
                  icon: Icons.receipt_long_outlined,
                  title: transaction.protectedReference,
                  subtitle:
                      '${transaction.entityType} - ${transaction.currency} ${transaction.totalPaymentAmount.toStringAsFixed(0)}',
                ),
            ],
            if (_notice != null) ...[
              const SizedBox(height: 12),
              _StatusTile(
                icon: Icons.info_outline,
                title: _notice!,
                subtitle: transaction?.protectedReference ?? '',
              ),
            ],
          ],
        ),
      ),
    );
  }

  JsonMap get _checkoutInput => <String, Object?>{
    'amount': double.tryParse(_amountController.text) ?? 0,
    'currency': 'NGN',
    'requestedMode': _mode,
    'protectionPreference': _preference,
    'recipientId': _recipientController.text.trim(),
    'recipientType': 'professional',
    'entityType': 'provider_service',
    'entityId': _recipientController.text.trim().isEmpty
        ? 'unspecified-service'
        : _recipientController.text.trim(),
    'purpose': 'consultation',
    'metadata': <String, Object?>{'source': 'mobile'},
  };

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _notice = null;
    });
    try {
      await action();
    } catch (error) {
      setState(() => _notice = error.toString());
    } finally {
      if (mounted) {
        setState(() => _busy = false);
      }
    }
  }

  Future<void> _quoteCheckout() {
    return _run(() async {
      final quote = await widget.repository?.quote(_checkoutInput);
      setState(() {
        _quote = quote;
        _trustSignals = _signalsFromQuote(_quote);
        _notice = quote == null
            ? 'Quote unavailable'
            : 'Quote ready';
      });
    });
  }

  Future<void> _startCheckout() {
    return _run(() async {
      final result = await widget.repository?.checkout(_checkoutInput);
      setState(() {
        _quote = result?.quote;
        _transaction = result?.transaction;
        _trustSignals = _signalsFromQuote(_quote);
        _notice = result == null
            ? 'Checkout unavailable'
            : (result.mode == 'direct'
                  ? 'Direct checkout ready'
                  : 'Escrow created');
      });
    });
  }

  Future<void> _refreshTransaction() {
    return _run(() async {
      final id = widget.transactionId ?? _transaction?.id;
      if (id == null || id.isEmpty) {
        _notice = 'No transaction selected';
        return;
      }
      final transaction = await widget.repository?.getTransaction(id);
      var signals = _trustSignals;
      if (transaction != null && widget.repository != null) {
        signals = await widget.repository!.trustSignals(
          entityType: transaction.entityType,
          entityId: transaction.entityId,
        );
      }
      setState(() {
        _transaction = transaction ?? _transaction;
        _trustSignals = signals;
      });
    });
  }

  Future<void> _createReleaseChallenge() {
    return _run(() async {
      final transactionId = widget.transactionId ?? _transaction?.id;
      if (transactionId == null || transactionId.isEmpty) {
        setState(() => _notice = 'No transaction selected');
        return;
      }
      final challenge = await widget.repository?.createReleaseChallenge(
        transactionId,
        method: _releaseMethod,
      );
      setState(() {
        _challenge = challenge;
        _pinController.clear();
        _notice = challenge == null
            ? 'Release challenge unavailable'
            : 'Release challenge ready';
      });
    });
  }

  Future<void> _releaseEscrow() {
    return _run(() async {
      final challenge = _challenge;
      final transactionId = widget.transactionId ?? _transaction?.id;
      if (challenge == null || transactionId == null || transactionId.isEmpty) {
        _notice = 'Release challenge missing';
        return;
      }
      final code = _pinController.text.trim();
      if (code.isEmpty) {
        setState(() => _notice = 'Enter the release code.');
        return;
      }
      final pin = await askSecurityPin(
        context,
        purpose:
            'Enter your 4-digit account security PIN to release escrow. This is separate from the release code.',
      );
      if (!mounted || pin == null) {
        return;
      }
      await widget.repository?.release(
        transactionId,
        challengeId: challenge.id,
        code: code,
        method: challenge.method,
        pin: pin,
      );
      setState(() => _notice = 'Release submitted');
    });
  }

  Future<void> _openDispute() {
    return _run(() async {
      final transactionId = widget.transactionId ?? _transaction?.id;
      if (transactionId == null || transactionId.isEmpty) {
        setState(() => _notice = 'No transaction selected');
        return;
      }
      final opened = await widget.repository?.openDispute(
        transactionId,
        reason: _disputeController.text.trim().isEmpty
            ? 'Completion evidence needs review'
            : _disputeController.text.trim(),
      );
      final disputeId = opened?['id']?.toString();
      if (disputeId != null && disputeId.isNotEmpty) {
        _disputeIdController.text = disputeId;
      }
      setState(
        () => _notice = disputeId == null || disputeId.isEmpty
            ? 'Dispute opened'
            : 'Dispute opened: $disputeId',
      );
    });
  }

  Future<void> _createEvidenceIntent() {
    return _run(() async {
      final disputeId = _disputeIdController.text.trim();
      if (disputeId.isEmpty) {
        setState(() => _notice = 'Enter a dispute id before creating evidence intent');
        return;
      }
      final sha256 = _evidenceShaController.text.trim().toLowerCase();
      if (!RegExp(r'^[a-f0-9]{64}$').hasMatch(sha256)) {
        setState(
          () => _notice = 'Enter a 64-character hex SHA-256 of the evidence file',
        );
        return;
      }
      final evidenceType = _evidenceTypeController.text.trim().isEmpty
          ? 'document'
          : _evidenceTypeController.text.trim();
      final result = await widget.repository?.createDisputeEvidenceUploadIntent(
        disputeId,
        sha256: sha256,
        evidenceType: evidenceType,
      );
      final evidence = result?['evidence'];
      final evidenceId = evidence is Map
          ? evidence['id']?.toString()
          : null;
      final hasUploadIntent = result?['uploadIntent'] != null;
      setState(() {
        _notice = evidenceId == null || evidenceId.isEmpty
            ? (hasUploadIntent
                ? 'Evidence upload intent created'
                : 'Evidence intent response returned without an evidence id')
            : (hasUploadIntent
                ? 'Evidence upload intent created: $evidenceId'
                : 'Evidence recorded without upload intent: $evidenceId');
      });
    });
  }

  Future<void> _logGps() {
    return _run(() async {
      final session = _visitSession;
      if (session == null || session.id.isEmpty) {
        setState(() => _notice = 'Check in before logging GPS');
        return;
      }
      final latitude = _optionalDouble(_gpsLatitudeController.text);
      final longitude = _optionalDouble(_gpsLongitudeController.text);
      final accuracyMeters = _optionalDouble(_gpsAccuracyController.text);
      final log = await widget.repository?.logGps(
        session.id,
        latitude: latitude,
        longitude: longitude,
        accuracyMeters: accuracyMeters,
      );
      setState(() {
        _gpsLog = log;
        _notice = log == null || log.id.isEmpty
            ? 'GPS log response did not include a log id'
            : 'GPS log recorded: ${log.id} (${log.eventType})';
      });
    });
  }

  Future<void> _loadVisitLogs() {
    return _run(() async {
      final session = _visitSession;
      if (session == null || session.id.isEmpty) {
        setState(() {
          _visitLogsError = 'Check in before loading visit logs.';
          _visitLogs = const <VisitSafetyLog>[];
          _notice = 'Check in before loading visit logs';
        });
        return;
      }
      try {
        final logs =
            await widget.repository?.visitSafetyLogs(session.id) ??
            const <VisitSafetyLog>[];
        setState(() {
          _visitLogs = logs;
          _visitLogsError = null;
          _notice = logs.isEmpty
              ? 'No visit logs were returned for this session'
              : 'Loaded ${logs.length} visit log${logs.length == 1 ? '' : 's'}';
        });
      } catch (error) {
        setState(() {
          _visitLogs = const <VisitSafetyLog>[];
          _visitLogsError = error.toString();
          _notice = 'Visit logs could not be loaded';
        });
      }
    });
  }

  Future<void> _checkIn() {
    return _run(() async {
      final providerId = _recipientController.text.trim();
      if (providerId.isEmpty) {
        setState(() => _notice = 'Enter a provider before check-in');
        return;
      }
      final session =
          _visitSession ??
          await widget.repository?.createVisitSafetySession(<String, Object?>{
            'providerId': providerId,
            'entityType': 'provider_service',
            'entityId': providerId,
            'expectedDurationMinutes': 60,
          });
      if (session == null) {
        setState(() => _notice = 'Visit safety session unavailable');
        return;
      }
      final checkedIn = await widget.repository?.checkIn(session.id);
      setState(() {
        _visitSession = checkedIn ?? session;
        _notice = checkedIn == null
            ? 'Visit check-in unavailable'
            : 'Visit checked in';
      });
    });
  }

  Future<void> _checkOut() {
    return _run(() async {
      final session = _visitSession;
      if (session == null) {
        _notice = 'No active visit session';
        return;
      }
      final checkedOut = await widget.repository?.checkOut(session.id);
      setState(() {
        _visitSession = checkedOut ?? session;
        _notice = checkedOut == null
            ? 'Visit check-out unavailable'
            : 'Visit checked out';
      });
    });
  }

  List<TrustSignal> _signalsFromQuote(ProtectedTransactionQuote? quote) {
    return quote?.trustSignals
            .map((signal) => TrustSignal(signal: signal, active: true))
            .toList(growable: false) ??
        const <TrustSignal>[];
  }

  double? _optionalDouble(String raw) {
    final text = raw.trim();
    if (text.isEmpty) {
      return null;
    }
    return double.tryParse(text);
  }
}

class _MoneySummary extends StatelessWidget {
  final ProtectedTransactionQuote quote;
  final ProtectedTransaction transaction;

  const _MoneySummary({required this.quote, required this.transaction});

  @override
  Widget build(BuildContext context) {
    return _Section(
      title: transaction.status,
      icon: Icons.account_balance_wallet_outlined,
      child: Row(
        children: [
          Expanded(
            child: _Metric(label: 'Principal', value: quote.amount),
          ),
          Expanded(
            child: _Metric(label: 'Fee', value: quote.escrowFeeAmount),
          ),
          Expanded(
            child: _Metric(label: 'Total', value: quote.totalPaymentAmount),
          ),
        ],
      ),
    );
  }
}

class _Metric extends StatelessWidget {
  final String label;
  final double value;

  const _Metric({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: Theme.of(context).textTheme.labelMedium),
        Text('NGN ${value.toStringAsFixed(0)}'),
      ],
    );
  }
}

class _TrustChip extends StatelessWidget {
  final String label;
  final bool active;

  const _TrustChip({required this.label, required this.active});

  @override
  Widget build(BuildContext context) {
    return Chip(
      avatar: Icon(active ? Icons.check_circle : Icons.radio_button_unchecked),
      label: Text(label),
    );
  }
}

class _Section extends StatelessWidget {
  final String title;
  final IconData icon;
  final Widget child;

  const _Section({
    required this.title,
    required this.icon,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(icon),
                const SizedBox(width: 8),
                Text(title, style: Theme.of(context).textTheme.titleMedium),
              ],
            ),
            const SizedBox(height: 12),
            child,
          ],
        ),
      ),
    );
  }
}

class _StatusTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;

  const _StatusTile({
    required this.icon,
    required this.title,
    required this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    return ListTile(
      leading: Icon(icon),
      title: Text(title),
      subtitle: subtitle.isEmpty ? null : Text(subtitle),
      tileColor: Theme.of(context).colorScheme.surfaceContainerHighest,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
    );
  }
}

