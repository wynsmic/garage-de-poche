import type { RegistrationExtraction } from '@garage/shared'
import { llm } from '../ai/provider'
import { REGISTRATION_SYSTEM } from './prompts'
import { registrationSchema } from './schemas'

/** Lecture d'une carte grise (PDF ou photo) : ne renvoie que les caractéristiques du véhicule. */
export async function readRegistration(file: { data: Buffer; mediaType: string; filename: string }): Promise<RegistrationExtraction> {
  const out = await llm.runStructured({
    label: 'Lecture de carte grise',
    system: REGISTRATION_SYSTEM,
    prompt: 'Extrais les caractéristiques du véhicule.',
    attachments: [{ mediaType: file.mediaType, base64: file.data.toString('base64'), filename: file.filename }],
    effort: 'low',
    output: { name: 'vehicle', description: 'Caractéristiques extraites de la carte grise.', schema: registrationSchema },
  })
  const { warnings, ...fields } = out
  const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null && v !== ''))
  return { fields: clean, warnings }
}
