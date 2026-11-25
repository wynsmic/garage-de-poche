import type { Car, DiyGuide } from '@garage/shared'
import { carContext, shoppingForOperation } from '../ai/context'
import { AgentError } from '../ai/llm'
import { llm } from '../ai/provider'
import type { ChatRecord } from '../storage/repositories'
import { INSTRUCTOR_SYSTEM } from './prompts'
import { guideSchema } from './schemas'

/** Formateur : rédige la notice DIY d'une opération, avec les pièces achetées en contexte. */
export async function runInstructor(car: Car, chat: ChatRecord, operationId: string, onStatus: (t: string) => void): Promise<DiyGuide> {
  const op = chat.techPlan?.operations.find((o) => o.id === operationId)
  if (!op || !chat.techPlan) throw new AgentError('Opération introuvable dans le plan technique.')

  onStatus(`Rédaction de la notice « ${op.title} »…`)
  const out = await llm.runStructured({
    label: 'Formateur',
    system: INSTRUCTOR_SYSTEM,
    prompt: [
      `# Véhicule et moyens\n${carContext(car)}`,
      `# Opération\n${op.title}\nBut : ${op.goal}\nPièces prévues : ${op.parts.join(' ; ')}\nOutils : ${op.tools.join(' ; ')}\nRisque identifié : ${op.risk}` +
        (op.condition ? `\nCondition : ${op.condition}` : ''),
      `# Articles achetés pour cette opération\n${shoppingForOperation(chat, op.id)}`,
    ].join('\n\n'),
    effort: 'medium',
    output: { name: 'submit_diy_guide', description: 'Rend la notice DIY.', schema: guideSchema },
  })

  const steps = out.steps.map((s) => ({ ...s, title: s.title.replace(/^\s*(étape\s*)?\d+\s*[.):–-]\s*/i, '') }))
  return { ...out, steps, operationId, generatedAt: new Date().toISOString(), basedOnTechVersion: chat.techPlan.version }
}
