import {Readable} from 'node:stream'

import {getCurrentTenantDal} from '@/app/dal/tenant-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {NotFoundError} from '@/services/errors/not-found-error'
import {UnauthenticatedError} from '@/services/errors/unauthenticated-error'
import {ValidationParsedZodError} from '@/services/errors/validation-error'
import {openDataExportArchiveService} from '@/services/facades/data-export-service-facade'

import {emptyResponse} from '../../campaigns/letter-pdf-response'

/**
 * L'archive d'export d'une association (s38, ADR 085 §6), lue **par son
 * identifiant de génération** sous l'association du domaine appelé : aucun
 * chemin ne vient de la requête, l'état est relu en base. `src/proxy.ts` ne
 * garde pas `/api` : la route fait elle-même le contrôle, par le service.
 *
 * Sans session 401 ; **404 pour tout le reste** (non UUID, autre génération,
 * autre association, pas prête, expirée, droit refusé). Corps **en flux**,
 * jamais bufferisé ; jamais de cache ; nom sans donnée nominative.
 */
export async function GET(
  _request: Request,
  {params}: {params: Promise<{id: string}>}
): Promise<Response> {
  const {id} = await params
  const tenant = await getCurrentTenantDal()
  if (!tenant) return emptyResponse(404)

  try {
    const archive = await openDataExportArchiveService(tenant.id, id)
    return new Response(
      Readable.toWeb(archive.stream) as unknown as ReadableStream,
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Type': 'application/zip',
          'Content-Length': String(archive.byteSize),
          'Content-Disposition': `attachment; filename="${archive.fileName}"`,
        },
      }
    )
  } catch (error) {
    if (error instanceof UnauthenticatedError) return emptyResponse(401)
    if (
      error instanceof NotFoundError ||
      error instanceof AuthorizationError ||
      error instanceof ValidationParsedZodError
    ) {
      return emptyResponse(404)
    }
    throw error
  }
}
