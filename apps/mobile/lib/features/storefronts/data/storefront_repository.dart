import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class StorefrontRepository {
  const StorefrontRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<StorefrontProduct> getProduct(String productId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.storefrontProduct(productId),
    );
    return StorefrontProduct.fromJson(ApiJson.map(response.body));
  }

  Future<StorefrontOrder> getOrder(String orderId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.storefrontOrder(orderId),
    );
    return StorefrontOrder.fromJson(ApiJson.map(response.body));
  }
}

class StorefrontProduct {
  const StorefrontProduct({
    required this.id,
    required this.storefrontId,
    required this.name,
    this.description,
    required this.price,
    required this.currency,
    required this.availableStock,
    required this.active,
    required this.approvedForSale,
    required this.ratingAverage,
    required this.ratingCount,
  });

  final String id;
  final String storefrontId;
  final String name;
  final String? description;
  final double price;
  final String currency;
  final int availableStock;
  final bool active;
  final bool approvedForSale;
  final double ratingAverage;
  final int ratingCount;

  bool get inStock => availableStock > 0;

  factory StorefrontProduct.fromJson(Map<String, Object?> json) {
    return StorefrontProduct(
      id: ApiJson.stringValue(json['id']),
      storefrontId: ApiJson.stringValue(json['storefrontId']),
      name: ApiJson.stringValue(json['name']),
      description: ApiJson.optionalString(json['description']),
      price: ApiJson.doubleValue(json['price']),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
      availableStock: ApiJson.intValue(json['availableStock']),
      active: ApiJson.boolValue(json['active']),
      approvedForSale: ApiJson.boolValue(json['approvedForSale']),
      ratingAverage: ApiJson.doubleValue(json['ratingAverage']),
      ratingCount: ApiJson.intValue(json['ratingCount']),
    );
  }
}

class StorefrontOrderItem {
  const StorefrontOrderItem({
    required this.productId,
    required this.quantity,
    required this.unitPrice,
    required this.lineTotal,
  });

  final String productId;
  final int quantity;
  final double unitPrice;
  final double lineTotal;

  factory StorefrontOrderItem.fromJson(Map<String, Object?> json) {
    return StorefrontOrderItem(
      productId: ApiJson.stringValue(json['productId']),
      quantity: ApiJson.intValue(json['quantity']),
      unitPrice: ApiJson.doubleValue(json['unitPrice']),
      lineTotal: ApiJson.doubleValue(json['lineTotal']),
    );
  }
}

class StorefrontLogisticsSnapshot {
  const StorefrontLogisticsSnapshot({
    required this.fulfillmentType,
    required this.status,
    this.deliveryAddress,
    this.courierName,
    this.trackingReference,
    this.estimatedDeliveryAt,
  });

  final String fulfillmentType;
  final String status;
  final String? deliveryAddress;
  final String? courierName;
  final String? trackingReference;
  final String? estimatedDeliveryAt;

  factory StorefrontLogisticsSnapshot.fromJson(Map<String, Object?> json) {
    return StorefrontLogisticsSnapshot(
      fulfillmentType: ApiJson.stringValue(json['fulfillmentType']),
      status: ApiJson.stringValue(json['status']),
      deliveryAddress: ApiJson.optionalString(json['deliveryAddress']),
      courierName: ApiJson.optionalString(json['courierName']),
      trackingReference: ApiJson.optionalString(json['trackingReference']),
      estimatedDeliveryAt: ApiJson.optionalString(json['estimatedDeliveryAt']),
    );
  }
}

class StorefrontOrder {
  const StorefrontOrder({
    required this.id,
    required this.storefrontId,
    required this.customerId,
    required this.status,
    required this.items,
    required this.subtotalAmount,
    required this.logisticsFee,
    required this.totalAmount,
    required this.currency,
    required this.logistics,
    required this.createdAt,
    required this.updatedAt,
  });

  final String id;
  final String storefrontId;
  final String customerId;
  final String status;
  final List<StorefrontOrderItem> items;
  final double subtotalAmount;
  final double logisticsFee;
  final double totalAmount;
  final String currency;
  final StorefrontLogisticsSnapshot logistics;
  final String createdAt;
  final String updatedAt;

  factory StorefrontOrder.fromJson(Map<String, Object?> json) {
    return StorefrontOrder(
      id: ApiJson.stringValue(json['id']),
      storefrontId: ApiJson.stringValue(json['storefrontId']),
      customerId: ApiJson.stringValue(json['customerId']),
      status: ApiJson.stringValue(json['status']),
      items: ApiJson.mapList(
        json['items'],
      ).map(StorefrontOrderItem.fromJson).toList(growable: false),
      subtotalAmount: ApiJson.doubleValue(json['subtotalAmount']),
      logisticsFee: ApiJson.doubleValue(json['logisticsFee']),
      totalAmount: ApiJson.doubleValue(json['totalAmount']),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
      logistics: StorefrontLogisticsSnapshot.fromJson(
        ApiJson.map(json['logistics']),
      ),
      createdAt: ApiJson.stringValue(json['createdAt']),
      updatedAt: ApiJson.stringValue(json['updatedAt']),
    );
  }
}
