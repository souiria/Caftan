import { useState, useEffect } from 'react'

const Icons = {
  TrendingUp: () => <svg className="w-6 h-6 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>,
  Users: () => <svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>,
  Box: () => <svg className="w-6 h-6 text-emerald-800" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>,
  Alert: () => <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>,
  Warning: () => <svg className="w-5 h-5 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>,
  ShoppingBag: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>,
  Clock: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
  Check: () => <svg className="w-8 h-8 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>,
  Wallet: () => <svg className="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2" strokeWidth={2} /><circle cx="12" cy="12" r="2.5" strokeWidth={2} /><path strokeLinecap="round" strokeWidth={2} d="M6 12h.01M18 12h.01" /></svg>
}

export default function DashboardScreen() {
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
      console.error("Erreur de chargement des stats:", error)
    } finally {
      setIsLoading(false)
    }
  }

  // ==========================================
  // CALCULS POUR LES GRAPHIQUES (ADMIN ONLY)
  // ==========================================
  
  // 1. Données du graphique en barres (Transactions récentes)
  const chartData = stats?.recentActivity ? [...stats.recentActivity].reverse() : [];
  const maxAmount = chartData.length > 0 ? Math.max(...chartData.map(d => Number(d.amount)), 100) : 100;

  // 2. Données du graphique circulaire (Occupation du Stock)
  const availStock = stats?.totalStock || 0;
  const rentStock = stats?.activeRentalsCount || 0;
  const totalPieces = availStock + rentStock;
  const rentPct = totalPieces > 0 ? (rentStock / totalPieces) * 100 : 0;
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (rentPct / 100) * circumference;

  // 3. Reste à encaisser et retours du jour (préparés côté main, mis en forme ici)
  const receivable = stats?.receivable || { total: 0, count: 0, items: [] }
  const receivableItems: any[] = receivable.items || []
  const dueToday: any[] = stats?.dueToday || []

  if (isLoading) {
    return <div className="max-w-7xl mx-auto h-[80vh] flex items-center justify-center text-slate-400 font-bold animate-pulse">Chargement des données...</div>
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in duration-500 pb-10">
      
      {/* HEADER AVEC MESSAGE DE BIENVENUE */}
      <div className="flex justify-between items-end border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-3xl font-extrabold text-[#043927] tracking-tight flex items-center gap-3">
            Bonjour, {currentUser.username}
            <span className={`text-[10px] uppercase tracking-wider px-2 py-1 rounded-md font-black ${isAdmin ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
              {isAdmin ? 'Mode Administrateur' : 'Mode Caisse'}
            </span>
          </h2>
          <p className="text-slate-500 mt-1 font-medium">
            {isAdmin ? "Voici les performances globales de la boutique aujourd'hui." : "Voici vos performances et statistiques pour aujourd'hui."}
          </p>
        </div>
        <div className="text-right bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Aujourd'hui</p>
          <p className="text-base font-black text-[#043927] capitalize">
            {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
      </div>

      {/* ==========================================
          KPIs PRINCIPAUX
      ========================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-6 opacity-10 transform translate-x-4 -translate-y-4 group-hover:scale-110 transition-transform duration-500"><Icons.TrendingUp /></div>
          <div className="flex items-center space-x-4">
            <div className="p-3 bg-emerald-50 rounded-xl shadow-inner border border-emerald-100"><Icons.TrendingUp /></div>
            <div>
              <p className="text-xs font-black text-slate-400 uppercase tracking-wider">{isAdmin ? "CA Global (Jour)" : "Votre CA (Jour)"}</p>
              <h3 className="text-3xl font-black text-slate-800">{stats?.todayRevenue?.toLocaleString('fr-FR') || 0} <span className="text-lg text-emerald-500">DH</span></h3>
            </div>
          </div>
        </div>

        <div
          className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm relative overflow-hidden group"
          title={receivableItems.length > 0 ? receivableItems.map((item: any) => `${item.label} : ${item.amount} DH`).join('\n') : undefined}
        >
          <div className="absolute top-0 right-0 p-6 opacity-10 transform translate-x-4 -translate-y-4 group-hover:scale-110 transition-transform duration-500"><Icons.Wallet /></div>
          <div className="flex items-center space-x-4">
            <div className="p-3 bg-indigo-50 rounded-xl shadow-inner border border-indigo-100"><Icons.Wallet /></div>
            <div>
              <p className="text-xs font-black text-slate-400 uppercase tracking-wider">Reste à encaisser</p>
              <h3 className="text-3xl font-black text-slate-800">{Number(receivable.total || 0).toLocaleString('fr-FR')} <span className="text-lg text-indigo-500">DH</span></h3>
              <p className="text-[11px] font-bold text-slate-400 mt-1">{receivable.count || 0} vente{receivable.count === 1 ? '' : 's'} en attente</p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-6 opacity-10 transform translate-x-4 -translate-y-4 group-hover:scale-110 transition-transform duration-500"><Icons.Users /></div>
          <div className="flex items-center space-x-4">
            <div className="p-3 bg-amber-50 rounded-xl shadow-inner border border-amber-100"><Icons.Users /></div>
            <div>
              <p className="text-xs font-black text-slate-400 uppercase tracking-wider">Locations Actives</p>
              <h3 className="text-3xl font-black text-slate-800">{stats?.activeRentalsCount || 0} <span className="text-lg text-amber-500">en cours</span></h3>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-6 opacity-10 transform translate-x-4 -translate-y-4 group-hover:scale-110 transition-transform duration-500"><Icons.Box /></div>
          <div className="flex items-center space-x-4">
            <div className="p-3 bg-emerald-50/50 rounded-xl shadow-inner border border-emerald-100"><Icons.Box /></div>
            <div>
              <p className="text-xs font-black text-slate-400 uppercase tracking-wider">Stock Disponible</p>
              <h3 className="text-3xl font-black text-slate-800">{stats?.totalStock || 0} <span className="text-lg text-[#043927]">pièces</span></h3>
            </div>
          </div>
        </div>

        <div className={`p-6 rounded-2xl border shadow-sm relative overflow-hidden group ${stats?.lateRentals?.length > 0 ? 'bg-gradient-to-br from-red-50 to-orange-50 border-red-100' : 'bg-white border-slate-100'}`}>
          <div className={`absolute top-0 right-0 p-6 opacity-10 transform translate-x-4 -translate-y-4 group-hover:scale-110 transition-transform duration-500 ${stats?.lateRentals?.length > 0 ? 'text-red-500' : 'text-slate-300'}`}><Icons.Alert /></div>
          <div className="flex items-center space-x-4">
            <div className={`p-3 rounded-xl shadow-sm border ${stats?.lateRentals?.length > 0 ? 'bg-white border-red-200' : 'bg-slate-50 border-slate-200'}`}><Icons.Alert /></div>
            <div>
              <p className={`text-xs font-black uppercase tracking-wider ${stats?.lateRentals?.length > 0 ? 'text-red-400' : 'text-slate-400'}`}>Retards Critiques</p>
              <h3 className={`text-3xl font-black ${stats?.lateRentals?.length > 0 ? 'text-red-600' : 'text-slate-800'}`}>
                {stats?.lateRentals?.length || 0} <span className={`text-lg ${stats?.lateRentals?.length > 0 ? 'text-red-400' : 'text-slate-400'}`}>alertes</span>
              </h3>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* ==========================================
            URGENCES ET ALERTES (CÔTÉ GAUCHE)
        ========================================== */}
        <div className="lg:col-span-1 space-y-6">
          
          <div className="bg-white rounded-2xl border border-red-100 shadow-sm overflow-hidden flex flex-col h-[300px]">
            <div className="p-4 border-b border-red-100 bg-red-50 flex items-center justify-between">
              <h3 className="text-sm font-black text-red-800 uppercase tracking-wider flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.8)]"></span>
                Alertes Retours
              </h3>
              <span className="bg-red-200 text-red-800 text-xs font-bold px-2 py-1 rounded-full">{stats?.lateRentals?.length || 0}</span>
            </div>
            
            <div className="p-3 flex-1 overflow-y-auto bg-slate-50/50 custom-scrollbar">
              {stats?.lateRentals?.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center">
                  <Icons.Check />
                  <p className="mt-2 text-sm font-medium">Aucun retard détecté.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {stats?.lateRentals?.map((rental: any) => {
                    const diffTime = new Date().getTime() - new Date(rental.endDate).getTime()
                    const lateDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
                    return (
                      <div key={rental.id} className="bg-white p-3 rounded-xl border border-red-200 shadow-sm hover:border-red-400 transition-colors">
                        <div className="flex justify-between items-start mb-1">
                          <p className="font-bold text-slate-800 text-sm">{rental.customer.fullName}</p>
                          <span className="text-[10px] font-black bg-red-100 text-red-700 px-1.5 py-0.5 rounded uppercase">{lateDays} jours</span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono mb-2">📞 {rental.customer.phone || rental.customer.cin}</p>
                        <div className="flex justify-between items-center">
                          <p className="text-[11px] font-bold text-slate-700 bg-slate-50 p-1.5 rounded truncate flex-1">
                            {rental.items[0]?.stockItem?.variant?.product?.name}
                          </p>
                          {rental.customer.phone && (
                            <a href={`https://wa.me/${rental.customer.phone.replace(/[^0-9]/g, '')}`} target="_blank" rel="noreferrer" className="bg-[#25D366] hover:bg-[#1da851] text-white p-1.5 rounded-lg ml-2 transition-transform hover:scale-105" title="WhatsApp">
                              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 00-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                            </a>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden flex flex-col h-[300px]">
            <div className="p-4 border-b border-emerald-100 bg-emerald-50 flex items-center justify-between">
              <h3 className="text-sm font-black text-emerald-800 uppercase tracking-wider flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]"></span>
                Retours aujourd'hui
              </h3>
              <span className="bg-emerald-200 text-emerald-800 text-xs font-bold px-2 py-1 rounded-full">{dueToday.length}</span>
            </div>

            <div className="p-3 flex-1 overflow-y-auto bg-slate-50/50 custom-scrollbar">
              {dueToday.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center">
                  <Icons.Check />
                  <p className="mt-2 text-sm font-medium">Aucun retour prévu aujourd'hui.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {dueToday.map((rental: any) => (
                    <div key={rental.id} className="bg-white p-3 rounded-xl border border-emerald-200 shadow-sm hover:border-emerald-400 transition-colors">
                      <div className="flex justify-between items-start mb-1">
                        <p className="font-bold text-slate-800 text-sm truncate">{rental.customerName || rental.reservationNum}</p>
                        <span className="text-[10px] font-black bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded uppercase shrink-0 ml-2">
                          {new Date(rental.endDate).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono mb-2">{rental.phone ? `📞 ${rental.phone}` : 'Pas de téléphone'}</p>
                      <div className="flex justify-between items-center">
                        <p className="text-[11px] font-bold text-slate-700 bg-slate-50 p-1.5 rounded truncate flex-1">
                          {rental.productName || 'Article'}{rental.color ? ` • ${rental.color}` : ''}{rental.size ? ` • ${rental.size}` : ''}
                        </p>
                        {rental.phone && (
                          <a href={`https://wa.me/${rental.phone.replace(/[^0-9]/g, '')}`} target="_blank" rel="noreferrer" className="bg-[#25D366] hover:bg-[#1da851] text-white p-1.5 rounded-lg ml-2 transition-transform hover:scale-105" title="WhatsApp">
                              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 00-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                            </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-orange-100 shadow-sm overflow-hidden flex flex-col h-[280px]">
            <div className="p-4 border-b border-orange-100 bg-orange-50 flex items-center justify-between">
              <h3 className="text-sm font-black text-orange-800 uppercase tracking-wider flex items-center gap-2">
                <Icons.Warning /> Ruptures (Vente)
              </h3>
              <span className="bg-orange-200 text-orange-800 text-xs font-bold px-2 py-1 rounded-full">{stats?.lowStockAlerts?.length || 0}</span>
            </div>
            <div className="p-3 flex-1 overflow-y-auto bg-orange-50/10 custom-scrollbar">
              {stats?.lowStockAlerts?.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center">
                  <Icons.Check />
                  <p className="mt-2 text-sm font-medium">Le stock est parfait.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {stats?.lowStockAlerts?.map((item: any, idx: number) => (
                    <div key={idx} className="p-3 bg-white border border-orange-200 rounded-xl shadow-sm flex justify-between items-center">
                      <div>
                        <p className="font-bold text-slate-800 text-sm">{item.product}</p>
                        <p className="text-[11px] text-slate-500">{item.color} • {item.size}</p>
                      </div>
                      <span className="bg-orange-100 text-orange-700 font-black px-2 py-1 rounded text-[10px] uppercase">Épuisé</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

        </div>

        {/* ==========================================
            GRAPHIQUES ET ACTIVITÉ (CÔTÉ DROIT)
        ========================================== */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          
          {/* 🔴 GRAPHIQUES (Visibles uniquement par les Admins) */}
          {isAdmin && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 shrink-0">
              
              {/* Graphique 1 : Évolution des transactions */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex flex-col h-64">
                <h3 className="text-xs font-black text-slate-500 uppercase tracking-wider mb-1">Montants des dernières transactions</h3>
                {chartData.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center text-slate-400 text-xs italic">Aucune donnée aujourd'hui</div>
                ) : (
                  <>
                    <div className="flex flex-1 mt-4">
                      
                      {/* 🔴 L'Axe Y (Échelle de gauche) */}
                      <div className="flex flex-col justify-between text-[9px] text-slate-400 font-bold py-1 pr-2 border-r border-slate-100">
                        <span>{maxAmount} DH</span>
                        <span>{Math.round(maxAmount / 2)} DH</span>
                        <span>0 DH</span>
                      </div>
                      
                      {/* 🔴 La zone du graphique */}
                      <div className="flex items-end flex-1 gap-2 pl-2 pb-1 border-b border-slate-100 relative h-full">
                        {chartData.map((data, i) => (
                          <div key={i} className="flex-1 flex flex-col justify-end items-center group relative h-full">
                            
                            {/* 🔴 Le Montant affiché en PERMANENCE */}
                            <span className="text-[9px] font-black text-slate-500 mb-1 z-10 drop-shadow-sm">
                              {data.amount >= 1000 ? `${(data.amount / 1000).toFixed(1)}k` : data.amount}
                            </span>
                            
                            {/* Tooltip au survol pour le détail précis */}
                            <div className="opacity-0 group-hover:opacity-100 absolute -top-8 bg-slate-800 text-white text-[10px] px-2 py-1 rounded pointer-events-none transition-opacity whitespace-nowrap z-20 shadow-lg">
                              {new Date(data.date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} • {data.amount} DH
                            </div>
                            
                            {/* La barre */}
                            <div
                              className={`w-full max-w-[24px] rounded-t-sm transition-all duration-300 ${data.type === 'SALE' ? 'bg-emerald-400 group-hover:bg-emerald-500' : 'bg-amber-400 group-hover:bg-amber-500'}`}
                              style={{ height: `${Math.max((data.amount / maxAmount) * 100, 2)}%` }}
                            ></div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Légende en bas */}
                    <div className="flex justify-between items-center mt-3 shrink-0">
                      <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Chronologie →</span>
                      <div className="flex gap-3">
                        <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-400"></span>Ventes</span>
                        <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-amber-400"></span>Locations</span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Graphique 2 : Répartition du Stock (Donut Chart SVG) */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex flex-col h-64">
                <h3 className="text-xs font-black text-slate-500 uppercase tracking-wider mb-2">Occupation du Stock Global</h3>
                <div className="flex items-center justify-between flex-1 px-2">
                  <div className="relative w-32 h-32 flex items-center justify-center">
                    <svg className="w-full h-full transform -rotate-90 drop-shadow-sm" viewBox="0 0 100 100">
                      <circle cx="50" cy="50" r={radius} fill="transparent" stroke="#10b981" strokeWidth="14" />
                      <circle cx="50" cy="50" r={radius} fill="transparent" stroke="#f59e0b" strokeWidth="14"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        strokeLinecap="round"
                        className="transition-all duration-1000 ease-out"
                      />
                    </svg>
                    <div className="absolute flex flex-col items-center justify-center">
                      <span className="text-2xl font-black text-slate-800 leading-none">{totalPieces}</span>
                      <span className="text-[9px] text-slate-400 font-bold uppercase mt-1 tracking-wider">Pièces</span>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mb-1"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Disponible</p>
                      <p className="text-xl font-black text-slate-800">{availStock}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mb-1"><span className="w-2 h-2 rounded-full bg-amber-500"></span> En Location</p>
                      <p className="text-xl font-black text-slate-800">{rentStock}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TABLEAU DES ACTIVITÉS RÉCENTES */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden flex-1 flex flex-col min-h-[300px]">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
              <h3 className="text-sm font-black text-[#043927] uppercase tracking-wider">
                {isAdmin ? "Dernières Transactions de l'Équipe" : "Vos Dernières Transactions"}
              </h3>
            </div>
            
            <div className="flex-1 overflow-y-auto custom-scrollbar">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-100 text-slate-500 uppercase text-[10px] sticky top-0 z-10 shadow-sm">
                  <tr>
                    <th className="p-4 font-bold">Type</th>
                    <th className="p-4 font-bold">Description</th>
                    <th className="p-4 font-bold">Heure</th>
                    <th className="p-4 font-bold text-right">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats?.recentActivity?.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-10 text-center text-slate-400 italic font-bold">
                        Aucune transaction aujourd'hui.
                      </td>
                    </tr>
                  ) : (
                    stats?.recentActivity?.map((activity: any, index: number) => (
                      <tr key={index} className="hover:bg-slate-50 transition-colors">
                        <td className="p-4">
                          {activity.type === 'SALE' ? (
                            <span className="flex items-center gap-1.5 text-[10px] font-black uppercase text-emerald-700 bg-emerald-100 px-2 py-1 rounded w-max">
                              <Icons.ShoppingBag /> Vente
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5 text-[10px] font-black uppercase text-amber-700 bg-amber-100 px-2 py-1 rounded w-max">
                              <Icons.Clock /> Location
                            </span>
                          )}
                        </td>
                        <td className="p-4 font-bold text-slate-700">{activity.title}</td>
                        <td className="p-4 text-slate-500 text-xs font-mono">
                          {new Date(activity.date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="p-4 text-right font-black text-[#043927] text-base">
                          {activity.amount} <span className="text-xs text-slate-400 font-bold">DH</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          
        </div>

      </div>
    </div>
  )
}