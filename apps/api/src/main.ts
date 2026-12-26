import './config/load-env';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { RequestLoggingInterceptor } from './common/interceptors/request-logging.interceptor';
import { resolveAllowedCorsOrigins, type AppEnv } from './config/env.validation';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  const configService = app.get<ConfigService<AppEnv, true>>(ConfigService);
  const appName = configService.get('APP_NAME', { infer: true });
  const appVersion = configService.get('APP_VERSION', { infer: true });
  const nodeEnv = configService.get('NODE_ENV', { infer: true });
  const port = configService.get('PORT', { infer: true });
  const apiPrefix = configService.get('API_PREFIX', { infer: true });
  const maxBodyMb = configService.get('MAX_REQUEST_BODY_MB', { infer: true });
  const swaggerEnabled = configService.get('SWAGGER_ENABLED', { infer: true });
  const allowedOrigins = resolveAllowedCorsOrigins({
    BUYER_WEB_URL: configService.get('BUYER_WEB_URL', { infer: true }),
    SELLER_WEB_URL: configService.get('SELLER_WEB_URL', { infer: true }),
    ADMIN_WEB_URL: configService.get('ADMIN_WEB_URL', { infer: true }),
    CORS_ALLOWED_ORIGINS: configService.get('CORS_ALLOWED_ORIGINS', { infer: true }),
  });

  app.use(cookieParser());
  app.useBodyParser('json', {
    limit: `${maxBodyMb}mb`,
    verify: (req: unknown, _res: unknown, buf: Buffer) => {
      // Preserve raw bytes for HMAC webhook signature verification (e.g. Razorpay)
      (req as { rawBody?: Buffer }).rawBody = buf;
    },
  });
  app.useBodyParser('urlencoded', { extended: true, limit: `${maxBodyMb}mb` });

  app.use(
    helmet({
      contentSecurityPolicy: nodeEnv === 'production' ? undefined : false,
    }),
  );

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    exposedHeaders: ['X-Request-ID'],
  });

  app.setGlobalPrefix(apiPrefix);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.useGlobalInterceptors(new RequestLoggingInterceptor());
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.enableShutdownHooks();

  if (swaggerEnabled && nodeEnv !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle(`${appName} API`)
      .setDescription('Central REST API for the Skinfinity multi-vendor marketplace')
      .setVersion(appVersion)
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
    logger.log(`Swagger docs available at http://localhost:${port}/api/docs`);
  }

  await app.listen(port, '0.0.0.0');
  logger.log(`${appName} API running at http://localhost:${port}/${apiPrefix}`);
}

void bootstrap();
