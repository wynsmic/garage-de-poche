import type { ChatDetail } from '@garage/shared'
import type { IconName } from '../components/ui'

/** L'équipe du garage : un membre par onglet. Données de présentation uniquement. */
export type TabId = 'diagnostic' | 'plan' | 'shopping' | 'diy'

export interface Member {
  tab: TabId
  step: string
  name: string
  job: string
  icon: IconName
  initial: string
}

export const TEAM: Member[] = [
  { tab: 'diagnostic', step: 'Diagnostic', name: 'Le Conseiller', job: 'écoute la panne et t’aide à décider', icon: 'chat', initial: 'C' },
  { tab: 'plan', step: 'Plan d’action', name: 'Le Chef d’atelier', job: 'chiffre et ordonne les opérations', icon: 'wrench', initial: 'A' },
  { tab: 'shopping', step: 'Courses', name: 'L’Acheteur', job: 'déniche les bonnes pièces', icon: 'cart', initial: 'H' },
  { tab: 'diy', step: 'Notices DIY', name: 'Le Prof', job: 'te guide geste par geste', icon: 'book', initial: 'P' },
]

export const member = (tab: TabId) => TEAM.find((m) => m.tab === tab)!

export type MemberState = 'todo' | 'done' | 'stale'

/** État d'avancement de chaque membre, déduit du dossier (calculé par le serveur). */
export function teamState(chat: ChatDetail): Record<TabId, MemberState> {
  return {
    diagnostic: chat.functionalPlan ? 'done' : 'todo',
    plan: !chat.techPlan ? 'todo' : chat.stale.techPlan ? 'stale' : 'done',
    shopping: !chat.shopping ? 'todo' : chat.stale.shopping ? 'stale' : 'done',
    diy: Object.keys(chat.guides).length === 0 ? 'todo' : chat.stale.guides.length ? 'stale' : 'done',
  }
}
