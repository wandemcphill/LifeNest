import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class StorefrontSummary {
  const StorefrontSummary({
    required this.id,
    required this.name,
    this.district = '',
  });

  final String id;
  final String name;
  final String district;

  factory StorefrontSummary.fromJson(Map<String, Object?> json) {
    return StorefrontSummary(
      id: ApiJson.stringValue(json['id']),
      name: ApiJson.stringValue(json['name'], 'Storefront'),
      district: ApiJson.stringValue(json['district']),
    );
  }
}

class StorefrontCatalogItem {
  const StorefrontCatalogItem({
    required this.id,
    required this.name,
    required this.price,
    required this.currency,
    this.description = '',
    this.storefrontId = '',
    this.requiresPrescription = false,
    this.requiresNafdacVerification = false,
  });

  final String id;
  final String name;
  final num price;
  final String currency;
  final String description;
  final String storefrontId;
  final bool requiresPrescription;
  final bool requiresNafdacVerification;

  factory StorefrontCatalogItem.fromJson(Map<String, Object?> json) {
    return StorefrontCatalogItem(
      id: ApiJson.stringValue(json['id']),
      name: ApiJson.stringValue(json['name']),
      price: ApiJson.doubleValue(json['price']),
      currency: ApiJson.stringValue(json['currency']),
      description: ApiJson.stringValue(
        json['description'] is String
            ? json['description']
            : (json['claim'] is String ? json['claim'] : null),
      ),
      storefrontId: ApiJson.stringValue(json['storefrontId']),
      requiresPrescription: json['requiresPrescription'] == true,
      requiresNafdacVerification: json['requiresNafdacVerification'] == true,
    );
  }
}

class StorefrontCartLine {
  const StorefrontCartLine({
    required this.productId,
    required this.name,
    required this.quantity,
    required this.unitPrice,
    required this.lineTotal,
    this.requiresPrescription = false,
    this.requiresNafdacVerification = false,
  });

  final String productId;
  final String name;
  final int quantity;
  final num unitPrice;
  final num lineTotal;
  final bool requiresPrescription;
  final bool requiresNafdacVerification;

  factory StorefrontCartLine.fromJson(Map<String, Object?> json) {
    return StorefrontCartLine(
      productId: ApiJson.stringValue(json['productId']),
      name: ApiJson.stringValue(json['name']),
      quantity: ApiJson.intValue(json['quantity']),
      unitPrice: ApiJson.doubleValue(json['unitPrice']),
      lineTotal: ApiJson.doubleValue(json['lineTotal']),
      requiresPrescription: json['requiresPrescription'] == true,
      requiresNafdacVerification: json['requiresNafdacVerification'] == true,
    );
  }
}

class StorefrontCartSnapshot {
  const StorefrontCartSnapshot({
    required this.storefrontId,
    required this.storeName,
    required this.currency,
    required this.subtotalAmount,
    required this.items,
  });

  final String storefrontId;
  final String storeName;
  final String currency;
  final num subtotalAmount;
  final List<StorefrontCartLine> items;

  int get quantity {
    return items.fold(0, (sum, item) => sum + item.quantity);
  }

  factory StorefrontCartSnapshot.fromJson(
    Map<String, Object?> json, {
    required String storeName,
  }) {
    return StorefrontCartSnapshot(
      storefrontId: ApiJson.stringValue(json['storefrontId']),
      storeName: storeName,
      currency: ApiJson.stringValue(json['currency']),
      subtotalAmount: ApiJson.doubleValue(json['subtotalAmount']),
      items: ApiJson.mapList(
        json['items'],
      ).map(StorefrontCartLine.fromJson).toList(growable: false),
    );
  }
}

class StorefrontOrderLine {
  const StorefrontOrderLine({
    required this.productId,
    required this.name,
    required this.quantity,
    required this.unitPrice,
    required this.lineTotal,
  });

  final String productId;
  final String name;
  final int quantity;
  final num unitPrice;
  final num lineTotal;

  String get label {
    final trimmed = name.trim();
    if (trimmed.isEmpty) {
      return productId;
    }
    return trimmed;
  }

  factory StorefrontOrderLine.fromJson(Map<String, Object?> json) {
    return StorefrontOrderLine(
      productId: ApiJson.stringValue(json['productId']),
      name: ApiJson.stringValue(json['name']),
      quantity: ApiJson.intValue(json['quantity']),
      unitPrice: ApiJson.doubleValue(json['unitPrice']),
      lineTotal: ApiJson.doubleValue(json['lineTotal']),
    );
  }
}

class StorefrontOrderSnapshot {
  const StorefrontOrderSnapshot({
    required this.id,
    required this.storefrontId,
    required this.customerId,
    required this.status,
    required this.currency,
    required this.subtotalAmount,
    required this.logisticsFee,
    required this.totalAmount,
    required this.items,
    required this.fulfillmentType,
    required this.logisticsStatus,
    this.paymentSettled = false,
  });

  final String id;
  final String storefrontId;
  final String customerId;
  final String status;
  final String currency;
  final num subtotalAmount;
  final num logisticsFee;
  final num totalAmount;
  final List<StorefrontOrderLine> items;
  final String fulfillmentType;
  final String logisticsStatus;
  final bool paymentSettled;

  bool get hasOrderId => id.trim().isNotEmpty;

  factory StorefrontOrderSnapshot.fromJson(Map<String, Object?> json) {
    final logistics = ApiJson.optionalMap(json['logistics']);
    return StorefrontOrderSnapshot(
      id: ApiJson.stringValue(json['id'] ?? json['orderId']),
      storefrontId: ApiJson.stringValue(json['storefrontId']),
      customerId: ApiJson.stringValue(json['customerId']),
      status: ApiJson.stringValue(json['status']),
      currency: ApiJson.stringValue(json['currency']),
      subtotalAmount: ApiJson.doubleValue(json['subtotalAmount']),
      logisticsFee: ApiJson.doubleValue(json['logisticsFee']),
      totalAmount: ApiJson.doubleValue(json['totalAmount']),
      items: ApiJson.mapList(
        json['items'],
      ).map(StorefrontOrderLine.fromJson).toList(growable: false),
      fulfillmentType: ApiJson.stringValue(logistics?['fulfillmentType']),
      logisticsStatus: ApiJson.stringValue(logistics?['status']),
      paymentSettled: json['paymentSettled'] == true,
    );
  }
}

class StorefrontCartRepository {
  const StorefrontCartRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<void> followStorefront(String storefrontId) async {
    await _apiClient.post(LifeNestApiEndpoints.storefrontFollowers(storefrontId));
  }

  Future<void> rateStorefront(String storefrontId, int score) async {
    await _apiClient.post(
      LifeNestApiEndpoints.storefrontRatings(storefrontId),
      body: {'score': score},
    );
  }

  Future<int> itemCount(String customerId) async {
    final trimmed = customerId.trim();
    if (trimmed.isEmpty) {
      return 0;
    }
    final stores = await listStorefronts();
    var total = 0;
    for (final store in stores) {
      final cart = await getCart(
        storefrontId: store.id,
        customerId: trimmed,
        storeName: store.name,
      );
      total += cart.quantity;
    }
    return total;
  }

  Future<List<StorefrontSummary>> listStorefronts({String? district}) async {
    final filter = district?.trim() ?? '';
    final response = await _apiClient.get(
      LifeNestApiRoutes.storefronts,
      queryParameters: filter.isEmpty ? null : {'district': filter},
    );
    return ApiJson.mapList(
      response.body,
    ).map(StorefrontSummary.fromJson).toList(growable: false);
  }

  Future<List<StorefrontCatalogItem>> listCatalog(String storefrontId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.storefrontProducts(storefrontId),
    );
    return ApiJson.mapList(
      response.body,
    ).map(StorefrontCatalogItem.fromJson).toList(growable: false);
  }

  Future<StorefrontCartSnapshot> getCart({
    required String storefrontId,
    required String customerId,
    required String storeName,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.storefrontCart(storefrontId),
      queryParameters: {'customerId': customerId},
    );
    return StorefrontCartSnapshot.fromJson(
      ApiJson.map(response.body),
      storeName: storeName,
    );
  }

  Future<StorefrontCartSnapshot> addItem({
    required String storefrontId,
    required String customerId,
    required String productId,
    required String storeName,
    int quantity = 1,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.storefrontCartItems(storefrontId),
      body: {
        'customerId': customerId,
        'productId': productId,
        'quantity': quantity,
      },
    );
    return StorefrontCartSnapshot.fromJson(
      ApiJson.map(response.body),
      storeName: storeName,
    );
  }

  Future<StorefrontCartSnapshot> updateItemQuantity({
    required String storefrontId,
    required String customerId,
    required String productId,
    required int quantity,
    required String storeName,
  }) async {
    final response = await _apiClient.patch(
      LifeNestApiEndpoints.storefrontCartItem(storefrontId, productId),
      body: {'customerId': customerId, 'quantity': quantity},
    );
    return StorefrontCartSnapshot.fromJson(
      ApiJson.map(response.body),
      storeName: storeName,
    );
  }

  Future<StorefrontCartSnapshot> removeItem({
    required String storefrontId,
    required String customerId,
    required String productId,
    required String storeName,
  }) async {
    return updateItemQuantity(
      storefrontId: storefrontId,
      customerId: customerId,
      productId: productId,
      quantity: 0,
      storeName: storeName,
    );
  }

  Future<void> clearCart({
    required String storefrontId,
    required String customerId,
  }) async {
    await _apiClient.delete(
      LifeNestApiEndpoints.storefrontCart(storefrontId),
      queryParameters: {'customerId': customerId},
    );
  }

  Future<StorefrontOrderSnapshot> checkout({
    required String storefrontId,
    required String customerId,
    String? fulfillmentType,
    String? deliveryAddress,
    num? logisticsFee,
    String? prescriptionId,
    String? paymentReference,
  }) async {
    final body = <String, Object?>{
      'customerId': customerId,
      if (fulfillmentType != null && fulfillmentType.trim().isNotEmpty)
        'fulfillmentType': fulfillmentType.trim(),
      if (deliveryAddress != null && deliveryAddress.trim().isNotEmpty)
        'deliveryAddress': deliveryAddress.trim(),
      if (logisticsFee != null) 'logisticsFee': logisticsFee,
      if (prescriptionId != null && prescriptionId.trim().isNotEmpty)
        'prescriptionId': prescriptionId.trim(),
      if (paymentReference != null && paymentReference.trim().isNotEmpty)
        'paymentReference': paymentReference.trim(),
    };
    final response = await _apiClient.post(
      LifeNestApiEndpoints.storefrontCheckout(storefrontId),
      body: body,
    );
    return StorefrontOrderSnapshot.fromJson(ApiJson.map(response.body));
  }

  Future<StorefrontOrderSnapshot> attachPaymentReference({
    required String orderId,
    required String paymentReference,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.storefrontOrderPaymentReference(orderId),
      body: {'paymentReference': paymentReference.trim()},
    );
    return StorefrontOrderSnapshot.fromJson(ApiJson.map(response.body));
  }

  Future<StorefrontOrderSnapshot> cancelPendingOrder(String orderId) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.storefrontOrderCancel(orderId),
    );
    return StorefrontOrderSnapshot.fromJson(ApiJson.map(response.body));
  }

  Future<List<StorefrontOrderSnapshot>> listMyOrders() async {
    final response = await _apiClient.get(LifeNestApiEndpoints.storefrontMyOrders());
    final body = response.body;
    if (body is! List) {
      return const [];
    }
    return body
        .whereType<Object?>()
        .map((item) => StorefrontOrderSnapshot.fromJson(ApiJson.map(item)))
        .toList(growable: false);
  }

  Future<StorefrontOrderSnapshot> getOrderStatus(String orderId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.storefrontOrderStatus(orderId),
    );
    return StorefrontOrderSnapshot.fromJson(ApiJson.map(response.body));
  }
}
