import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/config/lifenest_ui_config.dart';
import '../../../core/network/api_client.dart';
import '../../wallet/data/payment_intent_repository.dart';
import '../data/storefront_cart_repository.dart';

const _paper = Color(0xFFF6F4F0);
const _ink = Color(0xFF18181B);

class MemberCheckoutScreen extends StatefulWidget {
  const MemberCheckoutScreen({
    super.key,
    this.repository,
    this.payments,
    this.customerId,
  });

  final StorefrontCartRepository? repository;
  final PaymentIntentRepository? payments;
  final String? customerId;

  @override
  State<MemberCheckoutScreen> createState() => _MemberCheckoutScreenState();
}

class _MemberCheckoutScreenState extends State<MemberCheckoutScreen> {
  late Future<_CheckoutBoard> _board = _load();
  String? _submittingStoreId;
  String? _checkoutNote;
  String? _checkoutTitle;
  String? _authorizationUrl;
  String? _pendingPaymentReference;
  List<StorefrontOrderSnapshot> _placedOrders = const [];
  final Map<String, TextEditingController> _prescriptionControllers = {};
  String _providerCode = LifeNestUiConfig.paymentProviders.first.code;

  Future<_CheckoutBoard> _load() async {
    final repository = widget.repository;
    final customerId = widget.customerId?.trim() ?? '';
    if (repository == null) {
      return const _CheckoutBoard(
        error: 'Checkout has no storefront repository.',
      );
    }
    if (customerId.isEmpty) {
      return const _CheckoutBoard(
        error: 'Checkout opens after an account id is present.',
      );
    }
    try {
      final stores = await repository.listStorefronts();
      final carts = <StorefrontCartSnapshot>[];
      for (final store in stores) {
        carts.add(
          await repository.getCart(
            storefrontId: store.id,
            customerId: customerId,
            storeName: store.name,
          ),
        );
      }
      return _CheckoutBoard(carts: carts);
    } catch (_) {
      return const _CheckoutBoard(error: 'Checkout could not be loaded.');
    }
  }

  Future<void> _checkout(StorefrontCartSnapshot cart) async {
    final repository = widget.repository;
    final customerId = widget.customerId?.trim() ?? '';
    if (repository == null ||
        customerId.isEmpty ||
        cart.items.isEmpty ||
        _submittingStoreId != null) {
      return;
    }

    final needsPrescription = cart.items.any((item) => item.requiresPrescription);
    final prescriptionId = _prescriptionControllers[cart.storefrontId]?.text.trim();
    if (needsPrescription && (prescriptionId == null || prescriptionId.isEmpty)) {
      setState(() {
        _checkoutTitle = 'Prescription required';
        _checkoutNote = 'Enter the ID of an issued prescription for this account and this pharmacy before checkout.';
      });
      return;
    }

    final payments = widget.payments;
    if (payments == null) {
      setState(() {
        _checkoutTitle = 'Payment unavailable';
        _checkoutNote =
            'No payment service is connected. The order was not placed and nothing was charged.';
      });
      return;
    }

    final selectedProvider = _providerCode.trim().toLowerCase();
    if (!LifeNestUiConfig.isSupportedPaymentProviderCode(selectedProvider)) {
      setState(() {
        _checkoutTitle = 'Payment provider unavailable';
        _checkoutNote =
            'Choose Korapay or Paystack before placing the order. Nothing was charged.';
      });
      return;
    }

    setState(() {
      _submittingStoreId = cart.storefrontId;
      _checkoutNote = null;
      _checkoutTitle = null;
      _authorizationUrl = null;
      _pendingPaymentReference = null;
    });

    // Order-first: reserve stock and get server-authoritative total, then charge that amount.
    StorefrontOrderSnapshot? pendingOrder;
    try {
      pendingOrder = await repository.checkout(
        storefrontId: cart.storefrontId,
        customerId: customerId,
        prescriptionId: prescriptionId,
      );
      if (!mounted) {
        return;
      }

      final intent = await payments.createIntent(
        amount: pendingOrder.totalAmount,
        provider: selectedProvider,
        purpose: 'order',
        currency: pendingOrder.currency,
        recipientType: 'store',
        recipientId: pendingOrder.storefrontId,
        metadata: {
          'storefrontId': pendingOrder.storefrontId,
          'customerId': customerId,
          'orderId': pendingOrder.id,
          'purpose': 'order',
          'entityType': 'storefront_order',
          'entityId': pendingOrder.id,
          'paymentProvider': selectedProvider,
        },
      );
      if (!mounted) {
        return;
      }
      if (intent.isUnavailable || intent.reference.trim().isEmpty) {
        try {
          await repository.cancelPendingOrder(pendingOrder.id);
        } catch (_) {
          // Best-effort release; reservation TTL also covers abandoned holds.
        }
        setState(() {
          _checkoutTitle = 'Payment unavailable';
          _checkoutNote = intent.message.trim().isEmpty
              ? 'The payment intent was not created. The order was not placed and nothing was charged.'
              : '${intent.message} The order was not placed.';
          _submittingStoreId = null;
          _board = _load();
        });
        return;
      }

      final linked = await repository.attachPaymentReference(
        orderId: pendingOrder.id,
        paymentReference: intent.reference,
      );
      if (!mounted) {
        return;
      }
      final checkoutUrl = intent.authorizationUrl.trim();
      final orderPaidBySettlement = linked.paymentSettled && linked.status == 'paid';
      final settled = intent.isSettled && orderPaidBySettlement;
      setState(() {
        _placedOrders = [..._placedOrders, linked];
        _authorizationUrl = checkoutUrl.isEmpty ? null : checkoutUrl;
        _pendingPaymentReference = intent.reference.trim().isEmpty
            ? null
            : intent.reference.trim();
        _checkoutTitle = settled ? 'Payment settled' : 'Payment not settled';
        _checkoutNote = settled
            ? 'Nest settled this payment and the order record is paid.'
            : intent.isPaid
            ? 'Payment status is ${intent.status} without settlement. The order was not marked paid.'
            : 'Payment status is ${intent.status}. It is not settled, so the order was not marked paid.';
        _board = _load();
      });
    } on ApiRequestException catch (error) {
      if (!mounted) {
        return;
      }
      if (pendingOrder != null) {
        try {
          await repository.cancelPendingOrder(pendingOrder.id);
        } catch (_) {}
      }
      setState(() {
        _checkoutNote = _checkoutFailure(error);
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      if (pendingOrder != null) {
        try {
          await repository.cancelPendingOrder(pendingOrder.id);
        } catch (_) {}
      }
      setState(() {
        _checkoutNote =
            'Checkout could not be completed. Payment was not taken.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _submittingStoreId = null;
        });
      }
    }
  }

  TextEditingController _prescriptionControllerFor(String storefrontId) {
    return _prescriptionControllers.putIfAbsent(
      storefrontId,
      TextEditingController.new,
    );
  }

  @override
  void dispose() {
    for (final controller in _prescriptionControllers.values) {
      controller.dispose();
    }
    super.dispose();
  }

  void _openOrderStatus(StorefrontOrderSnapshot order) {
    if (!order.hasOrderId) {
      return;
    }
    Navigator.of(context).pushNamed(
      '/orders/${Uri.encodeComponent(order.id)}/status',
    );
  }

  Future<void> _checkPendingPaymentStatus() async {
    final payments = widget.payments;
    final reference = _pendingPaymentReference?.trim() ?? '';
    if (payments == null || reference.isEmpty || _submittingStoreId != null) {
      return;
    }

    setState(() {
      _submittingStoreId = '__payment_status__';
      _checkoutNote = null;
      _checkoutTitle = null;
    });

    final status = await payments.readStatus(reference);
    if (!mounted) {
      return;
    }

    setState(() {
      _submittingStoreId = null;
      _checkoutTitle = status.isSettled
          ? 'Payment settled'
          : status.isUnavailable
          ? 'Payment status unavailable'
          : 'Payment not settled';
      _checkoutNote = status.isSettled
          ? 'Nest verified this payment. Opening the order status confirms whether the order is paid.'
          : status.isUnavailable
          ? status.message
          : 'Provider status is ${status.status}. Returning from checkout alone does not mark the order paid.';
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: FutureBuilder<_CheckoutBoard>(
          future: _board,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            final board = snapshot.data!;
            if (board.error != null) {
              return LifeNestStatusMessage(
                title: 'Checkout unavailable',
                body: board.error!,
              );
            }

            final carts = board.carts;
            final hasItems = carts.any((cart) => cart.items.isNotEmpty);
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
              children: [
                const LifeNestPageHeader(
                  title: 'Checkout',
                  line:
                      'A payment intent is created before the order. The order stays unpaid until Nest settles the payment.',
                ),
                if (widget.payments == null) ...[
                  const SizedBox(height: 12),
                  const LifeNestStatusMessage(
                    title: 'Payment unavailable',
                    body:
                        'No payment service is connected. Placing an order is blocked so nothing is marked paid.',
                  ),
                ],
                if (widget.payments != null) ...[
                  const SizedBox(height: 16),
                  LifeNestSection(
                    title: 'Payment provider',
                    child: Column(
                      children: [
                        for (final provider in LifeNestUiConfig.paymentProviders)
                          LifeNestRecordCard(
                            key: ValueKey('checkout-provider-${provider.code}'),
                            kicker: _providerCode == provider.code ? 'Selected' : null,
                            title: provider.label,
                            detail:
                                'Selecting ${provider.label} does not settle payment by itself.',
                            onTap: () {
                              setState(() {
                                _providerCode = provider.code;
                              });
                            },
                          ),
                      ],
                    ),
                  ),
                ],
                if (carts.isNotEmpty && !hasItems) ...[
                  const SizedBox(height: 12),
                  const LifeNestStatusMessage(
                    title: 'Empty cart',
                    body: 'Add storefront items before placing an order.',
                  ),
                ],
                if (_checkoutNote != null) ...[
                  const SizedBox(height: 12),
                  LifeNestStatusMessage(
                    title: _checkoutTitle ?? 'Checkout was not completed',
                    body: _checkoutNote!,
                  ),
                  if ((_authorizationUrl ?? '').isNotEmpty)
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton(
                        onPressed: () => openExternalPaymentUrl(
                          _authorizationUrl!,
                        ),
                        child: const Text('Open checkout'),
                      ),
                    ),
                  if ((_pendingPaymentReference ?? '').isNotEmpty)
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton(
                        key: const ValueKey('checkout-check-payment-status'),
                        onPressed: _submittingStoreId == null
                            ? _checkPendingPaymentStatus
                            : null,
                        child: const Text('Check payment status'),
                      ),
                    ),
                ],
                for (final order in _placedOrders) ...[
                  const SizedBox(height: 12),
                  LifeNestRecordCard(
                    title: order.hasOrderId
                        ? 'Order ${order.id}'
                        : 'Checkout response',
                    detail: _placedOrderDetail(order),
                    onTap: order.hasOrderId
                        ? () => _openOrderStatus(order)
                        : null,
                  ),
                ],
                if (carts.isEmpty)
                  const LifeNestStatusMessage(
                    title: 'No storefronts',
                    body: 'No storefront is open, so there is nothing to check out.',
                  )
                else
                  for (final cart in carts) ...[
                    const SizedBox(height: 16),
                    LifeNestSection(
                      title: cart.storeName,
                      child: _CartSummary(
                        cart: cart,
                        submitting: _submittingStoreId == cart.storefrontId,
                        prescriptionController: cart.items.any((item) => item.requiresPrescription)
                            ? _prescriptionControllerFor(cart.storefrontId)
                            : null,
                        onCheckout: cart.items.isEmpty
                            ? null
                            : () => _checkout(cart),
                      ),
                    ),
                  ],
              ],
            );
          },
        ),
      ),
    );
  }
}

class _CartSummary extends StatelessWidget {
  const _CartSummary({
    required this.cart,
    required this.submitting,
    required this.onCheckout,
    this.prescriptionController,
  });

  final StorefrontCartSnapshot cart;
  final bool submitting;
  final VoidCallback? onCheckout;
  final TextEditingController? prescriptionController;

  @override
  Widget build(BuildContext context) {
    if (cart.items.isEmpty) {
      return const LifeNestStatusMessage(
        title: 'Empty cart',
        body: 'This storefront cart has no items.',
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final item in cart.items)
          LifeNestRecordCard(
            title: item.name,
            detail: '${item.quantity} × ${item.unitPrice} ${cart.currency}' +
                (item.requiresPrescription ? ' · Prescription required' : '') +
                (item.requiresNafdacVerification ? ' · NAFDAC verification' : ''),
            trailing: Text(
              '${item.lineTotal} ${cart.currency}',
              style: const TextStyle(color: _ink),
            ),
          ),
        if (prescriptionController != null) ...[
          const SizedBox(height: 8),
          TextField(
            controller: prescriptionController,
            decoration: const InputDecoration(
              labelText: 'Prescription ID',
              helperText: 'Required for prescribed medicines. The pharmacy and patient are checked by the server.',
              border: OutlineInputBorder(),
            ),
          ),
        ],
        LifeNestRecordCard(
          title: 'Subtotal',
          detail: '${cart.subtotalAmount} ${cart.currency}',
        ),
        const SizedBox(height: 8),
        OutlinedButton(
          style: OutlinedButton.styleFrom(foregroundColor: _ink),
          onPressed: submitting ? null : onCheckout,
          child: Text(submitting ? 'Placing order' : 'Place order'),
        ),
      ],
    );
  }
}

class _CheckoutBoard {
  const _CheckoutBoard({this.carts = const [], this.error});

  final List<StorefrontCartSnapshot> carts;
  final String? error;
}

String _placedOrderDetail(StorefrontOrderSnapshot order) {
  final status = order.status.trim().isEmpty ? 'unspecified' : order.status;
  if (!order.hasOrderId) {
    return 'No order id was returned, so order status cannot be opened. Status $status. Payment was not completed.';
  }
  if (order.paymentSettled && order.status == 'paid') {
    return 'Settlement recorded this order as paid. Open order status to reload it.';
  }
  if (order.status == 'paid') {
    return 'The checkout response said paid without settlement. This is not a paid confirmation.';
  }
  return 'Order status $status. This is not a paid confirmation.';
}

String _checkoutFailure(ApiRequestException error) {
  final detail = _apiMessage(error.response.body);
  final statusCode = error.response.statusCode;
  if (detail == null) {
    return 'Checkout could not be completed ($statusCode). Payment was not taken.';
  }
  return 'Checkout could not be completed ($statusCode): $detail Payment was not taken.';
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
