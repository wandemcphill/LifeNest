import { IsNumber, IsObject, IsOptional, IsString } from 'class-validator';

export class BookConsultationDto {
  @IsOptional()
  @IsString()
  patientId?: string;

  @IsOptional()
  @IsString()
  professionalId?: string;

  @IsOptional()
  @IsString()
  scheduledFor?: string;

  @IsOptional()
  @IsString()
  startsAt?: string;

  @IsOptional()
  @IsNumber()
  durationMinutes?: number;

  @IsOptional()
  @IsString()
  mode?: string;

  @IsOptional()
  @IsString()
  deliveryType?: string;

  @IsOptional()
  @IsString()
  urgency?: string;

  @IsOptional()
  @IsString()
  serviceOfferingId?: string;

  @IsOptional()
  @IsString()
  holdId?: string;

  @IsOptional()
  @IsObject()
  homeVisitAddress?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsNumber()
  amount?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsObject()
  protectedCheckout?: Record<string, unknown> | null;

  @IsOptional()
  @IsObject()
  protectedCheckoutMetadata?: Record<string, unknown> | null;
}
