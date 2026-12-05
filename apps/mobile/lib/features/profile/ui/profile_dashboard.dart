import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../discovery/data/marketplace_discovery_repository.dart';
import '../../wallet/data/wallet_repository.dart';

class ProfileDashboard extends StatefulWidget {
  const ProfileDashboard({
    super.key,
    this.walletRepository,
    this.discoveryRepository,
    this.accountId,
    this.accountName,
    this.districtLabel,
  });

  final WalletRepository? walletRepository;
  final MarketplaceDiscoveryRepository? discoveryRepository;
  final String? accountId;
  final String? accountName;
  final String? districtLabel;

  @override
  State<ProfileDashboard> createState() => _ProfileDashboardState();
}

class _ProfileDashboardState extends State<ProfileDashboard> {
  late Future<_ProfileBoard> _board = _load();

  Future<_ProfileBoard> _load() async {
    return _ProfileBoard(
      wallet: await _wallet(),
      ledger: await _ledger(),
      payouts: await _payouts(),
      practitioners: await _practitioners(),
    );
  }

  Future<_ProfileLoad<WalletBalance>> _wallet() async {
    final repository = widget.walletRepository;
    final accountId = widget.accountId;
    if (repository == null || accountId == null || accountId.isEmpty) {
      return const _ProfileLoad(
        error: 'Wallet opens after an account id is present.',
      );
    }
    try {
      return _ProfileLoad(value: await repository.getWallet(accountId));
    } catch (_) {
      return const _ProfileLoad(error: 'Wallet could not be loaded.');
    }
  }

  Future<_ProfileLoad<List<WalletLedgerEntry>>> _ledger() async {
    final repository = widget.walletRepository;
    final accountId = widget.accountId;
    if (repository == null || accountId == null || accountId.isEmpty) {
      return const _ProfileLoad(
        error: 'Wallet activity opens after an account id is present.',
      );
    }
    try {
      return _ProfileLoad(value: await repository.getLedger(accountId));
    } catch (_) {
      return const _ProfileLoad(error: 'Wallet activity could not be loaded.');
    }
  }

  Future<_ProfileLoad<List<WalletPayout>>> _payouts() async {
    final repository = widget.walletRepository;
    final accountId = widget.accountId;
    if (repository == null || accountId == null || accountId.isEmpty) {
      return const _ProfileLoad(
        error: 'Payout readiness opens after an account id is present.',
      );
    }
    try {
      return _ProfileLoad(value: await repository.listPayouts(accountId: accountId));
    } catch (_) {
      return const _ProfileLoad(error: 'Payout readiness could not be loaded.');
    }
  }

  Future<_ProfileLoad<List<MarketplaceDiscoveryCard>>> _practitioners() async {
    final repository = widget.discoveryRepository;
    if (repository == null) {
      return const _ProfileLoad(error: 'Practitioner search has no repository.');
    }
    try {
      final response = await repository.search(
        const MarketplaceDiscoveryQuery(query: 'practitioner', limit: 6),
      );
      return _ProfileLoad(value: response.results);
    } catch (_) {
      return const _ProfileLoad(error: 'Practitioners could not be loaded.');
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_ProfileBoard>(
      future: _board,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        final board = snapshot.data!;
        final wallet = board.wallet.value;
        final ledger = board.ledger.value;
        final payouts = board.payouts.value;
        return ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 112),
          children: [
            const LifeNestPageHeader(
              title: 'Profile',
              line: 'Your account, district, and wallet.',
            ),
            const SizedBox(height: 16),
            LifeNestSection(
              title: 'Account',
              child: Column(
                children: [
                  LifeNestRecordCard(
                    title: _present(widget.accountName, 'Name is not on this session.'),
                    detail: _present(widget.accountId, 'No account id'),
                  ),
                  LifeNestRecordCard(
                    title: 'District',
                    detail: _present(
                      widget.districtLabel,
                      'No district selected',
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            if (board.wallet.error != null)
              LifeNestSection(
                title: 'Wallet',
                child: LifeNestStatusMessage(
                  title: 'Wallet unavailable',
                  body: board.wallet.error!,
                ),
              )
            else if (wallet != null)
              LifeNestSection(
                title: 'Wallet',
                child: Column(
                  children: [
                    LifeNestMetric(
                      label: 'Wallet',
                      value:
                          '${wallet.availableBalance} ${wallet.currency} available, ${wallet.pendingBalance} pending',
                    ),
                    const SizedBox(height: 12),
                    LifeNestRecordCard(
                      title: wallet.availableBalance > 0
                          ? 'Payout ready'
                          : 'Payout waiting for balance',
                      detail: wallet.availableBalance > 0
                          ? 'Available funds can move into the payout routes.'
                          : 'Add activity or incoming support before a payout request.',
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 16),
            LifeNestSection(
              title: 'Wallet activity',
              child: Column(
                children: [
                  if (board.ledger.error != null)
                    LifeNestStatusMessage(
                      title: 'Wallet activity unavailable',
                      body: board.ledger.error!,
                    )
                  else if (ledger == null || ledger.isEmpty)
                    const LifeNestStatusMessage(
                      title: 'No wallet activity yet',
                      body: 'New credits and debits will appear here.',
                    )
                  else
                    for (final entry in ledger.take(4))
                      LifeNestRecordCard(
                        title: '${entry.amount} ${entry.currency}',
                        detail: '${entry.direction} · ${entry.reason}',
                        onTap: entry.id.trim().isEmpty
                            ? null
                            : () => Navigator.of(context).pushNamed(
                                '/wallet/transactions/${Uri.encodeComponent(entry.id)}',
                              ),
                      ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            LifeNestSection(
              title: 'Payout readiness',
              child: Column(
                children: [
                  if (board.payouts.error != null)
                    LifeNestStatusMessage(
                      title: 'Payout readiness unavailable',
                      body: board.payouts.error!,
                    )
                  else if (payouts == null || payouts.isEmpty)
                    const LifeNestStatusMessage(
                      title: 'No payout history yet',
                      body: 'Requested payouts will appear here once they exist.',
                    )
                  else
                    for (final payout in payouts.take(3))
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
            const SizedBox(height: 16),
            LifeNestSection(
              title: 'Account routes',
              child: Column(
                children: [
                  LifeNestRecordCard(
                    title: 'Wallet',
                    detail: 'Open balances and recent ledger activity.',
                    onTap: () => Navigator.of(context).pushNamed('/wallet'),
                  ),
                  LifeNestRecordCard(
                    title: 'Add money',
                    detail: 'Open the amount form. Provider collection stays off.',
                    onTap: () =>
                        Navigator.of(context).pushNamed('/wallet/add-money'),
                  ),
                  LifeNestRecordCard(
                    title: 'Payment providers',
                    detail: 'Choose a Korapay or Paystack label.',
                    onTap: () => Navigator.of(context).pushNamed(
                      '/wallet/payments/providers',
                    ),
                  ),
                  LifeNestRecordCard(
                    title: 'Appreciation history',
                    detail: 'Open tip and appreciation ledger lines.',
                    onTap: () => Navigator.of(context).pushNamed('/wallet/tips'),
                  ),
                  LifeNestRecordCard(
                    title: 'Settings',
                    detail: 'Open account routing and nearby surfaces.',
                    onTap: () => Navigator.of(context).pushNamed('/settings'),
                  ),
                  LifeNestRecordCard(
                    title: 'Payouts',
                    detail: 'Open payout readiness and request.',
                    onTap: () =>
                        Navigator.of(context).pushNamed('/wallet/payouts'),
                  ),
                  LifeNestRecordCard(
                    title: 'Creator studio',
                    detail: 'Open upload metadata submission.',
                    onTap: () =>
                        Navigator.of(context).pushNamed('/creator/studio'),
                  ),
                  LifeNestRecordCard(
                    title: 'Storefronts',
                    detail: 'Browse open storefronts.',
                    onTap: () =>
                        Navigator.of(context).pushNamed('/storefronts'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            LifeNestSection(
              title: 'Practitioners',
              child: Column(
                children: [
                  if (board.practitioners.error != null)
                    LifeNestStatusMessage(
                      title: 'Practitioners unavailable',
                      body: board.practitioners.error!,
                    )
                  else if (board.practitioners.value!.isEmpty)
                    const LifeNestStatusMessage(
                      title: 'No practitioners',
                      body: 'Search returned no practitioner records.',
                    )
                  else
                    for (final card in board.practitioners.value!)
                      LifeNestRecordCard(
                        title: card.title,
                        detail: card.district ?? card.kind,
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

String _present(String? value, String fallback) {
  final trimmed = value?.trim() ?? '';
  return trimmed.isEmpty ? fallback : trimmed;
}

class _ProfileBoard {
  const _ProfileBoard({
    required this.wallet,
    required this.ledger,
    required this.payouts,
    required this.practitioners,
  });

  final _ProfileLoad<WalletBalance> wallet;
  final _ProfileLoad<List<WalletLedgerEntry>> ledger;
  final _ProfileLoad<List<WalletPayout>> payouts;
  final _ProfileLoad<List<MarketplaceDiscoveryCard>> practitioners;
}

class _ProfileLoad<T> {
  const _ProfileLoad({this.value, this.error});

  final T? value;
  final String? error;
}
