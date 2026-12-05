import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../data/crisis_support_repository.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

class CrisisSupportScreen extends StatefulWidget {
  const CrisisSupportScreen({super.key, this.repository, this.openLink});

  final CrisisSupportRepository? repository;
  final Future<bool> Function(Uri uri)? openLink;

  @override
  State<CrisisSupportScreen> createState() => _CrisisSupportScreenState();
}

class _CrisisSupportScreenState extends State<CrisisSupportScreen> {
  final _note = TextEditingController();
  late CrisisSupportRepository _repository =
      widget.repository ?? CrisisSupportRepository();
  bool _busy = false;
  String? _status;

  @override
  void didUpdateWidget(covariant CrisisSupportScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository &&
        widget.repository != null) {
      _repository = widget.repository!;
    }
  }

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  void _announce(String message) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _open(CrisisDestinationAction action) async {
    final uri = Uri.tryParse(action.target);
    final opener = widget.openLink ?? _launchExternal;
    var opened = false;
    if (uri != null &&
        (uri.scheme == 'tel' || uri.scheme == 'https' || uri.scheme == 'http')) {
      try {
        opened = await opener(uri);
      } catch (_) {
        opened = false;
      }
    }
    if (!mounted) {
      return;
    }
    _announce(
      opened
          ? 'This device was asked to open ${action.target}. LifeNest does not place the call or load the page itself.'
          : 'Could not open ${action.target}. LifeNest did not place the call or open the page.',
    );
  }

  Future<bool> _launchExternal(Uri uri) {
    return launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  Future<void> _escalate() async {
    if (_busy) {
      return;
    }
    setState(() {
      _busy = true;
      _status = null;
    });
    try {
      final result = await _repository.escalate(note: _note.text);
      if (!mounted) {
        return;
      }
      setState(() {
        _status = result.summary;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _status = 'The review flag was not saved. Nest did not accept it.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            const LifeNestPageHeader(
              title: 'Crisis support',
              line:
                  'Public Nigeria lines. LifeNest does not operate them, place the call, or replace emergency care.',
            ),
            const SizedBox(height: 16),
            const LifeNestStatusMessage(
              title: 'If you are in immediate danger',
              body: 'Dial 112 or 199 from your phone.',
            ),
            const SizedBox(height: 16),
            for (final destination in CrisisSupportRepository.destinations)
              LifeNestRecordCard(
                kicker: 'Nigeria',
                title: destination.name,
                detail: destination.detail,
                trailing: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (final action in destination.actions) ...[
                      LifeNestButton(
                        key: ValueKey(
                          'crisis-${destination.id}-${action.label}',
                        ),
                        label: action.label,
                        icon: action.kind == CrisisDestinationKind.dial
                            ? Icons.call_outlined
                            : Icons.open_in_new,
                        onPressed: () => _open(action),
                      ),
                      const SizedBox(height: 8),
                    ],
                  ],
                ),
              ),
            const LifeNestSection(
              title: 'Review flag',
              child: Text(
                'Optional. Sends a flag to danger triage, then moderation analyze. If Nest rejects the flag, it is not saved.',
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              key: const ValueKey('crisis-note'),
              controller: _note,
              minLines: 3,
              maxLines: 6,
              style: const TextStyle(color: _ink),
              decoration: const InputDecoration(
                labelText: 'What should be flagged',
                labelStyle: TextStyle(color: _ink),
              ),
            ),
            if (_status != null) ...[
              const SizedBox(height: 12),
              LifeNestStatusMessage(title: 'Review flag', body: _status!),
            ],
            const SizedBox(height: 16),
            LifeNestButton(
              key: const ValueKey('crisis-flag'),
              label: _busy ? 'Sending…' : 'Flag for review',
              icon: Icons.flag_outlined,
              loading: _busy,
              onPressed: _busy ? null : _escalate,
            ),
          ],
        ),
      ),
    );
  }
}
