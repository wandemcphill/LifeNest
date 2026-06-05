import 'dart:io';

import 'package:flutter/material.dart';

import '../../../core/network/api_client.dart';
import '../../wallet/data/wallet_repository.dart';
import 'tip_sheet.dart';

class LiveAppreciationScreen extends StatefulWidget {
  const LiveAppreciationScreen({
    super.key,
    required this.apiClient,
    this.walletRepository,
    this.accountId,
    this.recipientId,
    this.recipientLabel = 'this creator',
    this.source = 'nestreel',
    this.contentType,
    this.contentId,
  });

  final ApiClient apiClient;
  final WalletRepository? walletRepository;
  final String? accountId;
  final String? recipientId;
  final String recipientLabel;
  final String source;
  final String? contentType;
  final String? contentId;

  @override
  State<LiveAppreciationScreen> createState() => _LiveAppreciationScreenState();
}

class _LiveAppreciationScreenState extends State<LiveAppreciationScreen> {
  bool _loading = false;
  String? _error;
  int? _balance;

  @override
  void initState() {
    super.initState();
    _loadBalance();
  }

  Future<void> _loadBalance() async {
    final accountId = widget.accountId;
    final repository = widget.walletRepository;
    if (accountId == null || accountId.isEmpty || repository == null) {
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final wallet = await repository.getWallet(accountId);
      if (!mounted) return;
      setState(() {
        _loading = false;
        _balance = wallet.availableBalance.round();
      });
    } on SocketException {
      _showError(
        'Wallet balance is offline. Appreciation can be retried later.',
      );
    } catch (_) {
      _showError('Wallet balance could not be loaded.');
    }
  }

  void _showError(String message) {
    if (!mounted) return;
    setState(() {
      _loading = false;
      _error = message;
    });
  }

  @override
  Widget build(BuildContext context) {
    final recipientId = widget.recipientId;
    final adapter = recipientId == null || recipientId.isEmpty
        ? null
        : DurableAppreciationAdapter(
            apiClient: widget.apiClient,
            recipientType: 'creator',
            contextType: widget.source,
            contentType: widget.contentType,
            contentId: widget.contentId,
            metadata: {
              'surface': 'mobile_appreciation',
              if (widget.accountId != null) 'accountId': widget.accountId,
            },
          );

    return Scaffold(
      appBar: AppBar(title: const Text('Appreciate')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (_error != null)
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Text(_error!),
                      ),
                    ),
                  TipSheet(
                    adapter: adapter,
                    availableBalanceNgn: _balance,
                    recipientId: recipientId,
                    recipientLabel: widget.recipientLabel,
                    source: widget.source,
                  ),
                ],
              ),
      ),
    );
  }
}
