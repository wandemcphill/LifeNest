import 'package:flutter/material.dart';

class BalanceCard extends StatelessWidget {
  final String amount;

  const BalanceCard({super.key, required this.amount});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(28),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(32),
        gradient: const LinearGradient(
          colors: [Color(0xFFE6D5C3), Color(0xFFF7F5F2)],
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Available Balance'),
          const SizedBox(height: 12),
          Text(amount, style: Theme.of(context).textTheme.headlineLarge),
        ],
      ),
    );
  }
}
