import {describe, expect, it, vi} from 'vitest'

import {render, screen, userEvent, waitFor} from '@/__tests__/customRender'
import type {VoiriePlanActionResult} from '@/app/[locale]/(bureau)/bureau/voirie/actions'
import {CONTENT_FILE_MAX_BYTES} from '@/services/types/domain/content-file-types'
import type {BureauVoiriePlanDTO} from '@/services/types/domain/voirie-types'

import {VoiriePlanCard} from './voirie-plan-card'

const CURRENT: BureauVoiriePlanDTO = {
  url: '/api/files/org/voirie/org/plan-old.png',
  format: 'png',
  byteSize: 1_887_437,
  uploadedAt: new Date('2026-12-02T10:00:00Z'),
}
const NEW: BureauVoiriePlanDTO = {
  url: '/api/files/org/voirie/org/plan-new.jpeg',
  format: 'jpeg',
  byteSize: 2_202_009,
  uploadedAt: new Date('2026-12-07T10:00:00Z'),
}

const pngFile = (size = 2048) =>
  new File([new Uint8Array(size)], 'plan-voiries-2027.png', {
    type: 'image/png',
  })

const deferred = () => {
  let settle: (result: VoiriePlanActionResult) => void = () => {}
  const promise = new Promise<VoiriePlanActionResult>((resolve) => {
    settle = resolve
  })
  return {promise, resolve: settle}
}

const renderCard = (
  replaceAction = vi.fn(async (): Promise<VoiriePlanActionResult> => ({
    status: 'replaced',
    plan: NEW,
  })),
  plan: BureauVoiriePlanDTO | null = CURRENT
) => {
  render(
    <VoiriePlanCard
      plan={plan}
      associationName="Rives Vertes"
      replaceAction={replaceAction}
    />
  )
  return replaceAction
}

const choose = (file: File) =>
  userEvent.upload(screen.getByTestId('voirie-plan-input'), file)

describe('VoiriePlanCard — écran D (s34)', () => {
  it('envoi en cours : progression avec le nom du fichier, l aperçu actuel reste visible', async () => {
    const pending = deferred()
    renderCard(vi.fn(() => pending.promise))

    await choose(pngFile())

    expect(
      await screen.findByText('Envoi de plan-voiries-2027.png')
    ).toBeInTheDocument()
    expect(screen.getByRole('button', {name: /Envoi en cours…/})).toBeDisabled()
    expect(
      screen.getByRole('img', {name: 'Plan des voiries de Rives Vertes'})
    ).toHaveAttribute('src', CURRENT.url)

    pending.resolve({status: 'replaced', plan: NEW})
  })

  it('succès : message, nouvel aperçu, nouvelle ligne de date et de poids', async () => {
    const action = renderCard()

    await choose(pngFile())

    expect(
      await screen.findByText(/Plan remplacé\. Le nouveau plan est visible/)
    ).toBeInTheDocument()
    expect(action).toHaveBeenCalledTimes(1)
    expect(
      screen.getByRole('img', {name: 'Plan des voiries de Rives Vertes'})
    ).toHaveAttribute('src', NEW.url)
    expect(
      screen.getByText('Déposé le 07/12/2026 · JPEG · 2,1 Mo')
    ).toBeInTheDocument()
  })

  it('échec rendu par le serveur : alerte dans la carte, le plan actuel reste', async () => {
    renderCard(
      vi.fn(async () => ({
        status: 'error' as const,
        message: "ce n'est pas une image PNG, JPEG ou WebP.",
      }))
    )

    await choose(pngFile())

    expect(
      await screen.findByText(
        "Le plan n'a pas été remplacé : ce n'est pas une image PNG, JPEG ou WebP."
      )
    ).toBeInTheDocument()
    expect(
      screen.getByText('Le plan actuel reste en ligne.')
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', {name: 'Plan des voiries de Rives Vertes'})
    ).toHaveAttribute('src', CURRENT.url)
  })

  it('trop lourd : refusé avant tout envoi, poids et limite écrits', async () => {
    const action = renderCard()

    await choose(pngFile(CONTENT_FILE_MAX_BYTES.image + 2_000_000))

    await waitFor(() =>
      expect(
        screen.getByText(
          "Le plan n'a pas été remplacé : le fichier pèse 6,9 Mo, au-delà de 5 Mo."
        )
      ).toBeInTheDocument()
    )
    expect(action).not.toHaveBeenCalled()
  })

  it('sans plan : le dit, et propose « Déposer le plan »', async () => {
    renderCard(undefined, null)

    expect(
      screen.getByText(
        "Aucun plan déposé. La page publique n'en montre pas tant que vous n'en avez pas déposé un."
      )
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', {name: 'Déposer le plan'})
    ).toBeInTheDocument()
  })
})
