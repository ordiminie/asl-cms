import {Suspense} from 'react'
import {describe, expect, it, vi} from 'vitest'

import {act, render, screen, within} from '@/__tests__/customRender'
import type {MyClassifiedAdsSummaryDTO} from '@/services/types/domain/classified-ad-types'
import type {MyDataCopyDTO} from '@/services/types/domain/member-data-copy-types'
import type {MyMemberDocumentDTO} from '@/services/types/domain/member-document-types'
import type {
  MyContactDTO,
  MyInvoicesDTO,
  MyLandDTO,
  MyLandsDTO,
  MyWaterConsumptionDTO,
} from '@/services/types/domain/member-space-types'
import type {SharedDocumentDTO} from '@/services/types/domain/shared-document-types'

import {MemberSpace, MemberSpaceLoading} from './member-space'

const CONTACT: MyContactDTO = {
  phone: null,
  homeAddressLine: null,
  homeAddressComplement: null,
  homePostalCode: null,
  homeCity: null,
  landCount: 1,
  divergent: false,
  groups: [],
}

/** Un seul terrain : le cas de s12d. */
const oneLand = (land: MyLandDTO): MyLandsDTO => ({
  accountName: 'Lucie Fictive',
  lands: [land],
})

/** `use()` deroule les promesses : le rendu se termine dans un `act` async. */
const renderSpace = async (
  lands: MyLandsDTO,
  /** `null` : un compte sans fiche, la lecture ne rend rien. */
  invoices: MyInvoicesDTO | null = {
    landCount: 1,
    invoices: [],
    syncedFromPennylane: false,
    syncedAt: null,
    lastSyncFailed: false,
    unlinked: false,
  },
  options: {
    documents?: SharedDocumentDTO[]
    /** « Mes documents » (s32) ; `null` : la lecture ne rend rien. */
    memberDocuments?: MyMemberDocumentDTO[] | null
    /** Sans fiche : la lecture des coordonnees ne rend rien (C5). */
    withoutProfile?: boolean
    /** « Ma consommation d'eau » (s18). */
    waterConsumption?: MyWaterConsumptionDTO
    /**
     * « Petites annonces » (s35a) ; absente, la lecture ne rend rien (module
     * inactif, ADR 081).
     */
    classifiedAds?: MyClassifiedAdsSummaryDTO
    /**
     * « Copie de mes données » (s40) ; absente, la lecture ne rend rien
     * (compte sans espace membre).
     */
    dataCopy?: MyDataCopyDTO
  } = {}
) => {
  const parcelsPromise = Promise.resolve(lands)
  const contactPromise = Promise.resolve(
    options.withoutProfile
      ? undefined
      : {...CONTACT, landCount: lands.lands.length}
  )
  await act(async () => {
    render(
      <Suspense fallback={null}>
        <MemberSpace
          landsPromise={parcelsPromise}
          contactPromise={contactPromise}
          contactAction={vi.fn()}
          emailsPromise={Promise.resolve(undefined)}
          emailActions={{
            addEmailAction: vi.fn(),
            updateEmailAction: vi.fn(),
            correctEmailAction: vi.fn(),
            cancelEmailAction: vi.fn(),
          }}
          reportsPromise={Promise.resolve([])}
          reportSent={false}
          invoicesPromise={Promise.resolve(invoices ?? undefined)}
          openInvoicePdfAction={vi.fn()}
          waterConsumptionPromise={Promise.resolve(
            options.waterConsumption ?? {
              status: 'ready',
              landCount: 1,
              hasAnyReading: false,
              meters: [],
            }
          )}
          sharedDocumentsPromise={Promise.resolve(options.documents ?? [])}
          memberDocumentsPromise={Promise.resolve(
            options.memberDocuments === null
              ? undefined
              : (options.memberDocuments ?? [])
          )}
          classifiedAdsPromise={Promise.resolve(options.classifiedAds)}
          dataCopyPromise={Promise.resolve(options.dataCopy)}
          dataCopyActions={{requestAction: vi.fn(), retryAction: vi.fn()}}
        />
      </Suspense>
    )
  })
}

describe('MemberSpace — parcelle importée (s13, date sentinelle)', () => {
  it('écrit « avant l’import » à la place de la date sentinelle', async () => {
    await renderSpace(
      oneLand({
        name: 'Lucie Fictive',
        current: [
          {number: 'ZZ 101', startsOn: '1900-01-01', meterNumber: null},
        ],
        former: [],
      })
    )

    expect(
      await screen.findByText('Propriétaire depuis avant l’import')
    ).toBeInTheDocument()
    expect(screen.queryByText(/1900/)).toBeNull()
  })

  it('écrit la date pour toute autre valeur', async () => {
    await renderSpace(
      oneLand({
        name: 'Lucie Fictive',
        current: [
          {number: 'ZZ 101', startsOn: '2009-09-11', meterNumber: null},
        ],
        former: [],
      })
    )

    expect(
      await screen.findByText(/Propriétaire depuis le .*2009/)
    ).toBeInTheDocument()
  })
})

const myLands = () => screen.getByRole('region', {name: 'Mes terrains'})

/** Bernard Lefevre, trois fiches (design s53). */
const THREE_LANDS: MyLandsDTO = {
  accountName: 'Bernard Lefèvre',
  lands: [
    {
      name: 'Bernard Lefèvre',
      current: [{number: '12', startsOn: '1998-02-03', meterNumber: '0045821'}],
      former: [],
    },
    {
      name: 'Bernard Lefèvre',
      current: [{number: '27', startsOn: '2004-06-01', meterNumber: '0051207'}],
      former: [],
    },
    {
      name: 'SCI Les Pins',
      current: [{number: '31', startsOn: '2011-04-02', meterNumber: null}],
      former: [{number: '8', startsOn: '2001-01-01', endsOn: '2010-01-01'}],
    },
  ],
}

describe('MemberSpace — « Mes terrains » (s53, écran 1)', () => {
  it('1b : un seul terrain garde l’écran de s12d, plus le compteur', async () => {
    await renderSpace(
      oneLand({
        name: 'Lucie Moreau',
        current: [
          {number: '21', startsOn: '2011-04-02', meterNumber: '0045821'},
        ],
        former: [],
      })
    )

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Bonjour Lucie Moreau',
      })
    ).toBeInTheDocument()
    expect(screen.getByText('· Parcelle 21')).toBeInTheDocument()
    expect(myLands()).toHaveTextContent('Compteur 0045821')
    expect(myLands()).toHaveTextContent('Une erreur ? Écrivez au bureau.')
    expect(myLands()).not.toHaveTextContent('terrains sont réunis')
    expect(myLands()).not.toHaveTextContent('Au nom de')
  })

  it('1a : trois terrains, un groupe par fiche, au nom du compte', async () => {
    await renderSpace(THREE_LANDS)

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Bonjour Bernard Lefèvre',
      })
    ).toBeInTheDocument()
    expect(
      screen.getByText('· 3 terrains · Parcelles 12, 27 et 31')
    ).toBeInTheDocument()
    expect(myLands()).toHaveTextContent(
      'Vos 3 terrains sont réunis ici : vous vous connectez une seule fois.'
    )
    const groups = within(myLands()).getAllByTestId('my-land')
    expect(groups).toHaveLength(3)
    expect(groups[0]).toHaveTextContent('Parcelle 12')
    expect(groups[0]).toHaveTextContent('Au nom de Bernard Lefèvre')
    expect(groups[0]).toHaveTextContent('Compteur 0045821')
    expect(groups[2]).toHaveTextContent('Au nom de SCI Les Pins')
    expect(groups[2]).toHaveTextContent('Compteur non renseigné')
    expect(
      within(groups[2]).getByRole('heading', {
        level: 3,
        name: 'Anciennes parcelles',
      })
    ).toBeInTheDocument()
    expect(within(groups[0]).queryByText('Anciennes parcelles')).toBeNull()
    expect(myLands()).toHaveTextContent(
      'Un terrain manque, ou n’est pas à vous ? Écrivez au bureau.'
    )
  })

  it('titre « Ancienne parcelle 8 » un terrain sans parcelle actuelle, et dit depuis quand', async () => {
    await renderSpace({
      accountName: 'Bernard Lefèvre',
      lands: [
        THREE_LANDS.lands[0],
        {
          name: 'SCI Les Pins',
          current: [],
          former: [{number: '8', startsOn: '2001-01-01', endsOn: '2010-01-01'}],
        },
      ],
    })

    const groups = await screen.findAllByTestId('my-land')
    expect(groups[1]).toHaveTextContent('Ancienne parcelle 8')
    expect(groups[1]).toHaveTextContent(
      /Vous n’êtes plus propriétaire d’une parcelle du domaine depuis le/
    )
  })

  it('n’écrit aucun identifiant de fiche dans un lien', async () => {
    await renderSpace(THREE_LANDS)
    await screen.findAllByTestId('my-land')

    for (const link of within(myLands()).getAllByRole('link')) {
      expect(link).toHaveAttribute('href', '/contact')
    }
  })

  it('1c : chargement, trois lignes en attente, sans marqueur', () => {
    render(<MemberSpaceLoading name="Bernard Lefèvre" />)

    const region = screen.getByRole('region', {name: 'Mes terrains'})
    expect(region).toHaveAttribute('aria-busy', 'true')
    expect(region.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(3)
    expect(screen.queryByText('Espace personnel')).toBeNull()
  })
})

describe('MemberSpace — « Mes coordonnées » (s55)', () => {
  it('nomme l’adresse du membre « Adresse de domicile », sans terrain', async () => {
    await renderSpace(
      oneLand({
        name: 'Lucie Moreau',
        current: [{number: '21', startsOn: '2011-04-02', meterNumber: null}],
        former: [],
      })
    )

    const card = await screen.findByRole('region', {name: 'Mes coordonnées'})
    expect(card).toHaveTextContent('Adresse de domicile')
    expect(card).toHaveTextContent(
      'L’association vous écrit par courrier à votre adresse de domicile.'
    )
    expect(card).not.toHaveTextContent('Adresse postale')
    expect(card).not.toHaveTextContent('Adresse du terrain')
  })
})

describe('MemberSpace — « Mes factures » (s19, écran 1)', () => {
  const INVOICES: MyInvoicesDTO = {
    landCount: 3,
    syncedFromPennylane: false,
    syncedAt: null,
    lastSyncFailed: false,
    unlinked: false,
    invoices: [
      {
        issuedOn: '2026-03-15',
        subject: 'Cotisation et eau 2026',
        parcelNumbers: ['31'],
        meterNumber: null,
        holderName: 'SCI Les Pins',
        amountCents: 41250,
        dueOn: '2026-04-15',
        status: 'Relance 1',
        statusLabel: 'Relance 1',
        statusClass: 'unpaid',
        hasPdf: false,
        pdfRef: null,
        payment: null,
      },
    ],
  }

  it('critère 10 : rend les factures reçues, quel que soit le fournisseur, juste après « Mes terrains »', async () => {
    await renderSpace(THREE_LANDS, INVOICES)

    const invoices = await screen.findByRole('region', {name: 'Mes factures'})
    expect(within(invoices).getAllByText('Relance 1').length).toBeGreaterThan(0)
    const contact = screen.getByRole('region', {name: 'Mes coordonnées'})
    const follows = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(myLands(), invoices)).toBe(true)
    expect(follows(invoices, contact)).toBe(true)
  })

  it('un compte sans fiche : la carte n’est pas rendue', async () => {
    await renderSpace(THREE_LANDS, null)

    expect(screen.queryByRole('region', {name: 'Mes factures'})).toBeNull()
  })
})

describe('MemberSpace — « Documents de l’association » (s31, écran 1)', () => {
  const DOCUMENTS: SharedDocumentDTO[] = [
    {
      id: '33333333-3333-4333-8333-333333333333',
      title: 'Statuts de l’ASL',
      categoryName: 'Statuts',
      fileBytes: 620 * 1024,
      createdAt: new Date('2026-01-10T10:00:00Z'),
    },
  ]
  const documentsCard = () =>
    screen.findByRole('region', {name: 'Documents de l’association'})
  const follows = (a: Element, b: Element) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  it('avec parcelles : la carte suit « Mes factures »', async () => {
    await renderSpace(THREE_LANDS, undefined, {documents: DOCUMENTS})

    const card = await documentsCard()
    const invoices = screen.getByRole('region', {name: 'Mes factures'})
    const contact = screen.getByRole('region', {name: 'Mes coordonnées'})
    expect(follows(invoices, card)).toBe(true)
    expect(follows(card, contact)).toBe(true)
    expect(within(card).getByText('Statuts de l’ASL')).toBeInTheDocument()
  })

  it('sans parcelle : la carte suit « Mes coordonnées »', async () => {
    await renderSpace({accountName: 'Lucie', lands: []}, undefined, {
      documents: DOCUMENTS,
    })

    const card = await documentsCard()
    const contact = screen.getByRole('region', {name: 'Mes coordonnées'})
    expect(follows(contact, card)).toBe(true)
  })

  it('sans fiche (compte du bureau, par exemple) : la carte est rendue sous le titre', async () => {
    await renderSpace({accountName: 'Lucie', lands: []}, null, {
      documents: DOCUMENTS,
      withoutProfile: true,
    })

    const card = await documentsCard()
    expect(within(card).getByText('Statuts de l’ASL')).toBeInTheDocument()
    expect(screen.queryByRole('region', {name: 'Mes coordonnées'})).toBeNull()
  })

  it('aucun lien de la page ne pointe vers un chemin de stockage', async () => {
    await renderSpace(THREE_LANDS, undefined, {documents: DOCUMENTS})
    await documentsCard()

    const hrefs = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('href') ?? '')
    expect(hrefs.some((href) => href.includes('shared-documents/'))).toBe(false)
  })
})

describe('MemberSpace — « Mes documents » (s32, écran 1)', () => {
  const MEMBER_DOCUMENTS: MyMemberDocumentDTO[] = [
    {
      id: '55555555-5555-4555-8555-555555555555',
      title: 'Facture 2026',
      categoryName: 'Facture',
      documentDate: '2026-03-15',
      fileBytes: 310 * 1024,
      parcelNumbers: ['61'],
      meterNumber: null,
      holderName: null,
    },
  ]
  const myDocuments = () => screen.findByRole('region', {name: 'Mes documents'})
  const follows = (a: Element, b: Element) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  it('avec parcelles : après « Mes factures », avant « Documents de l’association », pour les trois terrains', async () => {
    await renderSpace(THREE_LANDS, undefined, {
      memberDocuments: MEMBER_DOCUMENTS,
    })

    const card = await myDocuments()
    const invoices = screen.getByRole('region', {name: 'Mes factures'})
    const shared = screen.getByRole('region', {
      name: 'Documents de l’association',
    })
    expect(follows(invoices, card)).toBe(true)
    expect(follows(card, shared)).toBe(true)
    expect(card).toHaveTextContent('pour vos 3 terrains')
    expect(within(card).getByText('Facture 2026')).toBeInTheDocument()
  })

  it('sans parcelle : la carte est rendue, avant « Documents de l’association »', async () => {
    await renderSpace({accountName: 'Lucie', lands: []}, undefined, {
      memberDocuments: MEMBER_DOCUMENTS,
    })

    const card = await myDocuments()
    const shared = screen.getByRole('region', {
      name: 'Documents de l’association',
    })
    expect(follows(card, shared)).toBe(true)
  })

  it('sans fiche : pas de dossier, pas de carte', async () => {
    await renderSpace({accountName: 'Lucie', lands: []}, null, {
      memberDocuments: MEMBER_DOCUMENTS,
      withoutProfile: true,
    })

    await screen.findByRole('region', {name: 'Documents de l’association'})
    expect(screen.queryByRole('region', {name: 'Mes documents'})).toBeNull()
  })

  it('la lecture ne rend rien : la carte n’est pas rendue, le reste de l’espace oui', async () => {
    await renderSpace(THREE_LANDS, undefined, {memberDocuments: null})

    await screen.findByRole('region', {name: 'Mes factures'})
    expect(screen.queryByRole('region', {name: 'Mes documents'})).toBeNull()
  })
})

describe('MemberSpace — « Ma consommation d’eau » (s18, écran 1)', () => {
  const WATER = 'Ma consommation d’eau'
  const follows = (a: Element, b: Element) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
  const CONSUMPTION: MyWaterConsumptionDTO = {
    status: 'ready',
    landCount: 1,
    hasAnyReading: true,
    meters: [
      {
        meterNumber: '00TS000012',
        parcelNumbers: ['12'],
        holderName: null,
        soldOn: null,
        years: [
          {
            year: 2026,
            readings: [
              {
                readOn: '2026-02-03',
                indexValue: 483,
                isEstimated: false,
                consumption: 103,
                since: '2025-08-08',
                regression: false,
              },
            ],
          },
        ],
      },
    ],
  }

  it('avec parcelles : après « Mes terrains », avant « Mes factures »', async () => {
    await renderSpace(THREE_LANDS, undefined, {waterConsumption: CONSUMPTION})

    const water = await screen.findByRole('region', {name: WATER})
    const invoices = screen.getByRole('region', {name: 'Mes factures'})
    expect(follows(myLands(), water)).toBe(true)
    expect(follows(water, invoices)).toBe(true)
    expect(within(water).getAllByText('03/02/2026').length).toBeGreaterThan(0)
  })

  it('sans parcelle : la carte n’est pas rendue', async () => {
    await renderSpace({accountName: 'Lucie', lands: []}, undefined, {
      waterConsumption: CONSUMPTION,
    })

    expect(
      await screen.findByRole('region', {name: 'Mes coordonnées'})
    ).toBeInTheDocument()
    expect(screen.queryByRole('region', {name: WATER})).toBeNull()
  })

  it('sans fiche : la carte n’est pas rendue', async () => {
    await renderSpace({accountName: 'Lucie', lands: []}, null, {
      withoutProfile: true,
      waterConsumption: CONSUMPTION,
    })

    expect(screen.queryByRole('region', {name: WATER})).toBeNull()
  })

  it('une lecture indisponible : l’alerte dans la carte, le reste de l’espace rendu', async () => {
    await renderSpace(THREE_LANDS, undefined, {
      waterConsumption: {status: 'unavailable'},
    })

    const water = await screen.findByRole('region', {name: WATER})
    expect(within(water).getByRole('alert')).toBeInTheDocument()
    expect(
      screen.getByRole('region', {name: 'Mes factures'})
    ).toBeInTheDocument()
  })
})

describe('MemberSpace — « Petites annonces » (s35a, écran A, ADR 081)', () => {
  const card = () => screen.queryByRole('region', {name: 'Petites annonces'})
  const follows = (a: Element, b: Element) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
  const security = () =>
    screen.getByRole('heading', {level: 2, name: 'Sécurité du compte'})
  const question = () =>
    screen.getByRole('region', {name: 'Une question pour le bureau ?'})
  const NO_REJECTION: MyClassifiedAdsSummaryDTO = {hasRejected: false}

  it('avec parcelles : la carte suit « Une question pour le bureau ? », avant la sécurité', async () => {
    await renderSpace(THREE_LANDS, undefined, {classifiedAds: NO_REJECTION})

    await screen.findByRole('region', {name: 'Petites annonces'})
    expect(follows(question(), card() as Element)).toBe(true)
    expect(follows(card() as Element, security())).toBe(true)
    const link = within(card() as HTMLElement).getByRole('link', {
      name: 'Voir les annonces',
    })
    expect(link).toHaveAttribute('href', '/dashboard/annonces')
    expect(link).not.toHaveClass('bg-primary')
    expect(within(card() as HTMLElement).queryByRole('status')).toBeNull()
  })

  it('sans parcelle : la carte est rendue, après la question au bureau', async () => {
    await renderSpace({accountName: 'Lucie', lands: []}, undefined, {
      classifiedAds: NO_REJECTION,
    })

    await screen.findByRole('region', {name: 'Petites annonces'})
    expect(follows(question(), card() as Element)).toBe(true)
  })

  it('sans fiche : jamais de carte', async () => {
    await renderSpace({accountName: 'Lucie', lands: []}, null, {
      classifiedAds: NO_REJECTION,
      withoutProfile: true,
    })

    await screen.findByRole('heading', {level: 1})
    expect(card()).toBeNull()
  })

  const NO_LANDS: MyLandsDTO = {accountName: 'Lucie', lands: []}

  it.each<[string, MyLandsDTO, boolean]>([
    ['avec parcelles', THREE_LANDS, false],
    ['sans parcelle', NO_LANDS, false],
    ['sans fiche', NO_LANDS, true],
  ])(
    'module inactif (promesse vide) %s : ni carte, ni lien, ni entrée vide',
    async (_label, lands, withoutProfile) => {
      await renderSpace(lands, withoutProfile ? null : undefined, {
        withoutProfile,
      })

      await screen.findByRole('heading', {level: 1})
      expect(card()).toBeNull()
      expect(screen.queryByText('Petites annonces')).toBeNull()
      expect(
        screen
          .queryAllByRole('link')
          .some((link) =>
            (link.getAttribute('href') ?? '').includes('/dashboard/annonces')
          )
      ).toBe(false)
    }
  )

  it('prévient l’auteur d’une annonce rejetée, dans la carte', async () => {
    await renderSpace(THREE_LANDS, undefined, {
      classifiedAds: {hasRejected: true},
    })

    await screen.findByRole('region', {name: 'Petites annonces'})
    expect(within(card() as HTMLElement).getByRole('status')).toHaveTextContent(
      'Le bureau a rejeté une de vos annonces. Le motif est écrit dans « Mes annonces » : vous pouvez la corriger et la renvoyer.'
    )
  })
})

describe('MemberSpace — copie de mes données (s40)', () => {
  const DATA_COPY: MyDataCopyDTO = {
    coverage: {
      profiles: [
        {id: 'p1', name: 'Lucie Fictive', parcelNumbers: ['12'], soldOn: null},
      ],
      additionalOn: [],
    },
    copy: null,
  }
  const headings = () =>
    screen.getAllByRole('heading', {level: 2}).map((h) => h.textContent)

  it.each([
    ['complet', THREE_LANDS],
    ['sans parcelle', {accountName: 'Lucie', lands: []}],
  ])(
    'état « %s » : la carte est rendue, juste avant la sécurité du compte',
    async (_label, lands) => {
      await renderSpace(lands as MyLandsDTO, undefined, {dataCopy: DATA_COPY})

      await screen.findByRole('region', {name: 'Copie de mes données'})
      const order = headings()
      expect(order.indexOf('Copie de mes données')).toBe(
        order.indexOf('Sécurité du compte') - 1
      )
    }
  )

  it('sans fiche : aucune carte', async () => {
    await renderSpace({accountName: 'Lucie', lands: []}, null, {
      withoutProfile: true,
      dataCopy: DATA_COPY,
    })

    expect(
      screen.queryByRole('region', {name: 'Copie de mes données'})
    ).toBeNull()
  })

  it('lecture sans résultat : aucune carte', async () => {
    await renderSpace(THREE_LANDS)

    expect(
      screen.queryByRole('region', {name: 'Copie de mes données'})
    ).toBeNull()
  })
})
