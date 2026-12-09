import { useState } from 'react'
import { Toaster } from 'react-hot-toast'
import LoginScreen from './screens/LoginScreen'
import ProductsScreen from './screens/ProductsScreen'
import DashboardScreen from './screens/DashboardScreen'
import POSScreen from './screens/POSScreen'
import RentalsScreen from './screens/RentalsScreen'
import CustomersScreen from './screens/CustomersScreen'
import StockScreen from './screens/StockScreen'
import UsersScreen from './screens/UsersScreen'
import SalesHistoryScreen from './screens/SalesHistoryScreen'
import ReportsScreen from './screens/ReportsScreen'
import SettingsScreen from './screens/SettingsScreen'
import CompanyScreen from './screens/CompanyScreen'

const MenuIcons = {
  Dashboard: () => <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>,
  POS: () => <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" /></svg>,
  Rentals: () => <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>,
  Clients: () => <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>,
  Stock: () => <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>,
  Products: () => <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" /></svg>,
  History: () => <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>,
  Users: () => <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>,
  Reports: () => <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>,
  Settings: () => <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>,
  Store: () => <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>,
  MenuToggle: () => <svg className="w-6 h-6 text-slate-400 hover:text-amber-500 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h7" /></svg>
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<any>(() => {
    const savedUser = sessionStorage.getItem('caftan_current_user')
    return savedUser ? JSON.parse(savedUser) : null
  })
  
  const [currentScreen, setCurrentScreen] = useState('dashboard')
  const [isSidebarOpen, setIsSidebarOpen] = useState(true)

  const handleLogin = (user: any) => {
    setCurrentUser(user)
    sessionStorage.setItem('caftan_current_user', JSON.stringify(user))
  }

  const handleLogout = () => {
    setCurrentUser(null)
    sessionStorage.removeItem('caftan_current_user')
    setCurrentScreen('dashboard')
  }

  if (!currentUser) {
    return <LoginScreen onLogin={handleLogin} />
  }

  const renderScreen = () => {
    switch (currentScreen) {
      case 'dashboard': return <DashboardScreen />
      case 'pos': return <POSScreen />
      case 'history': return <SalesHistoryScreen />
      case 'rentals': return <RentalsScreen />
      case 'clients': return <CustomersScreen />
      case 'stock': return <StockScreen />
      case 'products': return <ProductsScreen />
      case 'reports': return currentUser.role === 'SUPER_ADMIN' ? <ReportsScreen /> : <DashboardScreen />
      case 'users': return currentUser.role === 'SUPER_ADMIN' ? <UsersScreen /> : <DashboardScreen />
      case 'settings': return currentUser.role === 'SUPER_ADMIN' ? <SettingsScreen /> : <DashboardScreen />
      case 'company': return currentUser.role === 'SUPER_ADMIN' ? <CompanyScreen /> : <DashboardScreen />
      default: return <DashboardScreen />
    }
  }

  const NavButton = ({ id, label, icon, isAdminSection = false }: any) => {
    const isActive = currentScreen === id
    const baseClasses = `w-full rounded-xl font-bold transition-all duration-200 flex items-center group relative overflow-hidden ${isSidebarOpen ? 'px-4 py-3.5 gap-3 justify-start' : 'p-3.5 justify-center'}`
    
    // Style Admin (Or/Ambre) vs Style Employé (Émeraude) basé sur le logo
    const activeClasses = isAdminSection 
      ? "bg-gradient-to-r from-amber-600 to-yellow-500 text-slate-900 shadow-lg shadow-amber-900/30 translate-x-1" 
      : "bg-gradient-to-r from-[#043927] to-emerald-700 text-white shadow-lg shadow-emerald-900/50 translate-x-1"
      
    const inactiveClasses = "text-slate-400 hover:bg-slate-800 hover:text-amber-500 hover:translate-x-1"

    return (
      <button 
        onClick={() => setCurrentScreen(id)} 
        className={`${baseClasses} ${isActive ? activeClasses : inactiveClasses}`}
        title={!isSidebarOpen ? label : ''} 
      >
        {isActive && <div className={`absolute left-0 top-0 bottom-0 w-1 ${isAdminSection ? 'bg-slate-900/30' : 'bg-white/30'} rounded-r-md`}></div>}
        <div className={`transition-transform duration-200 ${isActive ? 'scale-110' : 'group-hover:scale-110'}`}>
          {icon}
        </div>
        {isSidebarOpen && <span className="tracking-wide text-sm whitespace-nowrap">{label}</span>}
      </button>
    )
  }

  return (
    <div className="flex h-screen bg-[#F8F9FA] text-slate-800 font-sans overflow-hidden">
      <Toaster position="top-center" reverseOrder={false} />
      
      {/* SIDEBAR DYNAMIQUE */}
      <div className={`${isSidebarOpen ? 'w-72' : 'w-20'} transition-all duration-300 ease-in-out bg-[#07130F] text-white flex flex-col shadow-2xl z-10 print:hidden relative border-r border-emerald-900/30`}>
        
        {/* EN-TÊTE LOGO (Affiche l'image du logo) */}
        <div className={`p-4 flex items-center ${isSidebarOpen ? 'justify-between' : 'justify-center flex-col gap-4'}`}>
          <div className="flex items-center gap-3 overflow-hidden">
            {isSidebarOpen ? (
              <div className="bg-[#FAF9F6] p-1.5 rounded-xl shadow-inner animate-in fade-in duration-300">
                <img src="./logo.jpg" alt="Dar Al Caftan" className="h-16 w-auto object-contain rounded-lg" />
              </div>
            ) : (
              <div className="bg-[#FAF9F6] p-1 rounded-xl shadow-inner">
                <img src="./logo.jpg" alt="Logo" className="w-10 h-10 object-cover rounded-lg" />
              </div>
            )}
          </div>
          
          <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-lg hover:bg-emerald-900/50 transition-colors">
            <MenuIcons.MenuToggle />
          </button>
        </div>
        
        {/* NAVIGATION PRINCIPALE */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1 custom-scrollbar overflow-x-hidden">
          
          {isSidebarOpen ? (
            <p className="text-[10px] font-black tracking-widest text-emerald-600/70 uppercase mb-3 ml-2 mt-2">Général</p>
          ) : (
            <div className="h-4"></div>
          )}
          
          <NavButton id="dashboard" label="Tableau de Bord" icon={<MenuIcons.Dashboard />} />
          <NavButton id="pos" label="Vente (Caisse)" icon={<MenuIcons.POS />} />
          <NavButton id="rentals" label="Location & Planning" icon={<MenuIcons.Rentals />} />
          <NavButton id="clients" label="Clients" icon={<MenuIcons.Clients />} />
          
          <div className="my-4 border-t border-emerald-900/30 mx-2"></div>
          
          {isSidebarOpen && <p className="text-[10px] font-black tracking-widest text-emerald-600/70 uppercase mb-3 ml-2">Inventaire</p>}
          
          <NavButton id="stock" label="État du Stock" icon={<MenuIcons.Stock />} />
          <NavButton id="products" label="Produits & Variantes" icon={<MenuIcons.Products />} />
          <NavButton id="history" label="Historique & Livraisons" icon={<MenuIcons.History />} />
          
          {/* ADMINISTRATION (SUPER_ADMIN) */}
          {currentUser.role === 'SUPER_ADMIN' && (
            <div className="mt-4 mb-4">
              <div className="h-px w-full bg-emerald-900/30 mb-4"></div>
              {isSidebarOpen && (
                <p className="text-[10px] font-black tracking-widest text-amber-500/70 uppercase mb-3 ml-2 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span> Administration
                </p>
              )}
              <div className="space-y-1">
                <NavButton id="users" label="Équipe & Accès" icon={<MenuIcons.Users />} isAdminSection={true} />
                <NavButton id="reports" label="Rapports & Bénéfices" icon={<MenuIcons.Reports />} isAdminSection={true} />
                <NavButton id="settings" label="Listes & Catégories" icon={<MenuIcons.Settings />} isAdminSection={true} />
                <NavButton id="company" label="Profil Entreprise" icon={<MenuIcons.Store />} isAdminSection={true} />
              </div>
            </div>
          )}
        </div>

        {/* PROFIL EN BAS */}
        <div className={`p-3 m-3 rounded-2xl bg-[#0A1B15] border border-emerald-900/40 flex items-center backdrop-blur-sm ${isSidebarOpen ? 'justify-between' : 'justify-center flex-col gap-3'}`}>
          <div className={`flex items-center gap-3 ${!isSidebarOpen && 'justify-center'}`}>
            <div className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center font-black text-sm shadow-inner ${currentUser.role === 'SUPER_ADMIN' ? 'bg-amber-500/20 text-amber-500 border border-amber-500/30' : 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/30'}`}>
              {currentUser.username.charAt(0).toUpperCase()}
            </div>
            {isSidebarOpen && (
              <div className="overflow-hidden animate-in fade-in duration-300">
                <p className="font-bold text-sm text-white truncate max-w-[100px] leading-tight">{currentUser.username}</p>
                <p className="text-[9px] text-emerald-600 font-bold tracking-widest uppercase mt-0.5">{currentUser.role === 'SUPER_ADMIN' ? 'Administrateur' : 'Employé'}</p>
              </div>
            )}
          </div>
          <button onClick={handleLogout} title="Déconnexion" className="w-8 h-8 shrink-0 flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
          </button>
        </div>
      </div>

      {/* ZONE DYNAMIQUE */}
      <div className="flex-1 overflow-y-auto p-10 relative custom-scrollbar bg-[#F8F9FA]">
        {renderScreen()}
      </div>
    </div>
  )
}