import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../data/care_record_source.dart';
import '../data/consultation_repository.dart';
import '../data/consultation_video_repository.dart';
import 'care_paper.dart';

class VideoConsultationLobbyScreen extends StatefulWidget {
  const VideoConsultationLobbyScreen({
    super.key,
    required this.consultationId,
    this.participantId,
    this.consultations,
    this.video,
  });

  final String consultationId;
  final String? participantId;
  final ConsultationRepository? consultations;
  final ConsultationVideoRepository? video;

  @override
  State<VideoConsultationLobbyScreen> createState() =>
      _VideoConsultationLobbyScreenState();
}

class _VideoConsultationLobbyScreenState extends State<VideoConsultationLobbyScreen> {
  late Future<ConsultationRecord> _consultation = _loadConsultation();
  ConsultationMediaSession? _media;
  bool _checking = false;

  Future<ConsultationRecord> _loadConsultation() async {
    final repository = widget.consultations;
    final id = widget.consultationId.trim();
    if (repository == null) {
      return ConsultationRecord.missing(
        id,
        source: CareRecordSource.offlineFallback,
        fallbackReason: 'repository_missing',
      );
    }
    return repository.getConsultation(id);
  }

  Future<void> _checkMedia() async {
    final video = widget.video;
    if (video == null || _checking) {
      setState(() {
        _media = ConsultationMediaSession.unavailable(
          consultationId: widget.consultationId,
          statusLine: video == null
              ? 'No media repository is attached. This is not a connected session.'
              : 'A media check is already running.',
        );
      });
      return;
    }
    setState(() => _checking = true);
    final booking = await _consultation;
    final session = await video.openSession(
      consultationId: widget.consultationId,
      roomId: booking.roomId,
      patientId: booking.patientId,
      professionalId: booking.professionalId,
      participantId: widget.participantId ?? booking.patientId,
    );
    if (!mounted) {
      return;
    }
    setState(() {
      _checking = false;
      _media = session;
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<ConsultationRecord>(
      future: _consultation,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return CarePaperPage(
            pageKey: const Key('video-consultation-lobby'),
            children: const [
              LifeNestPageHeader(
                title: 'Video consultation lobby',
                line: 'The visit could not be loaded.',
              ),
            ],
          );
        }
        final booking = snapshot.data ??
            ConsultationRecord.missing(
              widget.consultationId,
              source: CareRecordSource.live,
              fallbackReason: 'pending',
            );
        final loading = snapshot.connectionState != ConnectionState.done &&
            widget.consultations != null;
        final roomId = booking.roomId.trim().isEmpty
            ? 'Room not assigned yet'
            : booking.roomId;
        return CarePaperPage(
          pageKey: const Key('video-consultation-lobby'),
          children: [
            const LifeNestPageHeader(
              title: 'Video consultation lobby',
              line: 'Wait here until you are ready to enter the session.',
            ),
            const SizedBox(height: 16),
            careSourceStatus(booking.source, loading: loading),
            const SizedBox(height: 16),
            LifeNestRecordCard(
              kicker: booking.found ? booking.status : 'Waiting',
              title: booking.found ? booking.title : 'Consultation',
              detail: booking.found
                  ? '${booking.scheduledFor} · ${booking.mode}'
                  : 'The visit record is not loaded yet.',
            ),
            LifeNestSection(
              title: 'Room',
              child: LifeNestRecordCard(
                kicker: 'Media room',
                title: roomId,
                detail: 'Token requests use rooms/$roomId/media-token.',
              ),
            ),
            if (_media != null)
              LifeNestSection(
                title: 'Media check',
                child: LifeNestStatusMessage(
                  title: _media!.tokenIssued ? 'Token ready' : 'Token not issued',
                  body: _media!.statusLine,
                ),
              ),
            const SizedBox(height: 16),
            TextButton(
              style: careTextButton,
              onPressed: _checking ? null : _checkMedia,
              child: Text(_checking ? 'Checking media' : 'Check media token'),
            ),
            const SizedBox(height: 8),
            FilledButton(
              style: careFilledButton,
              onPressed: widget.consultationId.trim().isEmpty
                  ? null
                  : () => openCareRoute(
                      context,
                      '/consultations/${Uri.encodeComponent(widget.consultationId.trim())}/video',
                    ),
              child: const Text('Enter session'),
            ),
            const LifeNestSection(title: 'Note', child: _Note()),
          ],
        );
      },
    );
  }
}

class _Note extends StatelessWidget {
  const _Note();

  @override
  Widget build(BuildContext context) => careSafetyNote();
}
