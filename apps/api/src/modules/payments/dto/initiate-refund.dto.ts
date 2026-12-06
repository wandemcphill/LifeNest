import { IsNumber, IsObject, IsOptional, IsString, MinLength } from 'class-validator';

export class InitiateRefundDto {
  @IsString()
  @MinLength(1)
  paymentReference!: string;

  @IsString()
  @MinLength(1)
  idempotencyKey!: string;

  @IsOptional()
  @IsNumber()
  amount?: number;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
