/**
 * Contrat d'API partagé entre le serveur et le front.
 * Le serveur calcule (totaux, péremption, étapes) ; le front affiche.
 */

export type Id = string
export type IsoDate = string

/* ------------------------------------------------------------------ */
/* Véhicules                                                           */
/* ------------------------------------------------------------------ */

export type CarSource = 'registration' | 'manual'
export type SkillLevel = 'debutant' | 'intermediaire' | 'confirme'

/** Les moyens dont dispose le propriétaire : servent aux agents techniques. */
export interface CarMeans {
  skill: SkillLevel
  workspace: string
  tools: string
  notes: string
}

export interface CarFields {
  nickname: string
  make: string
  model: string
  version: string
  body: string
  engine: string
  fuel: string
  powerKw: number | null
  displacementCc: number | null
  firstRegistration: string | null
  mileageKm: number | null
  typeCode: string | null
  /** Stockés localement uniquement, jamais envoyés aux agents. */
  vin: string | null
  plate: string | null
}

export interface CarInput extends CarFields {
  source: CarSource
  means: CarMeans
}

/** Document conservé localement (jamais envoyé aux agents une fois la lecture faite). */
export interface StoredDocument {
  fileName: string
  mediaType: string
  sizeBytes: number
  uploadedAt: IsoDate
}

export interface Car extends CarInput {
  id: Id
  /** Scan ou photo de la carte grise, servi par GET /api/cars/:id/registration. */
  registrationDoc: StoredDocument | null
  createdAt: IsoDate
  updatedAt: IsoDate
}

/** Résultat de la lecture d'une carte grise : à relire avant enregistrement. */
export interface RegistrationExtraction {
  fields: Partial<CarFields>
  warnings: string[]
}

/* ------------------------------------------------------------------ */
/* Dossiers (chats)                                                    */
/* ------------------------------------------------------------------ */

export type Role = 'user' | 'assistant'

export interface ChatMessage {
  id: Id
  role: Role
  content: string
  createdAt: IsoDate
}

/* Onglet 1 : plan d'action fonctionnel (conseiller technico-commercial) */

export type StepOwner = 'diy' | 'garage' | 'undecided'
export type StepStatus = 'to_check' | 'decided' | 'dropped'

export interface FunctionalStep {
  id: Id
  title: string
  why: string
  owner: StepOwner
  status: StepStatus
  costRange: string
}

export interface FunctionalPlan {
  version: number
  updatedAt: IsoDate
  headline: string
  steps: FunctionalStep[]
  openQuestions: string[]
}

/* Onglet 2 : plan d'action technique (agents experts) */

export interface Operation {
  id: Id
  phase: number
  phaseName: string
  title: string
  goal: string
  difficulty: 1 | 2 | 3
  durationMin: number
  costEur: number
  /** D'où vient le chiffre : décomposition, hypothèse, prix relevé ou estimé. */
  costDetail: string
  parts: string[]
  tools: string[]
  /** Condition de déclenchement (ex. « si le test au tuyau montre… »), null si inconditionnel. */
  condition: string | null
  risk: string
  selected: boolean
  /** Questions du propriétaire sur cette opération et réponses du Chef d'atelier. */
  challenges: OperationChallenge[]
}

export interface OperationChallenge {
  id: Id
  question: string
  answer: string
  /** L'expert a-t-il révisé l'opération suite à la remarque ? */
  revised: boolean
  previousCostEur: number
  createdAt: IsoDate
}

export interface TechPlan {
  version: number
  generatedAt: IsoDate
  basedOnFunctionalVersion: number
  /** Incrémenté quand les pièces ou le coût d'une opération changent (contestation) : la liste de courses est alors à revoir. */
  partsRevision: number
  strategy: string
  reviewNotes: string[]
  operations: Operation[]
}

export interface TechTotals {
  budgetEur: number
  selectedCostEur: number
  remainingEur: number
  selectedDurationMin: number
  selectedCount: number
}

/* Onglet 3 : courses */

export type PartQuality = 'oe' | 'premium' | 'standard'
export type ItemKind = 'part' | 'consumable' | 'tool' | 'service'

/** Ce qui change quand on remplace l'offre d'un article : le produit et où l'acheter. */
export interface ItemOffer {
  name: string
  brand: string
  reference: string
  quality: PartQuality
  merchant: string
  url: string | null
  priceEur: number | null
  priceNote: string
  compatibility: string
  origin: OfferOrigin
  /** Verdict de compatibilité quand l'offre vient d'un lien du propriétaire (vérifié par l'Acheteur). */
  verdict: CompatVerdict | null
}

export type CompatVerdict = 'compatible' | 'uncertain' | 'incompatible'

/** agent : proposé par l'Acheteur ; alternative : équivalent trouvé à la demande ; owner : lien collé par le propriétaire. */
export type OfferOrigin = 'agent' | 'alternative' | 'owner'

/** plan : préparé par l'Acheteur à partir du plan ; seller : ajouté à la demande du propriétaire, en plus du plan. */
export type ItemAddedBy = 'plan' | 'seller'

export interface ShoppingItem {
  id: Id
  operationIds: Id[]
  addedBy: ItemAddedBy
  /** Section propre aux articles en plus qui ne servent aucune opération (ex. « Confort audio »). */
  section: string | null
  /** Sous-section à l'intérieur de l'opération ou de la section (ex. « Accessoires de pose »). */
  subsection: string | null
  kind: ItemKind
  name: string
  brand: string
  reference: string
  oeReference: string | null
  quality: PartQuality
  merchant: string
  url: string | null
  priceEur: number | null
  priceNote: string
  compatibility: string
  bought: boolean
  /** Le propriétaire ne l'achètera pas : hors total, réduit au minimum. */
  skipped: boolean
  origin: OfferOrigin
  verdict: CompatVerdict | null
  /** Offre remplacée, pour pouvoir revenir en arrière. */
  previousOffer: ItemOffer | null
}

export interface ShoppingList {
  version: number
  generatedAt: IsoDate
  basedOnTechVersion: number
  basedOnPartsRevision: number
  /** Opérations cochées au moment où la liste a été préparée. */
  coveredOperationIds: Id[]
  summary: string
  items: ShoppingItem[]
  warnings: string[]
}

export interface ShoppingTotals {
  totalEur: number
  boughtEur: number
  unknownPriceCount: number
}

/* Onglet 4 : notices DIY */

export interface DiyStep {
  title: string
  detail: string
  tip: string | null
}

export interface DiyGuide {
  operationId: Id
  generatedAt: IsoDate
  basedOnTechVersion: number
  durationMin: number
  safety: string[]
  tools: string[]
  steps: DiyStep[]
  checks: string[]
  stopIf: string[]
}

/* Vue d'un dossier telle que servie par l'API */

export type Stage = 'diagnostic' | 'plan' | 'shopping' | 'diy'

export interface Staleness {
  techPlan: boolean
  shopping: boolean
  guides: Id[]
}

export interface ChatSummary {
  id: Id
  carId: Id
  title: string
  budgetEur: number
  stage: Stage
  updatedAt: IsoDate
}

/** Prochaine action conseillée, calculée par le serveur à partir de l'état du dossier. */
export interface NextAction {
  stage: Stage
  label: string
  hint: string
}

export interface ChatDetail extends ChatSummary {
  nextAction: NextAction
  createdAt: IsoDate
  messages: ChatMessage[]
  functionalPlan: FunctionalPlan | null
  techPlan: TechPlan | null
  techTotals: TechTotals | null
  /** Liste de courses limitée aux articles des opérations cochées. */
  shopping: ShoppingList | null
  /** Articles mis de côté car toutes leurs opérations sont décochées ; ils reviennent si on les recoche. */
  shoppingSetAside: ShoppingItem[]
  shoppingTotals: ShoppingTotals | null
  /** Questions posées à l'Acheteur, comme à un vendeur au comptoir. */
  sellerMessages: ChatMessage[]
  guides: Record<Id, DiyGuide>
  stale: Staleness
}

export interface ChatCreateInput {
  title?: string
  budgetEur: number
}

export interface ChatPatchInput {
  title?: string
  budgetEur?: number
}

/* ------------------------------------------------------------------ */
/* Flux d'événements (SSE) des agents                                  */
/* ------------------------------------------------------------------ */

export type AgentEvent =
  | { type: 'status'; text: string }
  | { type: 'delta'; text: string }
  | { type: 'plan'; plan: FunctionalPlan }
  /** Articles ajoutés à la liste en cours de réponse (Acheteur). */
  | { type: 'added'; chat: ChatDetail; names: string[] }
  | { type: 'done'; chat: ChatDetail }
  | { type: 'error'; message: string }

export interface Health {
  ai: boolean
  provider: 'anthropic' | 'openai'
  model: string
}

/* ------------------------------------------------------------------ */
/* Libellés partagés                                                   */
/* ------------------------------------------------------------------ */

export const SKILL_LABELS: Record<SkillLevel, string> = {
  debutant: 'Débutant',
  intermediaire: 'Intermédiaire',
  confirme: 'Confirmé',
}

export const carDisplayName = (car: Pick<CarFields, 'nickname' | 'make' | 'model'>) =>
  car.nickname.trim() || `${car.make} ${car.model}`.trim()
