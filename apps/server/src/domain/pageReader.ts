/**
 * Lecture d'une page produit collée par le propriétaire : données structurées (JSON-LD Product,
 * balises og/product) et texte visible. Beaucoup de marchands bloquent les robots : dans ce cas
 * on renvoie ok=false et l'agent se rabat sur la recherche web limitée au domaine.
 */
export interface PageExtract {
  ok: boolean
  status: string
  title: string
  structured: string
  text: string
}

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.0\.0\.0|\[?::1\]?$)/

export function assertPublicUrl(raw: string): URL {
  const url = new URL(raw)
  if (!/^https?:$/.test(url.protocol)) throw new Error('Lien http(s) attendu')
  if (PRIVATE_HOST.test(url.hostname)) throw new Error('Adresse locale refusée')
  return url
}

export async function readProductPage(raw: string): Promise<PageExtract> {
  const url = assertPublicUrl(raw)
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(12_000),
      headers: {
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
        'accept-language': 'fr-FR,fr;q=0.9',
        accept: 'text/html,application/xhtml+xml',
      },
    })
    if (!res.ok) return empty(`page inaccessible (HTTP ${res.status})`)
    const html = (await res.text()).slice(0, 2_000_000)
    const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim()
    const jsonLd = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)]
      .map((m) => m[1]!.trim())
      .filter((s) => /Product|Offer|price/i.test(s))
      .join('\n')
      .slice(0, 8_000)
    const metas = [...html.matchAll(/<meta[^>]+(?:property|name|itemprop)=["']((?:og:|product:)[^"']+|price|priceCurrency|availability|sku|gtin\d*|mpn|brand)["'][^>]*content=["']([^"']*)["']/gi)]
      .map((m) => `${m[1]}: ${decode(m[2]!)}`)
      .join('\n')
    const text = decode(
      html
        .replace(/<(script|style|noscript|svg|header|footer|nav)[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' '),
    ).slice(0, 12_000)
    const structured = [metas, jsonLd].filter(Boolean).join('\n')
    const thin = !structured && text.length < 400
    return { ok: !thin, status: thin ? 'page quasi vide (protection anti-robot probable)' : 'lue', title, structured, text }
  } catch (err) {
    return empty(`page inaccessible (${(err as Error).name === 'TimeoutError' ? 'délai dépassé' : (err as Error).message})`)
  }
}

const empty = (status: string): PageExtract => ({ ok: false, status, title: '', structured: '', text: '' })

const decode = (s: string) =>
  s
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&euro;/g, '€')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
