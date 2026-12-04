import {Card, CardContent, CardHeader} from '@/components/ui/card'
import {Skeleton} from '@/components/ui/skeleton'

const SKELETON_CARDS = 3
const SKELETON_ROWS = 3

/**
 * Chargement de la matrice (planche F) : le titre et la legende sont deja
 * rendus par la page ; ici, trois lignes par carte, sans bouton.
 */
export function PermissionMatrixSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      {Array.from({length: SKELETON_CARDS}, (_, card) => (
        <Card
          key={card}
          className="gap-4 px-4 py-4 shadow-none sm:px-6 sm:py-6"
        >
          <CardHeader className="px-0">
            <Skeleton className="h-6 w-40" />
          </CardHeader>
          <CardContent className="flex flex-col gap-3 px-0">
            {Array.from({length: SKELETON_ROWS}, (_, row) => (
              <Skeleton key={row} className="h-14 w-full" />
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
