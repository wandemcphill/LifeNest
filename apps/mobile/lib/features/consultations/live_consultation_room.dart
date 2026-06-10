import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_spark.dart';
import 'package:lifenest_design_system/tokens/lifenest_color_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_spacing_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_typography_tokens.dart';

import '../../core/widgets/lifenest_primitives.dart';

/// Live consultation room: video/chat/call modes with Spark thinking loader.
class LiveConsultationRoom extends StatefulWidget {
  final String providerName;
  final String mode; // 'video', 'voice', 'chat'

  const LiveConsultationRoom({
    super.key,
    required this.providerName,
    required this.mode,
  });

  @override
  State<LiveConsultationRoom> createState() => _LiveConsultationRoomState();
}

class _LiveConsultationRoomState extends State<LiveConsultationRoom> {
  bool _isConnecting = true;

  @override
  void initState() {
    super.initState();
    // Simulate connection time
    Future.delayed(const Duration(seconds: 2), () {
      if (mounted) {
        setState(() => _isConnecting = false);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: LifeNestColors.ink900,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(widget.providerName, style: LifeNestType.label.copyWith(color: Colors.white)),
            Text(widget.mode, style: LifeNestType.caption.copyWith(color: LifeNestColors.ink300)),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.info_outline_rounded),
            onPressed: () {},
          ),
          IconButton(
            icon: const Icon(Icons.close_rounded),
            onPressed: () => Navigator.pop(context),
          ),
        ],
      ),
      body: Stack(
        fit: StackFit.expand,
        children: [
          // Main content (video/chat placeholder)
          _isConnecting
              ? Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Text(
                        'Connecting...',
                        style: LifeNestType.h2.copyWith(color: Colors.white),
                      ),
                      const SizedBox(height: LifeNestSpace.x3),
                      LifeNestSpark(
                        state: LifeNestSparkState.thinking,
                        size: 96,
                      ),
                    ],
                  ),
                )
              : _buildConsultationContent(),

          // Controls (bottom)
          Positioned(
            bottom: LifeNestSpace.lg,
            left: LifeNestSpace.lg,
            right: LifeNestSpace.lg,
            child: _ConsultationControls(mode: widget.mode),
          ),
        ],
      ),
    );
  }

  Widget _buildConsultationContent() {
    return Container(
      padding: const EdgeInsets.all(LifeNestSpace.lg),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          if (widget.mode == 'video')
            // Video placeholder
            Container(
              width: double.infinity,
              height: 300,
              decoration: BoxDecoration(
                color: LifeNestColors.ink800,
                borderRadius: BorderRadius.circular(LifeNestRadius.lg),
              ),
              child: Center(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(
                      Icons.videocam_rounded,
                      size: 60,
                      color: LifeNestColors.ink500,
                    ),
                    const SizedBox(height: LifeNestSpace.lg),
                    Text(
                      'Dr. Funke Okafor',
                      style: LifeNestType.label.copyWith(color: Colors.white),
                    ),
                  ],
                ),
              ),
            )
          else if (widget.mode == 'voice')
            // Voice call placeholder
            Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 120,
                  height: 120,
                  decoration: BoxDecoration(
                    color: LifeNestColors.ink800,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    Icons.person_rounded,
                    size: 60,
                    color: LifeNestColors.ink500,
                  ),
                ),
                const SizedBox(height: LifeNestSpace.x3),
                Text(
                  'Dr. Funke Okafor',
                  style: LifeNestType.h2.copyWith(color: Colors.white),
                ),
                const SizedBox(height: LifeNestSpace.sm),
                Text(
                  'Call in progress — 5:23',
                  style: LifeNestType.bodyL.copyWith(color: LifeNestColors.ink300),
                ),
              ],
            )
          else
            // Chat placeholder
            Expanded(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  Container(
                    padding: const EdgeInsets.all(LifeNestSpace.lg),
                    decoration: BoxDecoration(
                      color: LifeNestColors.ink800,
                      borderRadius: BorderRadius.circular(LifeNestRadius.lg),
                    ),
                    child: Text(
                      'How can I help you today?',
                      style: LifeNestType.bodyL.copyWith(color: Colors.white),
                    ),
                  ),
                  const SizedBox(height: LifeNestSpace.lg),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: LifeNestSpace.lg,
                      vertical: LifeNestSpace.sm,
                    ),
                    decoration: BoxDecoration(
                      color: LifeNestColors.ink800,
                      borderRadius: BorderRadius.circular(LifeNestRadius.lg),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: TextField(
                            decoration: InputDecoration(
                              hintText: 'Type your message...',
                              border: InputBorder.none,
                              hintStyle:
                                  LifeNestType.bodyM.copyWith(color: LifeNestColors.ink400),
                            ),
                            style: LifeNestType.bodyM.copyWith(color: Colors.white),
                          ),
                        ),
                        IconButton(
                          icon: const Icon(Icons.send_rounded, color: LifeNestColors.ember),
                          onPressed: () {},
                        ),
                      ],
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

class _ConsultationControls extends StatefulWidget {
  final String mode;

  const _ConsultationControls({required this.mode});

  @override
  State<_ConsultationControls> createState() => _ConsultationControlsState();
}

class _ConsultationControlsState extends State<_ConsultationControls> {
  bool _isMuted = false;
  bool _cameraOn = true;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
      children: [
        if (widget.mode == 'video' || widget.mode == 'voice')
          _ControlButton(
            icon: _isMuted ? Icons.mic_off_rounded : Icons.mic_rounded,
            label: _isMuted ? 'Unmute' : 'Mute',
            onTap: () => setState(() => _isMuted = !_isMuted),
          ),
        if (widget.mode == 'video')
          _ControlButton(
            icon: _cameraOn ? Icons.videocam_rounded : Icons.videocam_off_rounded,
            label: _cameraOn ? 'Camera on' : 'Camera off',
            onTap: () => setState(() => _cameraOn = !_cameraOn),
          ),
        _ControlButton(
          icon: Icons.call_end_rounded,
          label: 'End call',
          isEnd: true,
          onTap: () => Navigator.pop(context),
        ),
      ],
    );
  }
}

class _ControlButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool isEnd;

  const _ControlButton({
    required this.icon,
    required this.label,
    required this.onTap,
    this.isEnd = false,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 50,
            height: 50,
            decoration: BoxDecoration(
              color: isEnd ? LifeNestColors.danger : LifeNestColors.surface.withOpacity(0.2),
              shape: BoxShape.circle,
            ),
            child: Icon(
              icon,
              color: isEnd ? Colors.white : LifeNestColors.surface,
              size: 24,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            label,
            style: LifeNestType.caption.copyWith(
              color: Colors.white,
              fontSize: 10,
            ),
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }
}
