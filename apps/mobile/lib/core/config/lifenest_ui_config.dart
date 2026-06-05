import 'package:lifenest_design_system/districts/district_registry.dart';

enum LifeNestPaymentProvider { korapay, paystack }

extension LifeNestPaymentProviderConfig on LifeNestPaymentProvider {
  String get code {
    return switch (this) {
      LifeNestPaymentProvider.korapay => 'korapay',
      LifeNestPaymentProvider.paystack => 'paystack',
    };
  }

  String get label {
    return switch (this) {
      LifeNestPaymentProvider.korapay => 'Korapay',
      LifeNestPaymentProvider.paystack => 'Paystack',
    };
  }
}

class LifeNestTippingConfig {
  final String nounLabel;
  final String actionLabel;
  final double creatorShare;
  final double platformShare;

  const LifeNestTippingConfig({
    required this.nounLabel,
    required this.actionLabel,
    required this.creatorShare,
    required this.platformShare,
  });
}

class LifeNestUiConfig {
  static const defaultDistrictToken = LifeNestDistrictToken.vively;
  static const defaultDistrictId = 'vively';
  static const districtTokens = LifeNestDistrictToken.all;
  static const districtNames = DistrictRegistry.districtNames;

  static const paymentProviders = <LifeNestPaymentProvider>[
    LifeNestPaymentProvider.korapay,
    LifeNestPaymentProvider.paystack,
  ];

  static const tipping = LifeNestTippingConfig(
    nounLabel: 'Appreciation',
    actionLabel: 'Appreciation setup',
    creatorShare: 0.60,
    platformShare: 0.40,
  );

  static const supportParticipantRealNamesVisibleByDefault = false;

  const LifeNestUiConfig._();

  static bool isCanonicalDistrictToken(String token) {
    return districtTokens.contains(token);
  }

  static bool isCanonicalDistrictId(String id) {
    for (final district in DistrictRegistry.districts) {
      if (district.id == id) {
        return true;
      }
    }
    return false;
  }

  static bool isSupportedPaymentProviderCode(String code) {
    final normalizedCode = code.trim().toLowerCase();
    for (final provider in paymentProviders) {
      if (provider.code == normalizedCode) {
        return true;
      }
    }
    return false;
  }

  static LifeNestDistrict districtByToken(String token) {
    return DistrictRegistry.byToken(token);
  }

  static LifeNestDistrict districtById(String id) {
    return DistrictRegistry.byId(id);
  }
}
