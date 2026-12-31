import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Types } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error-codes';
import { Public, RequirePermissions } from '../../common/decorators/auth-metadata.decorators';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { CurrentUser, JwtAuthGuard, PermissionsGuard, type AuthContext } from '../auth/guards/auth.guards';
import { StorageService } from './services/storage.service';

@ApiTags('Storage')
@Controller()
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Post('files/upload')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Upload and validate a single file to MongoDB GridFS' })
  async uploadSingle(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('category') rawCategory: string,
    @CurrentUser() user: AuthContext,
  ) {
    if (!file) {
      throw new BadRequestException({ code: ERROR_CODES.FILE_CONTENT_INVALID, message: 'No file provided.' });
    }
    const category = this.storageService.assertValidCategory(rawCategory);
    const data = await this.storageService.uploadFile({
      buffer: file.buffer,
      originalFilename: file.originalname,
      category,
      actor: user,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('files/upload-multiple')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('files', 5, { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Upload up to 5 validated files to MongoDB GridFS' })
  async uploadMultiple(
    @UploadedFiles() files: Express.Multer.File[] | undefined,
    @Body('category') rawCategory: string,
    @CurrentUser() user: AuthContext,
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException({ code: ERROR_CODES.FILE_CONTENT_INVALID, message: 'No files provided.' });
    }
    const category = this.storageService.assertValidCategory(rawCategory);
    const results = [];
    for (const file of files) {
      results.push(
        await this.storageService.uploadFile({
          buffer: file.buffer,
          originalFilename: file.originalname,
          category,
          actor: user,
        }),
      );
    }
    return { success: true, data: results };
  }

  @Public()
  @Get('files/public/:fileId')
  @ApiOperation({ summary: 'Stream an approved public image from GridFS' })
  async getPublicFile(@Param('fileId', ParseObjectIdPipe) fileId: Types.ObjectId, @Res() res: Response) {
    const { asset, stream } = await this.storageService.getPublicStream(fileId);
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Length', String(asset.storedSize));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    stream.on('error', () => {
      if (!res.headersSent) res.status(404).end();
    });
    stream.pipe(res);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('files/:fileId/metadata')
  @ApiOperation({ summary: 'Get safe metadata for an authorised file' })
  async getMetadata(@Param('fileId', ParseObjectIdPipe) fileId: Types.ObjectId, @CurrentUser() user: AuthContext) {
    const data = await this.storageService.getMetadata(fileId, user);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('files/:fileId')
  @ApiOperation({ summary: 'Stream a private file to an authorised user' })
  async getPrivateFile(
    @Param('fileId', ParseObjectIdPipe) fileId: Types.ObjectId,
    @CurrentUser() user: AuthContext,
    @Res() res: Response,
  ) {
    const { asset, stream } = await this.storageService.getPrivateStream(fileId, user);
    const safeDownloadName = asset.storedFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Length', String(asset.storedSize));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    stream.on('error', () => {
      if (!res.headersSent) res.status(404).end();
    });
    stream.pipe(res);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Delete('files/:fileId')
  @ApiOperation({ summary: 'Delete an authorised file safely' })
  async deleteFile(@Param('fileId', ParseObjectIdPipe) fileId: Types.ObjectId, @CurrentUser() user: AuthContext) {
    await this.storageService.deleteFile(fileId, user);
    return { success: true, data: { deleted: true } };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('audit.read')
  @Get('admin/storage/usage')
  @ApiOperation({ summary: 'Get MongoDB GridFS storage usage report (Admin)' })
  async getUsage() {
    const data = await this.storageService.getAdminUsageReport();
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('audit.read')
  @Get('admin/storage/files')
  @ApiOperation({ summary: 'List safe file asset metadata (Admin)' })
  async listFiles(@Query('page') page?: string, @Query('limit') limit?: string) {
    const data = await this.storageService.listAdminFiles(Number(page) || 1, Number(limit) || 20);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('settings.manage')
  @Post('admin/storage/cleanup')
  @ApiOperation({ summary: 'Safely inspect or clean up unreferenced GridFS uploads (dryRun defaults to true)' })
  async cleanupOrphans(
    @Body() body?: { olderThanHours?: number; dryRun?: boolean; limit?: number },
  ) {
    const data = await this.storageService.cleanupUnreferencedUploads({
      olderThanHours: body?.olderThanHours,
      dryRun: body?.dryRun ?? true,
      limit: body?.limit,
    });
    return { success: true, data };
  }
}
