import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import {
  CurrentUser,
  type RequestUser,
} from '../../common/auth/current-user.decorator';
import { StorageService } from './storage.service';

@Controller('storage')
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Post('upload-url')
  requestUploadUrl(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.storage.requestUploadUrl({
      assetType: body.assetType,
      ownerId: currentUser?.id ?? body.ownerId,
      sha256: body.sha256,
      mimeType: body.mimeType,
      sizeBytes: body.sizeBytes,
      filename: body.filename,
      visibility: body.visibility,
      metadata: body.metadata,
      expiresInSeconds: body.expiresInSeconds,
    });
  }

  @Post('complete')
  completeUpload(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.storage.completeUpload({
      assetId: body.assetId,
      ownerId: currentUser?.id ?? body.ownerId,
      bucket: body.bucket,
      objectKey: body.objectKey,
      sha256: body.sha256,
      mimeType: body.mimeType,
      sizeBytes: body.sizeBytes,
      filename: body.filename,
      metadata: body.metadata,
    });
  }

  @Get('download-url')
  getDownloadUrl(@Query() query: any, @CurrentUser() currentUser?: RequestUser) {
    return this.storage.getDownloadUrl({
      assetId: query.assetId,
      ownerId: currentUser?.id ?? query.ownerId,
      bucket: query.bucket,
      objectKey: query.objectKey,
      visibility: query.visibility,
      expiresInSeconds: query.expiresInSeconds
        ? Number(query.expiresInSeconds)
        : undefined,
    });
  }

  @Get('playback-url')
  getPlaybackUrl(@Query() query: any, @CurrentUser() currentUser?: RequestUser) {
    return this.storage.getPlaybackUrl({
      assetId: query.assetId,
      ownerId: currentUser?.id ?? query.ownerId,
      bucket: query.bucket,
      objectKey: query.objectKey,
      expiresInSeconds: query.expiresInSeconds
        ? Number(query.expiresInSeconds)
        : undefined,
    });
  }

  @Post('scan')
  runScan(@Body() body: any) {
    return this.storage.runScan({
      assetId: body.assetId,
      bucket: body.bucket,
      objectKey: body.objectKey,
      scanner: body.scanner,
      clean: body.clean,
      reason: body.reason,
    });
  }

  @Post('transcode')
  persistTranscodeManifest(@Body() body: any) {
    return this.storage.persistTranscodeManifest({
      assetId: body.assetId,
      bucket: body.bucket,
      objectKey: body.objectKey,
      qualities: body.qualities,
      moderationStatus: body.moderationStatus,
    });
  }

  @Post('quarantine')
  quarantineAsset(@Body() body: any) {
    return this.storage.quarantineAsset({
      assetId: body.assetId,
      bucket: body.bucket,
      objectKey: body.objectKey,
      reason: body.reason,
    });
  }

  @Post('delete')
  deleteAsset(@Body() body: any) {
    return this.storage.deleteAsset({
      assetId: body.assetId,
      bucket: body.bucket,
      objectKey: body.objectKey,
      reason: body.reason,
    });
  }

  @Public()
  @Put('local/upload/:token')
  async uploadLocalObject(@Param('token') token: string, @Req() request: any) {
    const bytes = await this.readRequestBody(request);
    return this.storage.writeLocalObject(token, bytes);
  }

  @Public()
  @Get('local/download/:token')
  @Header('Cache-Control', 'private, max-age=60')
  async downloadLocalObject(
    @Param('token') token: string,
    @Res() response: any,
  ) {
    const object = await this.storage.readLocalObject(token);
    response.setHeader('Content-Type', object.contentType);
    response.setHeader('Content-Length', `${object.sizeBytes}`);
    response.send(object.bytes);
  }

  private async readRequestBody(request: any): Promise<Buffer> {
    if (Buffer.isBuffer(request.rawBody)) {
      return request.rawBody;
    }
    if (Buffer.isBuffer(request.body)) {
      return request.body;
    }
    if (typeof request.body === 'string') {
      return Buffer.from(request.body);
    }
    if (
      request.body &&
      typeof request.body === 'object' &&
      Object.keys(request.body).length > 0
    ) {
      return Buffer.from(JSON.stringify(request.body));
    }

    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer | string) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      request.on('end', () => resolve(Buffer.concat(chunks)));
      request.on('error', reject);
    });
  }
}
