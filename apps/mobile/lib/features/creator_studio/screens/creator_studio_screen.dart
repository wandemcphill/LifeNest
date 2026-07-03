import 'dart:io';
import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

import '../../../core/storage/storage_repository.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../data/creator_upload_moderation_repository.dart';
import '../models/creator_upload_moderation.dart';

enum _CreatorUploadSubmissionState {
  draft,
  checkingMetadata,
  metadataChangesRequired,
  moderatorReviewQueued,
  medicalReviewRequired,
  safetyEscalated,
}

enum _CreatorUploadMediaState {
  idle,
  ready,
  uploading,
  uploaded,
  failed,
}

class CreatorStudioScreen extends StatefulWidget {
  final CreatorUploadModerationRepository? moderationRepository;

  const CreatorStudioScreen({super.key, this.moderationRepository});

  @override
  State<CreatorStudioScreen> createState() => _CreatorStudioScreenState();
}

class _CreatorStudioScreenState extends State<CreatorStudioScreen> {
  late final TextEditingController _titleController;
  late final TextEditingController _captionController;
  late final TextEditingController _creatorIdController;
  late final TextEditingController _mediaPathController;

  _CreatorUploadSubmissionState _submissionState =
      _CreatorUploadSubmissionState.draft;
  _CreatorUploadMediaState _mediaState = _CreatorUploadMediaState.idle;
  bool _declaresHealthClaim = false;
  String _category = 'General wellness';
  String? _submissionId;
  CreatorUploadModerationSubmission? _moderationSubmission;
  StorageUploadProgress? _mediaUploadProgress;
  StorageUploadResult? _mediaUploadResult;
  StorageUploadCancelToken? _mediaUploadCancelToken;
  String? _mediaUploadMessage;
  String? _mediaUploadError;
  List<String> _reviewReasons = const [
    'Metadata has not been submitted',
    'Media upload is not requested',
  ];

  @override
  void initState() {
    super.initState();
    _titleController = TextEditingController(text: 'Postnatal breathing reset');
    _captionController = TextEditingController(
      text: 'A gentle creator note for grounding before a live room.',
    );
    _creatorIdController = TextEditingController(text: 'creator-preview-001');
    _mediaPathController = TextEditingController();
  }

  @override
  void dispose() {
    _titleController.dispose();
    _captionController.dispose();
    _creatorIdController.dispose();
    _mediaPathController.dispose();
    super.dispose();
  }

  bool get _isSubmitting =>
      _submissionState == _CreatorUploadSubmissionState.checkingMetadata;

  Future<void> _submitMetadata() async {
    final title = _titleController.text.trim();
    final caption = _captionController.text.trim();

    if (title.isEmpty || caption.isEmpty) {
      setState(() {
        _submissionState =
            _CreatorUploadSubmissionState.metadataChangesRequired;
        _submissionId = null;
        _moderationSubmission = null;
        _reviewReasons = [
          if (title.isEmpty) 'Add a title',
          if (caption.isEmpty) 'Add a caption',
          'Media upload remains deferred',
        ];
      });
      return;
    }

    setState(() {
      _submissionState = _CreatorUploadSubmissionState.checkingMetadata;
      _moderationSubmission = null;
      _reviewReasons = const ['Checking metadata', 'Keeping upload private'];
    });

    final repository = widget.moderationRepository;
    if (repository != null) {
      try {
        final submission = await repository.submitMetadata(
          CreatorUploadMetadataSubmissionRequest(
            uploadId: _submissionId,
            title: title,
            caption: caption,
            category: _category,
            declaresHealthClaim: _declaresHealthClaim,
            visibility: 'private',
          ),
        );

        if (!mounted) {
          return;
        }

        _applyModerationSubmission(submission);
        return;
      } catch (_) {
        // The studio must remain safe and useful if moderation intake is down.
      }
    }

    await Future<void>.delayed(const Duration(milliseconds: 260));

    if (!mounted) {
      return;
    }

    _applyLocalFallback(title: title, caption: caption);
  }

  Future<void> _uploadNestReelVideo() async {
    final repository = widget.moderationRepository;
    if (repository == null) {
      setState(() {
        _mediaState = _CreatorUploadMediaState.failed;
        _mediaUploadError =
            'Connect a moderation repository before uploading creator media.';
        _mediaUploadMessage = null;
      });
      return;
    }

    final creatorId = _creatorIdController.text.trim();
    final mediaPath = _mediaPathController.text.trim();
    if (creatorId.isEmpty || mediaPath.isEmpty) {
      setState(() {
        _mediaState = _CreatorUploadMediaState.failed;
        _mediaUploadError = creatorId.isEmpty
            ? 'Add a creator id before uploading.'
            : 'Add a local media path before uploading.';
        _mediaUploadMessage = null;
      });
      return;
    }

    if (kIsWeb) {
      setState(() {
        _mediaState = _CreatorUploadMediaState.failed;
        _mediaUploadError =
            'Local file-path uploads are not supported in the web preview. '
            'Use the mobile app to upload creator media.';
        _mediaUploadMessage = null;
      });
      return;
    }

    final file = File(mediaPath);
    if (!await file.exists()) {
      if (!mounted) {
        return;
      }
      setState(() {
        _mediaState = _CreatorUploadMediaState.failed;
        _mediaUploadError = 'The selected media file was not found.';
        _mediaUploadMessage = 'Retrying will request a fresh signed URL.';
      });
      return;
    }

    final cancelToken = StorageUploadCancelToken();
    setState(() {
      _mediaUploadCancelToken = cancelToken;
      _mediaState = _CreatorUploadMediaState.uploading;
      _mediaUploadProgress = const StorageUploadProgress(
        bytesSent: 0,
        totalBytes: 1,
      );
      _mediaUploadError = null;
      _mediaUploadMessage = 'Requesting a fresh signed URL before upload.';
      _mediaUploadResult = null;
    });

    try {
      final upload = await repository.uploadNestReelVideo(
        creatorId: creatorId,
        file: await StorageUploadFile.fromFile(file),
        submissionId: _submissionId,
        cancelToken: cancelToken,
        onProgress: (progress) {
          if (!mounted) {
            return;
          }
          setState(() {
            _mediaUploadProgress = progress;
            _mediaUploadMessage =
                'Uploading ${_formatBytes(progress.bytesSent)} of ${_formatBytes(progress.totalBytes)}.';
          });
        },
      );

      if (!mounted) {
        return;
      }

      setState(() {
        _mediaState = _CreatorUploadMediaState.uploaded;
        _mediaUploadProgress = const StorageUploadProgress(
          bytesSent: 1,
          totalBytes: 1,
        );
        _mediaUploadResult = upload;
        _mediaUploadError = null;
        _mediaUploadMessage =
            'Upload complete. The signed URL was refreshed by this attempt.';
      });
    } on StorageUploadUrlExpiredException catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _mediaState = _CreatorUploadMediaState.failed;
        _mediaUploadError =
            'The upload URL expired before completion. Retry to refresh it.';
        _mediaUploadMessage = error.cause?.toString();
      });
    } on StorageUploadException catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _mediaState = _CreatorUploadMediaState.failed;
        _mediaUploadError = error.message;
        _mediaUploadMessage = error.cause?.toString();
      });
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _mediaState = _CreatorUploadMediaState.failed;
        _mediaUploadError = 'Upload failed unexpectedly.';
        _mediaUploadMessage = error.toString();
      });
    } finally {
      if (!mounted) {
        return;
      }
      setState(() {
        _mediaUploadCancelToken = null;
      });
    }
  }

  void _cancelMediaUpload() {
    _mediaUploadCancelToken?.cancel();
    setState(() {
      _mediaUploadMessage = 'Upload cancelled. Retry will refresh the signed URL.';
      _mediaState = _CreatorUploadMediaState.failed;
    });
  }

  Future<void> _retryMediaUpload() => _uploadNestReelVideo();

  String _formatBytes(int value) {
    if (value < 1024) {
      return '$value B';
    }

    final kb = value / 1024;
    if (kb < 1024) {
      return '${kb.toStringAsFixed(kb >= 10 ? 0 : 1)} KB';
    }

    final mb = kb / 1024;
    return '${mb.toStringAsFixed(mb >= 10 ? 0 : 1)} MB';
  }

  void _applyModerationSubmission(
    CreatorUploadModerationSubmission submission,
  ) {
    setState(() {
      _submissionId = submission.submissionId;
      _moderationSubmission = submission;
      _submissionState = _stateForSubmission(submission);
      _reviewReasons = submission.requiredActionLabels.isEmpty
          ? <String>[
              if (submission.healthClaimReviewRequired)
                'Health claim review required',
              'Human review required before publishing',
              'Amplification locked',
              'Media upload deferred',
            ]
          : submission.requiredActionLabels;
    });
  }

  void _applyLocalFallback({required String title, required String caption}) {
    final healthReviewRequired =
        _declaresHealthClaim || _detectsHealthClaim('$title $caption');

    setState(() {
      _submissionId = 'cs-meta-${DateTime.now().millisecondsSinceEpoch}';
      _moderationSubmission = null;
      _submissionState = healthReviewRequired
          ? _CreatorUploadSubmissionState.medicalReviewRequired
          : _CreatorUploadSubmissionState.moderatorReviewQueued;
      _reviewReasons = [
        if (healthReviewRequired) 'Health claim review required',
        'Human review required before publishing',
        'Amplification locked',
        'Media upload deferred',
      ];
    });
  }

  void _resetDraft() {
    setState(() {
      _submissionState = _CreatorUploadSubmissionState.draft;
      _submissionId = null;
      _moderationSubmission = null;
      _reviewReasons = const [
        'Metadata has not been submitted',
        'Media upload is not requested',
      ];
    });
  }

  bool _detectsHealthClaim(String value) {
    final normalized = value.toLowerCase();
    const terms = [
      'blood pressure',
      'cancer',
      'cure',
      'diabetes',
      'dose',
      'heal',
      'medicine',
      'pregnant',
      'prevent',
      'reverse',
      'symptom',
      'treat',
    ];

    return terms.any(normalized.contains);
  }

  _CreatorUploadSubmissionState _stateForSubmission(
    CreatorUploadModerationSubmission submission,
  ) {
    return switch (submission.status) {
      CreatorUploadSubmissionStatus.metadataChangesRequired =>
        _CreatorUploadSubmissionState.metadataChangesRequired,
      CreatorUploadSubmissionStatus.moderatorReviewQueued =>
        _CreatorUploadSubmissionState.moderatorReviewQueued,
      CreatorUploadSubmissionStatus.medicalReviewRequired =>
        _CreatorUploadSubmissionState.medicalReviewRequired,
      CreatorUploadSubmissionStatus.safetyEscalated =>
        _CreatorUploadSubmissionState.safetyEscalated,
    };
  }

  String get _mediaUploadLabel {
    return _moderationSubmission?.mediaUploadState.label ?? 'Not requested';
  }

  String get _publishStateLabel {
    return _moderationSubmission?.publishLocked == false ? 'Allowed' : 'Locked';
  }

  String get _amplificationStateLabel {
    return _moderationSubmission?.amplificationLocked == false
        ? 'Allowed'
        : 'Locked';
  }

  String get _reviewGateLabel {
    final submission = _moderationSubmission;
    if (submission != null) {
      return submission.reviewGate.label;
    }

    return switch (_submissionState) {
      _CreatorUploadSubmissionState.draft => 'Draft',
      _CreatorUploadSubmissionState.checkingMetadata => 'Metadata check',
      _CreatorUploadSubmissionState.metadataChangesRequired =>
        'Metadata changes',
      _CreatorUploadSubmissionState.moderatorReviewQueued => 'Human review',
      _CreatorUploadSubmissionState.medicalReviewRequired =>
        'Medical safety review',
      _CreatorUploadSubmissionState.safetyEscalated => 'Safety escalation',
    };
  }

  String get _healthClaimReviewLabel {
    final submission = _moderationSubmission;
    if (submission != null) {
      return submission.healthClaimReviewStatus.label;
    }

    return _submissionState ==
            _CreatorUploadSubmissionState.medicalReviewRequired
        ? 'Review required'
        : 'Not required';
  }

  String get _safetyGuidance {
    return _moderationSubmission?.safetyGuidance ?? _submissionState.body;
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final wide = constraints.maxWidth >= 820;

          return ListView(
            key: const ValueKey('creator-studio-scroll'),
            padding: const EdgeInsets.fromLTRB(20, 24, 20, 112),
            children: [
              _CreatorStudioHeader(state: _submissionState),
              const SizedBox(height: 16),
              _MetadataLockBar(
                state: _submissionState,
                submissionId: _submissionId,
                mediaUploadLabel: _mediaUploadLabel,
                publishStateLabel: _publishStateLabel,
                amplificationStateLabel: _amplificationStateLabel,
                reviewGateLabel: _reviewGateLabel,
              ),
              const SizedBox(height: 16),
              if (wide)
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      flex: 3,
                      child: _MetadataForm(
                        titleController: _titleController,
                        captionController: _captionController,
                        category: _category,
                        declaresHealthClaim: _declaresHealthClaim,
                        isSubmitting: _isSubmitting,
                        onCategoryChanged: (value) {
                          setState(() {
                            _category = value;
                          });
                        },
                        onHealthClaimChanged: (value) {
                          setState(() {
                            _declaresHealthClaim = value;
                          });
                        },
                        onSubmit: _submitMetadata,
                        onReset: _resetDraft,
                      ),
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      flex: 2,
                      child: _ReviewStatePanel(
                        state: _submissionState,
                        reviewReasons: _reviewReasons,
                        safetyGuidance: _safetyGuidance,
                        healthClaimReviewLabel: _healthClaimReviewLabel,
                      ),
                    ),
                  ],
                )
              else ...[
                _MetadataForm(
                  titleController: _titleController,
                  captionController: _captionController,
                  category: _category,
                  declaresHealthClaim: _declaresHealthClaim,
                  isSubmitting: _isSubmitting,
                  onCategoryChanged: (value) {
                    setState(() {
                      _category = value;
                    });
                  },
                  onHealthClaimChanged: (value) {
                    setState(() {
                      _declaresHealthClaim = value;
                    });
                  },
                  onSubmit: _submitMetadata,
                  onReset: _resetDraft,
                ),
                const SizedBox(height: 16),
                _ReviewStatePanel(
                  state: _submissionState,
                  reviewReasons: _reviewReasons,
                  safetyGuidance: _safetyGuidance,
                  healthClaimReviewLabel: _healthClaimReviewLabel,
                ),
              ],
              const SizedBox(height: 16),
              _ReviewTimeline(state: _submissionState),
              const SizedBox(height: 16),
              _MediaHandoffPanel(
                creatorIdController: _creatorIdController,
                mediaPathController: _mediaPathController,
                mediaState: _mediaState,
                uploadProgress: _mediaUploadProgress,
                uploadResult: _mediaUploadResult,
                uploadError: _mediaUploadError,
                uploadMessage: _mediaUploadMessage,
                isUploading: _mediaState == _CreatorUploadMediaState.uploading,
                canRetry: _mediaState == _CreatorUploadMediaState.failed ||
                    _mediaState == _CreatorUploadMediaState.uploaded,
                onUpload: _uploadNestReelVideo,
                onRetry: _retryMediaUpload,
                onCancel: _cancelMediaUpload,
              ),
            ],
          );
        },
      ),
    );
  }
}

class _CreatorStudioHeader extends StatelessWidget {
  final _CreatorUploadSubmissionState state;

  const _CreatorStudioHeader({required this.state});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFF0FDF4),
      borderColor: const Color(0xFF86EFAC),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 52,
            height: 52,
            decoration: BoxDecoration(
              color: const Color(0xFF0F766E),
              borderRadius: BorderRadius.circular(8),
            ),
            child: const Icon(
              Icons.video_settings_outlined,
              color: Colors.white,
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Creator Studio',
                  style: theme.textTheme.headlineSmall?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Upload intake accepts metadata first. Publishing, recommendations, and media attachment stay locked until review clears.',
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    const LifeNestStatusBadge(
                      label: 'Metadata only',
                      icon: Icons.description_outlined,
                      color: Color(0xFF0F766E),
                    ),
                    LifeNestStatusBadge(
                      label: state.label,
                      icon: state.icon,
                      color: state.color,
                    ),
                    const LifeNestStatusBadge(
                      label: 'Amplification locked',
                      icon: Icons.lock_outline_rounded,
                      color: Color(0xFFB45309),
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

class _MetadataLockBar extends StatelessWidget {
  final _CreatorUploadSubmissionState state;
  final String? submissionId;
  final String mediaUploadLabel;
  final String publishStateLabel;
  final String amplificationStateLabel;
  final String reviewGateLabel;

  const _MetadataLockBar({
    required this.state,
    required this.mediaUploadLabel,
    required this.publishStateLabel,
    required this.amplificationStateLabel,
    required this.reviewGateLabel,
    this.submissionId,
  });

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 12,
      runSpacing: 12,
      children: [
        _LockMetric(
          label: 'Media intake',
          value: mediaUploadLabel,
          icon: Icons.cloud_upload_outlined,
          tone: const Color(0xFF71717A),
        ),
        _LockMetric(
          label: 'Publish state',
          value: publishStateLabel,
          icon: Icons.lock_outline_rounded,
          tone: const Color(0xFFB45309),
        ),
        _LockMetric(
          label: 'Amplification',
          value: amplificationStateLabel,
          icon: Icons.campaign_outlined,
          tone: const Color(0xFFB45309),
        ),
        _LockMetric(
          label: 'Review gate',
          value: reviewGateLabel,
          icon: Icons.fact_check_outlined,
          tone: state.color,
        ),
        _LockMetric(
          label: 'Submission',
          value: submissionId == null ? 'Draft' : 'Received',
          icon: state.icon,
          tone: state.color,
        ),
      ],
    );
  }
}

class _MetadataForm extends StatelessWidget {
  final TextEditingController titleController;
  final TextEditingController captionController;
  final String category;
  final bool declaresHealthClaim;
  final bool isSubmitting;
  final ValueChanged<String> onCategoryChanged;
  final ValueChanged<bool> onHealthClaimChanged;
  final VoidCallback onSubmit;
  final VoidCallback onReset;

  const _MetadataForm({
    required this.titleController,
    required this.captionController,
    required this.category,
    required this.declaresHealthClaim,
    required this.isSubmitting,
    required this.onCategoryChanged,
    required this.onHealthClaimChanged,
    required this.onSubmit,
    required this.onReset,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Upload metadata',
            style: theme.textTheme.titleLarge?.copyWith(
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            key: const ValueKey('creator-upload-title-field'),
            controller: titleController,
            maxLength: 120,
            decoration: const InputDecoration(
              labelText: 'Title',
              prefixIcon: Icon(Icons.title_rounded),
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            key: const ValueKey('creator-upload-caption-field'),
            controller: captionController,
            minLines: 3,
            maxLines: 5,
            maxLength: 1000,
            decoration: const InputDecoration(
              labelText: 'Caption',
              prefixIcon: Icon(Icons.notes_rounded),
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            key: const ValueKey('creator-upload-category-field'),
            initialValue: category,
            decoration: const InputDecoration(
              labelText: 'Category',
              prefixIcon: Icon(Icons.category_outlined),
              border: OutlineInputBorder(),
            ),
            items: const [
              DropdownMenuItem(
                value: 'General wellness',
                child: Text('General wellness'),
              ),
              DropdownMenuItem(
                value: 'Creator replay',
                child: Text('Creator replay'),
              ),
              DropdownMenuItem(
                value: 'Community learning',
                child: Text('Community learning'),
              ),
            ],
            onChanged: isSubmitting
                ? null
                : (value) {
                    if (value != null) {
                      onCategoryChanged(value);
                    }
                  },
          ),
          const SizedBox(height: 12),
          SwitchListTile(
            key: const ValueKey('creator-health-claim-switch'),
            value: declaresHealthClaim,
            onChanged: isSubmitting ? null : onHealthClaimChanged,
            contentPadding: EdgeInsets.zero,
            title: const Text('Health claim'),
            subtitle: const Text('Routes to medical safety review'),
            secondary: const Icon(Icons.health_and_safety_outlined),
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              LifeNestButton(
                key: const ValueKey('creator-upload-submit-metadata'),
                label: 'Submit metadata',
                icon: Icons.send_outlined,
                loading: isSubmitting,
                onPressed: isSubmitting ? null : onSubmit,
              ),
              LifeNestButton(
                key: const ValueKey('creator-upload-reset-draft'),
                label: 'Reset draft',
                icon: Icons.refresh_rounded,
                tone: LifeNestButtonTone.quiet,
                onPressed: isSubmitting ? null : onReset,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _ReviewStatePanel extends StatelessWidget {
  final _CreatorUploadSubmissionState state;
  final List<String> reviewReasons;
  final String safetyGuidance;
  final String healthClaimReviewLabel;

  const _ReviewStatePanel({
    required this.state,
    required this.reviewReasons,
    required this.safetyGuidance,
    required this.healthClaimReviewLabel,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      backgroundColor: state.color.withValues(alpha: 0.08),
      borderColor: state.color.withValues(alpha: 0.34),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(state.icon, color: state.color),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  state.label,
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            safetyGuidance,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 12),
          LifeNestStatusBadge(
            label: 'Health claim: $healthClaimReviewLabel',
            icon: Icons.health_and_safety_outlined,
            color: state.color,
          ),
          const SizedBox(height: 14),
          for (final reason in reviewReasons) ...[
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  Icons.check_circle_outline_rounded,
                  size: 18,
                  color: state.color,
                ),
                const SizedBox(width: 8),
                Expanded(child: Text(reason)),
              ],
            ),
            const SizedBox(height: 8),
          ],
        ],
      ),
    );
  }
}

class _ReviewTimeline extends StatelessWidget {
  final _CreatorUploadSubmissionState state;

  const _ReviewTimeline({required this.state});

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Wrap(
        spacing: 12,
        runSpacing: 12,
        children: [
          _TimelineStep(
            label: 'Draft',
            body: 'Creator edits metadata',
            icon: Icons.edit_note_rounded,
            status: state._stepStatus(0),
          ),
          _TimelineStep(
            label: 'Safety check',
            body: 'Metadata rules run',
            icon: Icons.rule_outlined,
            status: state._stepStatus(1),
          ),
          _TimelineStep(
            label: 'Human review',
            body: state._reviewStepBody,
            icon: Icons.fact_check_outlined,
            status: state._stepStatus(2),
          ),
          _TimelineStep(
            label: 'Publish lock',
            body: 'No amplification',
            icon: Icons.lock_outline_rounded,
            status: state._stepStatus(3),
          ),
        ],
      ),
    );
  }
}

class _MediaHandoffPanel extends StatelessWidget {
  final TextEditingController creatorIdController;
  final TextEditingController mediaPathController;
  final _CreatorUploadMediaState mediaState;
  final StorageUploadProgress? uploadProgress;
  final StorageUploadResult? uploadResult;
  final String? uploadError;
  final String? uploadMessage;
  final bool isUploading;
  final bool canRetry;
  final VoidCallback onUpload;
  final VoidCallback onRetry;
  final VoidCallback onCancel;

  const _MediaHandoffPanel({
    required this.creatorIdController,
    required this.mediaPathController,
    required this.mediaState,
    required this.uploadProgress,
    required this.uploadResult,
    required this.uploadError,
    required this.uploadMessage,
    required this.isUploading,
    required this.canRetry,
    required this.onUpload,
    required this.onRetry,
    required this.onCancel,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final progress = uploadProgress?.fraction ?? 0;
    final hasProgress = mediaState == _CreatorUploadMediaState.uploading;

    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFF8FAFC),
      borderColor: const Color(0xFFCBD5E1),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.cloud_upload_outlined, color: Color(0xFF0F766E)),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  'Media handoff',
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
              LifeNestStatusBadge(
                label: switch (mediaState) {
                  _CreatorUploadMediaState.idle => 'Idle',
                  _CreatorUploadMediaState.ready => 'Ready',
                  _CreatorUploadMediaState.uploading => 'Uploading',
                  _CreatorUploadMediaState.uploaded => 'Uploaded',
                  _CreatorUploadMediaState.failed => 'Needs retry',
                },
                icon: switch (mediaState) {
                  _CreatorUploadMediaState.idle => Icons.do_not_disturb_alt_outlined,
                  _CreatorUploadMediaState.ready => Icons.check_circle_outline_rounded,
                  _CreatorUploadMediaState.uploading => Icons.sync_rounded,
                  _CreatorUploadMediaState.uploaded => Icons.verified_outlined,
                  _CreatorUploadMediaState.failed => Icons.refresh_rounded,
                },
                color: switch (mediaState) {
                  _CreatorUploadMediaState.idle => const Color(0xFF71717A),
                  _CreatorUploadMediaState.ready => const Color(0xFF0F766E),
                  _CreatorUploadMediaState.uploading => const Color(0xFF1A5F7A),
                  _CreatorUploadMediaState.uploaded => const Color(0xFF166534),
                  _CreatorUploadMediaState.failed => const Color(0xFFB45309),
                },
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            'Upload a local NestReel video path here. Retry uses a fresh signed URL, so expired URLs can be refreshed without losing the draft context.',
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            key: const ValueKey('creator-upload-creator-id-field'),
            controller: creatorIdController,
            decoration: const InputDecoration(
              labelText: 'Creator ID',
              prefixIcon: Icon(Icons.badge_outlined),
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            key: const ValueKey('creator-upload-media-path-field'),
            controller: mediaPathController,
            decoration: const InputDecoration(
              labelText: 'Local media path',
              prefixIcon: Icon(Icons.movie_outlined),
              hintText: r'C:\media\reel-preview.mp4',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          if (hasProgress) ...[
            LinearProgressIndicator(value: progress),
            const SizedBox(height: 8),
          ],
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              LifeNestButton(
                key: const ValueKey('creator-upload-media-button'),
                label: isUploading ? 'Uploading' : 'Upload video',
                icon: isUploading ? Icons.sync_rounded : Icons.cloud_upload_outlined,
                loading: isUploading,
                onPressed: isUploading ? null : onUpload,
              ),
              LifeNestButton(
                key: const ValueKey('creator-upload-media-retry-button'),
                label: 'Retry upload',
                icon: Icons.refresh_rounded,
                tone: LifeNestButtonTone.quiet,
                onPressed: canRetry && !isUploading ? onRetry : null,
              ),
              LifeNestButton(
                key: const ValueKey('creator-upload-media-cancel-button'),
                label: 'Cancel',
                icon: Icons.close_rounded,
                tone: LifeNestButtonTone.danger,
                onPressed: isUploading ? onCancel : null,
              ),
            ],
          ),
          if (uploadError != null) ...[
            const SizedBox(height: 12),
            _InlineNotice(
              icon: Icons.error_outline_rounded,
              tone: const Color(0xFFB45309),
              title: 'Upload needs attention',
              body: uploadError!,
            ),
          ],
          if (uploadMessage != null) ...[
            const SizedBox(height: 12),
            _InlineNotice(
              icon: Icons.info_outline_rounded,
              tone: const Color(0xFF1A5F7A),
              title: 'Upload progress',
              body: uploadMessage!,
            ),
          ],
          if (uploadResult != null) ...[
            const SizedBox(height: 12),
            _InlineNotice(
              icon: Icons.verified_outlined,
              tone: const Color(0xFF166534),
              title: 'Upload completed',
              body:
                  'Asset ${uploadResult!.asset.id} is ready for moderation handoff and publication.',
            ),
          ],
        ],
      ),
    );
  }
}

class _InlineNotice extends StatelessWidget {
  final IconData icon;
  final Color tone;
  final String title;
  final String body;

  const _InlineNotice({
    required this.icon,
    required this.tone,
    required this.title,
    required this.body,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: tone.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: tone.withValues(alpha: 0.26)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: tone),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: theme.textTheme.labelLarge?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  body,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

enum _TimelineStepStatus { complete, active, locked }

class _TimelineStep extends StatelessWidget {
  final String label;
  final String body;
  final IconData icon;
  final _TimelineStepStatus status;

  const _TimelineStep({
    required this.label,
    required this.body,
    required this.icon,
    required this.status,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = switch (status) {
      _TimelineStepStatus.complete => const Color(0xFF0F766E),
      _TimelineStepStatus.active => const Color(0xFF1A5F7A),
      _TimelineStepStatus.locked => const Color(0xFF71717A),
    };
    final statusLabel = switch (status) {
      _TimelineStepStatus.complete => 'Complete',
      _TimelineStepStatus.active => 'Active',
      _TimelineStepStatus.locked => 'Locked',
    };

    return SizedBox(
      width: 180,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Column(
            children: [
              Container(
                width: 28,
                height: 28,
                decoration: BoxDecoration(
                  color: color.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: color.withValues(alpha: 0.44)),
                ),
                child: Icon(icon, size: 18, color: color),
              ),
              const SizedBox(height: 4),
              Container(
                width: 2,
                height: 22,
                color: color.withValues(alpha: 0.24),
              ),
            ],
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: theme.textTheme.labelLarge?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  body,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: 6),
                LifeNestStatusBadge(
                  label: statusLabel,
                  icon: status == _TimelineStepStatus.locked
                      ? Icons.lock_outline_rounded
                      : Icons.check_circle_outline_rounded,
                  color: color,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _LockMetric extends StatelessWidget {
  final String label;
  final String value;
  final IconData icon;
  final Color tone;

  const _LockMetric({
    required this.label,
    required this.value,
    required this.icon,
    required this.tone,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return SizedBox(
      width: 220,
      child: LifeNestSurfaceCard(
        child: Row(
          children: [
            Icon(icon, color: tone),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.labelMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    value,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

extension _CreatorUploadSubmissionStateLabel on _CreatorUploadSubmissionState {
  String get label {
    return switch (this) {
      _CreatorUploadSubmissionState.draft => 'Draft',
      _CreatorUploadSubmissionState.checkingMetadata => 'Checking metadata',
      _CreatorUploadSubmissionState.metadataChangesRequired =>
        'Changes required',
      _CreatorUploadSubmissionState.moderatorReviewQueued =>
        'Queued for review',
      _CreatorUploadSubmissionState.medicalReviewRequired =>
        'Medical review required',
      _CreatorUploadSubmissionState.safetyEscalated => 'Safety review required',
    };
  }

  String get body {
    return switch (this) {
      _CreatorUploadSubmissionState.draft =>
        'Metadata is editable and media intake is closed.',
      _CreatorUploadSubmissionState.checkingMetadata =>
        'The draft is being prepared for moderation intake.',
      _CreatorUploadSubmissionState.metadataChangesRequired =>
        'Required metadata is missing. Nothing has been queued.',
      _CreatorUploadSubmissionState.moderatorReviewQueued =>
        'Metadata is received. Review must clear before media or publishing.',
      _CreatorUploadSubmissionState.medicalReviewRequired =>
        'Health claims are gated for medical safety review before publishing.',
      _CreatorUploadSubmissionState.safetyEscalated =>
        'Safety review must clear before publishing, media, or amplification.',
    };
  }

  IconData get icon {
    return switch (this) {
      _CreatorUploadSubmissionState.draft => Icons.edit_note_rounded,
      _CreatorUploadSubmissionState.checkingMetadata =>
        Icons.hourglass_empty_rounded,
      _CreatorUploadSubmissionState.metadataChangesRequired =>
        Icons.error_outline_rounded,
      _CreatorUploadSubmissionState.moderatorReviewQueued =>
        Icons.pending_actions_outlined,
      _CreatorUploadSubmissionState.medicalReviewRequired =>
        Icons.health_and_safety_outlined,
      _CreatorUploadSubmissionState.safetyEscalated =>
        Icons.report_problem_outlined,
    };
  }

  Color get color {
    return switch (this) {
      _CreatorUploadSubmissionState.draft => const Color(0xFF71717A),
      _CreatorUploadSubmissionState.checkingMetadata => const Color(0xFF1A5F7A),
      _CreatorUploadSubmissionState.metadataChangesRequired => const Color(
        0xFFB45309,
      ),
      _CreatorUploadSubmissionState.moderatorReviewQueued => const Color(
        0xFF0F766E,
      ),
      _CreatorUploadSubmissionState.medicalReviewRequired => const Color(
        0xFFB42318,
      ),
      _CreatorUploadSubmissionState.safetyEscalated => const Color(0xFF9F1239),
    };
  }

  int get _activeTimelineIndex {
    return switch (this) {
      _CreatorUploadSubmissionState.draft => 0,
      _CreatorUploadSubmissionState.checkingMetadata => 1,
      _CreatorUploadSubmissionState.metadataChangesRequired => 1,
      _CreatorUploadSubmissionState.moderatorReviewQueued => 2,
      _CreatorUploadSubmissionState.medicalReviewRequired => 2,
      _CreatorUploadSubmissionState.safetyEscalated => 2,
    };
  }

  _TimelineStepStatus _stepStatus(int index) {
    if (index < _activeTimelineIndex) {
      return _TimelineStepStatus.complete;
    }

    if (index == _activeTimelineIndex) {
      return _TimelineStepStatus.active;
    }

    return _TimelineStepStatus.locked;
  }

  String get _reviewStepBody {
    return switch (this) {
      _CreatorUploadSubmissionState.medicalReviewRequired =>
        'Medical review required',
      _CreatorUploadSubmissionState.safetyEscalated => 'Safety escalation',
      _ => 'Review required',
    };
  }
}
