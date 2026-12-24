import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'

// Traçabilité d'un article : tout ce qui lui est arrivé, dans l'ordre, avec l'heure
// et l'utilisateur. Accessible uniquement à l'admin (route protégée dans App.tsx).
// La page affiche d'abord l'activité récente : rien à scanner pour commencer.
type TraceEvent = { id: string; type: string; date: string; user: string | null; title: string; details: string[] }

type FeedItem = {
  id: string
  type: string
  date: string
  user: string | null
  title: string
  detail: string
  code: string
  product: string
  productType: string
  color: string
  size: string
}

type Candidate = {
  code: string
  product: string
  productType: string
  color: string
  size: string
  available: number
  sold: number
  supplierName: string
  lastArrival: string | null
  lastArrivalUser: string | null
}

type TraceResult = {
  found: boolean
  query: string
  matchType: 'PIECE' | 'LOT' | null
  baseBarcode: string | null
  product: { name: string; type: string } | null
  variant: {
    id: string
    color: string
    size: string
    supplierName: string
    purchasePrice: number | null
    salePrice: number | null
    rentPrice: number | null
    createdBy: string | null
    createdAt: string | null
  } | null
  items: { id: string; barcode: string; status: string; stockType: string; addedDate: string }[]
  summary: {
    pieces: number
    available: number
    sold: number
    rented: number
    reserved: number
    out: number
    arrivals: number
    totalReceived: number
    sales: number
    cancellations: number
    rentals: number
  } | null
  events: TraceEvent[]
}

const EVENT_STYLES: Record<string, { label: string; dot: string; badge: string }> = {
  ARRIVAGE: { label: 'Arrivage', dot: 'bg-emerald-500', badge: 'bg-emerald-100 text-emerald-700' },
  VENTE: { label: 'Vente', dot: 'bg-indigo-500', badge: 'bg-indigo-100 text-indigo-700' },
  ANNULATION: { label: 'Annulation', dot: 'bg-red-500', badge: 'bg-red-100 text-red-700' },
  LOCATION: { label: 'Location', dot: 'bg-blue-500', badge: 'bg-blue-100 text-blue-700' },
  RETOUR: { label: 'Retour', dot: 'bg-orange-500', badge: 'bg-orange-100 text-orange-700' }
}

const STATUS_LABELS: Record<string, string> = {
  AVAILABLE: 'En stock',
  SOLD: 'Vendu',
  RENTED: 'En location',
  RESERVED: 'Réservé',
  OUT: 'Sorti du stock'
}

// « 23/12/2026 11:12 » — l'heure compte : c'est la question de départ
const formatDateTime = (value?: string | null) => {
  if (!value) return '—'
  const date = new Date(value)
  if (isNaN(date.getTime())) return '—'
  return date.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const statusColor = (status: string) => {
  if (status === 'AVAILABLE') return 'bg-emerald-100 text-emerald-700'
  if (status === 'SOLD') return 'bg-slate-200 text-slate-700'
  if (status === 'RENTED') return 'bg-blue-100 text-blue-700'
  if (status === 'RESERVED') return 'bg-orange-100 text-orange-700'
  return 'bg-red-100 text-red-700'
}

export default function TraceabilityScreen() {
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<TraceResult | null>(null)
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [searched, setSearched] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [feed, setFeed] = useState<FeedItem[]>([])
  const [isFeedLoading, setIsFeedLoading] = useState(true)

  useEffect(() => {
    loadFeed()
  }, [])

  // Activité récente : la page montre toujours quelque chose à l'ouverture
  const loadFeed = async () => {
    setIsFeedLoading(true)
    try {
      const data = await (window as any).api.getTraceabilityFeed()
      setFeed(Array.isArray(data) ? data : [])
    } catch (error) {
      console.error(error)
    } finally {
      setIsFeedLoading(false)
    }
  }

  // Ouvre directement l'article d'une ligne d'activité
  const openArticle = async (code: string) => {
    const value = String(code || '').trim()
    if (!value) return
    setQuery(value)
    setCandidates([])
    setSearched(true)
    setIsLoading(true)
    try {
      const data = await (window as any).api.getTraceability(value)
      setResult(data?.found ? data : null)
    } catch (error) {
      console.error(error)
      toast.error('Recherche impossible.')
    } finally {
      setIsLoading(false)
    }
  }

  // Recherche manuelle : code-barres, code de base, ou nom du produit
  const search = async (value?: string) => {
    const text = (value === undefined ? query : value).trim()
    if (!text) return toast.error('Scannez, ou tapez un code ou le nom du produit.')
    setQuery(text)
    setCandidates([])
    setSearched(true)
    setIsLoading(true)
    try {
      const direct = await (window as any).api.getTraceability(text)
      if (direct?.found) {
        setResult(direct)
        return
      }
      // Pas un code : on cherche par nom de produit / tissu
      const list = await (window as any).api.searchArticles(text)
      setResult(null)
      setCandidates(Array.isArray(list) ? list : [])
    } catch (error) {
      console.error(error)
      toast.error('Recherche impossible.')
    } finally {
      setIsLoading(false)
    }
  }

  const backToFeed = () => {
    setResult(null)
    setCandidates([])
    setSearched(false)
    setQuery('')
    loadFeed()
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-in fade-in duration-500 pb-10">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="text-3xl font-extrabold text-slate-800">Traçabilité</h2>
        <p className="text-slate-500 mt-1">L'histoire complète d'un article : arrivages, ventes, annulations et locations, avec l'utilisateur et l'heure.</p>
      </div>

      {/* Recherche / scan */}
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[280px]">
            <label className="text-xs font-bold text-slate-500 uppercase block mb-1">Code-barres ou nom du produit</label>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') search()
              }}
              placeholder="Scannez un ticket, ou tapez un code / un nom (ex: takar, TAK-MLI-BLE-STA)"
              className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-200 font-mono text-sm"
            />
          </div>
          <button
            onClick={() => search()}
            disabled={isLoading}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-6 rounded-xl shadow-sm transition-colors disabled:bg-slate-300"
          >
            {isLoading ? 'Recherche...' : 'Rechercher'}
          </button>
          {(searched || result) && (
            <button onClick={backToFeed} className="text-sm font-bold text-slate-500 hover:text-slate-800 px-3 py-3">
              ← Activité récente
            </button>
          )}
        </div>
        <p className="text-[11px] text-slate-400 mt-2">
          Le ticket avec son suffixe (-001), le code de base, ou simplement le nom du produit. Le scanner fonctionne directement dans ce champ.
        </p>
      </div>

      {/* 1. Activité récente (par défaut) */}
      {!searched && !result && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
            <h3 className="font-bold text-slate-700">Activité récente</h3>
            <span className="text-xs text-slate-400">Arrivages, ventes, annulations et locations — cliquez sur une ligne pour ouvrir l'article</span>
          </div>
          {isFeedLoading ? (
            <p className="p-8 text-center text-slate-400">Chargement...</p>
          ) : feed.length === 0 ? (
            <p className="p-8 text-center text-slate-400">Aucune activité enregistrée pour le moment.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {feed.map((item) => {
                const style = EVENT_STYLES[item.type] || EVENT_STYLES.VENTE
                return (
                  <button
                    key={item.id}
                    onClick={() => openArticle(item.code)}
                    className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex flex-wrap items-center gap-3"
                  >
                    <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider shrink-0 ${style.badge}`}>{style.label}</span>
                    <span className="font-bold text-slate-800 shrink-0">{item.title}</span>
                    <span className="text-xs text-slate-600">
                      {item.product} <span className="text-slate-400">/ {item.productType}</span> · {item.color} ({item.size})
                    </span>
                    <span className="text-xs text-slate-400 font-mono">{item.code}</span>
                    <span className="ml-auto text-xs text-slate-500">{formatDateTime(item.date)}</span>
                    <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0">{item.user || '—'}</span>
                    <span className="w-full text-[11px] text-slate-500">{item.detail}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. Plusieurs articles pour ce nom */}
      {searched && !result && candidates.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-100">
            <h3 className="font-bold text-slate-700">{candidates.length} article(s) trouvé(s) — choisissez-en un</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {candidates.map((candidate) => (
              <button
                key={`${candidate.code}-${candidate.color}-${candidate.size}`}
                onClick={() => openArticle(candidate.code)}
                className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex flex-wrap items-center gap-3"
              >
                <span className="font-bold text-slate-800">{candidate.product}</span>
                <span className="text-xs text-slate-500">/ {candidate.productType}</span>
                <span className="text-xs font-bold text-slate-600">
                  {candidate.color} ({candidate.size})
                </span>
                <span className="text-xs text-slate-400 font-mono">{candidate.code}</span>
                <span className="ml-auto text-xs text-slate-500">
                  {candidate.available} en stock · {candidate.sold} vendu(s)
                </span>
                {candidate.lastArrival && (
                  <span className="text-[11px] text-slate-400 w-full">
                    Dernier arrivage {formatDateTime(candidate.lastArrival)}
                    {candidate.lastArrivalUser ? ` · par ${candidate.lastArrivalUser}` : ''}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3. Rien trouvé */}
      {searched && !result && candidates.length === 0 && !isLoading && (
        <div className="bg-white rounded-2xl p-10 shadow-sm border border-slate-100 text-center">
          <p className="font-bold text-slate-700">Aucun article pour cette recherche.</p>
          <p className="text-slate-400 text-sm mt-1">Essayez le code complet (-001), le code de base, ou le nom du produit.</p>
        </div>
      )}

      {/* 4. L'article : fiche + ligne du temps */}
      {result && result.found && result.variant && result.product && result.summary && (
        <>
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <div className="flex flex-wrap justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase">{result.matchType === 'PIECE' ? 'Pièce scannée' : 'Lot complet'}</p>
                <h3 className="text-2xl font-black text-slate-800">
                  {result.product.name} <span className="text-slate-400 font-bold">/ {result.product.type}</span>
                </h3>
                <p className="text-slate-600 font-bold mt-1">
                  {result.variant.color} <span className="text-slate-400">({result.variant.size})</span>
                </p>
                <p className="text-xs font-mono text-indigo-600 font-bold mt-1">{result.baseBarcode}</p>
                {result.variant.supplierName && <p className="text-xs text-slate-500 mt-1">Fournisseur : {result.variant.supplierName}</p>}
                <p className="text-xs text-slate-500">
                  {result.variant.createdAt ? `Créé par ${result.variant.createdBy || '—'} · ${formatDateTime(result.variant.createdAt)}` : 'Créé avant le suivi'}
                </p>
              </div>
              <div className="text-right">
                <div className="flex flex-wrap gap-2 justify-end">
                  <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-50 text-emerald-700">{result.summary.available} en stock</span>
                  <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-slate-100 text-slate-600">{result.summary.sold} vendu(s)</span>
                  {result.summary.rented > 0 && <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-blue-50 text-blue-700">{result.summary.rented} en location</span>}
                  {result.summary.out > 0 && <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase bg-red-50 text-red-700">{result.summary.out} sorti(s)</span>}
                </div>
                <p className="text-[11px] text-slate-500 mt-2">
                  {result.summary.arrivals} arrivage(s) · {result.summary.totalReceived} pièce(s) reçue(s) · {result.summary.sales} vente(s)
                  {result.summary.cancellations > 0 ? ` · ${result.summary.cancellations} annulation(s)` : ''}
                </p>
                <p className="text-[11px] text-slate-500">
                  {result.variant.purchasePrice ? `Achat ${result.variant.purchasePrice} DH` : 'Achat —'}
                  {result.variant.salePrice ? ` · Vente ${result.variant.salePrice} DH` : ''}
                  {result.variant.rentPrice ? ` · Location ${result.variant.rentPrice} DH` : ''}
                </p>
                {result.matchType === 'PIECE' && (
                  <button onClick={() => openArticle(result.baseBarcode || '')} className="mt-2 text-xs font-bold text-indigo-600 hover:text-indigo-800 underline">
                    Voir tout le lot ({result.baseBarcode})
                  </button>
                )}
              </div>
            </div>

            {result.matchType === 'PIECE' && result.items.length === 1 && (
              <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap gap-3 items-center text-xs">
                <span className="font-mono font-bold text-slate-700">{result.items[0].barcode}</span>
                <span className={`px-2 py-0.5 rounded font-black uppercase text-[10px] ${statusColor(result.items[0].status)}`}>{STATUS_LABELS[result.items[0].status] || result.items[0].status}</span>
                <span className="text-slate-500">Entré en stock le {formatDateTime(result.items[0].addedDate)}</span>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <h3 className="font-bold text-slate-700 mb-4">Historique complet</h3>
            {result.events.length === 0 ? (
              <p className="text-slate-400 text-sm">Aucun événement enregistré pour cet article.</p>
            ) : (
              <ol className="relative border-l-2 border-slate-100 ml-2 space-y-5">
                {result.events.map((event) => {
                  const style = EVENT_STYLES[event.type] || EVENT_STYLES.VENTE
                  return (
                    <li key={event.id} className="ml-6 relative">
                      <span className={`absolute -left-[31px] top-1.5 w-3 h-3 rounded-full ring-4 ring-white ${style.dot}`}></span>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${style.badge}`}>{style.label}</span>
                        <span className="font-bold text-slate-800">{event.title}</span>
                        <span className="text-xs text-slate-500">{formatDateTime(event.date)}</span>
                        <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded text-[10px] font-bold uppercase">{event.user || 'Utilisateur inconnu'}</span>
                      </div>
                      <div className="text-xs text-slate-600 mt-1 space-y-0.5">
                        {event.details.map((line, index) => (
                          <p key={index} className="m-0">
                            {line}
                          </p>
                        ))}
                      </div>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
        </>
      )}
    </div>
  )
}
