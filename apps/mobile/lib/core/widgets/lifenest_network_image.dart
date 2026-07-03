import 'package:flutter/material.dart';

/// A network image with a branded loading state and a graceful fallback.
///
/// If [imageUrl] is null/empty or the image fails to load, the widget renders
/// [fallbackColor] with a centered [fallbackIcon] — so the UI never breaks when
/// an image is unavailable (offline, 404, etc.). Callers can later swap the
/// remote URLs for bundled `assets/` images without changing layout code.
class LifeNestNetworkImage extends StatelessWidget {
  const LifeNestNetworkImage({
    super.key,
    required this.imageUrl,
    required this.fallbackColor,
    this.fallbackIcon = Icons.image_outlined,
    this.fallbackIconColor,
    this.fit = BoxFit.cover,
    this.height,
    this.width,
  });

  final String? imageUrl;
  final Color fallbackColor;
  final IconData fallbackIcon;
  final Color? fallbackIconColor;
  final BoxFit fit;
  final double? height;
  final double? width;

  @override
  Widget build(BuildContext context) {
    final url = imageUrl;
    if (url == null || url.isEmpty) {
      return _fallback();
    }

    return Image.network(
      url,
      height: height,
      width: width,
      fit: fit,
      loadingBuilder: (context, child, progress) {
        if (progress == null) {
          return child;
        }
        return _fallback(showSpinner: true);
      },
      errorBuilder: (context, error, stackTrace) => _fallback(),
    );
  }

  Widget _fallback({bool showSpinner = false}) {
    return Container(
      height: height,
      width: width,
      color: fallbackColor,
      alignment: Alignment.center,
      child: showSpinner
          ? SizedBox(
              width: 22,
              height: 22,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                valueColor: AlwaysStoppedAnimation<Color>(
                  fallbackIconColor ?? Colors.white,
                ),
              ),
            )
          : Icon(
              fallbackIcon,
              color: fallbackIconColor ?? Colors.white,
              size: 40,
            ),
    );
  }
}
