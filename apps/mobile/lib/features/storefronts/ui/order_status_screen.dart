import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/network/api_client.dart';
import '../data/storefront_cart_repository.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

class OrderStatusScreen extends StatefulWidget {
  const OrderStatusScreen({
    super.key,
    required this.orderId,
    this.repository,
  });

  final String orderId;
  final StorefrontCartRepository? repository;

  @override
  State<OrderStatusScreen> createState() => _OrderStatusScreenState();
}

class _OrderStatusScreenState extends State<OrderStatusScreen> {
  late Future<StorefrontOrderSnapshot> _order = _load();

  Future<StorefrontOrderSnapshot> _load() {
    final repository = widget.repository;
    final orderId = widget.orderId.trim();
    if (orderId.isEmpty) {
      return Future.error(
        StateError('Order status opens with an order id.'),
      );
    }
    if (repository == null) {
      return Future.error(
        StateError('Order status has no storefront repository.'),
      );
    }
    return repository.getOrderStatus(orderId);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<StorefrontOrderSnapshot>(
          future: _order,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snapshot.hasError) {
              return ListView(
                padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
                children: [
                  const LifeNestPageHeader(
                    title: 'Order status',
                    line: 'Loaded from the order id on this route.',
                  ),
                  const SizedBox(height: 12),
                  LifeNestStatusMessage(
                    title: 'Order status unavailable',
                    body: _statusError(snapshot.error!),
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton(
                    style: OutlinedButton.styleFrom(foregroundColor: _ink),
                    onPressed: () {
                      setState(() {
                        _order = _load();
                      });
                    },
                    child: const Text('Reload status'),
                  ),
                ],
              );
            }

            final order = snapshot.data!;
            if (order.id.trim().isEmpty && order.status.trim().isEmpty) {
              return const LifeNestStatusMessage(
                title: 'Order status unavailable',
                body: 'Order status did not include an order record.',
              );
            }

            final status = order.status.trim().isEmpty
                ? 'unspecified'
                : order.status;
            final paymentLine = order.status == 'paid'
                ? 'The order record reports paid.'
                : 'Payment has not been completed for this order.';
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                LifeNestPageHeader(
                  title: 'Order status',
                  line: order.hasOrderId ? order.id : widget.orderId,
                ),
                const SizedBox(height: 12),
                LifeNestRecordCard(
                  title: status,
                  detail: paymentLine,
                ),
                LifeNestRecordCard(
                  title: 'Total',
                  detail: '${order.totalAmount} ${order.currency}',
                ),
                LifeNestRecordCard(
                  title: 'Subtotal',
                  detail:
                      '${order.subtotalAmount} ${order.currency} · logistics ${order.logisticsFee}',
                ),
                if (order.fulfillmentType.trim().isNotEmpty ||
                    order.logisticsStatus.trim().isNotEmpty)
                  LifeNestRecordCard(
                    title: 'Logistics',
                    detail: [
                      if (order.fulfillmentType.trim().isNotEmpty)
                        order.fulfillmentType,
                      if (order.logisticsStatus.trim().isNotEmpty)
                        order.logisticsStatus,
                    ].join(' · '),
                  ),
                const SizedBox(height: 8),
                LifeNestSection(
                  title: 'Items',
                  child: order.items.isEmpty
                      ? const LifeNestStatusMessage(
                          title: 'No items',
                          body: 'This order status did not include line items.',
                        )
                      : Column(
                          children: [
                            for (final item in order.items)
                              LifeNestRecordCard(
                                title: item.label,
                                detail:
                                    '${item.quantity} × ${item.unitPrice} ${order.currency}',
                                trailing: Text(
                                  '${item.lineTotal} ${order.currency}',
                                  style: const TextStyle(color: _ink),
                                ),
                              ),
                          ],
                        ),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  style: OutlinedButton.styleFrom(foregroundColor: _ink),
                  onPressed: () {
                    setState(() {
                      _order = _load();
                    });
                  },
                  child: const Text('Reload status'),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

String _statusError(Object error) {
  if (error is ApiRequestException) {
    final detail = _apiMessage(error.response.body);
    final statusCode = error.response.statusCode;
    if (detail == null) {
      return 'Order status could not be loaded ($statusCode).';
    }
    return 'Order status could not be loaded ($statusCode): $detail';
  }
  if (error is StateError) {
    return error.message;
  }
  return 'Order status could not be loaded.';
}

String? _apiMessage(Object? body) {
  if (body is! Map) {
    return null;
  }
  final error = body['error'];
  if (error is Map && error['message'] != null) {
    final text = error['message'].toString().trim();
    if (text.isNotEmpty) {
      return text;
    }
  }
  final message = body['message'];
  if (message == null) {
    return null;
  }
  final text = message.toString().trim();
  return text.isEmpty ? null : text;
}
