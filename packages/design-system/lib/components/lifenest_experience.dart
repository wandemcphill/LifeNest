import 'package:flutter/material.dart';

import '../tokens/lifenest_colors.dart';

class LifeNestPromptText extends StatelessWidget {
  const LifeNestPromptText(
    this.text, {
    super.key,
    this.size = 32,
    this.color = LifeNestColors.charcoal,
  });

  final String text;
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      style: TextStyle(
        fontFamily: 'Georgia',
        fontSize: size,
        height: 1.15,
        fontWeight: FontWeight.w700,
        color: color,
      ),
    );
  }
}

class LifeNestSaveButton extends StatelessWidget {
  const LifeNestSaveButton({
    super.key,
    required this.saved,
    required this.onPressed,
  });

  final bool saved;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    return TextButton(
      onPressed: onPressed,
      style: TextButton.styleFrom(
        foregroundColor: saved ? LifeNestColors.pageBackground : LifeNestColors.charcoal,
        backgroundColor: saved ? LifeNestColors.charcoal : const Color(0x66FFFFFF),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      ),
      child: Text(saved ? 'Saved' : 'Save'),
    );
  }
}

class LifeNestQuestionCard extends StatelessWidget {
  const LifeNestQuestionCard({
    super.key,
    required this.prompt,
    required this.answer,
    required this.credential,
    this.onSave,
    this.saved = false,
  });

  final String prompt;
  final String answer;
  final String credential;
  final VoidCallback? onSave;
  final bool saved;

  @override
  Widget build(BuildContext context) {
    return LifeNestRecordCard(
      kicker: credential,
      title: prompt,
      detail: answer,
      trailing: onSave == null
          ? null
          : LifeNestSaveButton(saved: saved, onPressed: onSave),
    );
  }
}

class LifeNestMasonry extends StatelessWidget {
  const LifeNestMasonry({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final columns = constraints.maxWidth >= 900
            ? 3
            : constraints.maxWidth >= 640
            ? 2
            : 1;
        final rows = List<List<Widget>>.generate(columns, (_) => <Widget>[]);
        for (var index = 0; index < children.length; index += 1) {
          rows[index % columns].add(children[index]);
        }
        return Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final column in rows)
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  child: Column(
                    children: [
                      for (final child in column)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: child,
                        ),
                    ],
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}

class LifeNestModuleShelf extends StatelessWidget {
  const LifeNestModuleShelf({
    super.key,
    required this.title,
    required this.children,
  });

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    if (children.isEmpty) {
      return const SizedBox.shrink();
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        LifeNestSection(title: title, child: Column(children: children)),
      ],
    );
  }
}

class LifeNestStatusMessage extends StatelessWidget {
  const LifeNestStatusMessage({
    super.key,
    required this.title,
    required this.body,
  });

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return LifeNestStatusPanel(title: title, body: body);
  }
}

class LifeNestPageHeader extends StatelessWidget {
  const LifeNestPageHeader({super.key, required this.title, this.line});

  final String title;
  final String? line;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        LifeNestPromptText(title, size: 28),
        if (line != null && line!.isNotEmpty) ...[
          const SizedBox(height: 8),
          Text(
            line!,
            style: const TextStyle(
              color: LifeNestColors.charcoal2,
              fontSize: 16,
              height: 1.4,
            ),
          ),
        ],
      ],
    );
  }
}

class LifeNestSection extends StatelessWidget {
  const LifeNestSection({super.key, required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              color: LifeNestColors.muted,
              fontSize: 13,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.4,
            ),
          ),
          const SizedBox(height: 10),
          child,
        ],
      ),
    );
  }
}

class LifeNestRecordCard extends StatelessWidget {
  const LifeNestRecordCard({
    super.key,
    required this.title,
    this.kicker,
    this.detail,
    this.trailing,
    this.onTap,
  });

  final String title;
  final String? kicker;
  final String? detail;
  final Widget? trailing;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final body = Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (kicker != null && kicker!.isNotEmpty)
            Text(
              kicker!,
              style: const TextStyle(color: LifeNestColors.muted, fontSize: 12),
            ),
          if (kicker != null && kicker!.isNotEmpty) const SizedBox(height: 6),
          Text(
            title,
            style: const TextStyle(
              fontFamily: 'Georgia',
              fontSize: 20,
              height: 1.2,
              fontWeight: FontWeight.w700,
              color: LifeNestColors.charcoal,
            ),
          ),
          if (detail != null && detail!.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              detail!,
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 16,
                height: 1.4,
                color: LifeNestColors.charcoal2,
              ),
            ),
          ],
          if (trailing != null) ...[
            const SizedBox(height: 10),
            trailing!,
          ],
        ],
      ),
    );

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: LifeNestColors.borderSubtle),
          borderRadius: BorderRadius.circular(14),
        ),
        clipBehavior: Clip.antiAlias,
        child: onTap == null
            ? body
            : InkWell(onTap: onTap, child: body),
      ),
    );
  }
}

class LifeNestDistrictCard extends StatelessWidget {
  const LifeNestDistrictCard({
    super.key,
    required this.label,
    required this.subtitle,
    required this.summary,
    required this.accent,
    this.selected = false,
    this.locked = false,
    this.onTap,
  });

  final String label;
  final String subtitle;
  final String summary;
  final Color accent;
  final bool selected;
  final bool locked;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final tone = locked ? LifeNestColors.muted2 : accent;

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: selected ? LifeNestColors.brandSurfaceMuted : Colors.white,
        shape: RoundedRectangleBorder(
          side: BorderSide(
            color: selected ? LifeNestColors.brandPrimary : LifeNestColors.borderSubtle,
            width: selected ? 1.5 : 1,
          ),
          borderRadius: BorderRadius.circular(14),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: locked ? null : onTap,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 10,
                      height: 10,
                      decoration: BoxDecoration(
                        color: tone,
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        label,
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 17,
                          letterSpacing: -0.2,
                          color: locked
                              ? LifeNestColors.muted
                              : LifeNestColors.charcoal,
                        ),
                      ),
                    ),
                    if (selected)
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 9,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: LifeNestColors.brandSurface,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: const Text(
                          'Active',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: LifeNestColors.brandPrimary,
                          ),
                        ),
                      )
                    else if (locked)
                      const Icon(
                        Icons.lock_outline_rounded,
                        size: 18,
                        color: LifeNestColors.muted,
                      )
                    else
                      const Icon(
                        Icons.chevron_right_rounded,
                        size: 20,
                        color: LifeNestColors.muted,
                      ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  subtitle,
                  style: const TextStyle(
                    color: LifeNestColors.charcoal2,
                    fontSize: 13.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  summary,
                  style: const TextStyle(
                    color: LifeNestColors.muted,
                    fontSize: 13,
                    height: 1.35,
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

class LifeNestStatusPanel extends StatelessWidget {
  const LifeNestStatusPanel({super.key, required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: LifeNestColors.borderSubtle),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              fontWeight: FontWeight.w700,
              color: LifeNestColors.charcoal,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            body,
            style: const TextStyle(color: LifeNestColors.muted, height: 1.4),
          ),
        ],
      ),
    );
  }
}

class LifeNestMetric extends StatelessWidget {
  const LifeNestMetric({super.key, required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return LifeNestRecordCard(kicker: label, title: value);
  }
}
