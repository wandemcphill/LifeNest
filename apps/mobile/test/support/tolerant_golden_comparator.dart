import 'dart:typed_data';

import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';

/// Allows minor OS-level Skia font/anti-aliasing variance (~1.5-2.5% between
/// Windows and Linux CI) while still failing on genuine layout, color, or
/// component regressions.
class TolerantGoldenFileComparator extends LocalFileComparator {
  TolerantGoldenFileComparator(super.testFile, {this.precisionTolerance = 0.035});

  final double precisionTolerance;

  @override
  Future<bool> compare(Uint8List imageBytes, Uri golden) async {
    final result = await GoldenFileComparator.compareLists(
      imageBytes,
      await getGoldenBytes(golden),
    );
    if (!result.passed && result.diffPercent <= precisionTolerance) {
      return true;
    }
    if (!result.passed) {
      final error = await generateFailureOutput(result, golden, basedir);
      throw FlutterError(error);
    }
    return result.passed;
  }
}

void installTolerantGoldenComparator({double tolerance = 0.035}) {
  final current = goldenFileComparator;
  if (current is LocalFileComparator && current is! TolerantGoldenFileComparator) {
    goldenFileComparator = TolerantGoldenFileComparator(
      current.basedir.resolve('golden_test.dart'),
      precisionTolerance: tolerance,
    );
  }
}
