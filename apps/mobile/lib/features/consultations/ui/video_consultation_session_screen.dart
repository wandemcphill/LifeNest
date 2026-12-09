import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/network/api_client.dart';
import '../../auth/ui/security_pin_prompt.dart';
import '../../live/data/live_room_repository.dart';
import '../data/consultation_media_connector.dart';
import '../data/consultation_media_loader.dart';
import '../data/consultation_repository.dart';
import '../data/consultation_video_repository.dart';
import 'care_paper.dart';

/// Video session for a consultation.
///
/// Media is connected only after a token and a successful room attach.
/// A token failure stays an error. Mute and camera change real tracks.
class VideoConsultationSessionScreen extends StatefulWidget {
  const VideoConsultationSessionScreen({
    super.key,
    required this.consultationId,
    this.participantId,
    this.role = 'patient',
    this.video,
    this.consultations,
    this.liveRooms,
    this.connector,
  });

  final String consultationId;
  final String? participantId;
  final String role;
  final ConsultationVideoRepository? video;
  final ConsultationRepository? consultations;
  final LiveRoomRepository? liveRooms;
  final ConsultationMediaConnector? connector;

  @override
  State<VideoConsultationSessionScreen> createState() =>
      _VideoConsultationSessionScreenState();
}

class _VideoConsultationSessionScreenState
    extends State<VideoConsultationSessionScreen> {
  ConsultationMediaSession? _session;
  ConsultationMediaLink? _link;
  bool _loading = true;
  bool _connected = false;
  bool _microphoneEnabled = false;
  bool _cameraEnabled = false;
  bool _ending = false;
  String? _trackError;
  String? _endMessage;

  @override
  void initState() {
    super.initState();
    _prepare();
  }

  @override
  void dispose() {
    final link = _link;
    _link = null;
    if (link != null) {
      link.disconnect();
    }
    super.dispose();
  }

  Future<void> _prepare() async {
    final video = widget.video;
    if (video == null) {
      if (!mounted) {
        return;
      }
      setState(() {
        _loading = false;
        _connected = false;
        _session = ConsultationMediaSession.unavailable(
          consultationId: widget.consultationId,
          statusLine:
              'No media repository is attached. This is not a connected session.',
        );
      });
      return;
    }

    var roomId = '';
    var patientId = widget.participantId ?? '';
    var professionalId = '';
    final consultations = widget.consultations;
    if (consultations != null) {
      try {
        final booking = await consultations.getConsultation(widget.consultationId);
        roomId = booking.roomId;
        patientId = booking.patientId;
        professionalId = booking.professionalId;
      } catch (_) {
        roomId = '';
      }
    }
    final session = await video.openSession(
      consultationId: widget.consultationId,
      roomId: roomId,
      patientId: patientId,
      professionalId: professionalId,
      participantId: widget.participantId ?? patientId,
      role: widget.role,
    );
    if (!mounted) {
      return;
    }
    if (!session.canAttach) {
      setState(() {
        _loading = false;
        _connected = false;
        _session = session;
      });
      return;
    }

    try {
      final connector =
          widget.connector ?? await loadDefaultConsultationMediaConnector();
      final link = await connector.connect(
        serverUrl: session.serverUrl,
        token: session.token,
      );
      if (!mounted) {
        await link.disconnect();
        return;
      }
      setState(() {
        _loading = false;
        _connected = true;
        _link = link;
        _session = session;
      });
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _loading = false;
        _connected = false;
        _session = session;
        _trackError = error is ApiRequestException
            ? apiFailureText(error, fallback: 'Media connection failed.')
            : 'Media connection failed. ${error.runtimeType}';
      });
    }
  }

  Future<void> _setMicrophone(bool enabled) async {
    final link = _link;
    if (!_connected || link == null) {
      setState(() {
        _trackError = 'Tracks are not attached.';
      });
      return;
    }
    try {
      await link.setMicrophoneEnabled(enabled);
      if (!mounted) {
        return;
      }
      setState(() {
        _microphoneEnabled = enabled;
        _trackError = null;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _trackError = 'The microphone track could not be changed.';
      });
    }
  }

  Future<void> _setCamera(bool enabled) async {
    final link = _link;
    if (!_connected || link == null) {
      setState(() {
        _trackError = 'Tracks are not attached.';
      });
      return;
    }
    try {
      await link.setCameraEnabled(enabled);
      if (!mounted) {
        return;
      }
      setState(() {
        _cameraEnabled = enabled;
        _trackError = null;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _trackError = 'The camera track could not be changed.';
      });
    }
  }

  Future<void> _end() async {
    if (_ending) {
      return;
    }
    final pin = await askSecurityPin(
      context,
      purpose: 'Enter your security PIN to complete this visit.',
    );
    if (!mounted || pin == null) {
      return;
    }
    setState(() => _ending = true);
    final messages = <String>[];
    final link = _link;
    _link = null;
    if (link != null) {
      try {
        await link.disconnect();
      } catch (_) {
        messages.add('Media disconnect failed.');
      }
    }
    if (mounted) {
      setState(() => _connected = false);
    }

    final consultations = widget.consultations;
    final consultationId = widget.consultationId.trim();
    if (consultations == null || consultationId.isEmpty) {
      messages.add(
        'Visit complete was not sent because no consultation client is attached.',
      );
    } else {
      try {
        await consultations.complete(consultationId, pin: pin);
        messages.add('Visit complete was sent.');
      } catch (error) {
        messages.add(
          apiFailureText(error, fallback: 'Visit complete could not be saved.'),
        );
      }
    }

    final rooms = widget.liveRooms;
    final participantId = widget.participantId?.trim() ?? '';
    if (rooms == null || participantId.isEmpty || consultationId.isEmpty) {
      messages.add(
        'Room leave was not sent because no room client is attached.',
      );
    } else {
      try {
        final roomId = _session?.roomId.trim() ?? '';
        if (roomId.isEmpty) {
          messages.add('Room leave was not sent because no room id is assigned.');
        } else {
          await rooms.leaveRoom(
            roomId,
            LiveParticipantCommand(userId: participantId),
          );
        }
        messages.add('Left the room.');
      } catch (error) {
        messages.add(
          apiFailureText(error, fallback: 'Room leave could not be saved.'),
        );
      }
    }

    if (!mounted) {
      return;
    }
    setState(() {
      _ending = false;
      _connected = false;
      _endMessage = messages.join(' ');
    });
  }

  @override
  Widget build(BuildContext context) {
    final session = _session;
    final remote = _connected ? _link?.buildRemoteView() : null;
    final local = _connected ? _link?.buildLocalView() : null;
    final statusTitle = _loading
        ? 'Requesting media'
        : _connected
        ? 'Connected'
        : session == null || !session.tokenIssued
        ? 'Media token failed'
        : 'Not connected';
    final statusBody = _loading
        ? 'Waiting for a media token. This is not a connected session.'
        : _connected
        ? 'Media is attached for ${session?.roomId ?? widget.consultationId}.'
        : _trackError ??
              session?.statusLine ??
              'Media is not connected.';

    return Scaffold(
      key: const Key('video-consultation-session'),
      backgroundColor: carePaper,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const LifeNestPageHeader(
                title: 'Video consultation session',
                line: 'The room connects only after a media token attaches.',
              ),
              const SizedBox(height: 12),
              Text(
                session?.roomId.isNotEmpty == true
                    ? session!.roomId
                    : 'Room not assigned',
                style: const TextStyle(color: careInk, fontSize: 13),
              ),
              const SizedBox(height: 12),
              Expanded(
                child: _Stage(
                  title: 'Professional',
                  child: remote,
                  empty: 'No remote video track is attached.',
                ),
              ),
              const SizedBox(height: 8),
              SizedBox(
                height: 140,
                child: _Stage(
                  title: 'You',
                  child: local,
                  empty: _cameraEnabled
                      ? 'The camera track has no preview yet.'
                      : 'Camera is off.',
                ),
              ),
              const SizedBox(height: 12),
              LifeNestStatusMessage(title: statusTitle, body: statusBody),
              if (_trackError != null && _connected) ...[
                const SizedBox(height: 8),
                LifeNestStatusMessage(title: 'Track update', body: _trackError!),
              ],
              if (_endMessage != null) ...[
                const SizedBox(height: 8),
                LifeNestStatusMessage(title: 'Session end', body: _endMessage!),
              ],
              const SizedBox(height: 8),
              VideoSessionChrome(
                muted: !_microphoneEnabled,
                cameraOff: !_cameraEnabled,
                onMute: () => _setMicrophone(!_microphoneEnabled),
                onCamera: () => _setCamera(!_cameraEnabled),
                onEnd: _ending ? () {} : _end,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class VideoSessionChrome extends StatelessWidget {
  const VideoSessionChrome({
    super.key,
    required this.muted,
    required this.cameraOff,
    required this.onMute,
    required this.onCamera,
    required this.onEnd,
  });

  final bool muted;
  final bool cameraOff;
  final VoidCallback onMute;
  final VoidCallback onCamera;
  final VoidCallback onEnd;

  @override
  Widget build(BuildContext context) {
    return Row(
      key: const Key('video-session-chrome'),
      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
      children: [
        IconButton(
          key: const Key('video-session-mute'),
          tooltip: muted ? 'Turn microphone on' : 'Mute',
          onPressed: onMute,
          icon: Icon(muted ? Icons.mic_off_outlined : Icons.mic_none_outlined),
          color: careInk,
        ),
        IconButton(
          key: const Key('video-session-camera'),
          tooltip: cameraOff ? 'Turn camera on' : 'Turn camera off',
          onPressed: onCamera,
          icon: Icon(
            cameraOff ? Icons.videocam_off_outlined : Icons.videocam_outlined,
          ),
          color: careInk,
        ),
        IconButton(
          key: const Key('video-session-end'),
          tooltip: 'End session',
          onPressed: onEnd,
          icon: const Icon(Icons.call_end_outlined),
          color: careInk,
        ),
      ],
    );
  }
}

class _Stage extends StatelessWidget {
  const _Stage({required this.title, required this.empty, this.child});

  final String title;
  final String empty;
  final Widget? child;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: const Color(0xFFE7E5E4),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.end,
          children: [
            Text(
              title,
              style: const TextStyle(
                color: careInk,
                fontSize: 20,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 8),
            Expanded(child: child ?? Text(empty, style: const TextStyle(color: careInk))),
          ],
        ),
      ),
    );
  }
}
