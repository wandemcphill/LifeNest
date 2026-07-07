import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrganizationService } from '../organizations/organization.service';
import { ConsentService } from '../privacy/consent.service';
import { ProtectedTransactionsService } from '../protected-transactions/protected-transactions.service';
import {
  ContentLicenseService,
  LicenseExclusivity,
  LicenseUsageScope,
} from './content-license.service';

// The creator must hold this consent (they own the rights, incl. any subject
// consent) before an asset can be published as rights-cleared. Reuses the
// granular consent ledger.
const CONTENT_LICENSING_CONSENT = 'content_licensing';

@UseGuards(JwtAuthGuard)
@Controller('content-licenses')
export class ContentLicenseController {
  constructor(
    private readonly licenses: ContentLicenseService,
    private readonly organizations: OrganizationService,
    private readonly protectedTransactions: ProtectedTransactionsService,
    private readonly consent: ConsentService,
  ) {}

  // --- creator: publish & manage listings ---

  @Post()
  async createListing(
    @Body()
    body: {
      assetId: string;
      title: string;
      priceNgn: number;
      usageScope: LicenseUsageScope;
      territory?: string;
      termDays: number;
      exclusivity?: LicenseExclusivity;
      rightsCleared?: boolean;
    },
    @CurrentUser() actor: RequestUser,
  ) {
    if (!actor?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    // rightsCleared is the creator's attestation that they may license this asset
    // (incl. any subject's consent); back it with a real grant on the consent
    // ledger — an attestation with nothing behind it isn't a gate.
    if (body.rightsCleared) {
      await this.consent.requireConsent(actor.id, [CONTENT_LICENSING_CONSENT]);
    }
    // The signed-in creator owns the listing.
    return this.licenses.createListing({ ...body, creatorId: actor.id });
  }

  @Get('mine')
  myListings(@CurrentUser() actor: RequestUser) {
    if (!actor?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    return this.licenses.listListingsByCreator(actor.id);
  }

  // A creator's sales: every agreement licensing their content, reconciled
  // against escrow so the creator sees paid/granted status without a manual step.
  @Get('mine/agreements')
  myAgreements(@CurrentUser() actor: RequestUser) {
    if (!actor?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    return this.licenses.listAgreementsForCreator(actor.id).map((agreement) => {
      if (!agreement.protectedTransactionId) {
        return agreement;
      }
      const escrow = this.protectedTransactions.getTransaction(agreement.protectedTransactionId);
      return escrow
        ? this.licenses.reconcileEscrowStatus(agreement.id, escrow.status)
        : agreement;
    });
  }

  @Patch(':listingId')
  async updateListing(
    @Param('listingId') listingId: string,
    @Body() body: { priceNgn?: number; rightsCleared?: boolean; active?: boolean },
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertListingOwner(listingId, actor);
    if (body.rightsCleared) {
      await this.consent.requireConsent(actor.id as string, [CONTENT_LICENSING_CONSENT]);
    }
    return this.licenses.updateListing(listingId, body);
  }

  // Withdraw licensing rights for a SINGLE asset (takedown of that content
  // specifically): pulls every listing for it out of the catalog and revokes
  // every active agreement (refundRequired flags any settled money for a
  // reversal through the escrow dispute rails). Does not touch the creator's
  // overall consent grant — see revokeAllLicensing for that.
  @Post('assets/:assetId/revoke')
  revokeAsset(
    @Param('assetId') assetId: string,
    @Body() body: { reason?: string },
    @CurrentUser() actor: RequestUser,
  ) {
    if (!actor?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    const owns = this.licenses.listListingsByCreator(actor.id).some((l) => l.assetId === assetId);
    if (!owns && !canManageSecurity(actor.role)) {
      throw new ForbiddenException('You do not own this asset.');
    }
    const revoked = this.licenses.revokeAgreementsForAsset(
      assetId,
      body?.reason || 'asset licensing withdrawn',
      actor.id,
    );
    return { assetId, revokedAgreements: revoked };
  }

  // Withdraw the creator's blanket licensing consent: revokes the consent grant
  // (blocking any future rightsCleared listing) AND cascades to every asset the
  // creator has listed, revoking every active agreement across all of them.
  @Post('consent/revoke')
  async revokeAllLicensing(@CurrentUser() actor: RequestUser) {
    if (!actor?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    await this.consent.revoke(actor.id, CONTENT_LICENSING_CONSENT).catch(() => undefined);
    const assetIds = new Set(
      this.licenses.listListingsByCreator(actor.id).map((l) => l.assetId),
    );
    const revoked = [...assetIds].flatMap((assetId) =>
      this.licenses.revokeAgreementsForAsset(
        assetId,
        'creator withdrew all licensing consent',
        actor.id,
      ),
    );
    return { revokedAgreements: revoked };
  }

  // --- discovery ---

  @Get('catalog')
  catalog() {
    return this.licenses.catalog();
  }

  // --- licensee (institution): purchase & manage agreements ---

  // A signed-in member of the licensee org buys a license; payment opens over the
  // escrow rails (entityType content_license). The org's owner is the payer.
  @Post(':listingId/purchase')
  async purchase(
    @Param('listingId') listingId: string,
    @Body()
    body: {
      organizationId: string;
      reference: string;
      email?: string;
      callbackUrl?: string;
      provider?: string;
    },
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertOrgMember(body?.organizationId, actor);
    const org = this.organizations.getOrganization(body.organizationId);

    const agreement = this.licenses.createAgreement({
      listingId,
      licenseeOrgId: body.organizationId,
      reference: body.reference,
    });

    const checkout = await this.protectedTransactions.checkout({
      buyerId: org.ownerUserId,
      amount: agreement.amountNgn,
      recipientId: agreement.creatorId,
      recipientType: 'professional',
      entityType: 'content_license',
      entityId: agreement.id,
      purpose: 'other',
      protectionPreference: 'escrow',
      email: body?.email,
      callbackUrl: body?.callbackUrl,
      provider: body?.provider,
      metadata: {
        listingId,
        assetId: agreement.assetId,
        creatorId: agreement.creatorId,
        licenseeOrgId: body.organizationId,
        licenseReference: agreement.reference,
      },
    });

    const escrow = (checkout as { transaction?: { id: string; protectedReference: string; escrowFeeAmount: number } })
      .transaction;
    const linked = escrow
      ? this.licenses.attachEscrow(agreement.id, {
          protectedTransactionId: escrow.id,
          protectedReference: escrow.protectedReference,
          escrowFeeAmount: escrow.escrowFeeAmount,
        })
      : agreement;

    return { agreement: linked, checkout };
  }

  @Get('agreements')
  listAgreements(
    @Query('organizationId') organizationId: string,
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertOrgMember(organizationId, actor);
    // Reconcile each escrow-backed agreement against the protected-transaction so
    // the licensee sees paid/granted status without a manual step.
    return this.licenses.listAgreementsForLicensee(organizationId).map((agreement) => {
      if (!agreement.protectedTransactionId) {
        return agreement;
      }
      const escrow = this.protectedTransactions.getTransaction(agreement.protectedTransactionId);
      return escrow
        ? this.licenses.reconcileEscrowStatus(agreement.id, escrow.status)
        : agreement;
    });
  }

  private assertListingOwner(listingId: string, actor: RequestUser): void {
    if (!actor?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    const listing = this.licenses
      .listListingsByCreator(actor.id)
      .find((l) => l.id === listingId);
    if (!listing && !canManageSecurity(actor.role)) {
      throw new ForbiddenException('You do not own this listing.');
    }
  }

  private assertOrgMember(orgId: string, actor: RequestUser): void {
    if (!actor?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    if (!orgId) {
      throw new ForbiddenException('An organization is required.');
    }
    if (canManageSecurity(actor.role)) {
      return;
    }
    const org = this.organizations.getOrganization(orgId);
    const isMember =
      org.ownerUserId === actor.id ||
      this.organizations.listMembers(orgId).some((m) => m.userId === actor.id);
    if (!isMember) {
      throw new ForbiddenException('You are not a member of this organization.');
    }
  }
}
