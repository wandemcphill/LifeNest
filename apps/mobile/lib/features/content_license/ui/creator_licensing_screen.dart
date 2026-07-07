import 'package:flutter/material.dart';

import '../data/content_license_repository.dart';

const _usageScopes = <String, String>{
  'internal_display': 'Internal display',
  'social_repost': 'Social repost',
  'educational': 'Educational',
  'broadcast': 'Broadcast',
};

/// Creator content-licensing management: publish a listing, see who has
/// licensed your content, and withdraw a license if needed. Institutions
/// browse and buy from the Console — this screen only manages the supply side.
class CreatorLicensingScreen extends StatefulWidget {
  const CreatorLicensingScreen({super.key, required this.repository});

  final ContentLicenseRepository repository;

  @override
  State<CreatorLicensingScreen> createState() => _CreatorLicensingScreenState();
}

class _CreatorLicensingScreenState extends State<CreatorLicensingScreen> {
  final _assetIdController = TextEditingController();
  final _titleController = TextEditingController();
  final _priceController = TextEditingController();
  final _termDaysController = TextEditingController(text: '365');

  String _usageScope = 'educational';
  String _exclusivity = 'non_exclusive';
  bool _rightsCleared = false;

  bool _loading = true;
  bool _publishing = false;
  String? _error;
  String? _formMsg;
  String? _rowBusyId;

  List<LicenseListing> _listings = const [];
  List<LicenseAgreement> _agreements = const [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _assetIdController.dispose();
    _titleController.dispose();
    _priceController.dispose();
    _termDaysController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final listings = await widget.repository.myListings();
      final agreements = await widget.repository.myAgreements();
      setState(() {
        _listings = listings;
        _agreements = agreements;
        _loading = false;
      });
    } catch (error) {
      setState(() {
        _loading = false;
        _error = error.toString();
      });
    }
  }

  Future<void> _publish() async {
    final assetId = _assetIdController.text.trim();
    final title = _titleController.text.trim();
    final price = int.tryParse(_priceController.text.trim());
    final termDays = int.tryParse(_termDaysController.text.trim());
    if (assetId.isEmpty || title.isEmpty || price == null || price <= 0 || termDays == null || termDays <= 0) {
      setState(() => _formMsg = 'Asset, title, a positive price, and term (days) are required.');
      return;
    }
    setState(() {
      _publishing = true;
      _formMsg = null;
    });
    try {
      await widget.repository.createListing(
        assetId: assetId,
        title: title,
        priceNgn: price,
        usageScope: _usageScope,
        termDays: termDays,
        exclusivity: _exclusivity,
        rightsCleared: _rightsCleared,
      );
      _assetIdController.clear();
      _titleController.clear();
      _priceController.clear();
      setState(() => _formMsg = 'Listing published.');
      await _load();
    } catch (error) {
      setState(() => _formMsg = error.toString());
    } finally {
      setState(() => _publishing = false);
    }
  }

  Future<void> _toggleActive(LicenseListing listing) async {
    setState(() => _rowBusyId = listing.id);
    try {
      await widget.repository.updateListing(listing.id, active: !listing.active);
      await _load();
    } catch (error) {
      setState(() => _formMsg = error.toString());
    } finally {
      setState(() => _rowBusyId = null);
    }
  }

  Future<void> _revoke(LicenseListing listing) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Withdraw this license?'),
        content: Text(
          'This ends licensing for "${listing.title}" and cancels any active '
          'agreements on it. If money already settled, a refund will be flagged.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Withdraw'),
          ),
        ],
      ),
    );
    if (confirmed != true) {
      return;
    }
    setState(() => _rowBusyId = listing.id);
    try {
      await widget.repository.revokeAsset(listing.assetId, reason: 'creator withdrew this asset');
      await _load();
    } catch (error) {
      setState(() => _formMsg = error.toString());
    } finally {
      setState(() => _rowBusyId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Content licensing')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              'License your health-education content to hospitals, NGOs, and '
              'universities. Payment is protected — funds are held in escrow '
              'until the license is confirmed.',
              style: theme.textTheme.bodyMedium,
            ),
            const SizedBox(height: 16),
            _buildPublishForm(theme),
            if (_formMsg != null) ...[
              const SizedBox(height: 10),
              Text(_formMsg!, style: theme.textTheme.bodySmall),
            ],
            const SizedBox(height: 24),
            Text('Your listings', style: theme.textTheme.titleMedium),
            const SizedBox(height: 8),
            if (_loading)
              const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator()))
            else if (_error != null)
              Text(_error!, style: TextStyle(color: theme.colorScheme.error))
            else if (_listings.isEmpty)
              Text('No listings yet. Publish one above.', style: theme.textTheme.bodyMedium)
            else
              ..._listings.map(_buildListingTile),
            const SizedBox(height: 24),
            Text('Sales', style: theme.textTheme.titleMedium),
            const SizedBox(height: 8),
            if (!_loading && _agreements.isEmpty)
              Text(
                'No institution has licensed your content yet.',
                style: theme.textTheme.bodyMedium,
              )
            else
              ..._agreements.map(_buildAgreementTile),
          ],
        ),
      ),
    );
  }

  Widget _buildPublishForm(ThemeData theme) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Publish a listing', style: theme.textTheme.titleMedium),
            const SizedBox(height: 12),
            TextField(
              controller: _assetIdController,
              decoration: const InputDecoration(labelText: 'Asset ID (your reel)', border: OutlineInputBorder()),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _titleController,
              decoration: const InputDecoration(labelText: 'Title', border: OutlineInputBorder()),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _priceController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Price (₦)', border: OutlineInputBorder()),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: TextField(
                    controller: _termDaysController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Term (days)', border: OutlineInputBorder()),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            DropdownButtonFormField<String>(
              initialValue: _usageScope,
              decoration: const InputDecoration(labelText: 'Usage scope', border: OutlineInputBorder()),
              items: _usageScopes.entries
                  .map((e) => DropdownMenuItem(value: e.key, child: Text(e.value)))
                  .toList(),
              onChanged: (value) {
                if (value != null) setState(() => _usageScope = value);
              },
            ),
            const SizedBox(height: 10),
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'non_exclusive', label: Text('Non-exclusive')),
                ButtonSegment(value: 'exclusive', label: Text('Exclusive')),
              ],
              selected: {_exclusivity},
              onSelectionChanged: (selection) => setState(() => _exclusivity = selection.first),
            ),
            const SizedBox(height: 6),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _rightsCleared,
              title: const Text('I hold the rights to license this content'),
              subtitle: const Text(
                'Required to publish. Backed by your licensing consent grant — '
                'you can withdraw it at any time.',
              ),
              onChanged: (value) => setState(() => _rightsCleared = value ?? false),
            ),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: _publishing ? null : _publish,
                child: Text(_publishing ? 'Publishing…' : 'Publish listing'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildListingTile(LicenseListing listing) {
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        title: Text(listing.title),
        subtitle: Text(
          '${_usageScopes[listing.usageScope] ?? listing.usageScope} · '
          '${listing.exclusivity.replaceAll('_', ' ')} · ₦${listing.priceNgn} · '
          '${listing.rightsCleared ? "rights cleared" : "rights NOT cleared"}',
        ),
        trailing: Wrap(
          spacing: 4,
          children: [
            Chip(
              label: Text(listing.active ? 'Active' : 'Inactive'),
              backgroundColor: listing.active ? Colors.green.shade50 : Colors.grey.shade200,
            ),
            IconButton(
              tooltip: listing.active ? 'Deactivate' : 'Activate',
              onPressed: _rowBusyId == listing.id ? null : () => _toggleActive(listing),
              icon: Icon(listing.active ? Icons.pause_circle_outline : Icons.play_circle_outline),
            ),
            IconButton(
              tooltip: 'Withdraw licensing',
              onPressed: _rowBusyId == listing.id ? null : () => _revoke(listing),
              icon: const Icon(Icons.block_outlined),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildAgreementTile(LicenseAgreement agreement) {
    return ListTile(
      dense: true,
      contentPadding: EdgeInsets.zero,
      title: Text('₦${agreement.amountNgn} · ${agreement.status}'),
      subtitle: Text(
        '${agreement.grantedRights.usageScope.replaceAll('_', ' ')} · '
        '${agreement.grantedRights.territory} · expires ${agreement.expiresAt.split('T').first}'
        '${agreement.refundRequired ? " · refund pending" : ""}',
      ),
    );
  }
}
