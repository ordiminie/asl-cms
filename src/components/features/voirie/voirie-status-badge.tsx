import {Badge} from '@/components/ui/badge'

/**
 * Statut d'un chemin ou d'un portail (design s34, manque 1 : « statut
 * administrable »). Les libelles sont administres par l'association : **une
 * seule forme neutre** pour toutes les valeurs (`outline`, texte
 * `foreground`), sans point ni couleur — aucune semantique sur un libelle que
 * le bureau peut renommer.
 */
export function VoirieStatusBadge({name}: {name: string}) {
  return (
    <Badge variant="outline" className="text-foreground">
      {name}
    </Badge>
  )
}
