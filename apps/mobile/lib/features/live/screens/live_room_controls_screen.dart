import 'package:flutter/material.dart';

import '../data/live_room_controls_repository.dart';

/// Host + audience control panel for a live room: raise hand, stage queue
/// approve/decline, promote/demote, audience-only, boosting, and moderation.
class LiveRoomControlsScreen extends StatefulWidget {
  const LiveRoomControlsScreen({
    super.key,
    required this.repository,
    required this.roomId,
    required this.hostId,
    this.isHost = false,
  });

  final LiveRoomControlsRepository repository;
  final String roomId;
  final String hostId;
  final bool isHost;

  @override
  State<LiveRoomControlsScreen> createState() => _LiveRoomControlsScreenState();
}

class _LiveRoomControlsScreenState extends State<LiveRoomControlsScreen> {
  final TextEditingController _targetUser = TextEditingController();
  List<StageRequest> _queue = const [];
  String? _status;

  @override
  void initState() {
    super.initState();
    if (widget.isHost) {
      _refreshQueue();
    }
  }

  @override
  void dispose() {
    _targetUser.dispose();
    super.dispose();
  }

  Future<void> _run(String label, Future<void> Function() action) async {
    try {
      await action();
      if (!mounted) {
        return;
      }
      setState(() => _status = '$label ✓');
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() => _status = '$label failed');
    }
  }

  Future<void> _refreshQueue() async {
    final queue = await widget.repository
        .stageQueue(widget.roomId)
        .catchError((_) => <StageRequest>[]);
    if (!mounted) {
      return;
    }
    setState(() => _queue = queue);
  }

  String get _target => _targetUser.text.trim();

  Future<void> _openBoostSheet() async {
    final result = await showModalBottomSheet<_BoostChoice>(
      context: context,
      builder: (_) => const _BoostSheet(),
    );
    if (result == null || !mounted) {
      return;
    }
    await _run('Boost sent', () async {
      await widget.repository.sendBoost(
        recipientId: widget.hostId,
        roomId: widget.roomId,
        amount: result.amount,
        currency: result.currency,
        surface: BoostSurfaces.room,
      );
    });
    await _refreshQueue();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Live controls')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (_status != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Text(_status!, style: theme.textTheme.bodyMedium),
              ),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton.icon(
                  onPressed: () => _run(
                    'Hand raised',
                    () => widget.repository.raiseHand(widget.roomId),
                  ),
                  icon: const Icon(Icons.pan_tool_outlined),
                  label: const Text('Raise hand'),
                ),
                FilledButton.icon(
                  onPressed: _openBoostSheet,
                  icon: const Icon(Icons.card_giftcard_outlined),
                  label: const Text('Send boost'),
                ),
              ],
            ),
            if (widget.isHost) ...[
              const SizedBox(height: 20),
              Text('Stage queue', style: theme.textTheme.titleMedium),
              if (_queue.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 8),
                  child: Text('No raised hands.'),
                )
              else
                for (final request in _queue)
                  ListTile(
                    dense: true,
                    title: Text(request.userId),
                    subtitle: Text(request.requestType),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(
                          tooltip: 'Approve',
                          icon: const Icon(Icons.check),
                          onPressed: () => _run('Approved', () async {
                            await widget.repository
                                .approveStageRequest(widget.roomId, request.id);
                            await _refreshQueue();
                          }),
                        ),
                        IconButton(
                          tooltip: 'Decline',
                          icon: const Icon(Icons.close),
                          onPressed: () => _run('Declined', () async {
                            await widget.repository
                                .declineStageRequest(widget.roomId, request.id);
                            await _refreshQueue();
                          }),
                        ),
                      ],
                    ),
                  ),
              const SizedBox(height: 20),
              Text('Moderation', style: theme.textTheme.titleMedium),
              const SizedBox(height: 8),
              TextField(
                controller: _targetUser,
                decoration: const InputDecoration(
                  labelText: 'Target user id',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _modButton('Promote', () => widget.repository.promote(widget.roomId, _target)),
                  _modButton('Demote', () => widget.repository.demote(widget.roomId, _target)),
                  _modButton('Audience-only', () => widget.repository.setAudienceOnly(widget.roomId, _target)),
                  _modButton('Mute', () => widget.repository.moderate(widget.roomId, 'mute', targetUserId: _target)),
                  _modButton('Unmute', () => widget.repository.moderate(widget.roomId, 'unmute', targetUserId: _target)),
                  _modButton('Deafen', () => widget.repository.moderate(widget.roomId, 'deafen', targetUserId: _target)),
                  _modButton('Undeafen', () => widget.repository.moderate(widget.roomId, 'undeafen', targetUserId: _target)),
                  _modButton('Kick', () => widget.repository.moderate(widget.roomId, 'kick', targetUserId: _target)),
                  _modButton('Ban', () => widget.repository.moderate(widget.roomId, 'ban', targetUserId: _target)),
                  _modButton('Unban', () => widget.repository.moderate(widget.roomId, 'unban', targetUserId: _target)),
                  _modButton('Private chat', () => widget.repository.startPrivateConversation(widget.roomId, _target)),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _modButton(String label, Future<void> Function() action) {
    return OutlinedButton(
      onPressed: _target.isEmpty ? null : () => _run(label, action),
      child: Text(label),
    );
  }
}

class _BoostChoice {
  const _BoostChoice(this.amount, this.currency);
  final num amount;
  final String currency;
}

class _BoostSheet extends StatefulWidget {
  const _BoostSheet();

  @override
  State<_BoostSheet> createState() => _BoostSheetState();
}

class _BoostSheetState extends State<_BoostSheet> {
  String _currency = BoostCurrencies.coins;
  num _amount = 100;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Send a boost', style: theme.textTheme.titleMedium),
          const SizedBox(height: 12),
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: BoostCurrencies.coins, label: Text('Coins')),
              ButtonSegment(value: BoostCurrencies.ngn, label: Text('NGN')),
            ],
            selected: {_currency},
            onSelectionChanged: (s) => setState(() => _currency = s.first),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            children: [
              for (final value in const [100, 500, 1000])
                ChoiceChip(
                  label: Text('$value'),
                  selected: _amount == value,
                  onSelected: (_) => setState(() => _amount = value),
                ),
            ],
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: () =>
                Navigator.of(context).pop(_BoostChoice(_amount, _currency)),
            child: const Text('Send boost'),
          ),
        ],
      ),
    );
  }
}
