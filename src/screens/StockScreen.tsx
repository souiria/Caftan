import { Fragment, useState, useEffect, useMemo } from 'react'
const Icons = {
  Search: () => (
    <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
  ),
  Download: () => (
    <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    </svg>
  ),
}

// Structure regroupée par modèle/couleur ET par destination
type GroupedStockItem = {
  id: string
  baseBarcode: string
  productName: string
  productType: string
  color: string
  size: string
  imagePath: string | null
  imageUrl?: string | null
  stockType: string
  supplierName: string
  receivedFirst: string | null // premier article reçu du lot
  receivedLast: string | null // dernier article reçu (le plus récent)
  totalGeneratedQty: number
  currentQty: number
  availableQty: number
  rentedQty: number
  soldQty: number
  reservedQty: number
}

// La date de réception d'un article est sa date d'entrée en stock (StockItem.addedDate).
const toTime = (value: any) => {
  if (!value) return null
  const time = new Date(value).getTime()
  return Number.isFinite(time) ? time : null
}

const formatDay = (value: string | null) => {
  if (!value) return '—'
  const date = new Date(value)
  if (isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export default function StockScreen() {
  const [items, setItems] = useState<GroupedStockItem[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [filterType, setFilterType] = useState('ALL')
  const [filterSupplier, setFilterSupplier] = useState('ALL')
  // Les lots à 0 (rien en stock, rien en location) sont masqués par défaut
  const [showZeroStock, setShowZeroStock] = useState(false)
  // Vue « Grouper par produit » : une ligne par produit, dépliable sur ses couleurs/tailles
  const [viewMode, setViewMode] = useState<'DETAIL' | 'PRODUCT'>('DETAIL')
  const [expandedProduct, setExpandedProduct] = useState<string | null>(null)
  useEffect(() => {
    loadStock()
  }, [])
  const loadStock = async () => {
    setIsLoading(true)
    try {
      const data = await (window as any).api.getProducts()
      const groupedItems: GroupedStockItem[] = []
      data.forEach((product: any) => {
        product.variants.forEach((variant: any) => {
          if (!variant.stockItems || variant.stockItems.length === 0) return
          const saleItems = variant.stockItems.filter((i: any) => i.stockType === 'SALE')
          const rentItems = variant.stockItems.filter((i: any) => i.stockType === 'RENT')
          const createGroup = (itemsList: any[], type: string) => {
            if (itemsList.length === 0) return
            // Les articles sortis du stock (statut OUT, quantité passée à 0) ne comptent plus
            const activeItems = itemsList.filter((i: any) => i.status !== 'OUT')
            if (activeItems.length === 0) return
            const totalGeneratedQty = activeItems.length
            const availableQty = itemsList.filter((i: any) => i.status === 'AVAILABLE').length
            const rentedQty = itemsList.filter((i: any) => i.status === 'RENTED').length
            const soldQty = itemsList.filter((i: any) => i.status === 'SOLD').length
            const reservedQty = itemsList.filter((i: any) => i.status === 'RESERVED').length
            const currentQty = totalGeneratedQty - soldQty
            const firstBarcode = activeItems[0].barcode
            const baseBarcode = firstBarcode.substring(0, firstBarcode.lastIndexOf('-'))

            // Dates de réception des articles du lot (entrée en stock)
            const times = activeItems.map((i: any) => toTime(i.addedDate)).filter((t: number | null) => t !== null) as number[]
            const receivedFirst = times.length > 0 ? new Date(Math.min(...times)).toISOString() : null
            const receivedLast = times.length > 0 ? new Date(Math.max(...times)).toISOString() : null
            groupedItems.push({
              id: `${variant.id}-${type}`,
              baseBarcode,
              productName: product.name,
              productType: product.type,
              color: variant.color,
              size: variant.size,
              imagePath: variant.imagePath,
              imageUrl: variant.imageUrl || null,
              stockType: type,

              // Fournisseur : la liste gérée d'abord, l'ancien texte libre en secours
              supplierName: ((variant.supplier && variant.supplier.name) || variant.supplierName || '').trim(),
              receivedFirst,
              receivedLast,
              totalGeneratedQty,
              currentQty,
              availableQty,
              rentedQty,
              soldQty,
              reservedQty,
            })
          }
          createGroup(saleItems, 'SALE')
          createGroup(rentItems, 'RENT')
        })
      })
      setItems(groupedItems)
    } catch (error) {
      console.error('Erreur lors du chargement du stock:', error)
    } finally {
      setIsLoading(false)
    }
  }

  // Fournisseurs présents dans le stock : sert de filtre (le champ reste libre côté produit)
  const suppliers = Array.from(new Set(items.map((item) => item.supplierName).filter((name) => name !== ''))).sort((a, b) => a.localeCompare(b))
  const filteredItems = items.filter((item) => {
    // Un ticket imprimé finit par « -001 » (le numéro de la pièce). On cherche donc
    // le texte tapé ET le même texte sans ce suffixe : « TAK-MLI-BLE-STA-001 »
    // retrouve le lot « TAK-MLI-BLE-STA », et le code de base marche comme avant.
    const needle = searchTerm.toLowerCase().trim()
    const needleBase = needle.replace(/-\d{1,6}$/, '')
    const matches = (value: string) => {
      const text = (value || '').toLowerCase()
      return text.includes(needle) || (needleBase !== needle && text.includes(needleBase))
    }
    const matchesSearch = matches(item.baseBarcode) || matches(item.productName) || matches(item.color) || matches(item.supplierName)
    const matchesType = filterType === 'ALL' || item.stockType === filterType
    const matchesSupplier = filterSupplier === 'ALL' || (filterSupplier === 'NONE' ? item.supplierName === '' : item.supplierName === filterSupplier)
    // Un lot à 0 : plus rien de disponible, rien en location, rien réservé
    const isZeroStock = item.availableQty === 0 && item.rentedQty === 0 && item.reservedQty === 0
    const matchesStock = showZeroStock || !isZeroStock
    return matchesSearch && matchesType && matchesSupplier && matchesStock
  })

  const zeroStockCount = items.filter((item) => item.availableQty === 0 && item.rentedQty === 0 && item.reservedQty === 0).length

  // Une ligne par produit : toutes ses couleurs et tailles réunies
  const productGroups = useMemo(() => {
    const groups = new Map<string, any>()
    for (const item of filteredItems) {
      const key = `${item.productName}||${item.productType}`
      let group = groups.get(key)
      if (!group) {
        group = {
          key,
          productName: item.productName,
          productType: item.productType,
          rows: [] as GroupedStockItem[],
          current: 0,
          available: 0,
          rented: 0,
          reserved: 0,
          sold: 0,
          suppliers: [] as string[],
        }
        groups.set(key, group)
      }
      group.rows.push(item)
      group.current += item.currentQty
      group.available += item.availableQty
      group.rented += item.rentedQty
      group.reserved += item.reservedQty
      group.sold += item.soldQty
      if (item.supplierName && group.suppliers.indexOf(item.supplierName) === -1) group.suppliers.push(item.supplierName)
    }
    return Array.from(groups.values()).sort((a, b) => a.productName.localeCompare(b.productName) || a.productType.localeCompare(b.productType))
  }, [filteredItems])

  // 🔴 FONCTION D'EXPORT EXCEL (CSV)
  const exportToExcel = () => {
    // Échapper les caractères pour le format CSV (au cas où il y a des virgules dans les noms)
    const escapeCsv = (str: string | number) => `"${String(str).replace(/"/g, '""')}"`

    // En-têtes des colonnes
    const headers = [
      'Code Barre',
      'Produit',
      'Type',
      'Couleur',
      'Taille',
      'Destination',
      'Fournisseur',
      'Date Réception',
      'Qté Totale Générée',
      'Qté Actuelle (En Stock)',
      'Disponible',
      'En Location',
      'Réservé',
      'Vendu',
    ]

    // Formatage des lignes de données
    const csvRows = filteredItems.map((item) =>
      [
        escapeCsv(item.baseBarcode),
        escapeCsv(item.productName),
        escapeCsv(item.productType),
        escapeCsv(item.color),
        escapeCsv(item.size),
        escapeCsv(item.stockType === 'SALE' ? 'Vente' : 'Location'),
        escapeCsv(item.supplierName || ''),
        escapeCsv(formatDay(item.receivedLast)),
        item.totalGeneratedQty,
        item.currentQty,
        item.availableQty,
        item.rentedQty,
        item.reservedQty,
        item.soldQty,
      ].join(','),
    )

    // Assemblage du fichier avec encodage UTF-8 (BOM) pour que Excel affiche bien les accents
    const csvContent = [headers.join(','), ...csvRows].join('\n')
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), csvContent], { type: 'text/csv;charset=utf-8;' })

    // Téléchargement
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `Inventaire_Stock_${new Date().toLocaleDateString('fr-FR').replace(/\//g, '-')}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }
  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in duration-500 pb-10">
      {/* HEADER ET RECHERCHE */}
      <div className="flex flex-wrap justify-between items-end gap-4 border-b border-slate-200 pb-4">
        <div className="min-w-[260px]">
          <h2 className="text-3xl font-extrabold text-slate-800">État du Stock</h2>
          <p className="text-slate-500 mt-1">
            Vue globale des quantités disponibles, louées et vendues, séparées par destination, avec le fournisseur et la date de réception.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex bg-slate-100 p-1 rounded-xl shrink-0">
            <button
              onClick={() => setFilterType('ALL')}
              className={`px-4 py-2 text-sm font-bold rounded-lg transition-all whitespace-nowrap ${filterType === 'ALL' ? 'bg-white shadow text-slate-800' : 'text-slate-500 hover:text-slate-700'}`}
            >
              Tout le Stock
            </button>
            <button
              onClick={() => setFilterType('SALE')}
              className={`px-4 py-2 text-sm font-bold rounded-lg transition-all whitespace-nowrap ${filterType === 'SALE' ? 'bg-white shadow text-emerald-600' : 'text-slate-500 hover:text-slate-700'}`}
            >
              Vente
            </button>
            <button
              onClick={() => setFilterType('RENT')}
              className={`px-4 py-2 text-sm font-bold rounded-lg transition-all whitespace-nowrap ${filterType === 'RENT' ? 'bg-white shadow text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
            >
              Location
            </button>
          </div>
          <button
            onClick={() => setShowZeroStock(!showZeroStock)}
            className={`px-3 py-2 text-sm font-bold rounded-xl shrink-0 transition-colors ${
              showZeroStock ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
            }`}
            title="Lots dont le stock est à 0"
          >
            {showZeroStock ? 'Masquer les 0' : `Afficher les 0${zeroStockCount > 0 ? ` (${zeroStockCount})` : ''}`}
          </button>
          {/* Deux façons de lire le stock : la liste détaillée, ou une ligne par produit */}
          <div className="flex bg-slate-100 p-1 rounded-xl shrink-0">
            <button
              onClick={() => setViewMode('DETAIL')}
              className={`px-3 py-1.5 text-sm font-bold rounded-lg whitespace-nowrap ${viewMode === 'DETAIL' ? 'bg-white shadow text-slate-800' : 'text-slate-500 hover:text-slate-700'}`}
            >
              Liste détaillée
            </button>
            <button
              onClick={() => setViewMode('PRODUCT')}
              className={`px-3 py-1.5 text-sm font-bold rounded-lg whitespace-nowrap ${viewMode === 'PRODUCT' ? 'bg-white shadow text-slate-800' : 'text-slate-500 hover:text-slate-700'}`}
            >
              Grouper par produit
            </button>
          </div>
          <select
            value={filterSupplier}
            onChange={(e) => setFilterSupplier(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-medium text-sm bg-white text-slate-700 max-w-[210px] shrink-0"
            title="Filtrer par fournisseur"
          >
            <option value="ALL">Tous les fournisseurs</option>
            {suppliers.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            {items.some((item) => item.supplierName === '') && <option value="NONE">Sans fournisseur</option>}
          </select>
          <div className="relative shrink-0">
            <svg className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Code, produit, fournisseur..."
              className="pl-10 pr-4 py-2 w-64 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all font-medium text-sm h-full"
            />
          </div>

          {/* 🔴 BOUTON EXPORT EXCEL */}
          <button
            onClick={exportToExcel}
            className="flex items-center bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-xl shadow-sm transition-colors shrink-0 whitespace-nowrap"
          >
            <Icons.Download /> Exporter
          </button>
        </div>
      </div>

      {/* VUE GROUPÉE : une ligne par produit, dépliable sur ses couleurs / tailles */}
      {viewMode === 'PRODUCT' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
            <h3 className="font-bold text-slate-700">Stock par produit</h3>
            <span className="text-xs text-slate-400">Cliquez sur un produit pour voir ses couleurs et ses tailles</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-slate-500 uppercase text-xs">
                <tr>
                  <th className="p-4">Produit</th>
                  <th className="p-4">Couleurs / Tailles</th>
                  <th className="p-4">Fournisseur</th>
                  <th className="p-4 text-center">Qté actuelle</th>
                  <th className="p-4">Répartition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {productGroups.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400 italic">
                      Aucun produit dans ce filtre.
                    </td>
                  </tr>
                ) : (
                  productGroups.map((group: any) => (
                    <Fragment key={group.key}>
                      <tr onClick={() => setExpandedProduct(expandedProduct === group.key ? null : group.key)} className="hover:bg-slate-50 cursor-pointer">
                        <td className="p-4">
                          <p className="font-bold text-slate-800 text-base">{group.productName}</p>
                          <p className="text-xs text-slate-500">{group.productType}</p>
                        </td>
                        <td className="p-4 text-xs text-slate-600">{group.rows.length} couleur(s) / taille(s)</td>
                        <td className="p-4 text-xs text-slate-600">{group.suppliers.join(', ') || '—'}</td>
                        <td className="p-4 text-center">
                          <span className="text-xl font-black text-slate-800 bg-slate-100 px-3 py-1 rounded-lg">{group.current}</span>
                        </td>
                        <td className="p-4 text-xs">
                          <span className="text-emerald-600 font-bold">{group.available} dispo</span>
                          {group.rented > 0 && <span className="text-purple-600 font-bold ml-2">{group.rented} location</span>}
                          {group.reserved > 0 && <span className="text-orange-600 font-bold ml-2">{group.reserved} réservé</span>}
                          <span className="text-slate-400 ml-2">{group.sold} vendu</span>
                          <span className="ml-2 text-slate-400">{expandedProduct === group.key ? '▲' : '▼'}</span>
                        </td>
                      </tr>
                      {expandedProduct === group.key && (
                        <tr>
                          <td colSpan={5} className="p-0 bg-slate-50/60">
                            <table className="w-full text-left text-xs">
                              <thead className="text-slate-400 uppercase text-[10px]">
                                <tr>
                                  <th className="px-6 py-2">Couleur</th>
                                  <th className="px-3 py-2">Taille</th>
                                  <th className="px-3 py-2">Destination</th>
                                  <th className="px-3 py-2">Code base</th>
                                  <th className="px-3 py-2 text-center">Qté</th>
                                  <th className="px-3 py-2">Réception</th>
                                  <th className="px-3 py-2">Fournisseur</th>
                                </tr>
                              </thead>
                              <tbody>
                                {group.rows.map((row: GroupedStockItem) => (
                                  <tr key={row.id} className="border-t border-slate-200/60">
                                    <td className="px-6 py-2 font-bold text-slate-700">{row.color}</td>
                                    <td className="px-3 py-2 font-mono">{row.size}</td>
                                    <td className="px-3 py-2">
                                      <span
                                        className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${row.stockType === 'SALE' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}
                                      >
                                        {row.stockType === 'SALE' ? 'Vente' : 'Location'}
                                      </span>
                                    </td>
                                    <td className="px-3 py-2 font-mono text-indigo-600">{row.baseBarcode}</td>
                                    <td className="px-3 py-2 text-center font-bold">{row.currentQty}</td>
                                    <td className="px-3 py-2">{formatDay(row.receivedLast)}</td>
                                    <td className="px-3 py-2">{row.supplierName || '—'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TABLEAU DE STOCK REGROUPÉ ET SÉPARÉ */}
      {viewMode === 'DETAIL' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 uppercase text-xs">
                <tr>
                  <th className="p-4 w-16">Image</th>
                  <th className="p-4">Code Barre Base</th>
                  <th className="p-4">Produit</th>
                  <th className="p-4">Détails</th>
                  <th className="p-4">Fournisseur</th>
                  <th className="p-4">Réception</th>
                  <th className="p-4 text-center">Qté Actuelle</th>
                  <th className="p-4">Répartition du Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400 font-medium">
                      Chargement de l'inventaire...
                    </td>
                  </tr>
                ) : filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400 italic">
                      Aucun article trouvé pour ce filtre.{zeroStockCount > 0 && !showZeroStock ? ` (${zeroStockCount} lot(s) à 0 masqué(s))` : ''}
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Colonne Image */}
                      <td className="p-4">
                        {item.imageUrl || item.imagePath ? (
                          <img
                            src={item.imageUrl || (item.imagePath!.startsWith('http') ? item.imagePath! : `file://${item.imagePath}`)}
                            alt={item.productName}
                            className="w-12 h-12 rounded-lg object-cover border border-slate-200 shadow-sm"
                          />
                        ) : (
                          <div className="w-12 h-12 bg-slate-100 border border-slate-200 rounded-lg flex items-center justify-center text-xs text-slate-400">
                            N/A
                          </div>
                        )}
                      </td>

                      {/* Colonne Code Barre Base */}
                      <td className="p-4 font-mono font-bold text-indigo-600 text-xs">{item.baseBarcode}</td>

                      {/* Colonne Produit */}
                      <td className="p-4">
                        <p className="font-bold text-slate-800 text-base">{item.productName}</p>
                        <p className="text-xs text-slate-500 font-medium">{item.productType}</p>
                        <span
                          className={`inline-block mt-1 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                            item.stockType === 'SALE' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {item.stockType === 'SALE' ? 'Stock Vente' : 'Stock Location'}
                        </span>
                      </td>

                      {/* Colonne Couleur/Taille */}
                      <td className="p-4">
                        <p className="font-bold text-slate-700">{item.color}</p>
                        <p className="text-xs text-slate-500">
                          Taille: <span className="font-mono">{item.size}</span>
                        </p>
                      </td>

                      {/* Colonne Fournisseur */}
                      <td className="p-4">
                        {item.supplierName ? (
                          <p className="font-bold text-slate-700">{item.supplierName}</p>
                        ) : (
                          <span className="text-slate-400 italic text-xs">Non renseigné</span>
                        )}
                      </td>

                      {/* Colonne Date de réception (entrée en stock) */}
                      <td className="p-4">
                        <p className="font-bold text-slate-700">{formatDay(item.receivedLast)}</p>
                        {item.receivedFirst && item.receivedLast && item.receivedFirst !== item.receivedLast && (
                          <p className="text-[10px] text-slate-400">depuis le {formatDay(item.receivedFirst)}</p>
                        )}
                      </td>

                      {/* Colonne Quantité Actuelle */}
                      <td className="p-4 text-center">
                        <span className="text-xl font-black text-slate-800 bg-slate-100 px-3 py-1 rounded-lg">{item.currentQty}</span>
                      </td>

                      {/* Répartition / Statuts détaillés */}
                      <td className="p-4">
                        <div className="flex flex-col gap-1.5">
                          {/* Disponible */}
                          {item.availableQty > 0 && (
                            <div className="flex justify-between items-center text-xs w-36">
                              <span className="text-emerald-600 font-bold flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Dispo
                              </span>
                              <span className="font-bold bg-emerald-50 text-emerald-700 px-1.5 rounded">{item.availableQty}</span>
                            </div>
                          )}

                          {/* En Location */}
                          {item.rentedQty > 0 && (
                            <div className="flex justify-between items-center text-xs w-36">
                              <span className="text-purple-600 font-bold flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span> Loué
                              </span>
                              <span className="font-bold bg-purple-50 text-purple-700 px-1.5 rounded">{item.rentedQty}</span>
                            </div>
                          )}

                          {/* Réservé */}
                          {item.reservedQty > 0 && (
                            <div className="flex justify-between items-center text-xs w-36">
                              <span className="text-orange-600 font-bold flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span> Réservé
                              </span>
                              <span className="font-bold bg-orange-50 text-orange-700 px-1.5 rounded">{item.reservedQty}</span>
                            </div>
                          )}

                          {/* Vendu */}
                          {item.soldQty > 0 && (
                            <div className="flex justify-between items-center text-xs w-36 mt-1 pt-1 border-t border-slate-100">
                              <span className="text-slate-400 font-bold flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span> Vendu
                              </span>
                              <span className="font-bold bg-slate-100 text-slate-500 px-1.5 rounded">{item.soldQty}</span>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
