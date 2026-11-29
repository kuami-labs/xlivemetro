import { ArgumentsHost, Catch } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';

/**
 * Une erreur ne se met jamais en cache : sans ce filtre, `@Header('Cache-Control', …)` des
 * routes du référentiel s'appliquait aussi aux 404 et 500, et un navigateur gardait une
 * panne passagère pendant une heure (carte sans lignes).
 */
@Catch()
export class NoStoreErrorsFilter extends BaseExceptionFilter {
  override catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (!res.headersSent) res.setHeader('Cache-Control', 'no-store');
    super.catch(exception, host);
  }
}
