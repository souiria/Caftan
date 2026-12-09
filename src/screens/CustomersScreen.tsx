import { useState, useEffect, useMemo } from 'react'
import toast from 'react-hot-toast'

const Icons = {
  Search: () => <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>,
  WhatsApp: () => <svg fill="currentColor" viewBox="0 0 24 24"><path d="M17.5 14.4l-2-.9c-.3-.1-.5-.1-.7.1l-.9 1.2c-.2.2-.3.2-.6.1-.3-.2-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.4.1-.6l.4-.5c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.4" /><path d="M12 2a10 10 0 00-8.6 15L2 22l5.1-1.3A10 10 0 1012 2z" /></svg>,
  Wallet: () => <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></svg>,
  Clock: () => <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 8v4l3 3" /></svg>,
  Bag: () => <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>,
  Empty: () => <svg fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" style={{ width: 28, height: 28, color: '#C2C8D2' }}><path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" /></svg>
}

const money = (value: number) => Number(value || 0).toLocaleString('fr-FR')

const shortDate = (value: string | Date | null) => {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

const saleChip = (status: string) => {
  if (status === 'COMPLETED') return { label: 'Payée', className: 'is-green' }
  if (status === 'PENDING_DELIVERY') return { label: 'À livrer', className: 'is-grey' }
  if (status === 'CANCELLED') return { label: 'Annulée', className: 'is-red' }
  return { label: status, className: 'is-grey' }
}

const rentChip = (status: string) => {
  if (status === 'RESERVED') return { label: 'Réservée', className: 'is-grey' }
  if (status === 'ACTIVE_RENT') return { label: 'En cours', className: 'is-amber' }
  if (status === 'COMPLETED') return { label: 'Terminée', className: 'is-green' }
  return { label: status, className: 'is-grey' }
}

const waHref = (phone: string) => `https://wa.me/${String(phone || '').replace(/[^0-9]/g, '')}`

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
    <div className="ui-page">

      {/* EN-TÊTE */}
      <div className="ui-page-head">
        <div>
          <h1 className="ui-h1">Clients</h1>
          <p className="ui-sub">Historique d'achats, de locations et soldes de chaque client.</p>
        </div>
        <div className="ui-head-right">
          <div className="ui-date-box">
            <div className="lbl">Clients enregistrés</div>
            <div className="val">{customers.length}</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-[14px] items-start">

        {/* LISTE */}
        <div className="ui-card overflow-hidden flex flex-col ui-page-fill">
          <div style={{ padding: 12, borderBottom: '1px solid var(--ui-line)' }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Chercher un nom, un téléphone..."
              className="ui-input"
            />
          </div>
          <div className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: 8 }}>
            {isLoadingList ? (
              <div className="ui-empty">Chargement...</div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center" style={{ color: 'var(--ui-ink3)', padding: 16 }}>
                <Icons.Empty />
                <p className="mt-2" style={{ fontSize: 12 }}>{customers.length === 0 ? 'Aucun client enregistré.' : 'Aucun client ne correspond.'}</p>
              </div>
            ) : (
              filtered.map((customer) => {
                const isActive = customer.id === selectedId
                return (
                  <button
                    key={customer.id}
                    onClick={() => loadDetails(customer.id)}
                    className={`ui-pick ${isActive ? 'is-active' : ''}`}
                  >
                    <div className="ui-pick-name">{customer.fullName}</div>
                    <div className="ui-pick-sub">
                      {customer.phone || 'Sans téléphone'}{customer.city ? ` · ${customer.city}` : ''}
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* FICHE */}
        <div className="flex flex-col gap-[14px] min-w-0">
          {!selectedId ? (
            <div className="ui-card flex flex-col items-center justify-center" style={{ padding: 48, color: 'var(--ui-ink3)' }}>
              <Icons.Empty />
              <p className="mt-3" style={{ fontSize: 12.5 }}>Sélectionnez un client à gauche pour voir sa fiche.</p>
            </div>
          ) : isLoadingDetails ? (
            <div className="ui-card ui-empty" style={{ padding: 48 }}>Chargement de la fiche...</div>
          ) : !details ? (
            <div className="ui-card ui-empty" style={{ padding: 48 }}>Fiche indisponible.</div>
          ) : (
            <>
              {/* EN-TÊTE CLIENT */}
              <div className="ui-card ui-card-pad">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div style={{ width: 44, height: 44, flex: '0 0 44px', borderRadius: 12, background: 'var(--ui-accent-soft)', border: '1px solid #D3E4DA', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, fontWeight: 800, color: 'var(--ui-accent)' }}>
                      {(details.customer.fullName || '?').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--ui-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{details.customer.fullName}</div>
                      <div style={{ fontSize: 12, color: 'var(--ui-ink3)', marginTop: 2 }}>
                        {details.customer.phone || 'Sans téléphone'}
                        {details.customer.city ? ` · ${details.customer.city}` : ''}
                        {details.customer.cin ? ` · CIN ${details.customer.cin}` : ''}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ui-ink3)', marginTop: 2 }}>
                        Dernière visite : {totals.lastVisit ? shortDate(totals.lastVisit) : 'aucune transaction'}
                      </div>
                    </div>
                  </div>
                  {details.customer.phone && (
                    <a className="ui-btn is-wa" href={waHref(details.customer.phone)} target="_blank" rel="noreferrer">
                      <Icons.WhatsApp /> WhatsApp
                    </a>
                  )}
                </div>
              </div>

              {/* TOTAUX */}
              <div className="ui-kpis">
                <div className="ui-card ui-kpi">
                  <div className="ui-kpi-top">
                    <span className="ui-label">Total achats</span>
                    <span className="ui-ico"><Icons.Wallet /></span>
                  </div>
                  <div className="ui-value">{money(totals.totalSpent)}<small>DH</small></div>
                  <div className="ui-foot">{totals.purchasesCount || 0} vente{(totals.purchasesCount || 0) === 1 ? '' : 's'}</div>
                </div>
                <div className="ui-card ui-kpi">
                  <div className="ui-kpi-top">
                    <span className="ui-label">Reste à payer</span>
                    <span className="ui-ico is-amber"><Icons.Clock /></span>
                  </div>
                  <div className={`ui-value ${totals.totalOutstanding > 0 ? 'is-red' : ''}`}>{money(totals.totalOutstanding)}<small>DH</small></div>
                  <div className="ui-foot">{totals.totalOutstanding > 0 ? 'à encaisser' : 'tout est réglé'}</div>
                </div>
                <div className="ui-card ui-kpi">
                  <div className="ui-kpi-top">
                    <span className="ui-label">Locations</span>
                    <span className="ui-ico is-grey"><Icons.Bag /></span>
                  </div>
                  <div className="ui-value">{totals.rentalsCount || 0}<small>au total</small></div>
                  <div className="ui-foot">caution incluse</div>
                </div>
              </div>

              {/* ACHATS */}
              <div className="ui-card overflow-hidden">
                <div className="ui-card-head">
                  <span className="ui-label">Achats</span>
                  <span className="ui-chip is-count">{sales.length}</span>
                </div>
                <table className="ui-table">
                  <thead>
                    <tr><th>Ticket</th><th>Date</th><th className="r">Montant</th><th className="r">Reste</th><th className="r">Statut</th></tr>
                  </thead>
                  <tbody>
                    {sales.length === 0 ? (
                      <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24, fontStyle: 'italic' }}>Aucun achat enregistré.</td></tr>
                    ) : (
                      sales.map((sale) => {
                        const chip = saleChip(sale.status)
                        return (
                          <tr key={sale.id}>
                            <td className="ticket">{sale.ticketNumber}</td>
                            <td>{shortDate(sale.createdAt)}</td>
                            <td className="r">{money(sale.finalAmount)} DH</td>
                            <td className="r" style={{ color: Number(sale.remainingAmount) > 0 ? 'var(--ui-amber)' : 'var(--ui-ink3)' }}>
                              {Number(sale.remainingAmount) > 0 ? `${money(sale.remainingAmount)} DH` : '-'}
                            </td>
                            <td className="r"><span className={`ui-chip ${chip.className}`}>{chip.label}</span></td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* LOCATIONS */}
              <div className="ui-card overflow-hidden">
                <div className="ui-card-head">
                  <span className="ui-label">Locations</span>
                  <span className="ui-chip is-count">{rentals.length}</span>
                </div>
                <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {rentals.length === 0 ? (
                    <div className="ui-empty">Aucune location enregistrée.</div>
                  ) : (
                    rentals.map((rental) => {
                      const chip = rentChip(rental.status)
                      const items = rental.items || []
                      return (
                        <div key={rental.id} style={{ border: '1px solid var(--ui-line)', borderRadius: 10, padding: 10 }}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ui-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {items.length === 0 ? 'Article' : items.map((item: any) => `${item.productName}${item.color ? ` · ${item.color}` : ''}${item.size ? ` · ${item.size}` : ''}`).join(', ')}
                              </div>
                              <div className="ui-num" style={{ fontSize: 11, color: 'var(--ui-ink3)', marginTop: 1 }}>{rental.reservationNum}</div>
                            </div>
                            <span className={`ui-chip ${chip.className}`}>{chip.label}</span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 mt-2 pt-2" style={{ borderTop: '1px solid var(--ui-line-soft)' }}>
                            <div style={{ fontSize: 11, color: 'var(--ui-ink3)' }}>
                              Du {shortDate(rental.startDate)} au {shortDate(rental.endDate)}
                              {Number(rental.cautionAmount) > 0 ? ` · Caution ${money(rental.cautionAmount)} DH${rental.cautionType ? ` (${rental.cautionType})` : ''}` : ''}
                            </div>
                            <div className="ui-num" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ui-ink)' }}>{money(rental.totalAmount)} DH</div>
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
