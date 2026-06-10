import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_spark.dart';
import 'package:lifenest_design_system/tokens/lifenest_color_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_spacing_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_typography_tokens.dart';

import '../../core/widgets/lifenest_primitives.dart';

/// Post-consultation: view prescription, find pharmacies, order with escrow.
class PrescriptionScreen extends StatefulWidget {
  const PrescriptionScreen({super.key});

  @override
  State<PrescriptionScreen> createState() => _PrescriptionScreenState();
}

class _PrescriptionScreenState extends State<PrescriptionScreen> {
  int _step = 0; // 0: view prescription, 1: find pharmacies, 2: order
  String? _selectedPharmacy;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: LifeNestColors.paper,
      appBar: AppBar(
        backgroundColor: LifeNestColors.paper,
        elevation: 0,
        title: Text('Your prescription', style: LifeNestType.h2),
        centerTitle: false,
      ),
      body: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.all(LifeNestSpace.lg),
          child: _step == 0
              ? _PrescriptionView(
                  onNext: () => setState(() => _step = 1),
                )
              : _step == 1
                  ? _PharmacyFinder(
                      onSelected: (pharmacy) => setState(() {
                        _selectedPharmacy = pharmacy;
                        _step = 2;
                      }),
                    )
                  : _OrderPlacement(
                      pharmacy: _selectedPharmacy!,
                      onConfirm: () {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('Order placed → escrow active')),
                        );
                      },
                    ),
        ),
      ),
    );
  }
}

class _PrescriptionView extends StatelessWidget {
  final VoidCallback onNext;

  const _PrescriptionView({required this.onNext});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        LifeNestSurfaceCard(
          padding: const EdgeInsets.all(LifeNestSpace.lg),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Dr. Funke Okafor', style: LifeNestType.label),
              const SizedBox(height: LifeNestSpace.md),
              Text('Prescribed medications', style: LifeNestType.h3),
              const SizedBox(height: LifeNestSpace.lg),
              _MedicationItem(
                name: 'Metformin',
                dosage: '500mg',
                quantity: '90 tablets',
              ),
              const SizedBox(height: LifeNestSpace.lg),
              _MedicationItem(
                name: 'Vitamin D3',
                dosage: '2000 IU',
                quantity: '60 capsules',
              ),
            ],
          ),
        ),
        const SizedBox(height: LifeNestSpace.x4),
        LifeNestButton(
          label: 'Find pharmacies',
          icon: Icons.location_on_rounded,
          onPressed: onNext,
        ),
      ],
    );
  }
}

class _MedicationItem extends StatelessWidget {
  final String name;
  final String dosage;
  final String quantity;

  const _MedicationItem({
    required this.name,
    required this.dosage,
    required this.quantity,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(name, style: LifeNestType.label),
            Text(dosage, style: LifeNestType.caption),
          ],
        ),
        Text(quantity, style: LifeNestType.caption),
      ],
    );
  }
}

class _PharmacyFinder extends StatelessWidget {
  final Function(String) onSelected;

  const _PharmacyFinder({required this.onSelected});

  @override
  Widget build(BuildContext context) {
    final pharmacies = [
      ('MediCare Pharmacy', '2.3 km away', '₦15,200', '4.8★'),
      ('HealthPro Clinic', '3.1 km away', '₦15,500', '4.6★'),
      ('PharmaPlus Lagos', '4.5 km away', '₦14,800', '4.7★'),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Pharmacies near you', style: LifeNestType.h3),
        const SizedBox(height: LifeNestSpace.lg),
        ...pharmacies.map((pharmacy) => Padding(
          padding: const EdgeInsets.only(bottom: LifeNestSpace.lg),
          child: LifeNestSurfaceCard(
            onTap: () => onSelected(pharmacy.$1),
            padding: const EdgeInsets.all(LifeNestSpace.lg),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(pharmacy.$1, style: LifeNestType.label),
                    Text(pharmacy.$4, style: LifeNestType.caption),
                  ],
                ),
                const SizedBox(height: 4),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(pharmacy.$2, style: LifeNestType.caption),
                    Text(pharmacy.$3, style: LifeNestType.moneyM),
                  ],
                ),
              ],
            ),
          ),
        )),
      ],
    );
  }
}

class _OrderPlacement extends StatelessWidget {
  final String pharmacy;
  final VoidCallback onConfirm;

  const _OrderPlacement({
    required this.pharmacy,
    required this.onConfirm,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        LifeNestSurfaceCard(
          padding: const EdgeInsets.all(LifeNestSpace.lg),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(Icons.shield_rounded, size: 20, color: LifeNestColors.verified),
                  const SizedBox(width: 8),
                  Text('Payment secured with escrow', style: LifeNestType.label),
                ],
              ),
              const SizedBox(height: LifeNestSpace.x3),
              Text('Pharmacy', style: LifeNestType.label),
              Text(pharmacy, style: LifeNestType.bodyL),
              const SizedBox(height: LifeNestSpace.x3),
              Text('Total', style: LifeNestType.label),
              Text('₦15,200', style: LifeNestType.moneyXL),
              const SizedBox(height: LifeNestSpace.x3),
              Text('Delivery: 2-4 hours', style: LifeNestType.caption),
            ],
          ),
        ),
        const SizedBox(height: LifeNestSpace.x4),
        LifeNestButton(
          label: 'Place order',
          onPressed: onConfirm,
        ),
      ],
    );
  }
}
