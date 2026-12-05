import 'dart:async';

import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../../discovery/data/marketplace_discovery_repository.dart';
import '../data/search_repository.dart';
import 'nest_search_panel.dart';

const double _defaultNearbyRadiusKm = 12;

class GlobalSearchShell extends StatefulWidget {
  const GlobalSearchShell({
    super.key,
    this.searchRepository,
    this.repository,
    this.initialResult,
    this.initialQuery = const MarketplaceDiscoveryQuery(
      query: 'verified healthcare nearby',
      verifiedOnly: true,
      protectedCheckout: true,
      radiusKm: _defaultNearbyRadiusKm,
      limit: 12,
    ),
  });

  final SearchRepository? searchRepository;
  final MarketplaceDiscoveryRepository? repository;
  final MarketplaceDiscoveryResponse? initialResult;
  final MarketplaceDiscoveryQuery initialQuery;

  @override
  State<GlobalSearchShell> createState() => _GlobalSearchShellState();
}

class _GlobalSearchShellState extends State<GlobalSearchShell> {
  late MarketplaceDiscoveryQuery _query;
  late final TextEditingController _searchController;
  Future<MarketplaceDiscoveryResponse>? _future;

  @override
  void initState() {
    super.initState();
    _query = widget.initialQuery;
    _searchController = TextEditingController(
      text: widget.searchRepository == null ? _searchTextFor(widget) : '',
    );
    if (widget.searchRepository == null) {
      _future = _load();
    }
  }

  @override
  void didUpdateWidget(GlobalSearchShell oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.searchRepository != null) {
      return;
    }
    final shouldResetQuery =
        oldWidget.repository != widget.repository ||
        oldWidget.initialQuery != widget.initialQuery;
    if (shouldResetQuery) {
      _query = widget.initialQuery;
    }
    if (shouldResetQuery || oldWidget.initialResult != widget.initialResult) {
      final searchText = _searchTextFor(widget);
      if (_searchController.text != searchText) {
        _searchController.text = searchText;
      }
      _future = _load();
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  String _searchTextFor(GlobalSearchShell widget) {
    if (widget.repository == null) {
      return widget.initialResult?.query ?? '';
    }
    return widget.initialQuery.query;
  }

  Future<MarketplaceDiscoveryResponse>? _load() {
    final repository = widget.repository;
    if (repository == null) {
      // Fail closed: without a repository the shell stays empty/unavailable
      // instead of inventing marketplace cards.
      return null;
    }
    final query = _query;
    final future = Future<MarketplaceDiscoveryResponse>.sync(
      () => repository.search(query),
    );
    unawaited(future.then<void>((_) {}, onError: (Object _, StackTrace __) {}));
    return future;
  }

  void _reloadWith(MarketplaceDiscoveryQuery query) {
    setState(() {
      _query = query;
      _future = _load();
    });
  }

  void _submitSearch(String value) {
    _reloadWith(
      _copyDiscoveryQuery(_query, query: value.trim(), updateQuery: true),
    );
  }

  void _applyExample(_SearchExample example) {
    _searchController.text = example.query.query;
    _reloadWith(example.query);
  }

  void _applyFilter(_DiscoveryFilterId filter) {
    final queryWithVisibleText = _copyDiscoveryQuery(
      _query,
      query: _searchController.text.trim(),
      updateQuery: true,
    );
    _reloadWith(_toggleDiscoveryFilter(queryWithVisibleText, filter));
  }

  Future<void> _openAdvancedFilters() async {
    final queryWithVisibleText = _copyDiscoveryQuery(
      _query,
      query: _searchController.text.trim(),
      updateQuery: true,
    );
    final updatedQuery = await showModalBottomSheet<MarketplaceDiscoveryQuery>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _AdvancedFilterSheet(query: queryWithVisibleText),
    );

    if (!mounted || updatedQuery == null) {
      return;
    }

    _reloadWith(updatedQuery);
  }

  void _loadNextPage(MarketplaceDiscoveryPagination pagination) {
    final nextOffset = pagination.nextOffset;
    if (!pagination.hasMore || nextOffset == null) {
      return;
    }

    _reloadWith(_copyDiscoveryQuery(_query, offset: nextOffset));
  }

  void _retry() {
    setState(() {
      _future = _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final searchRepository = widget.searchRepository;
    if (searchRepository != null) {
      return NestSearchPanel(
        repository: searchRepository,
        discoveryRepository: widget.repository,
      );
    }

    final future = _future;
    if (future == null) {
      return _GlobalSearchBody(
        query: _query,
        searchController: _searchController,
        result: widget.initialResult,
        loading: false,
        unavailable: widget.initialResult == null,
        onFiltersPressed: _openAdvancedFilters,
      );
    }

    return FutureBuilder<MarketplaceDiscoveryResponse>(
      future: future,
      builder: (context, snapshot) {
        return _GlobalSearchBody(
          query: _query,
          searchController: _searchController,
          result: snapshot.data ?? widget.initialResult,
          loading: snapshot.connectionState != ConnectionState.done,
          error: snapshot.hasError,
          onRetry: _retry,
          onSearchSubmitted: _submitSearch,
          onExampleSelected: _applyExample,
          onFilterSelected: _applyFilter,
          onFiltersPressed: _openAdvancedFilters,
          onLoadMore: _loadNextPage,
        );
      },
    );
  }
}

class _GlobalSearchBody extends StatelessWidget {
  const _GlobalSearchBody({
    required this.query,
    required this.searchController,
    required this.loading,
    this.result,
    this.error = false,
    this.unavailable = false,
    this.onRetry,
    this.onSearchSubmitted,
    this.onExampleSelected,
    this.onFilterSelected,
    this.onFiltersPressed,
    this.onLoadMore,
  });

  final MarketplaceDiscoveryQuery query;
  final TextEditingController searchController;
  final MarketplaceDiscoveryResponse? result;
  final bool loading;
  final bool error;
  final bool unavailable;
  final VoidCallback? onRetry;
  final ValueChanged<String>? onSearchSubmitted;
  final ValueChanged<_SearchExample>? onExampleSelected;
  final ValueChanged<_DiscoveryFilterId>? onFilterSelected;
  final VoidCallback? onFiltersPressed;
  final ValueChanged<MarketplaceDiscoveryPagination>? onLoadMore;

  @override
  Widget build(BuildContext context) {
    final cards = result?.results ?? const <MarketplaceDiscoveryCard>[];
    // Live search fails closed: never invent marketplace cards when discovery
    // has no result payload. Preview fixtures must pass an explicit result.
    const List<_PreviewDiscoveryCard> fallbackCards = <_PreviewDiscoveryCard>[];

    return Scaffold(
      backgroundColor: const Color(0xFFFDFCFA),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 840;
            final horizontalPadding = wide ? 32.0 : 18.0;
            final rail = _FilterRail(
              filters: _DiscoveryFilter.fromQuery(query),
              wide: wide,
              onSelected: onFilterSelected,
            );
            final results = unavailable
                ? const LifeNestStatePanel.offline(
                    title: 'Search unavailable',
                    body:
                        'Marketplace discovery needs a live repository. Fake provider cards stay off this path.',
                  )
                : _ResultColumn(
                    query: query,
                    cards: cards,
                    fallbackCards: fallbackCards,
                    loading: loading,
                    error: error,
                    onRetry: onRetry,
                    pagination: result?.pagination,
                    onLoadMore: onLoadMore,
                  );

            return ListView(
              padding: EdgeInsets.fromLTRB(
                horizontalPadding,
                20,
                horizontalPadding,
                36,
              ),
              children: [
                _SearchHeader(
                  result: result,
                  loading: loading,
                  onFiltersPressed: onFiltersPressed,
                ),
                const SizedBox(height: 14),
                _SearchBarPreview(
                  controller: searchController,
                  enabled: onSearchSubmitted != null,
                  onSubmitted: onSearchSubmitted,
                ),
                const SizedBox(height: 14),
                if (!unavailable) ...[
                  _SearchExampleRail(onSelected: onExampleSelected),
                  const SizedBox(height: 14),
                ],
                if (result?.safetyCopy != null) ...[
                  _SafetyNotice(copy: result!.safetyCopy),
                  const SizedBox(height: 14),
                ],
                if (unavailable)
                  results
                else if (wide)
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SizedBox(width: 260, child: rail),
                      const SizedBox(width: 20),
                      Expanded(child: results),
                    ],
                  )
                else ...[
                  rail,
                  const SizedBox(height: 14),
                  results,
                ],
                if ((result?.rails ?? const <MarketplaceDiscoveryRail>[])
                    .isNotEmpty) ...[
                  const SizedBox(height: 10),
                  _RailSummary(rails: result!.rails),
                ],
              ],
            );
          },
        ),
      ),
    );
  }
}

class _SearchHeader extends StatelessWidget {
  const _SearchHeader({
    required this.loading,
    this.result,
    this.onFiltersPressed,
  });

  final MarketplaceDiscoveryResponse? result;
  final bool loading;
  final VoidCallback? onFiltersPressed;

  @override
  Widget build(BuildContext context) {
    final count = result?.results.length;
    final subtitle = loading && count == null
        ? 'Loading trusted marketplace results'
        : count == null
        ? 'Trust-first marketplace discovery'
        : '$count trusted marketplace ${count == 1 ? 'result' : 'results'}';

    return Semantics(
      container: true,
      liveRegion: loading,
      label: 'Global Search. $subtitle',
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: LifeNestPageHeader(title: 'Global Search', line: subtitle),
          ),
          const SizedBox(width: 8),
          IconButton(
            key: const ValueKey('global-search-advanced-filters'),
            tooltip: 'Filters',
            onPressed: onFiltersPressed,
            icon: const Icon(Icons.tune_rounded),
          ),
        ],
      ),
    );
  }
}

class _SearchBarPreview extends StatelessWidget {
  const _SearchBarPreview({
    required this.controller,
    required this.enabled,
    this.onSubmitted,
  });

  final TextEditingController controller;
  final bool enabled;
  final ValueChanged<String>? onSubmitted;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      child: Row(
        children: [
          const Icon(Icons.search_rounded, color: Color(0xFF71717A)),
          const SizedBox(width: 10),
          Expanded(
            child: TextField(
              key: const ValueKey('global-search-input'),
              controller: controller,
              enabled: enabled,
              textInputAction: TextInputAction.search,
              onSubmitted: enabled ? onSubmitted : null,
              decoration: InputDecoration.collapsed(
                hintText: 'Search LifeNest marketplace',
                hintStyle: theme.textTheme.bodyLarge?.copyWith(
                  color: const Color(0xFF71717A),
                  fontWeight: FontWeight.w700,
                ),
              ),
              style: theme.textTheme.bodyLarge?.copyWith(
                color: const Color(0xFF18181B),
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          const SizedBox(width: 8),
          const LifeNestStatusBadge(
            label: 'Verified-first',
            icon: Icons.verified_rounded,
            color: Color(0xFF1A5F7A),
          ),
        ],
      ),
    );
  }
}

class _SearchExampleRail extends StatelessWidget {
  const _SearchExampleRail({this.onSelected});

  final ValueChanged<_SearchExample>? onSelected;

  @override
  Widget build(BuildContext context) {
    final chips = [
      for (final example in _searchExamples)
        ActionChip(
          key: ValueKey('global-search-example-${example.key}'),
          avatar: Icon(example.icon, size: 18),
          label: Text(example.label),
          onPressed: onSelected == null ? null : () => onSelected!(example),
        ),
    ];

    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          for (final chip in chips) ...[chip, const SizedBox(width: 8)],
        ],
      ),
    );
  }
}

class _SearchExample {
  const _SearchExample({
    required this.key,
    required this.label,
    required this.icon,
    required this.query,
  });

  final String key;
  final String label;
  final IconData icon;
  final MarketplaceDiscoveryQuery query;
}

const _searchExamples = <_SearchExample>[
  _SearchExample(
    key: 'thyroid-pharmacy-lagos',
    label: 'Thyroid medication pharmacy in Lagos',
    icon: Icons.local_pharmacy_outlined,
    query: MarketplaceDiscoveryQuery(
      query: 'thyroid medication pharmacy in Lagos',
      type: 'pharmacy',
      providerCategory: 'pharmacy',
      district: 'lagos',
      verifiedOnly: true,
      protectedCheckout: true,
      limit: 12,
    ),
  ),
  _SearchExample(
    key: 'escrow-enabled-pharmacy',
    label: 'Escrow-enabled pharmacy',
    icon: Icons.verified_user_outlined,
    query: MarketplaceDiscoveryQuery(
      query: 'escrow-enabled pharmacy',
      type: 'pharmacy',
      providerCategory: 'pharmacy',
      verifiedOnly: true,
      escrowAvailable: true,
      limit: 12,
    ),
  ),
  _SearchExample(
    key: 'visiting-nurse-nearby',
    label: 'Visiting nurse nearby',
    icon: Icons.home_outlined,
    query: MarketplaceDiscoveryQuery(
      query: 'visiting nurse nearby',
      type: 'provider',
      verifiedOnly: true,
      homeVisits: true,
      specializations: ['nurse'],
      radiusKm: _defaultNearbyRadiusKm,
      limit: 12,
    ),
  ),
  _SearchExample(
    key: 'dementia-caregiver-tonight',
    label: 'Dementia caregiver tonight',
    icon: Icons.bolt_outlined,
    query: MarketplaceDiscoveryQuery(
      query: 'dementia caregiver tonight',
      type: 'provider',
      verifiedOnly: true,
      emergencyProviders: true,
      homeVisits: true,
      availability: 'tonight',
      dayNightAvailability: 'night',
      specializations: ['dementia', 'caregiver'],
      limit: 12,
    ),
  ),
  _SearchExample(
    key: 'verified-physiotherapist-nearby',
    label: 'Verified physiotherapist nearby',
    icon: Icons.badge_outlined,
    query: MarketplaceDiscoveryQuery(
      query: 'verified physiotherapist nearby',
      type: 'provider',
      verifiedOnly: true,
      specializations: ['physiotherapist'],
      radiusKm: _defaultNearbyRadiusKm,
      limit: 12,
    ),
  ),
];

class _SafetyNotice extends StatelessWidget {
  const _SafetyNotice({required this.copy});

  final String copy;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFFDFCFA),
      borderColor: const Color(0xFFFDE68A),
      padding: const EdgeInsets.all(14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(
            Icons.health_and_safety_outlined,
            color: Color(0xFF18181B),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              copy,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF52525B),
                height: 1.35,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FilterRail extends StatelessWidget {
  const _FilterRail({
    required this.filters,
    required this.wide,
    this.onSelected,
  });

  final List<_DiscoveryFilter> filters;
  final bool wide;
  final ValueChanged<_DiscoveryFilterId>? onSelected;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final children = [
      for (final filter in filters)
        _FilterChipView(
          id: filter.id,
          label: filter.label,
          icon: filter.icon,
          selected: filter.selected,
          onSelected: onSelected == null ? null : () => onSelected!(filter.id),
        ),
    ];

    if (!wide) {
      return SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: [
            for (final child in children) ...[child, const SizedBox(width: 8)],
          ],
        ),
      );
    }

    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Filters',
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w900,
              color: const Color(0xFF18181B),
            ),
          ),
          const SizedBox(height: 12),
          for (final child in children) ...[child, const SizedBox(height: 8)],
        ],
      ),
    );
  }
}

class _FilterChipView extends StatelessWidget {
  const _FilterChipView({
    required this.id,
    required this.label,
    required this.icon,
    required this.selected,
    this.onSelected,
  });

  final _DiscoveryFilterId id;
  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback? onSelected;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = selected ? const Color(0xFF18181B) : Colors.white;
    final foreground = selected ? Colors.white : const Color(0xFF18181B);

    return Semantics(
      button: onSelected != null,
      selected: selected,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          key: ValueKey('global-search-filter-${id.key}'),
          onTap: onSelected,
          borderRadius: BorderRadius.circular(8),
          child: Container(
            constraints: const BoxConstraints(minHeight: 40),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
            decoration: BoxDecoration(
              color: color,
              border: Border.all(
                color: selected
                    ? const Color(0xFF18181B)
                    : const Color(0xFFE7E5E4),
              ),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icon, size: 18, color: foreground),
                const SizedBox(width: 8),
                Text(
                  label,
                  style: theme.textTheme.labelLarge?.copyWith(
                    color: foreground,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _AdvancedFilterSheet extends StatefulWidget {
  const _AdvancedFilterSheet({required this.query});

  final MarketplaceDiscoveryQuery query;

  @override
  State<_AdvancedFilterSheet> createState() => _AdvancedFilterSheetState();
}

class _AdvancedFilterSheetState extends State<_AdvancedFilterSheet> {
  late final TextEditingController _minPriceController;
  late final TextEditingController _maxPriceController;
  late final TextEditingController _distanceController;
  late final TextEditingController _districtController;
  late final TextEditingController _availabilityController;
  late final TextEditingController _languagesController;
  late final TextEditingController _qualificationsController;
  late final TextEditingController _specializationsController;
  late bool _limitByDistance;
  late double _radiusKm;
  late bool _verifiedOnly;
  late bool _escrowAvailable;
  late bool _protectedCheckout;
  late bool _emergencyProviders;
  late bool _homeVisits;
  late bool _remoteConsultations;
  String? _providerCategory;
  String? _dayNightAvailability;
  String? _soloTeamPreference;

  @override
  void initState() {
    super.initState();
    final query = widget.query;
    _minPriceController = TextEditingController(
      text: _formatNumber(query.minPrice),
    );
    _maxPriceController = TextEditingController(
      text: _formatNumber(query.maxPrice),
    );
    _radiusKm = _clampRadius(query.radiusKm ?? _defaultNearbyRadiusKm);
    _distanceController = TextEditingController(text: _formatNumber(_radiusKm));
    _districtController = TextEditingController(text: query.district ?? '');
    _availabilityController = TextEditingController(
      text: query.availability ?? '',
    );
    _languagesController = TextEditingController(
      text: query.languages.join(', '),
    );
    _qualificationsController = TextEditingController(
      text: query.qualifications.join(', '),
    );
    _specializationsController = TextEditingController(
      text: query.specializations.join(', '),
    );
    _limitByDistance =
        query.radiusKm != null ||
        query.latitude != null ||
        query.longitude != null ||
        query.district != null;
    _verifiedOnly = query.verifiedOnly == true;
    _escrowAvailable = query.escrowAvailable == true;
    _protectedCheckout = query.protectedCheckout == true;
    _emergencyProviders = query.emergencyProviders == true;
    _homeVisits = query.homeVisits == true;
    _remoteConsultations = query.remoteConsultations == true;
    _providerCategory = _optionValueOrNull(
      query.providerCategory,
      _providerCategoryOptions,
    );
    _dayNightAvailability = _optionValueOrNull(
      query.dayNightAvailability,
      _dayNightOptions,
    );
    _soloTeamPreference = _optionValueOrNull(
      query.soloTeamPreference,
      _soloTeamOptions,
    );
  }

  @override
  void dispose() {
    _minPriceController.dispose();
    _maxPriceController.dispose();
    _distanceController.dispose();
    _districtController.dispose();
    _availabilityController.dispose();
    _languagesController.dispose();
    _qualificationsController.dispose();
    _specializationsController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;

    return Padding(
      padding: EdgeInsets.only(bottom: bottomInset),
      child: FractionallySizedBox(
        heightFactor: 0.92,
        child: Material(
          color: const Color(0xFFFDFCFA),
          borderRadius: const BorderRadius.vertical(top: Radius.circular(18)),
          clipBehavior: Clip.antiAlias,
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(18, 14, 18, 24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(
                  child: Container(
                    width: 42,
                    height: 4,
                    decoration: BoxDecoration(
                      color: const Color(0xFFD4DED9),
                      borderRadius: BorderRadius.circular(99),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Advanced filters',
                        style: theme.textTheme.titleLarge?.copyWith(
                          color: const Color(0xFF18181B),
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: 'Close',
                      onPressed: () => Navigator.of(context).pop(),
                      icon: const Icon(Icons.close_rounded),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                _AdvancedFilterSection(
                  title: 'Trust',
                  children: [
                    _AdvancedSwitch(
                      controlKey: const ValueKey(
                        'global-search-filter-verified-only',
                      ),
                      title: 'Verified',
                      value: _verifiedOnly,
                      onChanged: (value) {
                        setState(() => _verifiedOnly = value);
                      },
                    ),
                    _AdvancedSwitch(
                      controlKey: const ValueKey(
                        'global-search-filter-escrow-available',
                      ),
                      title: 'Escrow',
                      value: _escrowAvailable,
                      onChanged: (value) {
                        setState(() => _escrowAvailable = value);
                      },
                    ),
                    _AdvancedSwitch(
                      controlKey: const ValueKey(
                        'global-search-filter-protected-checkout',
                      ),
                      title: 'Protected checkout',
                      value: _protectedCheckout,
                      onChanged: (value) {
                        setState(() => _protectedCheckout = value);
                      },
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                _AdvancedFilterSection(
                  title: 'Provider',
                  children: [
                    _ChoicePills(
                      label: 'Provider category',
                      keyPrefix: 'global-search-filter-provider',
                      value: _providerCategory,
                      options: _providerCategoryOptions,
                      onChanged: (value) {
                        setState(() => _providerCategory = value);
                      },
                    ),
                    const SizedBox(height: 14),
                    _AdvancedTextField(
                      fieldKey: const ValueKey(
                        'global-search-filter-specializations',
                      ),
                      controller: _specializationsController,
                      label: 'Specializations',
                    ),
                    const SizedBox(height: 10),
                    _AdvancedTextField(
                      fieldKey: const ValueKey(
                        'global-search-filter-languages',
                      ),
                      controller: _languagesController,
                      label: 'Languages',
                    ),
                    const SizedBox(height: 10),
                    _AdvancedTextField(
                      fieldKey: const ValueKey(
                        'global-search-filter-qualifications',
                      ),
                      controller: _qualificationsController,
                      label: 'Qualifications',
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                _AdvancedFilterSection(
                  title: 'Availability',
                  children: [
                    _AdvancedTextField(
                      fieldKey: const ValueKey(
                        'global-search-filter-availability',
                      ),
                      controller: _availabilityController,
                      label: 'Availability',
                    ),
                    const SizedBox(height: 14),
                    _ChoicePills(
                      label: 'Day or night',
                      keyPrefix: 'global-search-filter-day-night',
                      value: _dayNightAvailability,
                      options: _dayNightOptions,
                      onChanged: (value) {
                        setState(() => _dayNightAvailability = value);
                      },
                    ),
                    const SizedBox(height: 14),
                    _ChoicePills(
                      label: 'Solo or team',
                      keyPrefix: 'global-search-filter-solo-team',
                      value: _soloTeamPreference,
                      options: _soloTeamOptions,
                      onChanged: (value) {
                        setState(() => _soloTeamPreference = value);
                      },
                    ),
                    const SizedBox(height: 10),
                    _AdvancedSwitch(
                      controlKey: const ValueKey(
                        'global-search-filter-emergency-providers',
                      ),
                      title: 'Emergency',
                      value: _emergencyProviders,
                      onChanged: (value) {
                        setState(() => _emergencyProviders = value);
                      },
                    ),
                    _AdvancedSwitch(
                      controlKey: const ValueKey(
                        'global-search-filter-home-visits',
                      ),
                      title: 'Home visits',
                      value: _homeVisits,
                      onChanged: (value) {
                        setState(() => _homeVisits = value);
                      },
                    ),
                    _AdvancedSwitch(
                      controlKey: const ValueKey(
                        'global-search-filter-remote-consultations',
                      ),
                      title: 'Remote',
                      value: _remoteConsultations,
                      onChanged: (value) {
                        setState(() => _remoteConsultations = value);
                      },
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                _AdvancedFilterSection(
                  title: 'Price and distance',
                  children: [
                    _ResponsiveFieldPair(
                      first: _AdvancedTextField(
                        fieldKey: const ValueKey(
                          'global-search-filter-min-price',
                        ),
                        controller: _minPriceController,
                        label: 'Min price',
                        prefixText: 'NGN ',
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                        ),
                      ),
                      second: _AdvancedTextField(
                        fieldKey: const ValueKey(
                          'global-search-filter-max-price',
                        ),
                        controller: _maxPriceController,
                        label: 'Max price',
                        prefixText: 'NGN ',
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    _AdvancedSwitch(
                      controlKey: const ValueKey(
                        'global-search-filter-distance-enabled',
                      ),
                      title: 'Nearby radius',
                      value: _limitByDistance,
                      onChanged: (value) {
                        setState(() => _limitByDistance = value);
                      },
                    ),
                    if (_limitByDistance) ...[
                      Slider(
                        key: const ValueKey(
                          'global-search-filter-distance-slider',
                        ),
                        min: 1,
                        max: 50,
                        divisions: 49,
                        value: _radiusKm,
                        label: '${_radiusKm.toStringAsFixed(0)} km',
                        onChanged: (value) {
                          setState(() {
                            _radiusKm = _clampRadius(value);
                            _distanceController.text = _formatNumber(_radiusKm);
                          });
                        },
                      ),
                      _AdvancedTextField(
                        fieldKey: const ValueKey(
                          'global-search-filter-distance-input',
                        ),
                        controller: _distanceController,
                        label: 'Distance',
                        suffixText: 'km',
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                        ),
                        onChanged: (value) {
                          final parsed = _parsePositiveDouble(value);
                          if (parsed == null) {
                            return;
                          }
                          setState(() => _radiusKm = _clampRadius(parsed));
                        },
                      ),
                    ],
                    const SizedBox(height: 10),
                    _AdvancedTextField(
                      fieldKey: const ValueKey('global-search-filter-district'),
                      controller: _districtController,
                      label: 'District',
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: LifeNestButton(
                        key: const ValueKey('global-search-clear-filters'),
                        label: 'Clear',
                        icon: Icons.clear_rounded,
                        tone: LifeNestButtonTone.quiet,
                        onPressed: _clearFilters,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: LifeNestButton(
                        key: const ValueKey(
                          'global-search-apply-advanced-filters',
                        ),
                        label: 'Apply',
                        icon: Icons.check_rounded,
                        onPressed: () {
                          Navigator.of(context).pop(_buildQuery());
                        },
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _clearFilters() {
    setState(() {
      _minPriceController.clear();
      _maxPriceController.clear();
      _radiusKm = _defaultNearbyRadiusKm;
      _distanceController.text = _formatNumber(_radiusKm);
      _districtController.clear();
      _availabilityController.clear();
      _languagesController.clear();
      _qualificationsController.clear();
      _specializationsController.clear();
      _limitByDistance = false;
      _verifiedOnly = false;
      _escrowAvailable = false;
      _protectedCheckout = false;
      _emergencyProviders = false;
      _homeVisits = false;
      _remoteConsultations = false;
      _providerCategory = null;
      _dayNightAvailability = null;
      _soloTeamPreference = null;
    });
  }

  MarketplaceDiscoveryQuery _buildQuery() {
    var minPrice = _parsePositiveDouble(_minPriceController.text);
    var maxPrice = _parsePositiveDouble(_maxPriceController.text);
    if (minPrice != null && maxPrice != null && minPrice > maxPrice) {
      final oldMin = minPrice;
      minPrice = maxPrice;
      maxPrice = oldMin;
    }

    final availability = _trimmedOrNull(_availabilityController.text);
    final district = _trimmedOrNull(_districtController.text);
    final specializations = _splitFilterValues(_specializationsController.text);
    final languages = _splitFilterValues(_languagesController.text);
    final qualifications = _splitFilterValues(_qualificationsController.text);

    return _copyDiscoveryQuery(
      widget.query,
      district: district,
      clearDistrict: district == null,
      providerCategory: _providerCategory,
      clearProviderCategory: _providerCategory == null,
      radiusKm: _limitByDistance ? _radiusKm : null,
      clearRadius: !_limitByDistance,
      clearLocation: !_limitByDistance && district == null,
      minPrice: minPrice,
      clearMinPrice: minPrice == null,
      maxPrice: maxPrice,
      clearMaxPrice: maxPrice == null,
      escrowAvailable: _escrowAvailable ? true : null,
      clearEscrowAvailable: !_escrowAvailable,
      protectedCheckout: _protectedCheckout ? true : null,
      clearProtectedCheckout: !_protectedCheckout,
      verifiedOnly: _verifiedOnly ? true : null,
      clearVerifiedOnly: !_verifiedOnly,
      emergencyProviders: _emergencyProviders ? true : null,
      clearEmergencyProviders: !_emergencyProviders,
      homeVisits: _homeVisits ? true : null,
      clearHomeVisits: !_homeVisits,
      remoteConsultations: _remoteConsultations ? true : null,
      clearRemoteConsultations: !_remoteConsultations,
      specializations: specializations,
      clearSpecializations: specializations.isEmpty,
      languages: languages,
      clearLanguages: languages.isEmpty,
      qualifications: qualifications,
      clearQualifications: qualifications.isEmpty,
      availability: availability,
      clearAvailability: availability == null,
      dayNightAvailability: _dayNightAvailability,
      clearDayNightAvailability: _dayNightAvailability == null,
      soloTeamPreference: _soloTeamPreference,
      clearSoloTeamPreference: _soloTeamPreference == null,
    );
  }
}

class _AdvancedFilterSection extends StatelessWidget {
  const _AdvancedFilterSection({required this.title, required this.children});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: theme.textTheme.titleSmall?.copyWith(
              color: const Color(0xFF18181B),
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 10),
          ...children,
        ],
      ),
    );
  }
}

class _AdvancedSwitch extends StatelessWidget {
  const _AdvancedSwitch({
    required this.controlKey,
    required this.title,
    required this.value,
    required this.onChanged,
  });

  final Key controlKey;
  final String title;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return SwitchListTile(
      key: controlKey,
      contentPadding: EdgeInsets.zero,
      dense: true,
      title: Text(
        title,
        style: Theme.of(context).textTheme.bodyMedium?.copyWith(
          color: const Color(0xFF18181B),
          fontWeight: FontWeight.w800,
        ),
      ),
      value: value,
      onChanged: onChanged,
    );
  }
}

class _AdvancedTextField extends StatelessWidget {
  const _AdvancedTextField({
    required this.fieldKey,
    required this.controller,
    required this.label,
    this.prefixText,
    this.suffixText,
    this.keyboardType,
    this.onChanged,
  });

  final Key fieldKey;
  final TextEditingController controller;
  final String label;
  final String? prefixText;
  final String? suffixText;
  final TextInputType? keyboardType;
  final ValueChanged<String>? onChanged;

  @override
  Widget build(BuildContext context) {
    return TextField(
      key: fieldKey,
      controller: controller,
      keyboardType: keyboardType,
      textInputAction: TextInputAction.next,
      onChanged: onChanged,
      decoration: InputDecoration(
        labelText: label,
        prefixText: prefixText,
        suffixText: suffixText,
        filled: true,
        fillColor: Colors.white,
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
      ),
    );
  }
}

class _ResponsiveFieldPair extends StatelessWidget {
  const _ResponsiveFieldPair({required this.first, required this.second});

  final Widget first;
  final Widget second;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth >= 460) {
          return Row(
            children: [
              Expanded(child: first),
              const SizedBox(width: 10),
              Expanded(child: second),
            ],
          );
        }

        return Column(children: [first, const SizedBox(height: 10), second]);
      },
    );
  }
}

class _ChoicePills extends StatelessWidget {
  const _ChoicePills({
    required this.label,
    required this.keyPrefix,
    required this.value,
    required this.options,
    required this.onChanged,
  });

  final String label;
  final String keyPrefix;
  final String? value;
  final List<_FilterOption> options;
  final ValueChanged<String?> onChanged;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: theme.textTheme.labelLarge?.copyWith(
            color: const Color(0xFF52525B),
            fontWeight: FontWeight.w900,
          ),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final option in options)
              ChoiceChip(
                key: ValueKey('$keyPrefix-${option.value ?? 'any'}'),
                label: Text(option.label),
                selected: value == option.value,
                onSelected: (_) => onChanged(option.value),
              ),
          ],
        ),
      ],
    );
  }
}

class _FilterOption {
  const _FilterOption(this.value, this.label);

  final String? value;
  final String label;
}

const _providerCategoryOptions = <_FilterOption>[
  _FilterOption(null, 'Any'),
  _FilterOption('healthcare_worker', 'Healthcare worker'),
  _FilterOption('pharmacy', 'Pharmacy'),
  _FilterOption('healthcare_service', 'Service'),
  _FilterOption('wellness_provider', 'Wellness'),
];

const _dayNightOptions = <_FilterOption>[
  _FilterOption(null, 'Any'),
  _FilterOption('day', 'Day'),
  _FilterOption('night', 'Night'),
];

const _soloTeamOptions = <_FilterOption>[
  _FilterOption(null, 'Any'),
  _FilterOption('solo', 'Solo'),
  _FilterOption('team', 'Team'),
];

class _ResultColumn extends StatelessWidget {
  const _ResultColumn({
    required this.query,
    required this.cards,
    required this.fallbackCards,
    required this.loading,
    required this.error,
    this.pagination,
    this.onRetry,
    this.onLoadMore,
  });

  final MarketplaceDiscoveryQuery query;
  final List<MarketplaceDiscoveryCard> cards;
  final List<_PreviewDiscoveryCard> fallbackCards;
  final bool loading;
  final bool error;
  final MarketplaceDiscoveryPagination? pagination;
  final VoidCallback? onRetry;
  final ValueChanged<MarketplaceDiscoveryPagination>? onLoadMore;

  @override
  Widget build(BuildContext context) {
    if (error) {
      return LifeNestStatePanel.error(
        title: 'Unable to load marketplace discovery',
        body:
            'Trusted marketplace results will appear when the connection is ready.',
        onAction: onRetry,
      );
    }

    if (loading && cards.isEmpty && fallbackCards.isEmpty) {
      return const _DiscoveryLoading();
    }

    if (cards.isEmpty && fallbackCards.isEmpty) {
      final emptyState = _emptyStateForQuery(query);
      return LifeNestStatePanel.empty(
        icon: emptyState.icon,
        title: emptyState.title,
        body: emptyState.body,
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (loading) ...[
          const LifeNestSkeletonBox(height: 10),
          const SizedBox(height: 12),
        ],
        for (final card in cards) ...[
          _DiscoveryResultCard(card: card),
          const SizedBox(height: 12),
        ],
        for (final card in fallbackCards) ...[
          _PreviewResultCard(card: card),
          const SizedBox(height: 12),
        ],
        if (pagination?.hasMore == true &&
            pagination?.nextOffset != null &&
            onLoadMore != null) ...[
          LifeNestButton(
            key: const ValueKey('global-search-load-more'),
            label: 'Load more',
            icon: Icons.expand_more_rounded,
            tone: LifeNestButtonTone.quiet,
            onPressed: () => onLoadMore!(pagination!),
          ),
          const SizedBox(height: 12),
        ],
      ],
    );
  }
}

class _DiscoveryResultCard extends StatelessWidget {
  const _DiscoveryResultCard({required this.card});

  final MarketplaceDiscoveryCard card;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final routeTarget = card.routeTarget?.trim();

    return Semantics(
      container: true,
      button: routeTarget != null && routeTarget.isNotEmpty,
      label:
          '${card.title}, ${_kindLabel(card.kind)}, trust score ${card.trust.trustScore.toStringAsFixed(0)}',
      child: LifeNestSurfaceCard(
        key: ValueKey('global-search-result-${card.id}'),
        onTap: routeTarget == null || routeTarget.isEmpty
            ? null
            : () {
                Navigator.of(context).pushNamed(routeTarget);
              },
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 46,
              height: 46,
              decoration: BoxDecoration(
                color: _kindColor(card.kind).withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Icon(_kindIcon(card.kind), color: _kindColor(card.kind)),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Text(
                          card.title,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.w900,
                            color: const Color(0xFF18181B),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        _kindLabel(card.kind),
                        style: theme.textTheme.labelMedium?.copyWith(
                          color: const Color(0xFF71717A),
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ],
                  ),
                  if (card.subtitle != null) ...[
                    const SizedBox(height: 4),
                    Text(
                      card.subtitle!,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: const Color(0xFF71717A),
                        height: 1.35,
                      ),
                    ),
                  ],
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      if (card.trust.verifiedProvider)
                        const LifeNestVerifiedBadge(label: 'Verified provider'),
                      if (card.trust.verifiedPharmacy)
                        const LifeNestVerifiedBadge(label: 'Verified pharmacy'),
                      if (card.trust.moderationSafe)
                        const LifeNestStatusBadge(
                          label: 'Moderation-safe',
                          icon: Icons.shield_outlined,
                          color: Color(0xFF1A5F7A),
                        ),
                      if (card.trust.protectedCheckoutAvailable)
                        const LifeNestStatusBadge(
                          label: 'Secure checkout',
                          icon: Icons.lock_outline_rounded,
                          color: Color(0xFF18181B),
                        ),
                      if (card.trust.escrowAvailable)
                        const LifeNestStatusBadge(
                          label: 'Escrow available',
                          icon: Icons.verified_user_outlined,
                          color: Color(0xFF18181B),
                        ),
                      if (card.availability.emergencyAvailable)
                        const LifeNestStatusBadge(
                          label: 'Emergency',
                          icon: Icons.bolt_outlined,
                          color: Color(0xFF18181B),
                        ),
                      if (card.availability.homeVisits)
                        const LifeNestStatusBadge(
                          label: 'Home visits',
                          icon: Icons.home_outlined,
                          color: Color(0xFF1A5F7A),
                        ),
                      if (card.availability.remoteConsultations)
                        const LifeNestStatusBadge(
                          label: 'Remote consult',
                          icon: Icons.video_call_outlined,
                          color: Color(0xFF1A5F7A),
                        ),
                      if (card.availability.availableNow)
                        const LifeNestStatusBadge(
                          label: 'Available now',
                          icon: Icons.schedule_outlined,
                          color: Color(0xFF18181B),
                        ),
                      if (_knownSignal(card.availability.dayNight))
                        LifeNestStatusBadge(
                          label: _titleCase(card.availability.dayNight),
                          icon: card.availability.dayNight == 'night'
                              ? Icons.dark_mode_outlined
                              : Icons.wb_sunny_outlined,
                          color: const Color(0xFF52525B),
                        ),
                      if (_knownSignal(card.availability.teamPreference))
                        LifeNestStatusBadge(
                          label: _titleCase(card.availability.teamPreference!),
                          icon: Icons.groups_2_outlined,
                          color: const Color(0xFF52525B),
                        ),
                      if (card.rating != null)
                        LifeNestStatusBadge(
                          label: card.rating!.toStringAsFixed(1),
                          icon: Icons.star_outline_rounded,
                          color: const Color(0xFF18181B),
                        ),
                      if (card.distanceKm != null)
                        LifeNestStatusBadge(
                          label: '${card.distanceKm!.toStringAsFixed(1)} km',
                          icon: Icons.location_on_outlined,
                          color: const Color(0xFF52525B),
                        ),
                      if (card.commerce.price != null)
                        LifeNestStatusBadge(
                          label:
                              '${card.commerce.currency ?? 'NGN'} ${card.commerce.price!.toStringAsFixed(0)}',
                          icon: Icons.payments_outlined,
                          color: const Color(0xFF52525B),
                        ),
                      if (card.healthcare.serviceRadiusKm != null)
                        LifeNestStatusBadge(
                          label:
                              '${card.healthcare.serviceRadiusKm!.toStringAsFixed(0)} km radius',
                          icon: Icons.radar_outlined,
                          color: const Color(0xFF52525B),
                        ),
                      if (card.healthcare.yearsExperience != null)
                        LifeNestStatusBadge(
                          label: '${card.healthcare.yearsExperience} yrs exp',
                          icon: Icons.workspace_premium_outlined,
                          color: const Color(0xFF52525B),
                        ),
                      if (card.healthcare.completedVisits != null)
                        LifeNestStatusBadge(
                          label: '${card.healthcare.completedVisits} visits',
                          icon: Icons.fact_check_outlined,
                          color: const Color(0xFF52525B),
                        ),
                      if (card.availability.responseSpeed != null)
                        LifeNestStatusBadge(
                          label:
                              'Response ${_titleCase(card.availability.responseSpeed!)}',
                          icon: Icons.speed_outlined,
                          color: const Color(0xFF18181B),
                        ),
                      if (card.availability.freshness != null)
                        LifeNestStatusBadge(
                          label:
                              'Fresh ${_shortDate(card.availability.freshness!)}',
                          icon: Icons.update_outlined,
                          color: const Color(0xFF52525B),
                        ),
                      LifeNestStatusBadge(
                        label: 'Safety ${_titleCase(card.trust.safetyHistory)}',
                        icon: Icons.health_and_safety_outlined,
                        color: const Color(0xFF1A5F7A),
                      ),
                    ],
                  ),
                  if (card.healthcare.specializations.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Text(
                      _healthcareSignalText(card.healthcare),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: const Color(0xFF52525B),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                  if (_rankReasonText(card.rankReasons) != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      _rankReasonText(card.rankReasons)!,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: const Color(0xFF71717A),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _PreviewResultCard extends StatelessWidget {
  const _PreviewResultCard({required this.card});

  final _PreviewDiscoveryCard card;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 46,
            height: 46,
            decoration: BoxDecoration(
              color: card.color.withValues(alpha: 0.14),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(card.icon, color: card.color),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  card.title,
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w900,
                    color: const Color(0xFF18181B),
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  card.subtitle,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: const Color(0xFF71717A),
                    height: 1.35,
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final badge in card.badges)
                      LifeNestStatusBadge(
                        label: badge,
                        icon: badge.contains('Verified')
                            ? Icons.verified_rounded
                            : Icons.shield_outlined,
                        color: const Color(0xFF1A5F7A),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _RailSummary extends StatelessWidget {
  const _RailSummary({required this.rails});

  final List<MarketplaceDiscoveryRail> rails;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(14),
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final rail in rails.take(6))
            LifeNestStatusBadge(
              label: '${rail.title}: ${rail.items.length}',
              icon: Icons.view_carousel_outlined,
              color: const Color(0xFF52525B),
            ),
        ],
      ),
    );
  }
}

class _DiscoveryLoading extends StatelessWidget {
  const _DiscoveryLoading();

  @override
  Widget build(BuildContext context) {
    return const Column(
      children: [
        LifeNestSkeletonBox(height: 104),
        SizedBox(height: 12),
        LifeNestSkeletonBox(height: 104),
        SizedBox(height: 12),
        LifeNestSkeletonBox(height: 104),
      ],
    );
  }
}

enum _DiscoveryFilterId {
  verified,
  escrow,
  secureCheckout,
  pharmacy,
  emergency,
  homeVisits,
  remote,
  nearby,
}

extension on _DiscoveryFilterId {
  String get key {
    return switch (this) {
      _DiscoveryFilterId.verified => 'verified',
      _DiscoveryFilterId.escrow => 'escrow',
      _DiscoveryFilterId.secureCheckout => 'secure-checkout',
      _DiscoveryFilterId.pharmacy => 'pharmacy',
      _DiscoveryFilterId.emergency => 'emergency',
      _DiscoveryFilterId.homeVisits => 'home-visits',
      _DiscoveryFilterId.remote => 'remote',
      _DiscoveryFilterId.nearby => 'nearby',
    };
  }
}

class _DiscoveryFilter {
  const _DiscoveryFilter({
    required this.id,
    required this.label,
    required this.icon,
    this.selected = false,
  });

  final _DiscoveryFilterId id;
  final String label;
  final IconData icon;
  final bool selected;

  static List<_DiscoveryFilter> fromQuery(MarketplaceDiscoveryQuery query) {
    return <_DiscoveryFilter>[
      _DiscoveryFilter(
        id: _DiscoveryFilterId.verified,
        label: 'Verified',
        icon: Icons.verified_rounded,
        selected: _isDiscoveryFilterSelected(
          query,
          _DiscoveryFilterId.verified,
        ),
      ),
      _DiscoveryFilter(
        id: _DiscoveryFilterId.secureCheckout,
        label: 'Secure checkout',
        icon: Icons.lock_outline_rounded,
        selected: _isDiscoveryFilterSelected(
          query,
          _DiscoveryFilterId.secureCheckout,
        ),
      ),
      _DiscoveryFilter(
        id: _DiscoveryFilterId.escrow,
        label: 'Escrow',
        icon: Icons.verified_user_outlined,
        selected: _isDiscoveryFilterSelected(query, _DiscoveryFilterId.escrow),
      ),
      _DiscoveryFilter(
        id: _DiscoveryFilterId.pharmacy,
        label: 'Pharmacy',
        icon: Icons.local_pharmacy_outlined,
        selected: _isDiscoveryFilterSelected(
          query,
          _DiscoveryFilterId.pharmacy,
        ),
      ),
      _DiscoveryFilter(
        id: _DiscoveryFilterId.emergency,
        label: 'Emergency',
        icon: Icons.bolt_outlined,
        selected: _isDiscoveryFilterSelected(
          query,
          _DiscoveryFilterId.emergency,
        ),
      ),
      _DiscoveryFilter(
        id: _DiscoveryFilterId.homeVisits,
        label: 'Home visits',
        icon: Icons.home_outlined,
        selected: _isDiscoveryFilterSelected(
          query,
          _DiscoveryFilterId.homeVisits,
        ),
      ),
      _DiscoveryFilter(
        id: _DiscoveryFilterId.remote,
        label: 'Remote',
        icon: Icons.video_call_outlined,
        selected: _isDiscoveryFilterSelected(query, _DiscoveryFilterId.remote),
      ),
      _DiscoveryFilter(
        id: _DiscoveryFilterId.nearby,
        label: 'Nearby',
        icon: Icons.location_on_outlined,
        selected: _isDiscoveryFilterSelected(query, _DiscoveryFilterId.nearby),
      ),
    ];
  }
}

bool _isDiscoveryFilterSelected(
  MarketplaceDiscoveryQuery query,
  _DiscoveryFilterId filter,
) {
  return switch (filter) {
    _DiscoveryFilterId.verified => query.verifiedOnly == true,
    _DiscoveryFilterId.escrow => query.escrowAvailable == true,
    _DiscoveryFilterId.secureCheckout => query.protectedCheckout == true,
    _DiscoveryFilterId.pharmacy =>
      _matchesFilterValue(query.providerCategory, 'pharmacy') ||
          _matchesFilterValue(query.type, 'pharmacy'),
    _DiscoveryFilterId.emergency => query.emergencyProviders == true,
    _DiscoveryFilterId.homeVisits => query.homeVisits == true,
    _DiscoveryFilterId.remote => query.remoteConsultations == true,
    _DiscoveryFilterId.nearby =>
      query.radiusKm != null ||
          query.latitude != null ||
          query.longitude != null ||
          query.district != null,
  };
}

MarketplaceDiscoveryQuery _toggleDiscoveryFilter(
  MarketplaceDiscoveryQuery query,
  _DiscoveryFilterId filter,
) {
  final selected = _isDiscoveryFilterSelected(query, filter);

  return switch (filter) {
    _DiscoveryFilterId.verified => _copyDiscoveryQuery(
      query,
      verifiedOnly: selected ? null : true,
      clearVerifiedOnly: selected,
    ),
    _DiscoveryFilterId.escrow => _copyDiscoveryQuery(
      query,
      escrowAvailable: selected ? null : true,
      clearEscrowAvailable: selected,
    ),
    _DiscoveryFilterId.secureCheckout => _copyDiscoveryQuery(
      query,
      protectedCheckout: selected ? null : true,
      clearProtectedCheckout: selected,
    ),
    _DiscoveryFilterId.pharmacy => _copyDiscoveryQuery(
      query,
      providerCategory: selected ? null : 'pharmacy',
      clearProviderCategory:
          selected && _matchesFilterValue(query.providerCategory, 'pharmacy'),
      clearType: selected && _matchesFilterValue(query.type, 'pharmacy'),
    ),
    _DiscoveryFilterId.emergency => _copyDiscoveryQuery(
      query,
      emergencyProviders: selected ? null : true,
      clearEmergencyProviders: selected,
    ),
    _DiscoveryFilterId.homeVisits => _copyDiscoveryQuery(
      query,
      homeVisits: selected ? null : true,
      clearHomeVisits: selected,
    ),
    _DiscoveryFilterId.remote => _copyDiscoveryQuery(
      query,
      remoteConsultations: selected ? null : true,
      clearRemoteConsultations: selected,
    ),
    _DiscoveryFilterId.nearby => _copyDiscoveryQuery(
      query,
      radiusKm: selected ? null : query.radiusKm ?? _defaultNearbyRadiusKm,
      clearLocation: selected,
    ),
  };
}

MarketplaceDiscoveryQuery _copyDiscoveryQuery(
  MarketplaceDiscoveryQuery source, {
  String? query,
  bool updateQuery = false,
  String? district,
  bool clearDistrict = false,
  String? providerCategory,
  bool clearProviderCategory = false,
  String? type,
  bool clearType = false,
  double? radiusKm,
  bool clearRadius = false,
  bool clearLocation = false,
  double? minPrice,
  bool clearMinPrice = false,
  double? maxPrice,
  bool clearMaxPrice = false,
  bool? escrowAvailable,
  bool clearEscrowAvailable = false,
  bool? verifiedOnly,
  bool clearVerifiedOnly = false,
  bool? protectedCheckout,
  bool clearProtectedCheckout = false,
  bool? emergencyProviders,
  bool clearEmergencyProviders = false,
  bool? homeVisits,
  bool clearHomeVisits = false,
  bool? remoteConsultations,
  bool clearRemoteConsultations = false,
  List<String>? specializations,
  bool clearSpecializations = false,
  List<String>? languages,
  bool clearLanguages = false,
  List<String>? qualifications,
  bool clearQualifications = false,
  String? availability,
  bool clearAvailability = false,
  String? dayNightAvailability,
  bool clearDayNightAvailability = false,
  String? soloTeamPreference,
  bool clearSoloTeamPreference = false,
  int? offset,
  bool clearOffset = false,
}) {
  return MarketplaceDiscoveryQuery(
    query: updateQuery ? (query ?? '') : source.query,
    district: clearLocation || clearDistrict
        ? null
        : district ?? source.district,
    type: clearType ? null : type ?? source.type,
    providerCategory: clearProviderCategory
        ? null
        : providerCategory ?? source.providerCategory,
    latitude: clearLocation ? null : source.latitude,
    longitude: clearLocation ? null : source.longitude,
    radiusKm: clearLocation || clearRadius ? null : radiusKm ?? source.radiusKm,
    minPrice: clearMinPrice ? null : minPrice ?? source.minPrice,
    maxPrice: clearMaxPrice ? null : maxPrice ?? source.maxPrice,
    escrowAvailable: clearEscrowAvailable
        ? null
        : escrowAvailable ?? source.escrowAvailable,
    protectedCheckout: clearProtectedCheckout
        ? null
        : protectedCheckout ?? source.protectedCheckout,
    verifiedOnly: clearVerifiedOnly
        ? null
        : verifiedOnly ?? source.verifiedOnly,
    emergencyProviders: clearEmergencyProviders
        ? null
        : emergencyProviders ?? source.emergencyProviders,
    homeVisits: clearHomeVisits ? null : homeVisits ?? source.homeVisits,
    remoteConsultations: clearRemoteConsultations
        ? null
        : remoteConsultations ?? source.remoteConsultations,
    specializations: clearSpecializations
        ? const <String>[]
        : specializations ?? source.specializations,
    languages: clearLanguages
        ? const <String>[]
        : languages ?? source.languages,
    qualifications: clearQualifications
        ? const <String>[]
        : qualifications ?? source.qualifications,
    availability: clearAvailability
        ? null
        : availability ?? source.availability,
    dayNightAvailability: clearDayNightAvailability
        ? null
        : dayNightAvailability ?? source.dayNightAvailability,
    soloTeamPreference: clearSoloTeamPreference
        ? null
        : soloTeamPreference ?? source.soloTeamPreference,
    limit: source.limit,
    offset: clearOffset ? null : offset ?? source.offset,
  );
}

bool _matchesFilterValue(String? value, String expected) {
  return value?.toLowerCase() == expected;
}

class _DiscoveryEmptyState {
  const _DiscoveryEmptyState({
    required this.icon,
    required this.title,
    required this.body,
  });

  final IconData icon;
  final String title;
  final String body;
}

_DiscoveryEmptyState _emptyStateForQuery(MarketplaceDiscoveryQuery query) {
  if (query.escrowAvailable == true) {
    return const _DiscoveryEmptyState(
      icon: Icons.verified_user_outlined,
      title: 'No escrow-backed results',
      body:
          'Try protected checkout instead, or remove escrow while providers finish hold-and-release setup.',
    );
  }

  if (query.verifiedOnly == true) {
    return const _DiscoveryEmptyState(
      icon: Icons.verified_outlined,
      title: 'No verified results',
      body:
          'Try a broader provider category or remove verified-only while new approvals come online.',
    );
  }

  if (_hasLocationFilter(query)) {
    return const _DiscoveryEmptyState(
      icon: Icons.location_off_outlined,
      title: 'No nearby results',
      body:
          'Try widening the distance radius or clearing the location filter for more marketplace matches.',
    );
  }

  if (query.emergencyProviders == true) {
    return const _DiscoveryEmptyState(
      icon: Icons.bolt_outlined,
      title: 'No emergency results',
      body:
          'Try home visits or remote consults, or search without emergency availability.',
    );
  }

  return const _DiscoveryEmptyState(
    icon: Icons.manage_search_outlined,
    title: 'No trusted marketplace results',
    body:
        'Try a wider radius, fewer filters, or a broader healthcare category.',
  );
}

bool _hasLocationFilter(MarketplaceDiscoveryQuery query) {
  return query.radiusKm != null ||
      query.latitude != null ||
      query.longitude != null ||
      query.district != null;
}

String? _optionValueOrNull(String? value, List<_FilterOption> options) {
  if (value == null) {
    return null;
  }

  for (final option in options) {
    if (option.value == value) {
      return value;
    }
  }

  return null;
}

List<String> _splitFilterValues(String value) {
  return value
      .split(',')
      .map((part) => part.trim())
      .where((part) => part.isNotEmpty)
      .toSet()
      .toList(growable: false);
}

String? _trimmedOrNull(String value) {
  final trimmed = value.trim();
  return trimmed.isEmpty ? null : trimmed;
}

double? _parsePositiveDouble(String value) {
  final parsed = double.tryParse(value.trim().replaceAll(',', ''));
  if (parsed == null || parsed < 0) {
    return null;
  }

  return parsed;
}

double _clampRadius(double value) {
  return value.clamp(1, 50).toDouble();
}

String _formatNumber(double? value) {
  if (value == null) {
    return '';
  }

  if (value == value.roundToDouble()) {
    return value.toStringAsFixed(0);
  }

  return value.toStringAsFixed(1);
}

bool _knownSignal(String? value) {
  final normalized = value?.trim().toLowerCase();
  return normalized != null && normalized.isNotEmpty && normalized != 'unknown';
}

String _titleCase(String value) {
  final trimmed = value.trim();
  if (trimmed.isEmpty) {
    return trimmed;
  }

  final spaced = trimmed.replaceAll('_', ' ');
  return '${spaced[0].toUpperCase()}${spaced.substring(1)}';
}

String _shortDate(String value) {
  final trimmed = value.trim();
  if (trimmed.length >= 10) {
    return trimmed.substring(0, 10);
  }

  return trimmed;
}

String? _rankReasonText(List<String> reasons) {
  final visible = reasons
      .map((reason) => reason.trim())
      .where((reason) => reason.isNotEmpty)
      .take(2)
      .toList(growable: false);
  if (visible.isEmpty) {
    return null;
  }

  return visible.join(' - ');
}

String _healthcareSignalText(MarketplaceDiscoveryHealthcare healthcare) {
  final parts = <String>[
    ...healthcare.specializations.take(3),
    ...healthcare.languages.take(2),
    ...healthcare.qualifications.take(2),
  ];

  return parts.join(' - ');
}

class _PreviewDiscoveryCard {
  const _PreviewDiscoveryCard({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.color,
    required this.badges,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final Color color;
  final List<String> badges;

  static const defaults = <_PreviewDiscoveryCard>[
    _PreviewDiscoveryCard(
      title: 'Verified physiotherapist nearby',
      subtitle:
          'Approved provider card with rating, distance, and availability signals.',
      icon: Icons.badge_outlined,
      color: Color(0xFF18181B),
      badges: ['Verified provider', 'Moderation-safe', 'Remote consult'],
    ),
    _PreviewDiscoveryCard(
      title: 'Escrow-enabled pharmacy',
      subtitle:
          'Escrow appears only when a supported hold and release lifecycle exists.',
      icon: Icons.local_pharmacy_outlined,
      color: Color(0xFF1A5F7A),
      badges: ['Verified pharmacy', 'Secure checkout'],
    ),
    _PreviewDiscoveryCard(
      title: 'Dementia caregiver tonight',
      subtitle:
          'Emergency, night, home visit, and response speed indicators stay visible.',
      icon: Icons.home_outlined,
      color: Color(0xFF18181B),
      badges: ['Verified provider', 'Emergency', 'Home visits'],
    ),
  ];
}

String _kindLabel(String kind) {
  return switch (kind) {
    'healthcare_worker' => 'Healthcare worker',
    'wellness_provider' => 'Wellness',
    'healthcare_service' => 'Service',
    'storefront' => 'Storefront',
    'pharmacy' => 'Pharmacy',
    'product' => 'Product',
    'room' => 'Room',
    'replay' => 'Replay',
    _ => 'Provider',
  };
}

IconData _kindIcon(String kind) {
  return switch (kind) {
    'pharmacy' => Icons.local_pharmacy_outlined,
    'storefront' => Icons.storefront_outlined,
    'product' => Icons.inventory_2_outlined,
    'healthcare_worker' => Icons.badge_outlined,
    'wellness_provider' => Icons.spa_outlined,
    'healthcare_service' => Icons.local_hospital_outlined,
    'room' => Icons.groups_2_outlined,
    'replay' => Icons.play_circle_outline_rounded,
    _ => Icons.verified_user_outlined,
  };
}

Color _kindColor(String kind) {
  return switch (kind) {
    'pharmacy' => const Color(0xFF1A5F7A),
    'storefront' => const Color(0xFF18181B),
    'product' => const Color(0xFF52525B),
    'healthcare_service' => const Color(0xFF18181B),
    'room' => const Color(0xFF0369A1),
    'replay' => const Color(0xFF18181B),
    _ => const Color(0xFF18181B),
  };
}
