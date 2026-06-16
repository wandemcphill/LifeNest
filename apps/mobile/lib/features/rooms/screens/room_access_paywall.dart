import 'package:flutter/material.dart';

import '../data/room_access_repository.dart';

/// Gate shown before joining a room. FREE rooms join immediately; ONE_TIME
/// rooms show a buy-access CTA; SUBSCRIPTION rooms show a subscribe CTA;
/// INVITE_ONLY rooms explain access is by invite.
class RoomAccessPaywall extends StatefulWidget {
  const RoomAccessPaywall({
    super.key,
    required this.repository,
    required this.roomId,
    required this.accessType,
    this.priceNgn,
    this.onJoin,
    this.onSubscribe,
  });

  final RoomAccessRepository repository;
  final String roomId;
  final String accessType;
  final num? priceNgn;
  final VoidCallback? onJoin;
  final VoidCallback? onSubscribe;

  @override
  State<RoomAccessPaywall> createState() => _RoomAccessPaywallState();
}

class _RoomAccessPaywallState extends State<RoomAccessPaywall> {
  bool _busy = false;
  String? _message;

  Future<void> _purchase() async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await widget.repository.purchaseAccess(
        widget.roomId,
        amountNgn: widget.priceNgn,
      );
      if (!mounted) {
        return;
      }
      setState(() => _message = 'Access unlocked. You can join now.');
      widget.onJoin?.call();
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() => _message = 'Could not complete the purchase.');
    } finally {
      if (mounted) {
        setState(() => _busy = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Join room')),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                _title,
                style: theme.textTheme.titleLarge,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              Text(
                _subtitle,
                style: theme.textTheme.bodyMedium,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 24),
              if (_message != null) ...[
                Text(
                  _message!,
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.primary,
                  ),
                ),
                const SizedBox(height: 16),
              ],
              ..._actions(),
            ],
          ),
        ),
      ),
    );
  }

  List<Widget> _actions() {
    switch (widget.accessType) {
      case RoomAccessTypes.free:
        return [
          FilledButton(
            onPressed: widget.onJoin,
            child: const Text('Join room'),
          ),
        ];
      case RoomAccessTypes.subscription:
        return [
          FilledButton(
            onPressed: widget.onSubscribe,
            child: const Text('Subscribe to join'),
          ),
        ];
      case RoomAccessTypes.oneTime:
        return [
          FilledButton(
            onPressed: _busy ? null : _purchase,
            child: Text(
              _busy
                  ? 'Processing…'
                  : widget.priceNgn != null
                  ? 'Buy access · NGN ${widget.priceNgn!.toStringAsFixed(2)}'
                  : 'Buy access',
            ),
          ),
        ];
      default:
        return [
          const Text(
            'This room is invite-only. Ask the host for an invite.',
            textAlign: TextAlign.center,
          ),
        ];
    }
  }

  String get _title {
    switch (widget.accessType) {
      case RoomAccessTypes.free:
        return 'Free room';
      case RoomAccessTypes.subscription:
        return 'Subscriber room';
      case RoomAccessTypes.oneTime:
        return 'Paid room';
      default:
        return 'Invite-only room';
    }
  }

  String get _subtitle {
    switch (widget.accessType) {
      case RoomAccessTypes.free:
        return 'This room is open to everyone.';
      case RoomAccessTypes.subscription:
        return 'An active subscription to the host is required.';
      case RoomAccessTypes.oneTime:
        return 'Unlock this room with a one-time payment.';
      default:
        return 'Access to this room is by invitation only.';
    }
  }
}
