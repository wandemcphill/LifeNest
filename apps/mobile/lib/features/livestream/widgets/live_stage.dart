import 'package:flutter/material.dart';

class LiveStage extends StatelessWidget {
  final String hostName;

  const LiveStage({super.key, required this.hostName});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(36),
        color: const Color(0xFFFFEFE7),
      ),
      child: Stack(
        children: [
          const Center(child: Icon(Icons.live_tv_rounded, size: 120)),
          Positioned(
            left: 24,
            bottom: 24,
            child: Text(
              hostName,
              style: Theme.of(context).textTheme.titleLarge,
            ),
          ),
        ],
      ),
    );
  }
}
