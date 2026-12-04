import {Metadata} from 'next'
import {getTranslations, setRequestLocale} from 'next-intl/server'
import {Suspense} from 'react'

import {
  canManageCurrentPermissionsDal,
  getPermissionMatrixDal,
} from '@/app/dal/action-permission-dal'
import {requireCurrentTenantDal} from '@/app/dal/tenant-dal'
import {BureauAccessDenied} from '@/components/features/association/bureau-access-denied'
import {PermissionMatrixForm} from '@/components/features/permissions/permission-matrix-form'
import {PermissionMatrixSkeleton} from '@/components/features/permissions/permission-matrix-skeleton'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'

import {savePermissionMatrixAction} from './actions'

const DENIED_BACK_HREF = '/bureau/pages'

export async function generateMetadata({
  params,
}: {
  params: Promise<{locale: string}>
}): Promise<Metadata> {
  const {locale} = await params
  setRequestLocale(locale)
  const t = await getTranslations({locale, namespace: 'BureauPermissionsPage'})

  return {title: t('metadata.title')}
}

/**
 * Page « Droits par role » (s37b, planches A a H). Le controle d'acces est
 * repete ici : une navigation cliente ne rejoue pas le layout. Sans
 * `association.permissions.manage`, le refus H, sans aucune donnee de
 * matrice ; la garde vit aussi dans le service (lecture et enregistrement).
 */
export default async function BureauPermissionsPage({
  params,
}: {
  params: Promise<{locale: string}>
}) {
  const {locale} = await params
  setRequestLocale(locale)

  const [allowed, t] = await Promise.all([
    canManageCurrentPermissionsDal(),
    getTranslations('BureauPermissionsPage'),
  ])

  if (!allowed) {
    return (
      <BureauAccessDenied
        namespace="BureauPermissionsPage.denied"
        backHref={DENIED_BACK_HREF}
      />
    )
  }

  const strong = (chunks: React.ReactNode) => <strong>{chunks}</strong>

  return (
    <div className="flex w-full max-w-[1040px] flex-col gap-8 px-4 pt-6 pb-12 sm:px-8 sm:pt-8">
      <div className="flex flex-col gap-3">
        <Breadcrumb>
          <BreadcrumbList className="text-[15px]">
            <BreadcrumbItem>{t('breadcrumb.association')}</BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{t('breadcrumb.permissions')}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <h1 className="font-serif text-[34px] leading-tight font-semibold text-pretty">
          {t('title')}
        </h1>
        <p className="text-muted-foreground max-w-[68ch] text-[17px]">
          {t('intro')}
        </p>
        <ul className="text-foreground flex max-w-[68ch] list-disc flex-col gap-1 pl-5 text-base">
          <li>{t.rich('legend.owner', {strong})}</li>
          <li>{t.rich('legend.member', {strong})}</li>
          <li>{t('legend.platform')}</li>
        </ul>
      </div>

      <Suspense fallback={<PermissionMatrixSkeleton />}>
        <PermissionMatrixSection />
      </Suspense>
    </div>
  )
}

async function PermissionMatrixSection() {
  const tenant = await requireCurrentTenantDal()
  const view = await getPermissionMatrixDal(tenant.id)

  return (
    <PermissionMatrixForm
      groups={view.groups}
      viewerRole={view.viewerRole}
      saveAction={savePermissionMatrixAction}
    />
  )
}
