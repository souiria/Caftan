import { useState, useEffect } from 'react'

const Icons = {
  Trend: () => <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 19V5M4 19h16M8 15l4-5 3 3 4-6" /></svg>,
  Wallet: () => <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></svg>,
  Calendar: () => <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 11h18" /></svg>,
  Box: () => <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M21 7l-9-4-9 4 9 4 9-4zM3 7v10l9 4 9-4V7" /></svg>,
  Alert: () => <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M12 9v4M12 17h.01M10.3 3.9L2.4 17a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>,
  Plus: () => <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>,
  WhatsApp: () => <svg fill="currentColor" viewBox="0 0 24 24"><path d="M17.5 14.4l-2-.9c-.3-.1-.5-.1-.7.1l-.9 1.2c-.2.2-.3.2-.6.1-.3-.2-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.4.1-.6l.4-.5c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.4" /><path d="M12 2a10 10 0 00-8.6 15L2 22l5.1-1.3A10 10 0 1012 2z" /></svg>
}

const money = (value: number) => Number(value || 0).toLocaleString('fr-FR')
const waHref = (phone: string) => `https://wa.me/${String(phone || '').replace(/[^0-9]/g, '')}`
const two = (value: number) => String(value).padStart(2, '0')

const saleChip = (status: string) => {
  if (status === 'COMPLETED') return { label: 'Payée', className: 'is-green' }
  if (status === 'PENDING_DELIVERY') return { label: 'À livrer', className: 'is-grey' }
  if (status === 'CANCELLED') return { label: 'Annulée', className: 'is-red' }
  return { label: status || '-', className: 'is-grey' }
}

const rentChip = (status: string) => {
  if (status === 'RESERVED') return { label: 'Réservée', className: 'is-grey' }
  if (status === 'ACTIVE_RENT') return { label: 'En cours', className: 'is-amber' }
  if (status === 'COMPLETED') return { label: 'Terminée', className: 'is-green' }
  return { label: status || '-', className: 'is-grey' }
}

export default function DashboardScreen({ onNavigate }: { onNavigate?: (screen: string) => void }) {
  const currentUser = JSON.parse(sessionStorage.getItem('caftan_current_user') || '{}')
  const isAdmin = currentUser.role === 'SUPER_ADMIN'

  const [stats, setStats] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    loadStats()
  }, [])

  const loadStats = async () => {
    try {
      const data = await (window as any).api.getDashboardStats({
        userId: currentUser.id,
        role: currentUser.role
      })
      setStats(data)
    } catch (error) {
      console.error('Erreur de chargement des stats:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const receivable = stats?.receivable || { total: 0, count: 0, items: [] }
  const receivableItems: any[] = receivable.items || []
  const dueToday: any[] = stats?.dueToday || []
  const lateRentals: any[] = stats?.lateRentals || []
  const ruptures: any[] = stats?.lowStockAlerts || []
  const activity: any[] = stats?.recentActivity || []

  const revenue7d: { label: string, value: number }[] = stats?.revenue7d || []
  const maxRevenue = revenue7d.length > 0 ? Math.max(...revenue7d.map((day) => Number(day.value || 0)), 1) : 1
  const total7d = revenue7d.reduce((acc, day) => acc + Number(day.value || 0), 0)
  const average7d = revenue7d.length > 0 ? Math.round(total7d / revenue7d.length) : 0
  const bestDay = revenue7d.reduce((best: any, day) => (Number(day.value) > Number(best?.value || 0) ? day : best), null)
  const todayLabel = revenue7d.length > 0 ? revenue7d[revenue7d.length - 1].label : ''

  const available = Number(stats?.totalStock || 0)
  const rented = Number(stats?.rentedStock || 0)
  const totalPieces = available + rented
  const rentedPct = totalPieces > 0 ? Math.round((rented / totalPieces) * 100) : 0
  const availablePct = totalPieces > 0 ? 100 - rentedPct : 0

  const today = new Date()
  const dateLabel = today.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  if (isLoading) {
    return (
      <div className="ui-page">
        <div className="ui-card ui-card-pad" style={{ padding: 40, textAlign: 'center', color: 'var(--ui-ink3)' }}>
          Chargement des données...
        </div>
      </div>
    )
  }

  return (
    <div className="ui-page">

      {/* EN-TÊTE */}
      <div className="ui-page-head">
        <div>
          <h1 className="ui-h1">
            Tableau de bord
            <span className={`ui-chip ${isAdmin ? 'is-amber' : 'is-green'}`}>{isAdmin ? 'Administrateur' : 'Caisse'}</span>
          </h1>
          <p className="ui-sub">Bonjour {currentUser.username} · {isAdmin ? "performances globales de la boutique aujourd'hui" : "vos performances du jour"}</p>
        </div>
        <div className="ui-head-right">
          <div className="ui-date-box">
            <div className="lbl">Aujourd'hui</div>
            <div className="val">{dateLabel}</div>
          </div>
          {onNavigate && (
            <button className="ui-btn is-primary" onClick={() => onNavigate('pos')}>
              <Icons.Plus /> Nouvelle vente
            </button>
          )}
        </div>
      </div>

      {/* INDICATEURS */}
      <div className="ui-kpis is-5">
        <div className="ui-card ui-kpi">
          <div className="ui-kpi-top">
            <span className="ui-label">{isAdmin ? 'CA global du jour' : 'Votre CA du jour'}</span>
            <span className="ui-ico"><Icons.Trend /></span>
          </div>
          <div className="ui-value">{money(stats?.todayRevenue)}<small>DH</small></div>
          <div className="ui-foot">{stats?.todaySalesCount || 0} vente{(stats?.todaySalesCount || 0) === 1 ? '' : 's'} aujourd'hui</div>
        </div>

        <div
          className="ui-card ui-kpi"
          title={receivableItems.length > 0 ? receivableItems.map((item: any) => `${item.label} : ${money(item.amount)} DH`).join('\n') : undefined}
        >
          <div className="ui-kpi-top">
            <span className="ui-label">Reste à encaisser</span>
            <span className="ui-ico is-grey"><Icons.Wallet /></span>
          </div>
          <div className="ui-value">{money(receivable.total)}<small>DH</small></div>
          <div className="ui-foot">{receivable.count || 0} vente{(receivable.count || 0) === 1 ? '' : 's'} en attente</div>
        </div>

        <div className="ui-card ui-kpi">
          <div className="ui-kpi-top">
            <span className="ui-label">Locations actives</span>
            <span className="ui-ico is-amber"><Icons.Calendar /></span>
          </div>
          <div className="ui-value">{stats?.activeRentalsCount || 0}<small>en cours</small></div>
          <div className="ui-foot">{dueToday.length} retour{dueToday.length === 1 ? '' : 's'} prévu{dueToday.length === 1 ? '' : 's'} aujourd'hui</div>
        </div>

        <div className="ui-card ui-kpi">
          <div className="ui-kpi-top">
            <span className="ui-label">Stock disponible</span>
            <span className="ui-ico"><Icons.Box /></span>
          </div>
          <div className="ui-value">{available}<small>pièces</small></div>
          <div className="ui-foot">sur {totalPieces} au total</div>
        </div>

        <div className="ui-card ui-kpi">
          <div className="ui-kpi-top">
            <span className="ui-label">Retards critiques</span>
            <span className={`ui-ico ${lateRentals.length > 0 ? 'is-red' : 'is-grey'}`}><Icons.Alert /></span>
          </div>
          <div className={`ui-value ${lateRentals.length > 0 ? 'is-red' : ''}`}>{lateRentals.length}<small>location{lateRentals.length === 1 ? '' : 's'}</small></div>
          <div className="ui-foot">{lateRentals.length > 0 ? 'à relancer aujourd\'hui' : 'aucun retard'}</div>
        </div>
      </div>

      {/* CA 7 JOURS + OCCUPATION DU STOCK */}
      <div className="ui-row-2">
        <div className="ui-card">
          <div className="ui-card-head">
            <span className="ui-label">Chiffre d'affaires · 7 derniers jours</span>
            {isAdmin && onNavigate && <button className="ui-link" onClick={() => onNavigate('reports')}>Voir les rapports</button>}
          </div>
          <div className="px-4 pb-3">
            {revenue7d.length === 0 ? (
              <div className="ui-empty">Aucune donnée sur les 7 derniers jours.</div>
            ) : (
              <div className="flex flex-col gap-[3px]">
                {revenue7d.map((day) => {
                  const isToday = day.label === todayLabel
                  const pct = Math.max(Math.round((Number(day.value || 0) / maxRevenue) * 100), Number(day.value) > 0 ? 3 : 0)
                  return (
                    <div key={day.label} className={`ui-bar-row ${isToday ? 'is-today' : ''}`}>
                      <span className="day">{day.label}</span>
                      <span className="ui-track"><span className="ui-fill" style={{ width: `${pct}%` }}></span></span>
                      <span className="amount">{money(day.value)} DH</span>
                    </div>
                  )
                })}
              </div>
            )}
            <div className="flex items-center justify-between mt-2 pt-2" style={{ borderTop: '1px solid var(--ui-line)', fontSize: 11, color: 'var(--ui-ink3)', fontWeight: 600 }}>
              <span>Meilleur jour : <b style={{ color: 'var(--ui-ink)' }}>{bestDay ? bestDay.label : '-'}</b></span>
              <span>Moyenne <b style={{ color: 'var(--ui-ink)' }}>{money(average7d)} DH</b></span>
            </div>
          </div>
        </div>

        <div className="ui-card">
          <div className="ui-card-head">
            <span className="ui-label">Occupation du stock</span>
            <span className="ui-chip is-count">{totalPieces} pièces</span>
          </div>
          <div className="px-4 pb-3">
            <div className="ui-stack">
              <span className="a" style={{ width: `${availablePct}%` }}></span>
              <span className="b" style={{ width: `${rentedPct}%` }}></span>
            </div>
            <div className="ui-legend mt-3">
              <div className="ui-legend-row">
                <span className="dot" style={{ background: 'var(--ui-accent)' }}></span>Disponible
                <span className="v">{available}</span><span className="p">{availablePct} %</span>
              </div>
              <div className="ui-legend-row">
                <span className="dot" style={{ background: '#9CBBA9' }}></span>En location
                <span className="v">{rented}</span><span className="p">{rentedPct} %</span>
              </div>
            </div>
            <div className="mt-3 pt-2" style={{ borderTop: '1px solid var(--ui-line)', fontSize: 11, color: 'var(--ui-ink3)', fontWeight: 600 }}>
              Taux d'occupation <b style={{ color: 'var(--ui-ink)', float: 'right', fontSize: 14 }}>{rentedPct} %</b>
            </div>
          </div>
        </div>
      </div>

      {/* ALERTES / RETOURS / RUPTURES */}
      <div className="ui-row-3">
        <div className="ui-card flex flex-col overflow-hidden">
          <div className="ui-card-head">
            <span className="ui-label" style={{ color: 'var(--ui-red)' }}>Alertes retours</span>
            <span className={`ui-chip is-count ${lateRentals.length > 0 ? 'is-red' : ''}`}>{lateRentals.length}</span>
          </div>
          <div className="ui-list overflow-y-auto custom-scrollbar" style={{ maxHeight: 176 }}>
            {lateRentals.length === 0 ? (
              <div className="ui-empty">Aucun retard détecté.</div>
            ) : (
              lateRentals.map((rental: any) => {
                const lateDays = Math.ceil((Date.now() - new Date(rental.endDate).getTime()) / (1000 * 60 * 60 * 24))
                return (
                  <div key={rental.id} className="ui-item">
                    <div className="who">
                      <div className="name">{rental.customer?.fullName}</div>
                      <div className="meta">
                        {rental.customer?.phone || rental.customer?.cin || 'sans téléphone'} · {rental.items?.[0]?.stockItem?.variant?.product?.name || 'Article'}
                      </div>
                    </div>
                    <div className="side">
                      <span className="ui-chip is-red">{lateDays} j</span>
                      {rental.customer?.phone && (
                        <a className="ui-btn is-small is-wa" href={waHref(rental.customer.phone)} target="_blank" rel="noreferrer" title="WhatsApp">
                          <Icons.WhatsApp /> WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        <div className="ui-card flex flex-col overflow-hidden">
          <div className="ui-card-head">
            <span className="ui-label" style={{ color: 'var(--ui-green)' }}>Retours aujourd'hui</span>
            <span className={`ui-chip is-count ${dueToday.length > 0 ? 'is-green' : ''}`}>{dueToday.length}</span>
          </div>
          <div className="ui-list overflow-y-auto custom-scrollbar" style={{ maxHeight: 176 }}>
            {dueToday.length === 0 ? (
              <div className="ui-empty">Aucun retour prévu aujourd'hui.</div>
            ) : (
              dueToday.map((rental: any) => {
                const end = new Date(rental.endDate)
                return (
                  <div key={rental.id} className="ui-item">
                    <span className="ui-chip is-accent ui-num">{two(end.getHours())}:{two(end.getMinutes())}</span>
                    <div className="who">
                      <div className="name">{rental.customerName || rental.reservationNum}</div>
                      <div className="meta">
                        {rental.productName || 'Article'}{rental.color ? ` · ${rental.color}` : ''}{rental.size ? ` · ${rental.size}` : ''}
                      </div>
                    </div>
                    {rental.phone && (
                      <a className="ui-btn is-small is-wa" href={waHref(rental.phone)} target="_blank" rel="noreferrer" title="WhatsApp">
                        <Icons.WhatsApp /> WhatsApp
                      </a>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>

        <div className="ui-card flex flex-col overflow-hidden">
          <div className="ui-card-head">
            <span className="ui-label" style={{ color: 'var(--ui-amber)' }}>Ruptures (vente)</span>
            <span className={`ui-chip is-count ${ruptures.length > 0 ? 'is-amber' : ''}`}>{ruptures.length}</span>
          </div>
          <div className="ui-list overflow-y-auto custom-scrollbar" style={{ maxHeight: 176 }}>
            {ruptures.length === 0 ? (
              <div className="ui-empty">Le stock est complet.</div>
            ) : (
              ruptures.map((item: any, index: number) => (
                <div key={`${item.product}-${item.color}-${item.size}-${index}`} className="ui-item">
                  <div className="who">
                    <div className="name">{item.product}</div>
                    <div className="meta">{item.color} · {item.size}</div>
                  </div>
                  <span className="ui-chip is-amber">Épuisé</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* DERNIÈRES TRANSACTIONS */}
      <div className="ui-card overflow-hidden">
        <div className="ui-card-head">
          <span className="ui-label">{isAdmin ? "Dernières transactions de l'équipe" : 'Vos dernières transactions'}</span>
          <button className="ui-link" onClick={() => onNavigate && onNavigate('history')}>Tout l'historique</button>
        </div>
        <div className="overflow-x-auto">
          <table className="ui-table">
            <thead>
              <tr>
                <th style={{ width: 130 }}>Ticket</th>
                <th style={{ width: 220 }}>Client</th>
                <th style={{ width: 130 }}>Type</th>
                <th className="r" style={{ width: 130 }}>Montant</th>
                <th className="r" style={{ width: 130 }}>Statut</th>
              </tr>
            </thead>
            <tbody>
              {activity.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 24, fontStyle: 'italic' }}>Aucune transaction enregistrée.</td>
                </tr>
              ) : (
                activity.map((row: any, index: number) => {
                  const chip = row.type === 'SALE' ? saleChip(row.status) : rentChip(row.status)
                  return (
                    <tr key={`${row.reference}-${index}`}>
                      <td className="ticket">{row.reference}</td>
                      <td className="strong">{row.customerName || '-'}</td>
                      <td>{row.type === 'SALE' ? 'Vente' : 'Location'}</td>
                      <td className="r">{money(row.amount)} DH</td>
                      <td className="r"><span className={`ui-chip ${chip.className}`}>{chip.label}</span></td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
