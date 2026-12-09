import { useState, useEffect, useMemo } from 'react'
import toast from 'react-hot-toast'

const Icons = {
  Search: () => <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>,
  User: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>,
  Money: () => <svg className="w-6 h-6 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2" strokeWidth={2} /><circle cx="12" cy="12" r="2.5" strokeWidth={2} /><path strokeLinecap="round" strokeWidth={2} d="M6 12h.01M18 12h.01" /></svg>,
  Clock: () => <svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
  Bag: () => <svg className="w-6 h-6 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>,
  Empty: () => <svg className="w-8 h-8 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" /></svg>
}

const money = (value: number) => Number(value || 0).toLocaleString('fr-FR')
const shortDate = (value: string | Date | null) => {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
const saleStatus = (status: string) => {
  if (status === 'COMPLETED') return { label: 'Payée', className: 'bg-emerald-100 text-emerald-700' }
  if (status === 'PENDING_DELIVERY') return { label: 'À livrer', className: 'bg-amber-100 text-amber-700' }
  if (status === 'CANCELLED') return { label: 'Annulée', className: 'bg-red-100 text-red-700' }
  return { label: status, className: 'bg-slate-100 text-slate-600' }
}
const rentStatus = (status: string) => {
  if (status === 'RESERVED') return { label: 'Réservée', className: 'bg-blue-100 text-blue-700' }
  if (status === 'ACTIVE_RENT') return { label: 'En cours', className: 'bg-amber-100 text-amber-700' }
  if (status === 'COMPLETED') return { label: 'Terminée', className: 'bg-emerald-100 text-emerald-700' }
  return { label: status, className: 'bg-slate-100 text-slate-600' }
}
const whatsappHref = (phone: string) => `https://wa.me/${phone.replace(/[^0-9]/g, '')}`

export default function CustomersScreen() {
  const [customers, setCustomers] = useState<any[]>([])
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [details, setDetails] = useState<any>(null)
  const [isLoadingList, setIsLoadingList] = useState(true)
  const [isLoadingDetails, setIsLoadingDetails] = useState(false)

  useEffect(() => {
    loadCustomers()
  }, [])

  const loadCustomers = async () => {
    setIsLoadingList(true)
    try {
      const data = await (window as any).api.getCustomers()
      setCustomers(data || [])
    } catch (error) {
      toast.error('Impossible de charger les clients.')
    } finally {
      setIsLoadingList(false)
    }
  }

  const loadDetails = async (customerId: string) => {
    setSelectedId(customerId)
    setIsLoadingDetails(true)
    try {
      const data = await (window as any).api.getCustomerDetails(customerId)
      setDetails(data)
    } catch (error: any) {
      setDetails(null)
      toast.error(error?.message || 'Impossible de charger la fiche client.')
    } finally {
      setIsLoadingDetails(false)
    }
  }

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return customers
    return customers.filter((customer) =>
      (customer.fullName || '').toLowerCase().includes(term) ||
      (customer.phone || '').toLowerCase().includes(term) ||
      (customer.city || '').toLowerCase().includes(term) ||
      (customer.cin || '').toLowerCase().includes(term)
    )
  }, [customers, search])

  const totals = details?.totals || { totalSpent: 0, totalOutstanding: 0, rentalsCount: 0, purchasesCount: 0, lastVisit: null }
  const sales: any[] = details?.sales || []
  const rentals: any[] = details?.reservations || []

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in duration-500 pb-10">

      <div className="flex justify-between items-end border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-3xl font-extrabold text-slate-800 flex items-center gap-3">
            <span className="text-[#043927]"><Icons.User /></span> Clients
          </h2>
          <p className="text-slate-500 mt-1">Historique d'achats, de locations et soldes de chaque client.</p>
        </div>
        <div className="text-right bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Clients enregistrés</p>
          <p className="text-base font-black text-[#043927]">{customers.length}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">

        {/* LISTE DES CLIENTS */}
        <div className="lg:col-span-1 bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden flex flex-col h-[70vh]">
          <div className="p-4 border-b border-slate-100 bg-slate-50">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><Icons.Search /></div>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Chercher un nom, un téléphone..."
                className="w-full pl-10 pr-3 py-2.5 text-sm rounded-xl border border-slate-300 outline-none focus:border-[#043927] font-medium"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
            {isLoadingList ? (
              <p className="p-6 text-center text-sm text-slate-400 animate-pulse">Chargement...</p>
            ) : filtered.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center p-6">
                <Icons.Empty />
                <p className="mt-2 text-sm font-medium">{customers.length === 0 ? 'Aucun client enregistré.' : 'Aucun client ne correspond.'}</p>
              </div>
            ) : (
              filtered.map((customer) => {
                const isActive = customer.id === selectedId
                return (
                  <button
                    key={customer.id}
                    onClick={() => loadDetails(customer.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors ${isActive ? 'border-[#043927] bg-emerald-50' : 'border-transparent hover:bg-slate-50'}`}
                  >
                    <p className={`font-bold text-sm truncate ${isActive ? 'text-[#043927]' : 'text-slate-800'}`}>{customer.fullName}</p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{customer.phone || 'Sans téléphone'}{customer.city ? ` • ${customer.city}` : ''}</p>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* FICHE CLIENT */}
        <div className="lg:col-span-2 space-y-6">
          {!selectedId ? (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-16 flex flex-col items-center justify-center text-slate-400 text-center">
              <Icons.Empty />
              <p className="mt-3 font-medium">Sélectionnez un client à gauche pour voir sa fiche.</p>
            </div>
          ) : isLoadingDetails ? (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-16 text-center text-slate-400 font-bold animate-pulse">
              Chargement de la fiche...
            </div>
          ) : !details ? (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-16 text-center text-slate-400">
              Fiche indisponible.
            </div>
          ) : (
            <>
              {/* EN-TÊTE */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-xl font-black text-[#043927]">
                      {(details.customer.fullName || '?').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="text-xl font-black text-slate-800">{details.customer.fullName}</h3>
                      <p className="text-sm text-slate-500">
                        {details.customer.phone || 'Sans téléphone'}
                        {details.customer.city ? ` • ${details.customer.city}` : ''}
                        {details.customer.cin ? ` • CIN ${details.customer.cin}` : ''}
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        Dernière visite : {totals.lastVisit ? shortDate(totals.lastVisit) : 'aucune transaction'}
                      </p>
                    </div>
                  </div>
                  {details.customer.phone && (
                    <a
                      href={whatsappHref(details.customer.phone)}
                      target="_blank"
                      rel="noreferrer"
                      className="bg-[#25D366] hover:bg-[#1da851] text-white px-3 py-2 rounded-lg font-bold text-xs flex items-center gap-2 transition-colors"
                      title="WhatsApp"
                    >
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 00-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                      WhatsApp
                    </a>
                  )}
                </div>
              </div>

              {/* TOTAUX */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-100"><Icons.Money /></div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Total achats</p>
                      <p className="text-2xl font-black text-slate-800">{money(totals.totalSpent)} <span className="text-sm text-emerald-500">DH</span></p>
                    </div>
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-100"><Icons.Clock /></div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Reste à payer</p>
                      <p className={`text-2xl font-black ${totals.totalOutstanding > 0 ? 'text-amber-600' : 'text-slate-800'}`}>{money(totals.totalOutstanding)} <span className="text-sm text-amber-500">DH</span></p>
                    </div>
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200"><Icons.Bag /></div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Locations</p>
                      <p className="text-2xl font-black text-slate-800">{totals.rentalsCount || 0} <span className="text-sm text-slate-400">au total</span></p>
                    </div>
                  </div>
                </div>
              </div>

              {/* ACHATS */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                  <h4 className="text-sm font-black text-slate-700 uppercase tracking-wider">Achats</h4>
                  <span className="bg-slate-200 text-slate-700 text-xs font-bold px-2 py-1 rounded-full">{sales.length}</span>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="p-4">Ticket</th>
                      <th className="p-4">Date</th>
                      <th className="p-4 text-right">Montant</th>
                      <th className="p-4 text-right">Reste</th>
                      <th className="p-4 text-center">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sales.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-slate-400 italic">Aucun achat enregistré.</td>
                      </tr>
                    ) : (
                      sales.map((sale) => {
                        const badge = saleStatus(sale.status)
                        return (
                          <tr key={sale.id} className="hover:bg-slate-50">
                            <td className="p-4 font-mono text-xs text-slate-600">{sale.ticketNumber}</td>
                            <td className="p-4 text-slate-600">{shortDate(sale.createdAt)}</td>
                            <td className="p-4 text-right font-bold text-slate-800">{money(sale.finalAmount)} DH</td>
                            <td className={`p-4 text-right font-bold ${Number(sale.remainingAmount) > 0 ? 'text-amber-600' : 'text-slate-400'}`}>
                              {Number(sale.remainingAmount) > 0 ? `${money(sale.remainingAmount)} DH` : '-'}
                            </td>
                            <td className="p-4 text-center">
                              <span className={`text-[10px] font-black uppercase px-2 py-1 rounded ${badge.className}`}>{badge.label}</span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* LOCATIONS */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                  <h4 className="text-sm font-black text-slate-700 uppercase tracking-wider">Locations</h4>
                  <span className="bg-slate-200 text-slate-700 text-xs font-bold px-2 py-1 rounded-full">{rentals.length}</span>
                </div>
                <div className="p-3 space-y-2">
                  {rentals.length === 0 ? (
                    <p className="p-6 text-center text-slate-400 italic text-sm">Aucune location enregistrée.</p>
                  ) : (
                    rentals.map((rental) => {
                      const badge = rentStatus(rental.status)
                      const items = rental.items || []
                      return (
                        <div key={rental.id} className="border border-slate-200 rounded-xl p-3 hover:border-emerald-300 transition-colors">
                          <div className="flex flex-wrap justify-between items-start gap-2">
                            <div className="min-w-0">
                              <p className="font-bold text-slate-800 text-sm truncate">
                                {items.length === 0 ? 'Article' : items.map((item: any) => `${item.productName}${item.color ? ` • ${item.color}` : ''}${item.size ? ` • ${item.size}` : ''}`).join(', ')}
                              </p>
                              <p className="text-[11px] text-slate-500 font-mono mt-0.5">{rental.reservationNum}</p>
                            </div>
                            <span className={`text-[10px] font-black uppercase px-2 py-1 rounded shrink-0 ${badge.className}`}>{badge.label}</span>
                          </div>
                          <div className="flex flex-wrap justify-between items-center gap-2 mt-2 pt-2 border-t border-slate-100">
                            <p className="text-[11px] text-slate-500">
                              Du {shortDate(rental.startDate)} au {shortDate(rental.endDate)}
                              {Number(rental.cautionAmount) > 0 ? ` • Caution ${money(rental.cautionAmount)} DH${rental.cautionType ? ` (${rental.cautionType})` : ''}` : ''}
                            </p>
                            <p className="text-xs font-bold text-slate-700">{money(rental.totalAmount)} DH</p>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
