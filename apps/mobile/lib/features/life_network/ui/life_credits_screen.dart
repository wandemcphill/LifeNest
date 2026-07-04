import 'package:flutter/material.dart';

import '../../cart/ui/cart_screen.dart';
import '../data/life_network_repository.dart';

/// Life Credits: a non-cashable rewards ledger earned on health behaviours.
/// Credits never convert to cash — they only redeem as a discount on a health
/// service. Redeeming here records the redemption on the server ledger and
/// applies the discount to the local cart.
class LifeCreditsScreen extends StatefulWidget {
  const LifeCreditsScreen({super.key, required this.repository});

  final LifeNetworkRepository repository;

  @override
  State<LifeCreditsScreen> createState() => _LifeCreditsScreenState();
}

// The redemption categories the backend accepts, with buyer-facing labels.
const _redemptions = <String, String>{
  'lab_discount': 'Lab test discount',
  'pharmacy_discount': 'Pharmacy discount',
  'consultation_discount': 'Consultation discount',
  'fitness_discount': 'Fitness discount',
};

class _LifeCreditsScreenState extends State<LifeCreditsScreen> {
  bool _loading = true;
  bool _redeeming = false;
  String? _error;
  int _balance = 0;
  List<LifeCreditEntry> _ledger = const [];

  String _redemption = 'lab_discount';
  final _amountController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _amountController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final balance = await widget.repository.fetchCreditBalance();
      final ledger = await widget.repository.fetchCreditLedger();
      setState(() {
        _balance = balance;
        _ledger = ledger.reversed.toList(growable: false); // newest first
        _loading = false;
      });
    } catch (error) {
      setState(() {
        _loading = false;
        _error = error.toString();
      });
    }
  }

  Future<void> _redeem() async {
    final amount = int.tryParse(_amountController.text.trim());
    if (amount == null || amount <= 0) {
      setState(() => _error = 'Enter how many credits to redeem.');
      return;
    }
    if (amount > _balance) {
      setState(() => _error = 'Not enough credits (you have $_balance).');
      return;
    }
    setState(() {
      _redeeming = true;
      _error = null;
    });
    try {
      // Idempotency key so a retried tap never double-redeems.
      final reference = 'mob-redeem-$_redemption-$amount-${_ledger.length}';
      final entry = await widget.repository.redeemCredits(
        redemption: _redemption,
        amount: amount,
        reference: reference,
      );
      final label = 'Life Credits (${_redemptions[_redemption] ?? _redemption})';
      // 1 credit = ₦1 off, applied to the local cart.
      LifeNestCart.applyLifeCreditsDiscount(entry.amount, label);
      _amountController.clear();
      await _load();
      if (!mounted) return;
      setState(() => _redeeming = false);
      _showAppliedSheet(entry.amount, label);
    } catch (error) {
      setState(() {
        _redeeming = false;
        _error = error.toString();
      });
    }
  }

  void _showAppliedSheet(int amount, String label) {
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (sheetContext) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(Icons.redeem, color: Color(0xFF0F766E)),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Discount applied',
                      style: Theme.of(sheetContext).textTheme.titleMedium,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                '$label — ${formatNgn(amount)} off is now applied to your cart.',
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () => Navigator.of(sheetContext).pop(),
                      child: const Text('Keep earning'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FilledButton(
                      onPressed: () {
                        Navigator.of(sheetContext).pop();
                        Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            settings: const RouteSettings(name: '/cart'),
                            builder: (_) => const CartScreen(),
                          ),
                        );
                      },
                      child: const Text('View cart'),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Life Credits')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            _BalanceCard(balance: _balance, loading: _loading),
            const SizedBox(height: 16),
            Text('Redeem for a discount', style: theme.textTheme.titleMedium),
            const SizedBox(height: 4),
            Text(
              'Credits are never cash — they only become a discount on a health '
              'service, applied to your cart.',
              style: theme.textTheme.bodySmall,
            ),
            const SizedBox(height: 12),
            _RedeemForm(
              redemption: _redemption,
              amountController: _amountController,
              busy: _redeeming || _loading,
              onRedemptionChanged: (value) => setState(() => _redemption = value),
              onRedeem: _redeeming ? null : _redeem,
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!, style: TextStyle(color: theme.colorScheme.error)),
            ],
            const SizedBox(height: 24),
            Text('History', style: theme.textTheme.titleMedium),
            const SizedBox(height: 8),
            if (_loading)
              const Center(child: Padding(
                padding: EdgeInsets.all(24),
                child: CircularProgressIndicator(),
              ))
            else if (_ledger.isEmpty)
              Text(
                'No credits yet. Earn them by completing health screenings, '
                'education, or keeping appointments.',
                style: theme.textTheme.bodyMedium,
              )
            else
              ..._ledger.map((entry) => _LedgerTile(entry: entry)),
          ],
        ),
      ),
    );
  }
}

class _BalanceCard extends StatelessWidget {
  const _BalanceCard({required this.balance, required this.loading});

  final int balance;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      color: theme.colorScheme.primaryContainer,
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Row(
          children: [
            const Icon(Icons.volunteer_activism, size: 36),
            const SizedBox(width: 16),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Your balance', style: theme.textTheme.bodyMedium),
                const SizedBox(height: 4),
                loading
                    ? const SizedBox(
                        height: 28,
                        width: 28,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : Text(
                        '$balance credits',
                        style: theme.textTheme.headlineSmall
                            ?.copyWith(fontWeight: FontWeight.w900),
                      ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _RedeemForm extends StatelessWidget {
  const _RedeemForm({
    required this.redemption,
    required this.amountController,
    required this.busy,
    required this.onRedemptionChanged,
    required this.onRedeem,
  });

  final String redemption;
  final TextEditingController amountController;
  final bool busy;
  final ValueChanged<String> onRedemptionChanged;
  final VoidCallback? onRedeem;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        DropdownButtonFormField<String>(
          initialValue: redemption,
          decoration: const InputDecoration(
            labelText: 'Discount type',
            border: OutlineInputBorder(),
          ),
          items: _redemptions.entries
              .map((e) => DropdownMenuItem(value: e.key, child: Text(e.value)))
              .toList(),
          onChanged: busy ? null : (value) {
            if (value != null) onRedemptionChanged(value);
          },
        ),
        const SizedBox(height: 12),
        TextField(
          controller: amountController,
          keyboardType: TextInputType.number,
          enabled: !busy,
          decoration: const InputDecoration(
            labelText: 'Credits to redeem',
            hintText: 'e.g. 50',
            border: OutlineInputBorder(),
          ),
        ),
        const SizedBox(height: 12),
        SizedBox(
          width: double.infinity,
          child: FilledButton(
            onPressed: onRedeem,
            child: Text(busy ? 'Working…' : 'Redeem & apply to cart'),
          ),
        ),
      ],
    );
  }
}

class _LedgerTile extends StatelessWidget {
  const _LedgerTile({required this.entry});

  final LifeCreditEntry entry;

  @override
  Widget build(BuildContext context) {
    final earn = entry.isEarn;
    final detail = earn
        ? (entry.reason ?? 'earned').replaceAll('_', ' ')
        : (entry.redemption ?? 'redeemed').replaceAll('_', ' ');
    return ListTile(
      dense: true,
      contentPadding: EdgeInsets.zero,
      leading: CircleAvatar(
        backgroundColor: earn
            ? const Color(0xFFDCF3E6)
            : const Color(0xFFFDE7E7),
        child: Icon(
          earn ? Icons.add : Icons.remove,
          color: earn ? const Color(0xFF0F766E) : const Color(0xFFB4231F),
        ),
      ),
      title: Text(detail),
      subtitle: Text('Balance after: ${entry.balanceAfter}'),
      trailing: Text(
        '${earn ? '+' : '−'}${entry.amount}',
        style: TextStyle(
          fontWeight: FontWeight.w800,
          color: earn ? const Color(0xFF0F766E) : const Color(0xFFB4231F),
        ),
      ),
    );
  }
}
