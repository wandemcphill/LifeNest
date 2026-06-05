import 'package:flutter/material.dart';

import '../../../core/config/lifenest_ui_config.dart';
import '../../../core/widgets/lifenest_primitives.dart';

class Wave4CommerceCreatorShell extends StatelessWidget {
  const Wave4CommerceCreatorShell({super.key});

  static const List<_MetricPreview> _creatorMetrics = [
    _MetricPreview(
      label: 'Appreciation received',
      value: 'NGN 420k',
      trend: '+18% this week',
      icon: Icons.volunteer_activism_outlined,
    ),
    _MetricPreview(
      label: 'Room rentals',
      value: '32',
      trend: '8 awaiting start',
      icon: Icons.meeting_room_outlined,
    ),
    _MetricPreview(
      label: 'Subscriptions',
      value: '184',
      trend: '12 renewals today',
      icon: Icons.card_membership_outlined,
    ),
    _MetricPreview(
      label: 'Store orders',
      value: '76',
      trend: '14 ready to pack',
      icon: Icons.storefront_outlined,
    ),
  ];

  static const List<_AnalyticsPreview> _analytics = [
    _AnalyticsPreview(
      label: 'Appreciation',
      value: '46%',
      detail: 'Largest creator wallet source',
      color: Color(0xFF0F766E),
      icon: Icons.volunteer_activism_outlined,
      barValue: 0.82,
    ),
    _AnalyticsPreview(
      label: 'Room rental',
      value: '28%',
      detail: 'Live and replay room access',
      color: Color(0xFF0369A1),
      icon: Icons.groups_2_outlined,
      barValue: 0.62,
    ),
    _AnalyticsPreview(
      label: 'Storefront',
      value: '18%',
      detail: 'Products and checkout',
      color: Color(0xFFB45309),
      icon: Icons.shopping_bag_outlined,
      barValue: 0.46,
    ),
    _AnalyticsPreview(
      label: 'Subscriptions',
      value: '8%',
      detail: 'Recurring creator access',
      color: Color(0xFF7C3AED),
      icon: Icons.calendar_month_outlined,
      barValue: 0.28,
    ),
  ];

  static const List<_RoomRentalPreview> _roomRentals = [
    _RoomRentalPreview(
      title: 'LifeNest reset room',
      host: 'Adaeze Wellness',
      time: 'Today, 7:00 PM',
      amount: 'NGN 8,500',
      status: 'Confirmed',
      icon: Icons.self_improvement_outlined,
      color: Color(0xFF0F766E),
    ),
    _RoomRentalPreview(
      title: 'Creator clinic office hour',
      host: 'Dr. Sola Preview',
      time: 'Tomorrow, 10:30 AM',
      amount: 'NGN 14,000',
      status: 'Review',
      icon: Icons.medical_information_outlined,
      color: Color(0xFF0369A1),
    ),
    _RoomRentalPreview(
      title: 'Replay access slot',
      host: 'LifeNest Creator Desk',
      time: 'Fri, 5:00 PM',
      amount: 'NGN 5,000',
      status: 'Locked',
      icon: Icons.lock_outline_rounded,
      color: Color(0xFF71717A),
    ),
  ];

  static const List<_PayoutPreview> _payouts = [
    _PayoutPreview(
      title: 'Appreciation payout',
      provider: LifeNestPaymentProvider.korapay,
      amount: 'NGN 180,000',
      status: 'Ready',
      icon: Icons.check_circle_outline_rounded,
      color: Color(0xFF2E7D32),
    ),
    _PayoutPreview(
      title: 'Room rental payout',
      provider: LifeNestPaymentProvider.paystack,
      amount: 'NGN 84,500',
      status: 'KYC pending',
      icon: Icons.verified_user_outlined,
      color: Color(0xFFB45309),
    ),
    _PayoutPreview(
      title: 'Storefront payout',
      provider: LifeNestPaymentProvider.korapay,
      amount: 'NGN 52,250',
      status: 'Processing',
      icon: Icons.sync_rounded,
      color: Color(0xFF0369A1),
    ),
  ];

  static const List<_SubscriptionPreview> _subscriptions = [
    _SubscriptionPreview(
      title: 'LifeNest monthly room pass',
      cadence: 'Monthly',
      members: '96 active',
      amount: 'NGN 4,000',
      status: 'Active',
      icon: Icons.favorite_border,
      color: Color(0xFF0F766E),
    ),
    _SubscriptionPreview(
      title: 'Creator Q&A access',
      cadence: 'Weekly',
      members: '58 active',
      amount: 'NGN 1,500',
      status: 'Trial ending',
      icon: Icons.question_answer_outlined,
      color: Color(0xFF7C3AED),
    ),
  ];

  static const List<_StorefrontPreview> _storefronts = [
    _StorefrontPreview(
      title: 'Adaeze Wellness Store',
      category: 'Wellness kits',
      orders: '42 open orders',
      status: 'Live',
      icon: Icons.storefront_outlined,
      color: Color(0xFF0F766E),
    ),
    _StorefrontPreview(
      title: 'LifeNest Studio Shelf',
      category: 'Creator guides',
      orders: '12 draft products',
      status: 'Review',
      icon: Icons.menu_book_outlined,
      color: Color(0xFF0369A1),
    ),
  ];

  static const List<_ProductPreview> _products = [
    _ProductPreview(
      title: 'Hydration routine kit',
      sku: 'VIV-KIT-01',
      price: 'NGN 12,000',
      stock: '24 in stock',
      status: 'Approved',
      icon: Icons.inventory_2_outlined,
      color: Color(0xFF0F766E),
    ),
    _ProductPreview(
      title: 'Creator workbook',
      sku: 'VIV-WB-07',
      price: 'NGN 7,500',
      stock: 'Digital',
      status: 'Listed',
      icon: Icons.article_outlined,
      color: Color(0xFF7C3AED),
    ),
    _ProductPreview(
      title: 'Room prep checklist',
      sku: 'ROOM-CHK-03',
      price: 'NGN 3,000',
      stock: 'Digital',
      status: 'Review',
      icon: Icons.fact_check_outlined,
      color: Color(0xFFB45309),
    ),
  ];

  static const List<_CartLinePreview> _cartLines = [
    _CartLinePreview(
      title: 'Hydration routine kit',
      quantity: 'Qty 1',
      amount: 'NGN 12,000',
    ),
    _CartLinePreview(
      title: 'Creator workbook',
      quantity: 'Qty 2',
      amount: 'NGN 15,000',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 16, 18, 28),
          children: const [
            LifeNestOfflineBanner(
              label: 'Offline preview state - payment actions are paused.',
            ),
            SizedBox(height: 18),
            _WaveHeader(),
            SizedBox(height: 16),
            _ModeStrip(),
            SizedBox(height: 20),
            _CreatorDashboardSection(),
            SizedBox(height: 24),
            _CreatorAnalyticsSection(),
            SizedBox(height: 24),
            _RoomRentalSection(),
            SizedBox(height: 24),
            _WalletPaymentSection(),
            SizedBox(height: 24),
            _AppreciationFlowSection(),
            SizedBox(height: 24),
            _PayoutSection(),
            SizedBox(height: 24),
            _SubscriptionSection(),
            SizedBox(height: 24),
            _StorefrontSection(),
            SizedBox(height: 24),
            _ProductListingSection(),
            SizedBox(height: 24),
            _CartCheckoutSection(),
            SizedBox(height: 24),
            _StateGallerySection(),
          ],
        ),
      ),
    );
  }
}

class _WaveHeader extends StatelessWidget {
  const _WaveHeader();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Row(
      children: [
        Container(
          width: 48,
          height: 48,
          decoration: BoxDecoration(
            color: const Color(0xFF134E4A),
            borderRadius: BorderRadius.circular(8),
          ),
          child: const Icon(
            Icons.dashboard_customize_outlined,
            color: Colors.white,
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Wave 4 Creator Commerce',
                style: theme.textTheme.headlineSmall?.copyWith(
                  color: const Color(0xFF10201D),
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                'Static shells for LifeNest creators, wallets, payouts, appreciation, storefronts, carts, and checkout.',
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: const Color(0xFF5F6F69),
                ),
              ),
            ],
          ),
        ),
        const LifeNestVerifiedBadge(label: 'Preview'),
      ],
    );
  }
}

class _ModeStrip extends StatelessWidget {
  const _ModeStrip();

  static const List<_ModePreview> _modes = [
    _ModePreview(
      label: 'Dashboard',
      icon: Icons.space_dashboard_outlined,
      selected: true,
    ),
    _ModePreview(label: 'Analytics', icon: Icons.insights_outlined),
    _ModePreview(label: 'Wallet', icon: Icons.account_balance_wallet_outlined),
    _ModePreview(label: 'Store', icon: Icons.storefront_outlined),
  ];

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          for (final mode in _modes) ...[
            _ModePill(theme: theme, mode: mode),
            const SizedBox(width: 8),
          ],
        ],
      ),
    );
  }
}

class _ModePill extends StatelessWidget {
  const _ModePill({required this.theme, required this.mode});

  final ThemeData theme;
  final _ModePreview mode;

  @override
  Widget build(BuildContext context) {
    final foreground = mode.selected ? Colors.white : const Color(0xFF31463F);
    final background = mode.selected ? const Color(0xFF134E4A) : Colors.white;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: background,
        border: Border.all(
          color: mode.selected
              ? const Color(0xFF134E4A)
              : const Color(0xFFE0E7E3),
        ),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(mode.icon, size: 18, color: foreground),
          const SizedBox(width: 8),
          Text(
            mode.label,
            style: theme.textTheme.labelLarge?.copyWith(
              color: foreground,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}

class _CreatorDashboardSection extends StatelessWidget {
  const _CreatorDashboardSection();

  @override
  Widget build(BuildContext context) {
    return _ShellSection(
      title: 'Creator Dashboard',
      subtitle: 'Today at a glance',
      trailing: const LifeNestStatusBadge(
        label: 'KYC verified',
        icon: Icons.verified_user_outlined,
        color: Color(0xFF2E7D32),
      ),
      child: _AdaptiveWrap(
        minItemWidth: 164,
        maxColumns: 4,
        children: [
          for (final metric in Wave4CommerceCreatorShell._creatorMetrics)
            LifeNestStatCard(
              label: metric.label,
              value: metric.value,
              trend: metric.trend,
              icon: metric.icon,
            ),
        ],
      ),
    );
  }
}

class _CreatorAnalyticsSection extends StatelessWidget {
  const _CreatorAnalyticsSection();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return _ShellSection(
      title: 'Creator Analytics',
      subtitle: 'Static channel mix and performance states',
      child: LayoutBuilder(
        builder: (context, constraints) {
          final wide = constraints.maxWidth >= 820;
          final chart = _AnalyticsChart(theme: theme);
          final list = Column(
            children: [
              for (final item in Wave4CommerceCreatorShell._analytics) ...[
                _AnalyticsRow(theme: theme, item: item),
                if (item != Wave4CommerceCreatorShell._analytics.last)
                  const SizedBox(height: 10),
              ],
            ],
          );

          if (wide) {
            return Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: chart),
                const SizedBox(width: 14),
                Expanded(child: list),
              ],
            );
          }

          return Column(children: [chart, const SizedBox(height: 14), list]);
        },
      ),
    );
  }
}

class _AnalyticsChart extends StatelessWidget {
  const _AnalyticsChart({required this.theme});

  final ThemeData theme;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '7 day activity',
            style: theme.textTheme.titleMedium?.copyWith(
              color: const Color(0xFF10201D),
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 14),
          SizedBox(
            height: 150,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                for (final item in Wave4CommerceCreatorShell._analytics) ...[
                  Expanded(child: _BarPreview(item: item)),
                  if (item != Wave4CommerceCreatorShell._analytics.last)
                    const SizedBox(width: 10),
                ],
              ],
            ),
          ),
          const SizedBox(height: 14),
          Text(
            'Preview-only analytics state with loading, empty, and error panels below.',
            style: theme.textTheme.bodySmall?.copyWith(
              color: const Color(0xFF5F6F69),
            ),
          ),
        ],
      ),
    );
  }
}

class _BarPreview extends StatelessWidget {
  const _BarPreview({required this.item});

  final _AnalyticsPreview item;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisAlignment: MainAxisAlignment.end,
      children: [
        Expanded(
          child: Align(
            alignment: Alignment.bottomCenter,
            child: FractionallySizedBox(
              heightFactor: item.barValue,
              widthFactor: 1,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: item.color,
                  borderRadius: BorderRadius.circular(8),
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: 8),
        Text(
          item.label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
            color: const Color(0xFF5F6F69),
            fontWeight: FontWeight.w700,
          ),
        ),
      ],
    );
  }
}

class _AnalyticsRow extends StatelessWidget {
  const _AnalyticsRow({required this.theme, required this.item});

  final ThemeData theme;
  final _AnalyticsPreview item;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          _IconTile(color: item.color, icon: item.icon),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  item.label,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: const Color(0xFF10201D),
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  item.detail,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: const Color(0xFF5F6F69),
                  ),
                ),
              ],
            ),
          ),
          Text(
            item.value,
            style: theme.textTheme.titleMedium?.copyWith(
              color: item.color,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}

class _RoomRentalSection extends StatelessWidget {
  const _RoomRentalSection();

  @override
  Widget build(BuildContext context) {
    return _ShellSection(
      title: 'Room Rental',
      subtitle: 'Creator-hosted room bookings and access states',
      child: _AdaptiveWrap(
        minItemWidth: 240,
        maxColumns: 3,
        children: [
          for (final room in Wave4CommerceCreatorShell._roomRentals)
            _RoomRentalCard(room: room),
        ],
      ),
    );
  }
}

class _RoomRentalCard extends StatelessWidget {
  const _RoomRentalCard({required this.room});

  final _RoomRentalPreview room;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final locked = room.status == 'Locked';

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              _IconTile(color: room.color, icon: room.icon),
              const Spacer(),
              LifeNestStatusBadge(
                label: room.status,
                icon: locked ? Icons.lock_outline_rounded : Icons.schedule,
                color: room.color,
              ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            room.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: theme.textTheme.titleMedium?.copyWith(
              color: const Color(0xFF10201D),
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 6),
          _MetaText(text: room.host),
          const SizedBox(height: 6),
          _MetaText(text: room.time),
          const SizedBox(height: 12),
          Text(
            room.amount,
            style: theme.textTheme.titleSmall?.copyWith(
              color: const Color(0xFF134E4A),
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}

class _WalletPaymentSection extends StatelessWidget {
  const _WalletPaymentSection();

  @override
  Widget build(BuildContext context) {
    return _ShellSection(
      title: 'Wallet And Payment States',
      subtitle: 'Korapay and Paystack only',
      child: LayoutBuilder(
        builder: (context, constraints) {
          final wide = constraints.maxWidth >= 860;
          final balance = const _WalletBalanceCard();
          final rails = const _PaymentRailList();

          if (wide) {
            return Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: balance),
                const SizedBox(width: 14),
                Expanded(child: rails),
              ],
            );
          }

          return Column(children: [balance, const SizedBox(height: 14), rails]);
        },
      ),
    );
  }
}

class _WalletBalanceCard extends StatelessWidget {
  const _WalletBalanceCard();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const LifeNestStatusBadge(
            label: 'Wallet ready',
            icon: Icons.account_balance_wallet_outlined,
            color: Color(0xFF0F766E),
          ),
          const SizedBox(height: 14),
          Text(
            'Available balance',
            style: theme.textTheme.bodyMedium?.copyWith(
              color: const Color(0xFF5F6F69),
            ),
          ),
          const SizedBox(height: 6),
          Text(
            'NGN 316,750',
            style: theme.textTheme.headlineMedium?.copyWith(
              color: const Color(0xFF10201D),
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 12),
          _InlineStateRow(
            icon: Icons.verified_user_outlined,
            label: 'KYC verified for creator payouts',
            color: const Color(0xFF2E7D32),
            theme: theme,
          ),
          const SizedBox(height: 10),
          _InlineStateRow(
            icon: Icons.sync_rounded,
            label: 'Payment loading state previewed below',
            color: const Color(0xFF0369A1),
            theme: theme,
          ),
        ],
      ),
    );
  }
}

class _PaymentRailList extends StatelessWidget {
  const _PaymentRailList();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      children: [
        for (final provider in LifeNestUiConfig.paymentProviders) ...[
          _PaymentRailCard(provider: provider),
          if (provider != LifeNestUiConfig.paymentProviders.last)
            const SizedBox(height: 10),
        ],
        const SizedBox(height: 10),
        LifeNestSurfaceCard(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              const SizedBox.square(
                dimension: 42,
                child: LifeNestSkeletonBox(height: 42),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  'Payment loading',
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: const Color(0xFF10201D),
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const LifeNestStatusBadge(
                label: 'Loading',
                icon: Icons.hourglass_empty_rounded,
                color: Color(0xFF0369A1),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _PaymentRailCard extends StatelessWidget {
  const _PaymentRailCard({required this.provider});

  final LifeNestPaymentProvider provider;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isKorapay = provider == LifeNestPaymentProvider.korapay;
    final color = isKorapay ? const Color(0xFF0F766E) : const Color(0xFF7C3AED);
    final label = isKorapay ? 'Ready' : 'KYC pending';
    final icon = isKorapay
        ? Icons.check_circle_outline_rounded
        : Icons.verified_outlined;

    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          _IconTile(color: color, icon: Icons.payments_outlined),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  provider.label,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: const Color(0xFF10201D),
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  isKorapay
                      ? 'Primary creator payout rail'
                      : 'Awaiting KYC document review',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: const Color(0xFF5F6F69),
                  ),
                ),
              ],
            ),
          ),
          LifeNestStatusBadge(label: label, icon: icon, color: color),
        ],
      ),
    );
  }
}

class _AppreciationFlowSection extends StatelessWidget {
  const _AppreciationFlowSection();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return _ShellSection(
      title: 'Appreciation Flow',
      subtitle: 'Appreciation preview outside storefront surfaces',
      trailing: const LifeNestStatusBadge(
        label: 'Appreciation',
        icon: Icons.volunteer_activism_outlined,
        color: Color(0xFF7C3AED),
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final wide = constraints.maxWidth >= 820;
          final form = _AppreciationComposerCard(theme: theme);
          final states = _AppreciationStateCards(theme: theme);

          if (wide) {
            return Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: form),
                const SizedBox(width: 14),
                Expanded(child: states),
              ],
            );
          }

          return Column(children: [form, const SizedBox(height: 14), states]);
        },
      ),
    );
  }
}

class _AppreciationComposerCard extends StatelessWidget {
  const _AppreciationComposerCard({required this.theme});

  final ThemeData theme;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const _IconTile(
                color: Color(0xFF7C3AED),
                icon: Icons.volunteer_activism_outlined,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  'Appreciate',
                  style: theme.textTheme.titleMedium?.copyWith(
                    color: const Color(0xFF10201D),
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const LifeNestStatusBadge(
                label: 'Korapay',
                icon: Icons.payments_outlined,
                color: Color(0xFF0F766E),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: const [
              _AmountChip(label: 'NGN 1,000'),
              _AmountChip(label: 'NGN 2,500'),
              _AmountChip(label: 'NGN 5,000'),
              _AmountChip(label: 'Custom'),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            'Static appreciation note: one-time, wallet-funded, and not queued offline.',
            style: theme.textTheme.bodySmall?.copyWith(
              color: const Color(0xFF5F6F69),
            ),
          ),
          const SizedBox(height: 14),
          LifeNestButton(
            label: 'Review appreciation',
            icon: Icons.arrow_forward_rounded,
            onPressed: () {},
          ),
        ],
      ),
    );
  }
}

class _AppreciationStateCards extends StatelessWidget {
  const _AppreciationStateCards({required this.theme});

  final ThemeData theme;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        LifeNestSurfaceCard(
          padding: const EdgeInsets.all(14),
          child: _InlineStateRow(
            theme: theme,
            icon: Icons.hourglass_empty_rounded,
            label: 'Appreciation payment loading',
            color: const Color(0xFF0369A1),
          ),
        ),
        const SizedBox(height: 10),
        LifeNestSurfaceCard(
          padding: const EdgeInsets.all(14),
          child: _InlineStateRow(
            theme: theme,
            icon: Icons.warning_amber_rounded,
            label: 'Appreciation payment error',
            color: const Color(0xFFB42318),
          ),
        ),
        const SizedBox(height: 10),
        LifeNestSurfaceCard(
          padding: const EdgeInsets.all(14),
          child: _InlineStateRow(
            theme: theme,
            icon: Icons.lock_outline_rounded,
            label: 'Appreciation locked until KYC is approved',
            color: const Color(0xFF71717A),
          ),
        ),
      ],
    );
  }
}

class _PayoutSection extends StatelessWidget {
  const _PayoutSection();

  @override
  Widget build(BuildContext context) {
    return _ShellSection(
      title: 'Payouts',
      subtitle: 'Creator payout queue and KYC state',
      child: _AdaptiveWrap(
        minItemWidth: 260,
        maxColumns: 3,
        children: [
          for (final payout in Wave4CommerceCreatorShell._payouts)
            _PayoutCard(payout: payout),
        ],
      ),
    );
  }
}

class _PayoutCard extends StatelessWidget {
  const _PayoutCard({required this.payout});

  final _PayoutPreview payout;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              _IconTile(color: payout.color, icon: payout.icon),
              const Spacer(),
              LifeNestStatusBadge(
                label: payout.status,
                icon: payout.icon,
                color: payout.color,
              ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            payout.title,
            style: theme.textTheme.titleMedium?.copyWith(
              color: const Color(0xFF10201D),
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 6),
          _MetaText(text: payout.provider.label),
          const SizedBox(height: 12),
          Text(
            payout.amount,
            style: theme.textTheme.titleSmall?.copyWith(
              color: const Color(0xFF134E4A),
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}

class _SubscriptionSection extends StatelessWidget {
  const _SubscriptionSection();

  @override
  Widget build(BuildContext context) {
    return _ShellSection(
      title: 'Subscriptions',
      subtitle: 'Creator access plans with preview data',
      child: _AdaptiveWrap(
        minItemWidth: 260,
        maxColumns: 2,
        children: [
          for (final subscription in Wave4CommerceCreatorShell._subscriptions)
            _SubscriptionCard(subscription: subscription),
        ],
      ),
    );
  }
}

class _SubscriptionCard extends StatelessWidget {
  const _SubscriptionCard({required this.subscription});

  final _SubscriptionPreview subscription;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              _IconTile(color: subscription.color, icon: subscription.icon),
              const Spacer(),
              LifeNestStatusBadge(
                label: subscription.status,
                icon: Icons.calendar_month_outlined,
                color: subscription.color,
              ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            subscription.title,
            style: theme.textTheme.titleMedium?.copyWith(
              color: const Color(0xFF10201D),
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 6),
          _MetaText(text: '${subscription.cadence} - ${subscription.members}'),
          const SizedBox(height: 12),
          Text(
            subscription.amount,
            style: theme.textTheme.titleSmall?.copyWith(
              color: const Color(0xFF134E4A),
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}

class _StorefrontSection extends StatelessWidget {
  const _StorefrontSection();

  @override
  Widget build(BuildContext context) {
    return _ShellSection(
      title: 'Storefronts',
      subtitle: 'Store management, inventory, and order readiness',
      child: _AdaptiveWrap(
        minItemWidth: 260,
        maxColumns: 2,
        children: [
          for (final storefront in Wave4CommerceCreatorShell._storefronts)
            _StorefrontCard(storefront: storefront),
        ],
      ),
    );
  }
}

class _StorefrontCard extends StatelessWidget {
  const _StorefrontCard({required this.storefront});

  final _StorefrontPreview storefront;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _IconTile(color: storefront.color, icon: storefront.icon),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        storefront.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: const Color(0xFF10201D),
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    LifeNestStatusBadge(
                      label: storefront.status,
                      icon: Icons.circle,
                      color: storefront.color,
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                _MetaText(text: storefront.category),
                const SizedBox(height: 6),
                _MetaText(text: storefront.orders),
                const SizedBox(height: 12),
                LifeNestButton(
                  label: 'Manage store',
                  icon: Icons.settings_outlined,
                  tone: LifeNestButtonTone.quiet,
                  onPressed: () {},
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ProductListingSection extends StatelessWidget {
  const _ProductListingSection();

  @override
  Widget build(BuildContext context) {
    return _ShellSection(
      title: 'Product Listing',
      subtitle: 'Inventory, approval, and pricing states',
      child: _AdaptiveWrap(
        minItemWidth: 220,
        maxColumns: 3,
        children: [
          for (final product in Wave4CommerceCreatorShell._products)
            _ProductCard(product: product),
        ],
      ),
    );
  }
}

class _ProductCard extends StatelessWidget {
  const _ProductCard({required this.product});

  final _ProductPreview product;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              _IconTile(color: product.color, icon: product.icon),
              const Spacer(),
              LifeNestStatusBadge(
                label: product.status,
                icon: Icons.inventory_outlined,
                color: product.color,
              ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            product.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: theme.textTheme.titleMedium?.copyWith(
              color: const Color(0xFF10201D),
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 6),
          _MetaText(text: product.sku),
          const SizedBox(height: 6),
          _MetaText(text: product.stock),
          const SizedBox(height: 12),
          Text(
            product.price,
            style: theme.textTheme.titleSmall?.copyWith(
              color: const Color(0xFF134E4A),
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}

class _CartCheckoutSection extends StatelessWidget {
  const _CartCheckoutSection();

  @override
  Widget build(BuildContext context) {
    return _ShellSection(
      title: 'Cart And Checkout',
      subtitle: 'Cart review, payment, locked, and error states',
      child: LayoutBuilder(
        builder: (context, constraints) {
          final wide = constraints.maxWidth >= 820;
          const cart = _CartPreviewCard();
          const checkout = _CheckoutPreviewCard();

          if (wide) {
            return const Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: cart),
                SizedBox(width: 14),
                Expanded(child: checkout),
              ],
            );
          }

          return const Column(children: [cart, SizedBox(height: 14), checkout]);
        },
      ),
    );
  }
}

class _CartPreviewCard extends StatelessWidget {
  const _CartPreviewCard();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Cart',
            style: theme.textTheme.titleMedium?.copyWith(
              color: const Color(0xFF10201D),
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 14),
          for (final line in Wave4CommerceCreatorShell._cartLines) ...[
            _CartLine(line: line),
            if (line != Wave4CommerceCreatorShell._cartLines.last)
              const Divider(height: 22),
          ],
          const Divider(height: 26),
          _TotalRow(theme: theme, label: 'Subtotal', amount: 'NGN 27,000'),
          const SizedBox(height: 8),
          _TotalRow(theme: theme, label: 'Delivery', amount: 'NGN 2,000'),
          const SizedBox(height: 12),
          _TotalRow(
            theme: theme,
            label: 'Total',
            amount: 'NGN 29,000',
            strong: true,
          ),
        ],
      ),
    );
  }
}

class _CheckoutPreviewCard extends StatelessWidget {
  const _CheckoutPreviewCard();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Checkout',
                  style: theme.textTheme.titleMedium?.copyWith(
                    color: const Color(0xFF10201D),
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const LifeNestStatusBadge(
                label: 'Paystack',
                icon: Icons.payments_outlined,
                color: Color(0xFF7C3AED),
              ),
            ],
          ),
          const SizedBox(height: 14),
          _InlineStateRow(
            theme: theme,
            icon: Icons.location_on_outlined,
            label: 'Lagos delivery address selected',
            color: const Color(0xFF0369A1),
          ),
          const SizedBox(height: 10),
          _InlineStateRow(
            theme: theme,
            icon: Icons.lock_outline_rounded,
            label: 'Checkout locked while payment is offline',
            color: const Color(0xFF71717A),
          ),
          const SizedBox(height: 10),
          _InlineStateRow(
            theme: theme,
            icon: Icons.warning_amber_rounded,
            label: 'Payment error copy stays visible',
            color: const Color(0xFFB42318),
          ),
          const SizedBox(height: 14),
          LifeNestButton(
            label: 'Pay with Paystack',
            icon: Icons.lock_outline_rounded,
            onPressed: () {},
          ),
        ],
      ),
    );
  }
}

class _StateGallerySection extends StatelessWidget {
  const _StateGallerySection();

  @override
  Widget build(BuildContext context) {
    return _ShellSection(
      title: 'Explicit Preview States',
      subtitle: 'Loading, empty, error, offline, locked, KYC, and payment',
      child: _AdaptiveWrap(
        minItemWidth: 250,
        maxColumns: 3,
        children: const [
          _LoadingStateCard(),
          LifeNestStatePanel.empty(
            title: 'Payment empty state',
            body: 'No Korapay or Paystack activity is available yet.',
          ),
          LifeNestStatePanel.empty(
            title: 'No payouts yet',
            body: 'Empty state for creators before a payout is available.',
          ),
          LifeNestStatePanel.error(
            title: 'Payment sync error',
            body: 'Korapay or Paystack status could not be refreshed.',
          ),
          LifeNestStatePanel.offline(
            title: 'Offline payment state',
            body: 'Payment actions pause until the connection returns.',
          ),
          LifeNestStatePanel.locked(
            title: 'Creator tools locked',
            body: 'Complete KYC before room rental and payout actions.',
          ),
          _KycStateCard(),
        ],
      ),
    );
  }
}

class _LoadingStateCard extends StatelessWidget {
  const _LoadingStateCard();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const LifeNestSkeletonBox(width: 64, height: 64),
          const SizedBox(height: 14),
          const LifeNestSkeletonBox(width: 180, height: 18),
          const SizedBox(height: 10),
          const LifeNestSkeletonBox(height: 14),
          const SizedBox(height: 10),
          const LifeNestSkeletonBox(width: 220, height: 14),
          const SizedBox(height: 16),
          Text(
            'Loading state',
            style: theme.textTheme.labelLarge?.copyWith(
              color: const Color(0xFF0369A1),
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}

class _KycStateCard extends StatelessWidget {
  const _KycStateCard();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          const Icon(
            Icons.verified_user_outlined,
            color: Color(0xFFB45309),
            size: 36,
          ),
          const SizedBox(height: 12),
          Text(
            'KYC review pending',
            textAlign: TextAlign.center,
            style: theme.textTheme.titleMedium?.copyWith(
              color: const Color(0xFF10201D),
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'Paystack payout access unlocks after KYC approval.',
            textAlign: TextAlign.center,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: const Color(0xFF5F6F69),
            ),
          ),
          const SizedBox(height: 16),
          const LifeNestStatusBadge(
            label: 'KYC pending',
            icon: Icons.hourglass_empty_rounded,
            color: Color(0xFFB45309),
          ),
        ],
      ),
    );
  }
}

class _ShellSection extends StatelessWidget {
  const _ShellSection({
    required this.title,
    required this.subtitle,
    required this.child,
    this.trailing,
  });

  final String title;
  final String subtitle;
  final Widget child;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: theme.textTheme.titleLarge?.copyWith(
                      color: const Color(0xFF10201D),
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    subtitle,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: const Color(0xFF5F6F69),
                    ),
                  ),
                ],
              ),
            ),
            if (trailing != null) ...[const SizedBox(width: 12), trailing!],
          ],
        ),
        const SizedBox(height: 12),
        child,
      ],
    );
  }
}

class _AdaptiveWrap extends StatelessWidget {
  const _AdaptiveWrap({
    required this.children,
    this.minItemWidth = 240,
    this.maxColumns = 3,
  });

  final List<Widget> children;
  final double minItemWidth;
  final int maxColumns;

  static const double _spacing = 12;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final rawCount = (constraints.maxWidth / minItemWidth).floor();
        final count = rawCount < 1
            ? 1
            : rawCount > maxColumns
            ? maxColumns
            : rawCount;
        final itemWidth =
            (constraints.maxWidth - (_spacing * (count - 1))) / count;

        return Wrap(
          spacing: _spacing,
          runSpacing: _spacing,
          children: [
            for (final child in children)
              SizedBox(width: itemWidth, child: child),
          ],
        );
      },
    );
  }
}

class _IconTile extends StatelessWidget {
  const _IconTile({required this.color, required this.icon});

  final Color color;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 46,
      height: 46,
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Icon(icon, color: Colors.white, size: 22),
    );
  }
}

class _MetaText extends StatelessWidget {
  const _MetaText({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
      style: Theme.of(context).textTheme.bodySmall?.copyWith(
        color: const Color(0xFF5F6F69),
        fontWeight: FontWeight.w600,
      ),
    );
  }
}

class _InlineStateRow extends StatelessWidget {
  const _InlineStateRow({
    required this.theme,
    required this.icon,
    required this.label,
    required this.color,
  });

  final ThemeData theme;
  final IconData icon;
  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, color: color, size: 19),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            label,
            style: theme.textTheme.bodySmall?.copyWith(
              color: const Color(0xFF5F6F69),
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
      ],
    );
  }
}

class _AmountChip extends StatelessWidget {
  const _AmountChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: const Color(0xFFF1F5F2),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
        child: Text(
          label,
          style: Theme.of(context).textTheme.labelMedium?.copyWith(
            color: const Color(0xFF4B5F58),
            fontWeight: FontWeight.w800,
          ),
        ),
      ),
    );
  }
}

class _CartLine extends StatelessWidget {
  const _CartLine({required this.line});

  final _CartLinePreview line;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                line.title,
                style: theme.textTheme.titleSmall?.copyWith(
                  color: const Color(0xFF10201D),
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 4),
              _MetaText(text: line.quantity),
            ],
          ),
        ),
        Text(
          line.amount,
          style: theme.textTheme.titleSmall?.copyWith(
            color: const Color(0xFF134E4A),
            fontWeight: FontWeight.w800,
          ),
        ),
      ],
    );
  }
}

class _TotalRow extends StatelessWidget {
  const _TotalRow({
    required this.theme,
    required this.label,
    required this.amount,
    this.strong = false,
  });

  final ThemeData theme;
  final String label;
  final String amount;
  final bool strong;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: const Color(0xFF5F6F69),
              fontWeight: strong ? FontWeight.w800 : FontWeight.w600,
            ),
          ),
        ),
        Text(
          amount,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: strong ? const Color(0xFF10201D) : const Color(0xFF5F6F69),
            fontWeight: strong ? FontWeight.w800 : FontWeight.w600,
          ),
        ),
      ],
    );
  }
}

class _ModePreview {
  const _ModePreview({
    required this.label,
    required this.icon,
    this.selected = false,
  });

  final String label;
  final IconData icon;
  final bool selected;
}

class _MetricPreview {
  const _MetricPreview({
    required this.label,
    required this.value,
    required this.trend,
    required this.icon,
  });

  final String label;
  final String value;
  final String trend;
  final IconData icon;
}

class _AnalyticsPreview {
  const _AnalyticsPreview({
    required this.label,
    required this.value,
    required this.detail,
    required this.color,
    required this.icon,
    required this.barValue,
  });

  final String label;
  final String value;
  final String detail;
  final Color color;
  final IconData icon;
  final double barValue;
}

class _RoomRentalPreview {
  const _RoomRentalPreview({
    required this.title,
    required this.host,
    required this.time,
    required this.amount,
    required this.status,
    required this.icon,
    required this.color,
  });

  final String title;
  final String host;
  final String time;
  final String amount;
  final String status;
  final IconData icon;
  final Color color;
}

class _PayoutPreview {
  const _PayoutPreview({
    required this.title,
    required this.provider,
    required this.amount,
    required this.status,
    required this.icon,
    required this.color,
  });

  final String title;
  final LifeNestPaymentProvider provider;
  final String amount;
  final String status;
  final IconData icon;
  final Color color;
}

class _SubscriptionPreview {
  const _SubscriptionPreview({
    required this.title,
    required this.cadence,
    required this.members,
    required this.amount,
    required this.status,
    required this.icon,
    required this.color,
  });

  final String title;
  final String cadence;
  final String members;
  final String amount;
  final String status;
  final IconData icon;
  final Color color;
}

class _StorefrontPreview {
  const _StorefrontPreview({
    required this.title,
    required this.category,
    required this.orders,
    required this.status,
    required this.icon,
    required this.color,
  });

  final String title;
  final String category;
  final String orders;
  final String status;
  final IconData icon;
  final Color color;
}

class _ProductPreview {
  const _ProductPreview({
    required this.title,
    required this.sku,
    required this.price,
    required this.stock,
    required this.status,
    required this.icon,
    required this.color,
  });

  final String title;
  final String sku;
  final String price;
  final String stock;
  final String status;
  final IconData icon;
  final Color color;
}

class _CartLinePreview {
  const _CartLinePreview({
    required this.title,
    required this.quantity,
    required this.amount,
  });

  final String title;
  final String quantity;
  final String amount;
}
