import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_spark.dart';
import 'package:lifenest_design_system/tokens/lifenest_color_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_spacing_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_typography_tokens.dart';

import '../../core/widgets/lifenest_primitives.dart';

/// Consultation booking flow: select provider → mode (video/chat/call) → confirm.
class ConsultationBookingScreen extends StatefulWidget {
  const ConsultationBookingScreen({super.key});

  @override
  State<ConsultationBookingScreen> createState() => _ConsultationBookingScreenState();
}

class _ConsultationBookingScreenState extends State<ConsultationBookingScreen> {
  int _step = 0; // 0: providers, 1: mode, 2: confirm
  String? _selectedProvider;
  String? _selectedMode;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: LifeNestColors.paper,
      appBar: AppBar(
        backgroundColor: LifeNestColors.paper,
        elevation: 0,
        title: Text('Book consultation', style: LifeNestType.h2),
        centerTitle: false,
      ),
      body: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.all(LifeNestSpace.lg),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Progress indicator
              _StepIndicator(currentStep: _step),
              const SizedBox(height: LifeNestSpace.x4),

              // Step content
              if (_step == 0) _SelectProviderStep(
                onSelected: (provider) => setState(() {
                  _selectedProvider = provider;
                  _step = 1;
                }),
              ) else if (_step == 1) _SelectModeStep(
                onSelected: (mode) => setState(() {
                  _selectedMode = mode;
                  _step = 2;
                }),
              ) else _ConfirmStep(
                provider: _selectedProvider!,
                mode: _selectedMode!,
                onConfirm: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Booking confirmed → prescription flow')),
                  );
                  Navigator.of(context).pop();
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _StepIndicator extends StatelessWidget {
  final int currentStep;

  const _StepIndicator({required this.currentStep});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: List.generate(
        3,
        (index) => Expanded(
          child: Column(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: index <= currentStep ? LifeNestColors.ember : LifeNestColors.ink100,
                  shape: BoxShape.circle,
                ),
                child: Center(
                  child: Text(
                    '${index + 1}',
                    style: TextStyle(
                      color: index <= currentStep ? LifeNestColors.onEmber : LifeNestColors.ink500,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 8),
              Text(
                const ['Provider', 'Mode', 'Confirm'][index],
                style: LifeNestType.caption,
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SelectProviderStep extends StatelessWidget {
  final Function(String) onSelected;

  const _SelectProviderStep({required this.onSelected});

  @override
  Widget build(BuildContext context) {
    final providers = ['Dr. Funke Okafor', 'Dr. Amara Chidi', 'Dr. Tunde Bello'];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Select a provider', style: LifeNestType.h3),
        const SizedBox(height: LifeNestSpace.lg),
        ...providers.map((provider) => Padding(
          padding: const EdgeInsets.only(bottom: LifeNestSpace.lg),
          child: LifeNestSurfaceCard(
            onTap: () => onSelected(provider),
            padding: const EdgeInsets.all(LifeNestSpace.lg),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(provider, style: LifeNestType.label),
                    const SizedBox(height: 4),
                    Text('Verified · ₦5,000/session', style: LifeNestType.caption),
                  ],
                ),
                const Icon(Icons.arrow_forward_rounded),
              ],
            ),
          ),
        )),
      ],
    );
  }
}

class _SelectModeStep extends StatelessWidget {
  final Function(String) onSelected;

  const _SelectModeStep({required this.onSelected});

  @override
  Widget build(BuildContext context) {
    final modes = [
      ('Video call', Icons.videocam_rounded),
      ('Voice call', Icons.call_rounded),
      ('Chat', Icons.chat_rounded),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Choose consultation mode', style: LifeNestType.h3),
        const SizedBox(height: LifeNestSpace.lg),
        ...modes.map((mode) => Padding(
          padding: const EdgeInsets.only(bottom: LifeNestSpace.lg),
          child: LifeNestSurfaceCard(
            onTap: () => onSelected(mode.$1),
            padding: const EdgeInsets.all(LifeNestSpace.lg),
            child: Row(
              children: [
                Icon(mode.$2, size: 28, color: LifeNestColors.ember),
                const SizedBox(width: LifeNestSpace.lg),
                Text(mode.$1, style: LifeNestType.label),
                const Spacer(),
                const Icon(Icons.arrow_forward_rounded),
              ],
            ),
          ),
        )),
      ],
    );
  }
}

class _ConfirmStep extends StatelessWidget {
  final String provider;
  final String mode;
  final VoidCallback onConfirm;

  const _ConfirmStep({
    required this.provider,
    required this.mode,
    required this.onConfirm,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Confirm booking', style: LifeNestType.h3),
        const SizedBox(height: LifeNestSpace.x4),
        LifeNestSurfaceCard(
          padding: const EdgeInsets.all(LifeNestSpace.lg),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Provider', style: LifeNestType.label),
              Text(provider, style: LifeNestType.bodyL),
              const SizedBox(height: LifeNestSpace.x3),
              Text('Mode', style: LifeNestType.label),
              Text(mode, style: LifeNestType.bodyL),
              const SizedBox(height: LifeNestSpace.x3),
              Text('Cost', style: LifeNestType.label),
              Text('₦5,000', style: LifeNestType.moneyM),
            ],
          ),
        ),
        const SizedBox(height: LifeNestSpace.x4),
        LifeNestButton(
          label: 'Confirm booking',
          onPressed: onConfirm,
        ),
      ],
    );
  }
}
