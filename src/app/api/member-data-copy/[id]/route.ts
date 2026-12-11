import {Readable} from 'node:stream'

import {getCurrentTenantDal} from '@/app/dal/tenant-dal'
import {AuthorizationError} from '@/services/errors/authorization-error'
import {NotFoundError} from '@/services/errors/not-found-error'
import {UnauthenticatedError} from '@/services/errors/unauthenticated-error'
import {ValidationParsedZodError} from '@/services/errors/validation-error'
import {openMemberDataCopyArchiveService} from '@/services/facades/member-data-copy-service-facade'

import {emptyResponse} from '../../campaigns/letter-pdf-response'

/**
 * L'archive de la copie des données d'un membre (s40, choix 7), lue **par
 * son identifiant** sous l'association du domaine appelé : aucun chemin ne
 * vient de la requête, l'état est relu en base. `src/proxy.ts` ne garde pas
 * `/api` : la route fait elle-même le contrôle, par le service — copie en
 * ligne au seul demandeur, copie du bureau à `member.data.copy`.
 *
 * Sans session 401 ; **404 pour tout le reste** (non UUID, autre compte,
 * copie du bureau demandée par un membre, autre association, pas prête,
 * expirée). Corps **en flux**, jamais bufferisé ; jamais de cache ; nom sans
 * donnée nominative. Le premier téléchargement en ligne trace la livraison.
 */
export async function GET(
  _request: Request,
  {params}: {params: Promise<{id: string}>}
): Promise<Response> {
  const {id} = await params
  const tenant = await getCurrentTenantDal()
  if (!tenant) return emptyResponse(404)

  try {
    const archive = await openMemberDataCopyArchiveService(tenant.id, id)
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
