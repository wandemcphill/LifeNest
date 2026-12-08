import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/network/api_client.dart';
import '../../discovery/data/marketplace_discovery_repository.dart';
import '../data/search_repository.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

class NestSearchPanel extends StatefulWidget {
  const NestSearchPanel({
    super.key,
    required this.repository,
    this.discoveryRepository,
  });

  final SearchRepository repository;
  final MarketplaceDiscoveryRepository? discoveryRepository;

  @override
  State<NestSearchPanel> createState() => _NestSearchPanelState();
}

class _NestSearchPanelState extends State<NestSearchPanel> {
  final _controller = TextEditingController();
  Future<_NestSearchBoard>? _future;
  Future<_SearchIndexPolicyBoard>? _policyFuture;
  bool _policyBusy = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _submit(String value) {
    final query = value.trim();
    setState(() {
      _future = _search(query);
    });
  }

  Future<void> _loadIndexPolicy() async {
    if (_policyBusy) {
      return;
    }
    setState(() {
      _policyBusy = true;
      _policyFuture = _fetchIndexPolicy();
    });
    try {
      await _policyFuture;
    } finally {
      if (mounted) {
        setState(() => _policyBusy = false);
      }
    }
  }

  Future<_SearchIndexPolicyBoard> _fetchIndexPolicy() async {
    List<String> entities = const <String>[];
    String? entitiesError;
    try {
      entities = await widget.repository.listSearchableEntities();
    } catch (caught) {
      entitiesError = apiFailureText(
        caught,
        fallback: 'Searchable entities could not be loaded.',
      );
    }

    SearchIndexingPolicy? policy;
    String? policyError;
    try {
      policy = await widget.repository.getIndexingPolicy();
    } catch (caught) {
      policyError = apiFailureText(
        caught,
        fallback: 'Indexing policy could not be loaded.',
      );
    }

    return _SearchIndexPolicyBoard(
      entities: entities,
      entitiesError: entitiesError,
      policy: policy,
      policyError: policyError,
    );
  }

  Future<_NestSearchBoard> _search(String query) async {
    SearchResponse? response;
    String? error;
    try {
      response = await widget.repository.rankedSearch(query: query);
    } catch (caught) {
      error = apiFailureText(caught, fallback: 'Search could not be loaded.');
    }

    MarketplaceDiscoveryResponse? discovery;
    String? discoveryError;
    final discoveryRepository = widget.discoveryRepository;
    if (discoveryRepository != null && query.isNotEmpty && error == null) {
      try {
        discovery = await discoveryRepository.search(
          MarketplaceDiscoveryQuery(query: query, limit: 12),
        );
      } catch (caught) {
        discoveryError = apiFailureText(
          caught,
          fallback: 'Marketplace discovery could not be loaded.',
        );
      }
    }

    return _NestSearchBoard(
      query: response?.query ?? query,
      results: response?.results ?? const <SearchResult>[],
      error: error,
      discovery: discovery,
      discoveryError: discoveryError,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            const LifeNestPageHeader(
              title: 'Global Search',
              line: 'LifeNest search. Marketplace discovery stays secondary.',
            ),
            const SizedBox(height: 14),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: _policyBusy ? null : _loadIndexPolicy,
                child: Text(
                  _policyBusy ? 'Loading index policy…' : 'Load index policy',
                ),
              ),
            ),
            if (_policyFuture != null)
              FutureBuilder<_SearchIndexPolicyBoard>(
                future: _policyFuture,
                builder: (context, snapshot) {
                  if (snapshot.connectionState != ConnectionState.done) {
                    return const LifeNestStatusMessage(
                      title: 'Index policy',
                      body: 'Waiting for searchable entities and indexing policy.',
                    );
                  }
                  final board = snapshot.data;
                  if (board == null) {
                    return const LifeNestStatusMessage(
                      title: 'Index policy unavailable',
                      body: 'Searchable entities and indexing policy could not be loaded.',
                    );
                  }
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (board.entitiesError != null)
                        LifeNestStatusMessage(
                          title: 'Entities unavailable',
                          body: board.entitiesError!,
                        )
                      else
                        LifeNestRecordCard(
                          title: 'Searchable entities',
                          detail: board.entities.isEmpty
                              ? 'none returned'
                              : board.entities.join(', '),
                        ),
                      if (board.policyError != null)
                        LifeNestStatusMessage(
                          title: 'Indexing policy unavailable',
                          body: board.policyError!,
                        )
                      else if (board.policy != null)
                        LifeNestRecordCard(
                          title: 'Indexing policy',
                          detail:
                              'approvalRequired ${board.policy!.approvalRequired}; '
                              'statuses ${board.policy!.indexedStatuses.isEmpty ? 'none returned' : board.policy!.indexedStatuses.join(', ')}; '
                              'requirements ${board.policy!.requirements.isEmpty ? 'none returned' : board.policy!.requirements.join(', ')}; '
                              'signals ${board.policy!.rankingSignals.isEmpty ? 'none returned' : board.policy!.rankingSignals.join(', ')}',
                        ),
                      const SizedBox(height: 12),
                    ],
                  );
                },
              ),
            TextField(
              key: const ValueKey('global-search-nest-input'),
              controller: _controller,
              style: const TextStyle(color: _ink, fontWeight: FontWeight.w700),
              textInputAction: TextInputAction.search,
              decoration: const InputDecoration(
                hintText: 'Search LifeNest',
                prefixIcon: Icon(Icons.search_rounded),
                filled: true,
                fillColor: Colors.white,
                border: OutlineInputBorder(),
              ),
              onSubmitted: _submit,
            ),
            const SizedBox(height: 16),
            if (_future == null)
              const LifeNestStatusMessage(
                title: 'No matches',
                body: 'Results appear after a search. Nothing is listed yet.',
              )
            else
              FutureBuilder<_NestSearchBoard>(
                future: _future,
                builder: (context, snapshot) {
                  if (snapshot.connectionState != ConnectionState.done) {
                    return const LifeNestStatusMessage(
                      title: 'Searching',
                      body: 'Waiting for LifeNest search.',
                    );
                  }
                  final board = snapshot.data;
                  if (board == null || board.error != null) {
                    return LifeNestStatusMessage(
                      title: 'Search unavailable',
                      body: board?.error ?? 'Search could not be loaded.',
                    );
                  }
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (board.results.isEmpty)
                        const LifeNestStatusMessage(
                          title: 'No matches',
                          body: 'Search returned no results for that query.',
                        )
                      else
                        for (final result in board.results)
                          LifeNestRecordCard(
                            key: ValueKey('global-search-nest-result-${result.id}'),
                            kicker: result.type,
                            title: result.title,
                            detail: result.district,
                          ),
                      if (widget.discoveryRepository != null) ...[
                        const SizedBox(height: 8),
                        LifeNestSection(
                          title: 'Marketplace',
                          child: board.discoveryError != null
                              ? LifeNestStatusMessage(
                                  title: 'Marketplace unavailable',
                                  body: board.discoveryError!,
                                )
                              : (board.discovery?.results.isEmpty ?? true)
                              ? const LifeNestStatusMessage(
                                  title: 'No marketplace matches',
                                  body:
                                      'Marketplace discovery returned no cards for that query.',
                                )
                              : Column(
                                  children: [
                                    for (final card in board.discovery!.results)
                                      LifeNestRecordCard(
                                        key: ValueKey(
                                          'global-search-market-${card.id}',
                                        ),
                                        title: card.title,
                                        detail: card.subtitle,
                                      ),
                                  ],
                                ),
                        ),
                      ],
                    ],
                  );
                },
              ),
          ],
        ),
      ),
    );
  }
}

class _NestSearchBoard {
  const _NestSearchBoard({
    required this.query,
    required this.results,
    this.error,
    this.discovery,
    this.discoveryError,
  });

  final String query;
  final List<SearchResult> results;
  final String? error;
  final MarketplaceDiscoveryResponse? discovery;
  final String? discoveryError;
}

class _SearchIndexPolicyBoard {
  const _SearchIndexPolicyBoard({
    this.entities = const <String>[],
    this.entitiesError,
    this.policy,
    this.policyError,
  });

  final List<String> entities;
  final String? entitiesError;
  final SearchIndexingPolicy? policy;
  final String? policyError;
}
