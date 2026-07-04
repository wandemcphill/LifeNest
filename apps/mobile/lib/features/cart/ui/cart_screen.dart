import 'package:flutter/material.dart';

import '../../../core/config/lifenest_imagery.dart';
import '../../../core/widgets/lifenest_network_image.dart';

/// A single item in the shopping cart.
class LifeNestCartLine {
  LifeNestCartLine({
    required this.name,
    required this.store,
    required this.unitPriceNgn,
    required this.qty,
    this.imageUrl,
    this.prescriptionRequired = false,
  });

  final String name;
  final String store;
  final int unitPriceNgn;
  final String? imageUrl;
  final bool prescriptionRequired;
  int qty;
}

/// Simple in-memory cart shared across the cart and checkout screens.
/// Seeded with demo items so the cart badge and screen match. A production
/// build would back this with a repository / server cart.
class LifeNestCart {
  LifeNestCart._();

  static final List<LifeNestCartLine> lines = [
    LifeNestCartLine(
      name: 'Amoxicillin 500mg (15 caps)',
      store: 'Nearby Pharmacy',
      unitPriceNgn: 1500,
      qty: 1,
      imageUrl: LifeNestImagery.herbal,
      prescriptionRequired: true,
    ),
    LifeNestCartLine(
      name: 'Daily Wellness Multivitamin',
      store: 'Vively Wellness Store',
      unitPriceNgn: 3200,
      qty: 1,
      imageUrl: LifeNestImagery.womensWellness,
    ),
  ];

  static const int deliveryFeeNgn = 800;

  // A discount applied by redeeming Life Credits (non-cashable → discount only).
  // The redemption itself is recorded on the server ledger; this is the local
  // cart application. 1 credit = ₦1 off, capped so the total never goes below 0.
  static int lifeCreditsDiscountNgn = 0;
  static String? lifeCreditsDiscountLabel;

  static int get itemCount => lines.fold(0, (sum, l) => sum + l.qty);
  static int get subtotalNgn =>
      lines.fold(0, (sum, l) => sum + l.unitPriceNgn * l.qty);

  // Discount can never exceed the payable amount (subtotal + delivery).
  static int get appliedDiscountNgn => lines.isEmpty
      ? 0
      : lifeCreditsDiscountNgn.clamp(0, subtotalNgn + deliveryFeeNgn);

  static int get totalNgn =>
      lines.isEmpty ? 0 : subtotalNgn + deliveryFeeNgn - appliedDiscountNgn;

  static void applyLifeCreditsDiscount(int amountNgn, String label) {
    lifeCreditsDiscountNgn = amountNgn < 0 ? 0 : amountNgn;
    lifeCreditsDiscountLabel = amountNgn > 0 ? label : null;
  }
}

String formatNgn(int amount) {
  final digits = amount.toString();
  final buffer = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) buffer.write(',');
    buffer.write(digits[i]);
  }
  return '₦$buffer';
}

class CartScreen extends StatefulWidget {
  const CartScreen({super.key});

  @override
  State<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends State<CartScreen> {
  void _changeQty(LifeNestCartLine line, int delta) {
    setState(() {
      line.qty += delta;
      if (line.qty <= 0) {
        LifeNestCart.lines.remove(line);
      }
    });
  }

  void _remove(LifeNestCartLine line) {
    setState(() => LifeNestCart.lines.remove(line));
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final lines = LifeNestCart.lines;

    return Scaffold(
      backgroundColor: const Color(0xFFF7F6F1),
      appBar: AppBar(
        title: Text('Cart (${LifeNestCart.itemCount})'),
        backgroundColor: const Color(0xFFFDFCF7),
        foregroundColor: const Color(0xFF163229),
      ),
      body: lines.isEmpty
          ? _EmptyCart(theme: theme)
          : SafeArea(
              child: Column(
                children: [
                  Expanded(
                    child: ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
                      itemCount: lines.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 12),
                      itemBuilder: (context, index) => _CartLineCard(
                        line: lines[index],
                        onIncrement: () => _changeQty(lines[index], 1),
                        onDecrement: () => _changeQty(lines[index], -1),
                        onRemove: () => _remove(lines[index]),
                      ),
                    ),
                  ),
                  _CartSummaryBar(
                    subtotal: LifeNestCart.subtotalNgn,
                    delivery: LifeNestCart.deliveryFeeNgn,
                    total: LifeNestCart.totalNgn,
                    onCheckout: () async {
                      await Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          settings: const RouteSettings(name: '/checkout'),
                          builder: (_) => const CheckoutScreen(),
                        ),
                      );
                      if (mounted) setState(() {});
                    },
                  ),
                ],
              ),
            ),
    );
  }
}

class _EmptyCart extends StatelessWidget {
  const _EmptyCart({required this.theme});
  final ThemeData theme;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.shopping_bag_outlined,
                size: 64, color: Color(0xFF9AA8A2)),
            const SizedBox(height: 16),
            Text(
              'Your cart is empty',
              style: theme.textTheme.titleLarge
                  ?.copyWith(fontWeight: FontWeight.w900),
            ),
            const SizedBox(height: 8),
            Text(
              'Browse pharmacies and wellness stores to add items.',
              textAlign: TextAlign.center,
              style: theme.textTheme.bodyMedium
                  ?.copyWith(color: const Color(0xFF5F6F69)),
            ),
            const SizedBox(height: 20),
            FilledButton(
              onPressed: () => Navigator.of(context).maybePop(),
              child: const Text('Start shopping'),
            ),
          ],
        ),
      ),
    );
  }
}

class _CartLineCard extends StatelessWidget {
  const _CartLineCard({
    required this.line,
    required this.onIncrement,
    required this.onDecrement,
    required this.onRemove,
  });

  final LifeNestCartLine line;
  final VoidCallback onIncrement;
  final VoidCallback onDecrement;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFE7EBE7)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(10),
            child: LifeNestNetworkImage(
              imageUrl: line.imageUrl,
              fallbackColor: const Color(0xFF0F766E),
              fallbackIcon: Icons.medication_outlined,
              width: 72,
              height: 72,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  line.name,
                  style: theme.textTheme.titleSmall
                      ?.copyWith(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 2),
                Text(
                  line.store,
                  style: theme.textTheme.bodySmall
                      ?.copyWith(color: const Color(0xFF5F6F69)),
                ),
                if (line.prescriptionRequired) ...[
                  const SizedBox(height: 6),
                  Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFFF4E5),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: const Text(
                      'Prescription required',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: Color(0xFFB45309),
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: 8),
                Row(
                  children: [
                    Text(
                      formatNgn(line.unitPriceNgn * line.qty),
                      style: theme.textTheme.titleSmall
                          ?.copyWith(fontWeight: FontWeight.w900),
                    ),
                    const Spacer(),
                    _QtyStepper(
                      qty: line.qty,
                      onIncrement: onIncrement,
                      onDecrement: onDecrement,
                    ),
                  ],
                ),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Remove',
            onPressed: onRemove,
            icon: const Icon(Icons.close_rounded, size: 20),
          ),
        ],
      ),
    );
  }
}

class _QtyStepper extends StatelessWidget {
  const _QtyStepper({
    required this.qty,
    required this.onIncrement,
    required this.onDecrement,
  });

  final int qty;
  final VoidCallback onIncrement;
  final VoidCallback onDecrement;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        border: Border.all(color: const Color(0xFFD8DED8)),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _StepButton(icon: Icons.remove_rounded, onTap: onDecrement),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10),
            child: Text('$qty',
                style: const TextStyle(fontWeight: FontWeight.w800)),
          ),
          _StepButton(icon: Icons.add_rounded, onTap: onIncrement),
        ],
      ),
    );
  }
}

class _StepButton extends StatelessWidget {
  const _StepButton({required this.icon, required this.onTap});
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(999),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.all(6),
        child: Icon(icon, size: 18),
      ),
    );
  }
}

class _CartSummaryBar extends StatelessWidget {
  const _CartSummaryBar({
    required this.subtotal,
    required this.delivery,
    required this.total,
    required this.onCheckout,
  });

  final int subtotal;
  final int delivery;
  final int total;
  final VoidCallback onCheckout;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 20),
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(top: BorderSide(color: Color(0xFFE7EBE7))),
      ),
      child: Column(
        children: [
          _SummaryRow(label: 'Subtotal', value: formatNgn(subtotal)),
          const SizedBox(height: 6),
          _SummaryRow(label: 'Delivery', value: formatNgn(delivery)),
          if (LifeNestCart.appliedDiscountNgn > 0) ...[
            const SizedBox(height: 6),
            _SummaryRow(
              label: LifeNestCart.lifeCreditsDiscountLabel ?? 'Life Credits',
              value: '−${formatNgn(LifeNestCart.appliedDiscountNgn)}',
            ),
          ],
          const Divider(height: 20),
          _SummaryRow(label: 'Total', value: formatNgn(total), bold: true),
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: onCheckout,
              icon: const Icon(Icons.lock_outline_rounded),
              label: const Text('Proceed to checkout'),
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF0F766E),
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SummaryRow extends StatelessWidget {
  const _SummaryRow({
    required this.label,
    required this.value,
    this.bold = false,
  });

  final String label;
  final String value;
  final bool bold;

  @override
  Widget build(BuildContext context) {
    final style = TextStyle(
      fontSize: bold ? 17 : 14,
      fontWeight: bold ? FontWeight.w900 : FontWeight.w500,
      color: bold ? const Color(0xFF163229) : const Color(0xFF5F6F69),
    );
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [Text(label, style: style), Text(value, style: style)],
    );
  }
}

class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key});

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final _addressController = TextEditingController();
  String _payment = 'wallet';
  bool _placing = false;

  @override
  void dispose() {
    _addressController.dispose();
    super.dispose();
  }

  Future<void> _placeOrder() async {
    if (_addressController.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please add a delivery address.')),
      );
      return;
    }
    setState(() => _placing = true);
    await Future<void>.delayed(const Duration(milliseconds: 700));
    if (!mounted) return;
    LifeNestCart.lines.clear();
    LifeNestCart.applyLifeCreditsDiscount(0, '');
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (dialogContext) => AlertDialog(
        icon: const Icon(Icons.check_circle_rounded,
            color: Color(0xFF0F766E), size: 40),
        title: const Text('Order placed'),
        content: const Text(
          "Thank you! Your order is confirmed and the pharmacy has been notified. "
          "You'll get updates as it's prepared for delivery.",
          textAlign: TextAlign.center,
        ),
        actions: [
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(),
            style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF0F766E)),
            child: const Text('Done'),
          ),
        ],
      ),
    );
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: const Color(0xFFF7F6F1),
      appBar: AppBar(
        title: const Text('Checkout'),
        backgroundColor: const Color(0xFFFDFCF7),
        foregroundColor: const Color(0xFF163229),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            _SectionCard(
              title: 'Delivery address',
              child: TextField(
                controller: _addressController,
                minLines: 2,
                maxLines: 3,
                decoration: const InputDecoration(
                  hintText: 'House number, street, area, city',
                  border: OutlineInputBorder(),
                ),
              ),
            ),
            const SizedBox(height: 12),
            _SectionCard(
              title: 'Payment method',
              child: Column(
                children: [
                  _PaymentOption(
                    icon: Icons.account_balance_wallet_outlined,
                    label: 'LifeNest wallet',
                    selected: _payment == 'wallet',
                    onTap: () => setState(() => _payment = 'wallet'),
                  ),
                  const SizedBox(height: 8),
                  _PaymentOption(
                    icon: Icons.credit_card_outlined,
                    label: 'Card',
                    selected: _payment == 'card',
                    onTap: () => setState(() => _payment = 'card'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            _SectionCard(
              title: 'Order summary',
              child: Column(
                children: [
                  for (final line in LifeNestCart.lines)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: _SummaryRow(
                        label: '${line.qty} × ${line.name}',
                        value: formatNgn(line.unitPriceNgn * line.qty),
                      ),
                    ),
                  const Divider(height: 20),
                  _SummaryRow(
                    label: 'Delivery',
                    value: formatNgn(LifeNestCart.deliveryFeeNgn),
                  ),
                  if (LifeNestCart.appliedDiscountNgn > 0) ...[
                    const SizedBox(height: 6),
                    _SummaryRow(
                      label: LifeNestCart.lifeCreditsDiscountLabel ??
                          'Life Credits',
                      value: '−${formatNgn(LifeNestCart.appliedDiscountNgn)}',
                    ),
                  ],
                  const SizedBox(height: 6),
                  _SummaryRow(
                    label: 'Total',
                    value: formatNgn(LifeNestCart.totalNgn),
                    bold: true,
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                const Icon(Icons.shield_outlined,
                    size: 18, color: Color(0xFF0F766E)),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Your payment is held securely and only released once your '
                    'order is delivered.',
                    style: theme.textTheme.bodySmall
                        ?.copyWith(color: const Color(0xFF5F6F69)),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: _placing ? null : _placeOrder,
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFF0F766E),
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
                child: _placing
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                            strokeWidth: 2, color: Colors.white),
                      )
                    : Text('Pay ${formatNgn(LifeNestCart.totalNgn)}'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _PaymentOption extends StatelessWidget {
  const _PaymentOption({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    const accent = Color(0xFF0F766E);
    return InkWell(
      borderRadius: BorderRadius.circular(10),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: selected ? accent : const Color(0xFFD8DED8),
            width: selected ? 2 : 1,
          ),
        ),
        child: Row(
          children: [
            Icon(icon, color: selected ? accent : const Color(0xFF5F6F69)),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                label,
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
            ),
            Icon(
              selected
                  ? Icons.radio_button_checked_rounded
                  : Icons.radio_button_unchecked_rounded,
              color: selected ? accent : const Color(0xFFB4BEB8),
            ),
          ],
        ),
      ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  const _SectionCard({required this.title, required this.child});
  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFE7EBE7)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title,
              style: const TextStyle(
                  fontSize: 16, fontWeight: FontWeight.w900)),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }
}
