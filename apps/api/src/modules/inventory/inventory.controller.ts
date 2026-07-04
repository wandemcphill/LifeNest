import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrganizationService } from '../organizations/organization.service';
import { InventoryMovementKind, InventoryService } from './inventory.service';

@UseGuards(JwtAuthGuard)
@Controller('organizations/:orgId/inventory')
export class InventoryController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly organizations: OrganizationService,
  ) {}

  @Post()
  createItem(
    @Param('orgId') orgId: string,
    @Body()
    body: {
      name: string;
      sku?: string;
      unitPriceNgn: number;
      branchId?: string;
      prescriptionRequired?: boolean;
      lowStockThreshold?: number;
      expiresAt?: string;
      initialStock?: number;
    },
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertInventoryAccess(orgId, actor);
    return this.inventory.createItem({ ...body, organizationId: orgId });
  }

  @Get()
  list(@Param('orgId') orgId: string, @CurrentUser() actor: RequestUser) {
    this.assertInventoryAccess(orgId, actor);
    return this.inventory.listItems(orgId);
  }

  @Get('alerts')
  alerts(@Param('orgId') orgId: string, @CurrentUser() actor: RequestUser) {
    this.assertInventoryAccess(orgId, actor);
    return this.inventory.getAlerts(orgId);
  }

  @Post(':itemId/movements')
  recordMovement(
    @Param('orgId') orgId: string,
    @Param('itemId') itemId: string,
    @Body()
    body: { kind: InventoryMovementKind; quantityDelta: number; reference: string },
    @CurrentUser() actor: RequestUser,
  ) {
    this.assertInventoryAccess(orgId, actor);
    return this.inventory.recordMovement(itemId, {
      kind: body?.kind,
      quantityDelta: Number(body?.quantityDelta),
      reference: body?.reference,
      actorId: actor.id,
    });
  }

  private assertInventoryAccess(orgId: string, actor: RequestUser): void {
    if (!actor?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    // Inventory requires the plan capability (Starter+).
    this.organizations.assertCapability(orgId, 'inventory');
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
