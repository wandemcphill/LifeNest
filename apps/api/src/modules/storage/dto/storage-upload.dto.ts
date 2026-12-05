import { IsNumber, IsObject, IsOptional, IsString } from 'class-validator';

export class StorageUploadUrlDto {
  @IsString()
  assetType!: string;

  @IsOptional()
  @IsString()
  ownerId?: string;

  @IsString()
  sha256!: string;

  @IsString()
  mimeType!: string;

  @IsOptional()
  @IsNumber()
  sizeBytes?: number;

  @IsOptional()
  @IsString()
  filename?: string;

  @IsOptional()
  @IsString()
  visibility?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  @IsOptional()
  @IsNumber()
  expiresInSeconds?: number;
}

export class StorageCompleteUploadDto {
  @IsOptional()
  @IsString()
  assetId?: string;

  @IsOptional()
  @IsString()
  ownerId?: string;

  @IsOptional()
  @IsString()
  bucket?: string;

  @IsOptional()
  @IsString()
  objectKey?: string;

  @IsOptional()
  @IsString()
  sha256?: string;

  @IsOptional()
  @IsString()
  mimeType?: string;

  @IsOptional()
  @IsNumber()
  sizeBytes?: number;

  @IsOptional()
  @IsString()
  filename?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
