import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/navigation/lifenest_route_dispatcher.dart';
import '../../../core/providers/lifenest_providers.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../../auth/data/auth_repository.dart';
import '../../auth/data/auth_session_controller.dart';
import '../../auth/ui/security_pin_prompt.dart';
import '../../wallet/data/wallet_repository.dart';

class PayoutOverviewScreen extends StatefulWidget {
  const PayoutOverviewScreen({
    super.key,
    this.walletRepository,
    this.accountId,
  });

  final WalletRepository? walletRepository;
  final String? accountId;

  @override
  State<PayoutOverviewScreen> createState() => _PayoutOverviewScreenState();
}

class _PayoutOverviewScreenState extends State<PayoutOverviewScreen> {
  late Future<_PayoutBoard> _board = _load();

  Future<_PayoutBoard> _load() async {
    final repository = widget.walletRepository;
    final accountId = widget.accountId?.trim() ?? '';
    if (repository == null || accountId.isEmpty) {
      return const _PayoutBoard(
        error: 'Payouts open after an account id is present.',
      );
    }

    try {
      final wallet = await repository.getWallet(accountId);
      final payouts = await repository.listPayouts(accountId: accountId);
      return _PayoutBoard(wallet: wallet, payouts: payouts);
    } catch (_) {
      return const _PayoutBoard(error: 'Payouts could not be loaded.');
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_PayoutBoard>(
      future: _board,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }

        final board = snapshot.data!;
        if (board.error != null) {
          return LifeNestStatusMessage(
            title: 'Payouts unavailable',
            body: board.error!,
          );
        }

        final wallet = board.wallet!;
        return ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            const LifeNestPageHeader(
              title: 'Payouts',
              line: 'Balance readiness and recent payout history.',
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 12,
              runSpacing: 12,
              children: [
                LifeNestMetric(
                  label: 'Available',
                  value: '${wallet.availableBalance} ${wallet.currency}',
                ),
                LifeNestMetric(
                  label: 'Pending',
                  value: '${wallet.pendingBalance} ${wallet.currency}',
                ),
              ],
            ),
            const SizedBox(height: 16),
            LifeNestSection(
              title: 'Readiness',
              child: Column(
                children: [
                  LifeNestRecordCard(
                    title: wallet.availableBalance > 0
                        ? 'Ready for a payout request'
                        : 'No payout balance yet',
                    detail: wallet.availableBalance > 0
                        ? 'Open the request route to submit an amount against this balance.'
                        : 'A payout request needs available funds first.',
                    onTap: wallet.availableBalance > 0
                        ? () => Navigator.of(
                            context,
                          ).pushNamed('/wallet/payouts/request')
                        : null,
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            LifeNestSection(
              title: 'Recent payouts',
              child: board.payouts.isEmpty
                  ? const LifeNestStatusMessage(
                      title: 'No payouts yet',
                      body: 'Payout history will appear here after a request.',
                    )
                  : Column(
                      children: [
                        for (final payout in board.payouts)
                          LifeNestRecordCard(
                            title: '${payout.amount} ${payout.currency}',
                            detail: '${payout.status} · ${payout.reference}',
                            onTap: payout.id.trim().isEmpty
                                ? null
                                : () => Navigator.of(context).pushNamed(
                                    '/wallet/payouts/${Uri.encodeComponent(payout.id)}/review',
                                  ),
                          ),
                      ],
                    ),
            ),
          ],
        );
      },
    );
  }
}

class PayoutRequestScreen extends StatefulWidget {
  const PayoutRequestScreen({super.key, this.walletRepository, this.accountId});

  final WalletRepository? walletRepository;
  final String? accountId;

  @override
  State<PayoutRequestScreen> createState() => _PayoutRequestScreenState();
}

class _PayoutRequestScreenState extends State<PayoutRequestScreen> {
  late Future<WalletBalance?> _wallet = _load();
  final TextEditingController _amount = TextEditingController();
  final TextEditingController _reference = TextEditingController();
  bool _submitting = false;
  String? _status;

  Future<WalletBalance?> _load() async {
    final repository = widget.walletRepository;
    final accountId = widget.accountId?.trim() ?? '';
    if (repository == null || accountId.isEmpty) {
      return null;
    }
    return repository.getWallet(accountId);
  }

  @override
  void dispose() {
    _amount.dispose();
    _reference.dispose();
    super.dispose();
  }

  Future<void> _submit(WalletBalance wallet) async {
    final repository = widget.walletRepository;
    final accountId = widget.accountId?.trim() ?? '';
    if (repository == null || accountId.isEmpty || _submitting) {
      return;
    }

    final amount = num.tryParse(_amount.text.trim());
    if (amount == null || amount <= 0) {
      setState(() {
        _status = 'Enter a payout amount greater than zero.';
      });
      return;
    }
    if (amount > wallet.availableBalance) {
      setState(() {
        _status = 'That amount is above the available balance.';
      });
      return;
    }

    setState(() {
      _submitting = true;
      _status = null;
    });

    try {
      final result = await repository.requestPayout(
        WalletPayoutRequest(
          accountId: accountId,
          amount: amount,
          currency: wallet.currency,
          reference: _reference.text.trim().isEmpty
              ? null
              : _reference.text.trim(),
          metadata: const {'destinationConfirmation': 'pending_provider_form'},
        ),
      );
      if (!mounted) {
        return;
      }
      if (result.isRejected) {
        setState(() {
          _status =
              result.rejection?.reason ?? 'The payout request was rejected.';
        });
      } else {
        setState(() {
          _status =
              'Payout requested${result.payout == null ? '' : ' · ${result.payout!.status}'}. Destination confirmation still finishes with the provider form.';
          _wallet = _load();
        });
      }
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _status = 'The payout request could not be submitted.';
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
    return FutureBuilder<WalletBalance?>(
      future: _wallet,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }

        final wallet = snapshot.data;
        return ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            const LifeNestPageHeader(
              title: 'Request payout',
              line: 'Submit an amount against available wallet balance.',
            ),
            const SizedBox(height: 16),
            if (wallet == null)
              const LifeNestStatusMessage(
                title: 'Payout request unavailable',
                body: 'This request opens after an account id is present.',
              )
            else ...[
              LifeNestSection(
                title: 'Balance check',
                child: Column(
                  children: [
                    LifeNestRecordCard(
                      title:
                          '${wallet.availableBalance} ${wallet.currency} ready',
                      detail:
                          '${wallet.pendingBalance} ${wallet.currency} still pending',
                    ),
                    const LifeNestRecordCard(
                      title: 'Destination confirmation stays outside',
                      detail:
                          'Provider destination details finish after this amount request is accepted.',
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              TextField(
                controller: _amount,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: const InputDecoration(
                  labelText: 'Amount',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _reference,
                decoration: const InputDecoration(
                  labelText: 'Reference (optional)',
                  border: OutlineInputBorder(),
                ),
              ),
              if (_status != null) ...[
                const SizedBox(height: 12),
                LifeNestStatusMessage(title: 'Request status', body: _status!),
              ],
              const SizedBox(height: 16),
              LifeNestButton(
                label: _submitting ? 'Submitting…' : 'Submit payout request',
                icon: Icons.send_rounded,
                onPressed: _submitting || wallet.availableBalance <= 0
                    ? null
                    : () => _submit(wallet),
              ),
              const SizedBox(height: 8),
              LifeNestButton(
                label: 'Back to payouts',
                tone: LifeNestButtonTone.quiet,
                icon: Icons.arrow_back_rounded,
                onPressed: () => Navigator.of(context).maybePop(),
              ),
            ],
          ],
        );
      },
    );
  }
}

class AccountSettingsScreen extends StatelessWidget {
  const AccountSettingsScreen({
    super.key,
    this.accountId,
    this.notificationUserId,
    this.providers,
    this.authRepository,
    this.sessionController,
    this.startSignedIn = false,
  });

  final String? accountId;
  final String? notificationUserId;
  final LifeNestProviders? providers;
  final LifeNestAuthRepository? authRepository;
  final LifeNestAuthSessionController? sessionController;
  final bool startSignedIn;

  void _open(BuildContext context, String route) {
    final knownAccount = accountId?.trim() ?? '';
    final knownNotification = notificationUserId?.trim() ?? '';
    Navigator.of(context).pushNamed(
      route,
      arguments: LifeNestRouteDependencies(
        providers: providers,
        notificationUserId: knownAccount.isNotEmpty
            ? knownAccount
            : knownNotification,
        startSignedIn: startSignedIn,
      ),
    );
  }

  Future<void> _signOut(BuildContext context) async {
    await sessionController?.logout();
    if (!context.mounted) {
      return;
    }
    Navigator.of(context).pushNamedAndRemoveUntil('/', (route) => false);
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
      children: [
        const LifeNestPageHeader(
          title: 'Settings',
          line: 'Account routing and nearby member surfaces.',
        ),
        const SizedBox(height: 16),
        LifeNestSection(
          title: 'Account',
          child: Column(
            children: [
              LifeNestRecordCard(
                title: 'Signed-in account',
                detail: accountId?.trim().isNotEmpty == true
                    ? accountId!.trim()
                    : 'No account id on this session.',
              ),
              LifeNestRecordCard(
                title: 'Notification routing',
                detail: notificationUserId?.trim().isNotEmpty == true
                    ? notificationUserId!.trim()
                    : 'No notification user id available.',
              ),
              if (sessionController != null) ...[
                const SizedBox(height: 12),
                LifeNestButton(
                  key: const ValueKey('account-sign-out'),
                  label: 'Sign out',
                  icon: Icons.logout_rounded,
                  tone: LifeNestButtonTone.danger,
                  onPressed: () {
                    _signOut(context);
                  },
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 16),
        LifeNestSection(
          title: 'Nearby routes',
          child: Column(
            children: [
              LifeNestRecordCard(
                title: 'Wallet',
                detail: 'Open balances and recent ledger activity.',
                onTap: () => _open(context, '/wallet'),
              ),
              LifeNestRecordCard(
                title: 'Add money',
                detail: 'Open the amount form. Provider collection stays off.',
                onTap: () => _open(context, '/wallet/add-money'),
              ),
              LifeNestRecordCard(
                title: 'Payment providers',
                detail: 'Choose a Korapay or Paystack label.',
                onTap: () => _open(context, '/wallet/payments/providers'),
              ),
              LifeNestRecordCard(
                title: 'Appreciation history',
                detail: 'Open tip and appreciation ledger lines.',
                onTap: () => _open(context, '/wallet/tips'),
              ),
              LifeNestRecordCard(
                title: 'Payouts',
                detail: 'Open wallet payout readiness and history.',
                onTap: () => _open(context, '/wallet/payouts'),
              ),
              LifeNestRecordCard(
                title: 'Creator studio',
                detail: 'Open metadata submission for creator uploads.',
                onTap: () => _open(context, '/creator/studio'),
              ),
              LifeNestRecordCard(
                title: 'Storefronts',
                detail: 'Browse open storefronts and catalogs.',
                onTap: () => _open(context, '/storefronts'),
              ),
              LifeNestRecordCard(
                title: 'Notifications',
                detail: 'Open the member notification inbox.',
                onTap: () => _open(context, '/notifications'),
              ),
              LifeNestRecordCard(
                title: 'Privacy and consent',
                detail:
                    'Member profile preferences. Parent and NextGen consent are open on their own routes.',
                onTap: () => _open(context, '/settings/privacy-consent'),
              ),
              LifeNestRecordCard(
                title: 'Messages',
                detail: 'Open direct messages for this account.',
                onTap: () => _open(context, '/messages'),
              ),
            ],
          ),
        ),
        if ((authRepository != null || providers != null) &&
            (accountId?.trim().isNotEmpty ?? false)) ...[
          const SizedBox(height: 16),
          LifeNestSection(
            title: 'Devices and sessions',
            child: _AccountSecurityPanel(
              repository:
                  authRepository ?? providers!.read(providers!.authRepository),
              userId: accountId!.trim(),
            ),
          ),
        ],
      ],
    );
  }
}

class _PayoutBoard {
  const _PayoutBoard({this.wallet, this.payouts = const [], this.error});

  final WalletBalance? wallet;
  final List<WalletPayout> payouts;
  final String? error;
}

class _AccountSecurityPanel extends StatefulWidget {
  const _AccountSecurityPanel({
    required this.repository,
    required this.userId,
  });

  final LifeNestAuthRepository repository;
  final String userId;

  @override
  State<_AccountSecurityPanel> createState() => _AccountSecurityPanelState();
}

class _AccountSecurityPanelState extends State<_AccountSecurityPanel> {
  late Future<_SecurityBoard> _board = _load();
  final _questionOne = TextEditingController();
  final _answerOne = TextEditingController();
  final _questionTwo = TextEditingController();
  final _answerTwo = TextEditingController();
  bool _savingRecovery = false;
  String? _recoveryMessage;

  @override
  void dispose() {
    _questionOne.dispose();
    _answerOne.dispose();
    _questionTwo.dispose();
    _answerTwo.dispose();
    super.dispose();
  }

  Future<void> _saveRecovery() async {
    final firstQuestion = _questionOne.text.trim();
    final firstAnswer = _answerOne.text.trim();
    final secondQuestion = _questionTwo.text.trim();
    final secondAnswer = _answerTwo.text.trim();
    if (firstQuestion.isEmpty ||
        firstAnswer.isEmpty ||
        secondQuestion.isEmpty ||
        secondAnswer.isEmpty) {
      setState(
        () => _recoveryMessage = 'Enter both recovery questions and answers.',
      );
      return;
    }
    final pin = await askSecurityPin(
      context,
      purpose: 'Enter your 4-digit security PIN to replace recovery questions.',
    );
    if (!mounted || pin == null) {
      return;
    }
    setState(() {
      _savingRecovery = true;
      _recoveryMessage = null;
    });
    try {
      final count = await widget.repository.updateRecoveryCredentials(
        pin: pin,
        recoveryQuestions: [
          LifeNestRecoveryQuestionSetup(
            question: firstQuestion,
            answer: firstAnswer,
          ),
          LifeNestRecoveryQuestionSetup(
            question: secondQuestion,
            answer: secondAnswer,
          ),
        ],
      );
      if (!mounted) return;
      _answerOne.clear();
      _answerTwo.clear();
      setState(() {
        _recoveryMessage =
            'Saved $count recovery questions. Answers are not shown.';
      });
    } catch (error) {
      if (!mounted) return;
      setState(
        () => _recoveryMessage = 'Recovery questions were not saved. $error',
      );
    } finally {
      if (mounted) setState(() => _savingRecovery = false);
    }
  }

  Future<_SecurityBoard> _load() async {
    try {
      final devices = await widget.repository.listTrustedDevices();
      final sessions = await widget.repository.listDeviceSessions(widget.userId);
      return _SecurityBoard(devices: devices, sessions: sessions);
    } catch (_) {
      return const _SecurityBoard(error: 'Devices and sessions could not be loaded.');
    }
  }

  Future<void> _revokeDevice(String id) async {
    try {
      await widget.repository.revokeTrustedDevice(id);
      if (!mounted) {
        return;
      }
      setState(() {
        _board = _load();
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('That device could not be revoked.')),
      );
    }
  }

  Future<void> _revokeSessions() async {
    try {
      await widget.repository.revokeDeviceSessions(widget.userId);
      if (!mounted) {
        return;
      }
      setState(() {
        _board = _load();
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Sessions could not be revoked.')),
      );
    }
  }

  Widget _recoveryForm() {
    return Material(
      color: Colors.transparent,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SizedBox(height: 16),
          const Text(
            'Saving replaces every stored recovery question. Answers are not shown after they are saved.',
          ),
          TextField(
            key: const ValueKey('recovery-question-1'),
            controller: _questionOne,
            decoration: const InputDecoration(labelText: 'Recovery question 1'),
          ),
          TextField(
            key: const ValueKey('recovery-answer-1'),
            controller: _answerOne,
            obscureText: true,
            decoration: const InputDecoration(labelText: 'Recovery answer 1'),
          ),
          TextField(
            key: const ValueKey('recovery-question-2'),
            controller: _questionTwo,
            decoration: const InputDecoration(labelText: 'Recovery question 2'),
          ),
          TextField(
            key: const ValueKey('recovery-answer-2'),
            controller: _answerTwo,
            obscureText: true,
            decoration: const InputDecoration(labelText: 'Recovery answer 2'),
          ),
          const SizedBox(height: 8),
          LifeNestButton(
            key: const ValueKey('recovery-save'),
            label: _savingRecovery
                ? 'Saving recovery...'
                : 'Replace recovery questions',
            tone: LifeNestButtonTone.quiet,
            onPressed: _savingRecovery ? null : _saveRecovery,
          ),
          if (_recoveryMessage != null)
            LifeNestStatusMessage(title: 'Recovery', body: _recoveryMessage!),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        FutureBuilder<_SecurityBoard>(
          future: _board,
          builder: (context, snapshot) {
            final board = snapshot.data;
            if (board == null) {
              return const Padding(
                padding: EdgeInsets.only(top: 8),
                child: LinearProgressIndicator(),
              );
            }
            if (board.error != null) {
              return LifeNestStatusMessage(title: 'Security', body: board.error!);
            }
            return Column(
              children: [
                for (final device in board.devices)
                  LifeNestRecordCard(
                    title: device.os?.trim().isNotEmpty == true
                        ? device.os!
                        : 'Trusted device',
                    detail: device.revokedAt == null
                        ? device.trustState
                        : 'Revoked',
                    onTap: device.revokedAt == null && device.id.isNotEmpty
                        ? () => _revokeDevice(device.id)
                        : null,
                  ),
                if (board.devices.isEmpty)
                  const LifeNestRecordCard(
                    title: 'Trusted devices',
                    detail: 'No trusted devices were returned.',
                  ),
                for (final session in board.sessions)
                  LifeNestRecordCard(
                    title: session.deviceId?.trim().isNotEmpty == true
                        ? session.deviceId!
                        : session.id,
                    detail: session.active ? 'Active session' : 'Inactive session',
                  ),
                if (board.sessions.isEmpty)
                  const LifeNestRecordCard(
                    title: 'Sessions',
                    detail: 'No sessions were returned.',
                  ),
                const SizedBox(height: 8),
                LifeNestButton(
                  key: const ValueKey('revoke-sessions'),
                  label: 'Revoke sessions',
                  tone: LifeNestButtonTone.quiet,
                  onPressed: _revokeSessions,
                ),
              ],
            );
          },
        ),
        _recoveryForm(),
      ],
    );
  }
}

class _SecurityBoard {
  const _SecurityBoard({
    this.devices = const [],
    this.sessions = const [],
    this.error,
  });

  final List<LifeNestTrustedDevice> devices;
  final List<LifeNestDeviceSession> sessions;
  final String? error;
}
