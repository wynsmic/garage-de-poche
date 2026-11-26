import { z } from 'zod'

/** Schémas des livrables rendus par les agents (validés à la réception). */

export const functionalPlanSchema = z.object({
  headline: z.string().describe('Cap du dossier en une phrase, langage non technique'),
  steps: z
    .array(
      z.object({
        title: z.string().describe('Action en langage courant, 8 mots max'),
        why: z.string().describe('Pourquoi, en une phrase'),
        owner: z.enum(['diy', 'garage', 'undecided']),
        status: z.enum(['to_check', 'decided', 'dropped']),
        costRange: z.string().describe('Fourchette lisible, ex. « 15 – 30 € » ou « gratuit »'),
      }),
    )
    .describe('Étapes dans l’ordre recommandé'),
  openQuestions: z.array(z.string()).describe('Ce que le propriétaire doit vérifier ou répondre'),
})

export const operationSchema = z.object({
  phase: z.number().int().describe('Numéro de phase, à partir de 1'),
  phaseName: z.string(),
  title: z.string(),
  goal: z.string().describe('Résultat attendu, une phrase'),
  difficulty: z.number().int().describe('1 facile, 2 moyen, 3 difficile pour le niveau du propriétaire'),
  durationMin: z.number().int(),
  costEur: z.number().describe('Coût estimé en euros TTC (pièces + consommables + prestation)'),
  costDetail: z.string().describe('Décomposition du coût et hypothèses, ex. « Kit 2 voies avant 16,5 cm + tweeters : 90 € ; adaptateurs : 10 € (estimation) »'),
  parts: z.array(z.string()).describe('Pièces et consommables, avec référence OE si connue'),
  tools: z.array(z.string()),
  condition: z.string().nullable().describe('Condition de déclenchement si l’opération dépend d’un diagnostic, sinon null'),
  risk: z.string().describe('Risque principal ou piège, une phrase'),
  recommended: z.boolean().describe('Coché par défaut si l’opération entre dans le budget et la stratégie'),
})

export const techPlanSchema = z.object({
  strategy: z.string().describe('Stratégie d’ensemble en 3 à 5 phrases : ordre, arbitrages budget, ce qui est reporté'),
  operations: z.array(operationSchema),
})

export const reviewedTechPlanSchema = techPlanSchema.extend({
  reviewNotes: z.array(z.string()).describe('Corrections apportées et points de vigilance, une phrase chacun'),
})

export const shoppingSchema = z.object({
  summary: z.string().describe('Synthèse en 2 phrases : où acheter, budget total'),
  items: z.array(
    z.object({
      operationIds: z.array(z.string()).describe('Identifiants des opérations concernées (ex. op-3)'),
      kind: z.enum(['part', 'consumable', 'tool', 'service']),
      name: z.string(),
      brand: z.string(),
      reference: z.string(),
      oeReference: z.string().nullable(),
      quality: z.enum(['oe', 'premium', 'standard']),
      merchant: z.string(),
      url: z.string().nullable().describe('URL exacte trouvée pendant la recherche, jamais inventée'),
      priceEur: z.number().nullable(),
      priceNote: z.string().describe('Origine du prix : relevé sur la page, estimation, fourchette'),
      compatibility: z.string().describe('Comment la compatibilité avec ce véhicule a été vérifiée'),
    }),
  ),
  warnings: z.array(z.string()).describe('Articles écartés, doutes de compatibilité, conseils d’achat'),
})

export const alternativeSchema = z.object({
  found: z.boolean().describe('true si un équivalent disponible a été trouvé'),
  message: z.string().describe('2 phrases au propriétaire : ce que tu proposes et pourquoi c’est équivalent, ou pourquoi tu n’as rien trouvé'),
  offer: z.object({
    name: z.string(),
    brand: z.string(),
    reference: z.string(),
    quality: z.enum(['oe', 'premium', 'standard']),
    merchant: z.string(),
    url: z.string().nullable().describe('URL exacte de la page produit trouvée, jamais inventée'),
    priceEur: z.number().nullable(),
    priceNote: z.string().describe('Prix relevé et disponibilité constatée sur la page'),
    compatibility: z.string().describe('Comment l’équivalence et la compatibilité ont été vérifiées'),
  }),
})

export const linkCheckSchema = z.object({
  verdict: z.enum(['compatible', 'uncertain', 'incompatible']).describe('Compatibilité du produit de la page avec le véhicule ET avec le besoin de l’article'),
  message: z.string().describe('2 à 3 phrases au propriétaire, commençant par « Compatible : », « À vérifier : » ou « Incompatible : » : sur quoi il repose (référence, dimensions, liste de compatibilité de la page), ce qu’il reste à vérifier'),
  product: z.object({
    name: z.string(),
    brand: z.string(),
    reference: z.string(),
    quality: z.enum(['oe', 'premium', 'standard']),
    merchant: z.string().describe('Nom du marchand'),
    priceEur: z.number().nullable().describe('Prix TTC relevé sur la page, null si introuvable'),
    priceNote: z.string().describe('Origine du prix et disponibilité constatée (en stock, rupture, délai)'),
  }),
})

export const addItemsSchema = z.object({
  items: z
    .array(
      z.object({
        operationId: z.string().nullable().describe('Opération retenue que l’article sert (ex. op-3), sinon null'),
        section: z.string().nullable().describe('Si operationId est null : nom de section, court (ex. « Confort audio »). Réutilise une section existante quand elle convient'),
        subsection: z.string().nullable().describe('Sous-section facultative dans l’opération ou la section (ex. « Accessoires de pose »), sinon null'),
        kind: z.enum(['part', 'consumable', 'tool', 'service']),
        name: z.string(),
        brand: z.string(),
        reference: z.string(),
        oeReference: z.string().nullable(),
        quality: z.enum(['oe', 'premium', 'standard']),
        merchant: z.string(),
        url: z.string().nullable().describe('URL exacte trouvée pendant la recherche, jamais inventée'),
        priceEur: z.number().nullable(),
        priceNote: z.string().describe('Origine du prix : relevé sur la page, estimation, fourchette'),
        compatibility: z.string().describe('Comment la compatibilité avec ce véhicule a été vérifiée'),
      }),
    )
    .min(1),
})

export const guideSchema = z.object({
  durationMin: z.number().int(),
  safety: z.array(z.string()),
  tools: z.array(z.string()),
  steps: z.array(z.object({ title: z.string(), detail: z.string(), tip: z.string().nullable() })),
  checks: z.array(z.string()).describe('Contrôles de bon fonctionnement après intervention'),
  stopIf: z.array(z.string()).describe('Situations où il faut arrêter et confier au garage'),
})

export const registrationSchema = z.object({
  make: z.string().nullable().describe('D.1'),
  model: z.string().nullable().describe('D.3'),
  version: z.string().nullable().describe('Version commerciale déduite (ex. 1.9 dCi 130), sinon null'),
  body: z.string().nullable().describe('J.3 en clair (Berline, Break…)'),
  engine: z.string().nullable().describe('Motorisation déduite (ex. 1.9 dCi 130)'),
  fuel: z.string().nullable().describe('P.3 en clair (Gazole, Essence…)'),
  powerKw: z.number().nullable().describe('P.2'),
  displacementCc: z.number().nullable().describe('P.1'),
  firstRegistration: z.string().nullable().describe('B, format AAAA-MM-JJ'),
  typeCode: z.string().nullable().describe('D.2'),
  vin: z.string().nullable().describe('E'),
  plate: z.string().nullable().describe('A'),
  warnings: z.array(z.string()).describe('Champs illisibles ou déductions incertaines'),
})

export const challengeSchema = z.object({
  answer: z.string().describe('Réponse au propriétaire, 2 à 5 phrases, honnête : reconnaître l’erreur ou justifier le chiffre'),
  revised: z.boolean().describe('true si l’opération est modifiée'),
  operation: operationSchema.omit({ phase: true, phaseName: true, recommended: true }).describe('L’opération, révisée ou inchangée'),
})
