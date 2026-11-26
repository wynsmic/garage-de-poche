import type { ItemOffer, ShoppingItem } from '@garage/shared'

/** Photographie de l'offre actuelle d'un article, pour pouvoir y revenir. */
export const currentOffer = (i: ShoppingItem): ItemOffer => ({
  name: i.name,
  brand: i.brand,
  reference: i.reference,
  quality: i.quality,
  merchant: i.merchant,
  url: i.url,
  priceEur: i.priceEur,
  priceNote: i.priceNote,
  compatibility: i.compatibility,
  origin: i.origin,
})

/** « www.oscaro.com » → « oscaro.com ». */
export function merchantFromUrl(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return 'Lien perso'
  }
}
