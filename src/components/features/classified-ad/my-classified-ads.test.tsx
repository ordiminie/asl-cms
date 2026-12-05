import {describe, expect, it, vi} from 'vitest'

vi.mock('next/navigation', () => ({useRouter: () => ({push: vi.fn()})}))

import {render, screen} from '@/__tests__/customRender'
import type {MyClassifiedAdDTO} from '@/services/types/domain/classified-ad-types'

import {MyClassifiedAds} from './my-classified-ads'

const mine = (
  overrides: Partial<MyClassifiedAdDTO> = {}
): MyClassifiedAdDTO => ({
  id: 'a1',
  categoryId: 'c1',
  categoryName: 'Services',
  categoryDeleted: false,
  title: 'Garde de chats',
  body: 'Texte',
  contactPhone: null,
  contactEmail: 'lucie@example.org',
  status: 'pending',
  rejectionReason: null,
  rejectedAt: null,
  editedByBoard: false,
  submittedAt: new Date('2026-12-01T10:00:00Z'),
  publishedAt: null,
  ...overrides,
})

describe('MyClassifiedAds — la décision du bureau lue par l’auteur (s35b)', () => {
  it('une annonce publiée après un rejet ne montre plus l’ancien motif (choix 8)', () => {
    render(
      <MyClassifiedAds
        ads={[
          mine({
            status: 'published',
            publishedAt: new Date('2026-12-04T10:00:00Z'),
            rejectionReason: 'Merci de préciser le lieu.',
            rejectedAt: new Date('2026-12-02T10:00:00Z'),
            editedByBoard: true,
          }),
        ]}
        sent={false}
        deleteAction={vi.fn()}
      />
    )

    expect(screen.getByText('Publiée')).toBeInTheDocument()
    expect(
      screen.getByText('Publiée après modification par le bureau.')
    ).toBeInTheDocument()
    expect(
      screen.queryByText(/Merci de préciser le lieu/)
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Motif du bureau :')).not.toBeInTheDocument()
  })

  it('une annonce rejetée montre le motif du bureau', () => {
    render(
      <MyClassifiedAds
        ads={[
          mine({
            status: 'rejected',
            rejectionReason: 'Merci de préciser le lieu.',
            rejectedAt: new Date('2026-12-02T10:00:00Z'),
          }),
        ]}
        sent={false}
        deleteAction={vi.fn()}
      />
    )

    expect(screen.getByText(/Merci de préciser le lieu/)).toBeInTheDocument()
  })
})
