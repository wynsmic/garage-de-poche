import type { Car, FunctionalPlan, Operation, ShoppingItem } from '@garage/shared'
import type { Store } from './storage/jsonStore'
import { newId, type ChatRecord, type Db } from './storage/repositories'

/**
 * Données de départ : la Mégane III Estate et le dossier « humidité » déjà étudié.
 * Aucune donnée personnelle de la carte grise n'est reprise (ni titulaire, ni plaque, ni VIN).
 */
export async function seedIfEmpty(store: Store<Db>) {
  const db = await store.read()
  if (db.cars.length) return
  await store.update((data) => {
    const car = megane()
    data.cars.push(car)
    data.chats.push(humidityChat(car.id))
  })
  console.log('Base initialisée avec la Mégane III Estate')
}

export const SEED_DATE = '2026-11-25T10:00:00.000Z'
const T0 = SEED_DATE

function megane(): Car {
  return {
    id: newId(),
    nickname: 'La Mégane',
    make: 'Renault',
    model: 'Mégane III',
    version: 'Estate 1.9 dCi 130 · phase 1',
    body: 'Break',
    engine: '1.9 dCi 130 (F9Q)',
    fuel: 'Gazole',
    powerKw: 96,
    displacementCc: 1870,
    firstRegistration: '2011-07-12',
    mileageKm: 200000,
    typeCode: 'KZ1S06',
    vin: null,
    registrationDoc: null,
    plate: null,
    source: 'registration',
    means: {
      skill: 'intermediaire',
      workspace: 'À préciser (garage ou extérieur)',
      tools: 'Outillage de base',
      notes: 'Contrôle technique à vérifier (échéance probable octobre 2026). Date du dernier changement de distribution inconnue.',
    },
    createdAt: T0,
    updatedAt: T0,
  }
}

function humidityChat(carId: string): ChatRecord {
  const functionalPlan: FunctionalPlan = {
    version: 1,
    updatedAt: T0,
    headline: 'Retrouver un habitacle sec avant tout le reste, sans dépasser 500 €.',
    steps: [
      step('Vérifier CT et courroie de distribution', 'Une échéance dépassée passe avant tout le confort.', 'diy', 'to_check', 'gratuit'),
      step('Trouver d’où vient l’eau', 'Test au tuyau zone par zone : décide de la moitié des achats.', 'diy', 'to_check', 'gratuit'),
      step('Refaire l’étanchéité des portes et du coffre', 'Membranes, clips et joints de feux : la cause probable de l’humidité.', 'diy', 'decided', '40 – 60 €'),
      step('Sécher et assainir l’habitacle', 'Moquettes, mousses, filtre et évaporateur : fin de l’odeur et de la buée.', 'diy', 'decided', '80 €'),
      step('Faire diagnostiquer la clim', 'Une clim vide ne sèche plus l’air. Traceur UV au garage.', 'garage', 'decided', '75 – 100 €'),
      step('Réparer lève-vitre et haut-parleurs', 'Seulement s’il reste du budget après la clim.', 'diy', 'to_check', '45 – 80 €'),
    ],
    openQuestions: [
      'Date du dernier contrôle technique et du dernier changement de distribution ?',
      'Quel lève-vitre est en panne ?',
      'La clim souffle-t-elle encore un peu froid ?',
    ],
  }

  const operations: Operation[] = [
    op(1, 1, 'Vérifications préalables', 'Contrôler CT et historique de distribution', 'Écarter une urgence mécanique ou réglementaire.', 1, 15, 0, [], ['Carnet et factures'], null, 'Courroie > 6 ans : priorité absolue, hors budget.', true),
    op(2, 1, 'Vérifications préalables', 'Protocole de diagnostic des infiltrations', 'Localiser chaque entrée d’eau avant d’acheter.', 1, 120, 0, [], ['Tuyau d’arrosage', 'Lampe', 'Un assistant'], null, 'Ne jamais utiliser de jet haute pression.', true),
    op(3, 2, 'Étanchéité', 'Nettoyer le bac d’auvent et les évacuations', 'Rétablir l’écoulement de l’eau sous le pare-brise.', 1, 30, 0, [], ['Tournevis Torx', 'Seau'], null, 'Clips de grille d’auvent fragiles.', true),
    op(4, 2, 'Étanchéité', 'Recoller les membranes de portes et remplacer les clips', 'Portes étanches, garnitures fixées.', 2, 180, 40.85, ['Clips 7703077476 × 50', 'Cordon de mastic butyle'], ['Kit démonte-garniture', 'Tournevis Torx'], null, 'Casser les supports de clips en tirant trop fort.', true),
    op(5, 2, 'Étanchéité', 'Remplacer les joints de feux arrière', 'Coffre sec.', 1, 60, 15, ['Joints de feux arrière (paire)'], ['Clé à douille 10'], 'Si le test au tuyau montre de l’eau dans le coffre.', 'Mal repositionner le joint.', true),
    op(6, 3, 'Habitacle', 'Sécher et nettoyer moquettes et sièges', 'Supprimer l’humidité résiduelle et l’odeur.', 1, 240, 45, ['Déshumidificateur rechargeable', 'Location injecteur-extracteur'], ['Injecteur-extracteur'], null, 'Remonter la moquette avant séchage complet (48 h).', true),
    op(7, 3, 'Habitacle', 'Filtre d’habitacle et nettoyage de l’évaporateur', 'Air sain, désembuage efficace.', 1, 30, 35.7, ['Filtre habitacle charbon actif Purflux AHC281', 'Mousse nettoyante évaporateur'], [], null, 'Monter le filtre dans le mauvais sens (flèche de flux).', true),
    op(8, 4, 'Climatisation', 'Diagnostic clim au traceur UV', 'Localiser la fuite de gaz.', 3, 60, 90, ['Prestation garage'], [], null, 'Le circuit sous pression ne se manipule pas en DIY.', true),
    op(9, 4, 'Climatisation', 'Réparer la fuite de clim (joint ou raccord)', 'Clim fonctionnelle.', 3, 120, 180, ['Prestation garage'], [], 'Si le diagnostic trouve un joint ou un raccord. Condenseur : arbitrage.', 'Condenseur percé : 200 à 400 €.', false),
    op(10, 5, 'Confort', 'Remplacer le mécanisme de lève-vitre avant gauche', 'Vitre fonctionnelle.', 2, 120, 43.9, ['Mécanisme 807210002R (sans moteur)'], ['Clés Torx', 'Douilles 10'], 'Si le moteur tourne sans faire bouger la vitre.', 'Vitre qui tombe pendant le démontage : la scotcher.', true),
    op(11, 5, 'Confort', 'Remplacer les haut-parleurs qui grésillent', 'Son propre.', 1, 60, 35, ['Paire de HP coaxiaux (13 ou 16,5 cm, à mesurer)'], ['Tournevis'], 'Après test balance/fader.', 'Acheter la mauvaise taille.', true),
  ]

  const shoppingItems: ShoppingItem[] = [
    item(['op-7'], 'part', 'Filtre d’habitacle charbon actif', 'Purflux', 'AHC281', null, 'premium', 'Oscaro', 'https://www.oscaro.com/filtre-dhabitacle-renault-megane-iii-estate-1-9-dci-eco2-131-cv-424-31224-0-gt', 20.7, 'Relevé sur la fiche', 'Listé par Oscaro pour Mégane III Estate 1.9 dCi 131 depuis 08/2009.'),
    item(['op-4'], 'part', 'Clips de garniture de porte × 50', 'Équivalent origine', '7703077476', '7703077476', 'standard', 'Cdiscount', 'https://www.cdiscount.com/auto/r-clips+pour+garniture+de+porte.html', 18.85, 'Relevé sur la page de recherche', 'Référence d’origine Renault des clips de garniture Mégane III.'),
    item(['op-4'], 'tool', 'Kit démonte-garniture plastique', 'Générique', '5 à 10 pièces', null, 'standard', 'Norauto, Carter-Cash', null, 10, 'Estimation', 'Universel.'),
    item(['op-4'], 'consumable', 'Cordon de mastic butyle', 'Au choix', 'Rouleau ou cartouche', null, 'standard', 'Norauto, magasin de bricolage', null, 12, 'Estimation', 'Universel.'),
    item(['op-7'], 'consumable', 'Mousse nettoyante évaporateur', 'Au choix', 'Aérosol avec canule', null, 'standard', 'Norauto, Feu Vert', null, 15, 'Estimation', 'Universel.'),
    item(['op-6'], 'consumable', 'Déshumidificateur rechargeable', 'Au choix', 'Sac silice 1 kg', null, 'standard', 'Norauto', null, 15, 'Estimation', 'Universel.'),
    item(['op-6'], 'service', 'Location injecteur-extracteur 1 jour', 'Kärcher Puzzi ou équivalent', 'Location', null, 'standard', 'Loueur de matériel', null, 30, 'Estimation', 'Sans objet.'),
    item(['op-8'], 'service', 'Diagnostic clim traceur UV', 'Garage', 'Prestation', null, 'standard', 'iDGarages (comparateur)', 'https://www.idgarages.com/fr-fr/prestations/climatisation/fuite-de-la-climatisation-d-une-voiture', 90, 'Fourchette publique 75 – 100 €', 'Demander le rappel Renault avec le numéro de série.'),
    item(['op-10'], 'part', 'Mécanisme de lève-vitre avant gauche', 'Stark', 'SKWR-0420240', '807210002R', 'standard', 'Pièces Auto', 'https://www.piecesauto.fr/stark-8055260.html', 43.9, 'Vu à 43,90 € chez un vendeur pro eBay', 'OE 807210002R listé pour Mégane III Grandtour (Klokkerholm, Autodoc, Stark).'),
    item(['op-5'], 'part', 'Joints de feux arrière (paire)', 'À définir', 'Selon modèle', null, 'standard', 'Oscaro, casse auto', null, 15, 'Estimation', 'À vérifier sur le feu déposé.'),
    item(['op-11'], 'part', 'Paire de haut-parleurs coaxiaux', 'À définir', '13 ou 16,5 cm', null, 'standard', 'Norauto, Son-Vidéo', null, 35, 'Estimation', 'Mesurer le HP d’origine avant achat.'),
  ]

  return {
    id: newId(),
    carId,
    title: 'Humidité, buée, clim et lève-vitre',
    budgetEur: 500,
    createdAt: T0,
    updatedAt: T0,
    messages: [
      {
        id: newId(),
        role: 'user',
        content:
          'Ma Mégane a de l’humidité dans l’habitacle, les vitres s’embuent en hiver, ça sent le moisi, la clim fuit, un lève-vitre est mort et des haut-parleurs grésillent. Budget max 500 €, je veux faire un maximum moi-même.',
        createdAt: T0,
      },
      {
        id: newId(),
        role: 'assistant',
        content:
          'Bonne nouvelle : tes symptômes forment surtout **une seule chaîne**. L’eau entre (ou la clim ne l’évacue plus), les mousses se gorgent, l’odeur suit, et une clim vide ne sèche plus l’air, d’où la buée.\n\nOn casse la chaîne à la source :\n- **Samedi de diagnostic gratuit** avant tout achat, avec un test au tuyau zone par zone.\n- **Étanchéité et séchage** en DIY, environ 120 €.\n- **Clim au garage** pour un diagnostic au traceur UV, environ 90 €.\n- Lève-vitre et haut-parleurs seulement s’il reste du budget.\n\nAvant tout : peux-tu vérifier la date de ton dernier contrôle technique et celle du dernier changement de courroie de distribution ?',
        createdAt: T0,
      },
    ],
    functionalPlan,
    techPlan: {
      version: 1,
      generatedAt: T0,
      basedOnFunctionalVersion: 1,
      partsRevision: 0,
      strategy:
        'Diagnostic gratuit d’abord, puis on traite la source de l’eau (portes, bac d’auvent, coffre) avant de sécher l’habitacle, pour ne pas le refaire deux fois. La clim part au garage pour un diagnostic ; sa réparation est conditionnelle et arbitrée selon le résultat. Lève-vitre et audio passent en dernier, dans le budget restant.',
      reviewNotes: [
        'Réparation clim décochée par défaut : elle ferait dépasser le budget avec le reste.',
        'Les opérations conditionnelles restent cochées dans le scénario probable ; décoche-les si le diagnostic les écarte.',
      ],
      operations,
    },
    shopping: {
      version: 1,
      generatedAt: T0,
      basedOnTechVersion: 1,
      basedOnPartsRevision: 0,
      coveredOperationIds: operations.filter((o) => o.selected).map((o) => o.id),
      summary: 'Commande en ligne pour le filtre et le lève-vitre, le reste en magasin auto. Environ 305 € avec le diagnostic clim.',
      warnings: [
        'Lève-vitre, joints de feux et haut-parleurs : n’acheter qu’après le diagnostic.',
        'Le coffret 85 clips Renault/Dacia de Carter-Cash (9,90 €) est une alternative moins chère aux clips Cdiscount.',
      ],
      items: shoppingItems,
    },
    sellerMessages: [],
    guides: {},
  }
}

function step(title: string, why: string, owner: 'diy' | 'garage' | 'undecided', status: 'to_check' | 'decided' | 'dropped', costRange: string) {
  return { id: newId(), title, why, owner, status, costRange }
}

function op(
  n: number,
  phase: number,
  phaseName: string,
  title: string,
  goal: string,
  difficulty: 1 | 2 | 3,
  durationMin: number,
  costEur: number,
  parts: string[],
  tools: string[],
  condition: string | null,
  risk: string,
  selected: boolean,
): Operation {
  return { id: `op-${n}`, phase, phaseName, title, goal, difficulty, durationMin, costEur, costDetail: COST_DETAILS[n] ?? '', parts, tools, condition, risk, selected, challenges: [] }
}

function item(
  operationIds: string[],
  kind: ShoppingItem['kind'],
  name: string,
  brand: string,
  reference: string,
  oeReference: string | null,
  quality: ShoppingItem['quality'],
  merchant: string,
  url: string | null,
  priceEur: number | null,
  priceNote: string,
  compatibility: string,
): ShoppingItem {
  return { id: newId(), operationIds, kind, name, brand, reference, oeReference, quality, merchant, url, priceEur, priceNote, compatibility, bought: false, skipped: false, origin: 'agent', verdict: null, previousOffer: null, addedBy: 'plan', section: null, subsection: null }
}

/** Décomposition des coûts des opérations de départ (estimations établies à la main). */
export const COST_DETAILS: Record<number, string> = {
  1: 'Gratuit : simple vérification de documents.',
  2: 'Gratuit : tuyau d’arrosage et lampe.',
  3: 'Gratuit : nettoyage à la main.',
  4: 'Clips 7703077476 × 50 : 18,85 € (relevé) ; butyle : 12 € ; démonte-garniture : 10 € (estimations).',
  5: 'Paire de joints de feux : 15 € (estimation, à confirmer sur le feu déposé).',
  6: 'Location injecteur-extracteur : 30 € ; déshumidificateur : 15 € (estimations).',
  7: 'Filtre Purflux AHC281 : 20,70 € (relevé) ; mousse évaporateur : 15 € (estimation).',
  8: 'Fourchette publique 75 à 100 € pour un diagnostic au traceur UV.',
  9: 'Fourchette publique 120 à 250 € pour un joint ou un raccord, recharge comprise.',
  10: 'Mécanisme 807210002R sans moteur : 43,90 € (relevé chez un vendeur pro).',
  11: 'Estimation basse : une paire de coaxiaux d’entrée de gamme. Avec tweeters séparés (kit 2 voies), compter plutôt 80 à 150 €.',
}
