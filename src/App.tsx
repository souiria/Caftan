import { useState } from 'react'
import { Toaster } from 'react-hot-toast'
import LoginScreen from './screens/LoginScreen'
import ProductsScreen from './screens/ProductsScreen'
import DashboardScreen from './screens/DashboardScreen'
import POSScreen from './screens/POSScreen'
import RentalsScreen from './screens/RentalsScreen'
import StockScreen from './screens/StockScreen'
import UsersScreen from './screens/UsersScreen'
import SalesHistoryScreen from './screens/SalesHistoryScreen'
import ReportsScreen from './screens/ReportsScreen'
import SettingsScreen from './screens/SettingsScreen'
import CompanyScreen from './screens/CompanyScreen'
import CustomersScreen from './screens/CustomersScreen'
import TraceabilityScreen from './screens/TraceabilityScreen'
const MenuIcons = {
  Dashboard: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <rect x="3" y="3" width="7" height="7" rx="1.5" strokeWidth={1.8} />
      <rect x="14" y="3" width="7" height="7" rx="1.5" strokeWidth={1.8} />
      <rect x="3" y="14" width="7" height="7" rx="1.5" strokeWidth={1.8} />
      <rect x="14" y="14" width="7" height="7" rx="1.5" strokeWidth={1.8} />
    </svg>
  ),
  POS: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <rect x="2" y="7" width="20" height="12" rx="2" strokeWidth={1.8} />
      <path d="M6 7V5h12v2" strokeWidth={1.8} />
    </svg>
  ),
  Rentals: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <rect x="3" y="5" width="18" height="16" rx="2" strokeWidth={1.8} />
      <path d="M8 3v4M16 3v4M3 11h18" strokeWidth={1.8} />
    </svg>
  ),
  Clients: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <circle cx="9" cy="8" r="3.2" strokeWidth={1.8} />
      <path d="M2.5 20a6.5 6.5 0 0113 0M16.5 11a3 3 0 100-6M18 20a5.5 5.5 0 00-2-4.3" strokeWidth={1.8} />
    </svg>
  ),
  Stock: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path d="M21 7l-9-4-9 4 9 4 9-4zM3 7v10l9 4 9-4V7" strokeWidth={1.8} />
    </svg>
  ),
  Products: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path d="M4 19V5a2 2 0 012-2h9l5 5v11a2 2 0 01-2 2H6a2 2 0 01-2-2z" strokeWidth={1.8} />
      <path d="M9 13h6M9 17h4" strokeWidth={1.8} />
    </svg>
  ),
  History: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2" strokeWidth={1.8} />
      <rect x="9" y="3" width="6" height="4" rx="1" strokeWidth={1.8} />
      <path d="M9 12h6M9 16h4" strokeWidth={1.8} />
    </svg>
  ),
  Users: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <circle cx="12" cy="8" r="3.2" strokeWidth={1.8} />
      <path d="M5 20a7 7 0 0114 0" strokeWidth={1.8} />
    </svg>
  ),
  Reports: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" strokeWidth={1.8} />
    </svg>
  ),
  Settings: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="3" strokeWidth={1.8} />
      <path
        d="M19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 01-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 01-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 012.8-2.8l.1.1a1.7 1.7 0 001.9.3H9a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 012.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9V9a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z"
        strokeWidth={1.8}
      />
    </svg>
  ),
  Store: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path d="M4 21V6l8-3 8 3v15" strokeWidth={1.8} />
      <path d="M9 21v-5h6v5" strokeWidth={1.8} />
    </svg>
  ),
  MenuToggle: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path d="M4 6h16M4 12h16M4 18h7" strokeWidth={2} />
    </svg>
  ),
  Traceability: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <circle cx="11" cy="11" r="6.5" strokeWidth={1.8} />
      <path d="M20 20l-4.2-4.2" strokeWidth={1.8} />
      <path d="M8.5 11h5M8.5 8.5h5M8.5 13.5h3" strokeWidth={1.5} />
    </svg>
  ),
  Logout: () => (
    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path d="M15 17l5-5-5-5M20 12H9M12 20H6a2 2 0 01-2-2V6a2 2 0 012-2h6" strokeWidth={1.8} />
    </svg>
  ),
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
    // Après un changement d'utilisateur, la fenêtre reprend le clavier sans attendre un clic
    setTimeout(() => {
      try {
        ;(window as any).api?.focusWindow?.()
      } catch (e) {}
    }, 50)
  }

  const handleLogout = () => {
    setCurrentUser(null)
    sessionStorage.removeItem('caftan_current_user')
    setCurrentScreen('dashboard')
    setTimeout(() => {
      try {
        ;(window as any).api?.focusWindow?.()
      } catch (e) {}
    }, 50)
  }

  if (!currentUser) {
    return <LoginScreen onLogin={handleLogin} />
  }

  const isAdmin = currentUser.role === 'SUPER_ADMIN'
  const renderScreen = () => {
    switch (currentScreen) {
      case 'dashboard':
        return <DashboardScreen onNavigate={setCurrentScreen} />
      case 'pos':
        return <POSScreen />
      case 'history':
        return <SalesHistoryScreen />
      case 'rentals':
        return <RentalsScreen />
      case 'clients':
        return <CustomersScreen />
      case 'stock':
        return <StockScreen />
      case 'products':
        return <ProductsScreen />
      case 'reports':
        return isAdmin ? <ReportsScreen /> : <DashboardScreen onNavigate={setCurrentScreen} />
      case 'users':
        return isAdmin ? <UsersScreen /> : <DashboardScreen onNavigate={setCurrentScreen} />
      case 'settings':
        return isAdmin ? <SettingsScreen /> : <DashboardScreen onNavigate={setCurrentScreen} />
      case 'company':
        return isAdmin ? <CompanyScreen /> : <DashboardScreen onNavigate={setCurrentScreen} />
      case 'traceability':
        return isAdmin ? <TraceabilityScreen /> : <DashboardScreen onNavigate={setCurrentScreen} />
      default:
        return <DashboardScreen onNavigate={setCurrentScreen} />
    }
  }

  const NavButton = ({ id, label, icon }: any) => {
    const isActive = currentScreen === id
    return (
      <button onClick={() => setCurrentScreen(id)} className={`ui-nav-item ${isActive ? 'is-active' : ''} ${isSidebarOpen ? '' : 'is-collapsed'}`} title={!isSidebarOpen ? label : ''}>
        {icon}
        {isSidebarOpen && <span className="truncate">{label}</span>}
      </button>
    )
  }

  return (
    <div className="flex h-screen overflow-hidden text-[13px]">
      <Toaster position="top-center" reverseOrder={false} />

      {/* BARRE LATÉRALE  */}
      <aside className={`ui-sidebar ${isSidebarOpen ? '' : 'is-collapsed'}`}>
        <div className="ui-brand">
          <img src="./logo.jpg" alt="Dar Al Caftan" />
          {isSidebarOpen && (
            <div className="min-w-0">
              <div className="ui-brand-name truncate">Dar Al Caftan</div>
              <div className="ui-brand-sub">Gestion</div>
            </div>
          )}
        </div>
        <button
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className="ui-nav-item"
          style={{ justifyContent: isSidebarOpen ? 'flex-start' : 'center', marginBottom: 6 }}
          title={isSidebarOpen ? 'Réduire le menu' : 'Ouvrir le menu'}
        >
          <MenuIcons.MenuToggle />
          {isSidebarOpen && <span>Réduire</span>}
        </button>
        <div className="flex-1 overflow-y-auto custom-scrollbar overflow-x-hidden -mx-1 px-1">
          {isSidebarOpen && <div className="ui-nav-label">Général</div>}
          <div className="ui-nav">
            <NavButton id="dashboard" label="Tableau de bord" icon={<MenuIcons.Dashboard />} />
            <NavButton id="pos" label="Vente (Caisse)" icon={<MenuIcons.POS />} />
            <NavButton id="rentals" label="Location & Planning" icon={<MenuIcons.Rentals />} />
            <NavButton id="clients" label="Clients" icon={<MenuIcons.Clients />} />
          </div>
          <div className="ui-nav-sep"></div>
          {isSidebarOpen && <div className="ui-nav-label">Inventaire</div>}
          <div className="ui-nav">
            <NavButton id="stock" label="État du stock" icon={<MenuIcons.Stock />} />
            <NavButton id="products" label="Produits & variantes" icon={<MenuIcons.Products />} />
            <NavButton id="history" label="Historique & livraisons" icon={<MenuIcons.History />} />
          </div>
          {isAdmin && (
            <>
              <div className="ui-nav-sep"></div>
              {isSidebarOpen && <div className="ui-nav-label">Administration</div>}
              <div className="ui-nav">
                <NavButton id="users" label="Équipe & accès" icon={<MenuIcons.Users />} />
                <NavButton id="reports" label="Rapports & bénéfices" icon={<MenuIcons.Reports />} />
                <NavButton id="settings" label="Listes & catégories" icon={<MenuIcons.Settings />} />
                <NavButton id="company" label="Profil entreprise" icon={<MenuIcons.Store />} />
                <NavButton id="traceability" label="Traçabilité" icon={<MenuIcons.Traceability />} />
              </div>
            </>
          )}
        </div>
        <div className="ui-side-foot">
          <div className="ui-avatar">{currentUser.username.charAt(0).toUpperCase()}</div>
          {isSidebarOpen && (
            <div className="min-w-0">
              <div className="who">{currentUser.username}</div>
              <div className="role">{isAdmin ? 'Administrateur' : 'Employé'}</div>
            </div>
          )}
          <button onClick={handleLogout} title="Déconnexion" className="ml-auto flex items-center justify-center rounded-lg" style={{ width: 32, height: 32, color: '#6E8A7C', flex: '0 0 32px' }}>
            <MenuIcons.Logout />
          </button>
        </div>
      </aside>

      {/* ZONE DE CONTENU  */}
      <main className="ui-main custom-scrollbar">{renderScreen()}</main>
    </div>
  )
}
