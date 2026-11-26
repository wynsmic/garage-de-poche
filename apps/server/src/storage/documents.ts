import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Id } from '@garage/shared'
import { config } from '../config'

/**
 * Documents du véhicule (carte grise) rangés sur le disque, à côté de la base :
 * data/documents/<carId>/registration. Le type MIME est conservé dans la fiche du véhicule.
 */
const pathFor = (carId: Id) => join(config.documentsDir, carId, 'registration')

export const documents = {
  async save(carId: Id, data: Buffer) {
    await mkdir(join(config.documentsDir, carId), { recursive: true })
    await writeFile(pathFor(carId), data)
  },
  read: (carId: Id) => readFile(pathFor(carId)),
  removeAll: (carId: Id) => rm(join(config.documentsDir, carId), { recursive: true, force: true }),
}
