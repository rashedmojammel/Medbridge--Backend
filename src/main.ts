import { ClassSerializerInterceptor, ValidationPipe } from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import compression from 'compression';
import { join } from 'path';
import * as fs from 'fs';
import { AppModule } from './app.module';
import { TransformInterceptor } from './transform.interceptor';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // gzip JSON/list responses — the dashboard endpoints return sizeable arrays.
  app.use(compression());
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  // CORS_ORIGIN can be a single origin or a comma-separated list, e.g.
  //   CORS_ORIGIN=https://medbridgecare.vercel.app,https://medbridgecare-git-main.vercel.app
  // Trailing slashes are stripped because a browser's Origin header never has
  // one — without this an env value like "https://site.vercel.app/" would
  // never match and every cross-origin request would be blocked.
  const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.enableCors({
    origin: (origin, callback) => {
      // No Origin header = same-origin, curl, server-to-server: allow.
      if (!origin) return callback(null, true);
      const requested = origin.replace(/\/+$/, '');
      callback(
        null,
        allowedOrigins.includes('*') || allowedOrigins.includes(requested),
      );
    },
  });

  // Validate every incoming DTO; strip and reject unknown fields
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );


  app.useGlobalInterceptors(
    new ClassSerializerInterceptor(app.get(Reflector)),
    new TransformInterceptor(),
  );
  const uploadsDir = join(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
  // Uploaded files never change once written, so let browsers keep them for a week.
  app.useStaticAssets(uploadsDir, { prefix: '/uploads/', maxAge: '7d' });

  // Swagger API docs (dev)
  const config = new DocumentBuilder()
    .setTitle('Medbridge API')
    .setDescription('Rural Healthcare Consultation Platform (RHCP) backend')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));

  await app.listen(process.env.PORT ?? 3001);
  console.log(`Medbridge API running on http://localhost:${process.env.PORT ?? 3001}`);
}
bootstrap();
