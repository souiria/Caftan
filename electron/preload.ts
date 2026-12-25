import { contextBridge, ipcRenderer } from 'electron'

console.log('=================================')
console.log('✅ PRELOAD SCRIPT STARTED')
console.log('=================================')

try {
  contextBridge.exposeInMainWorld('api', {
    
    // ==========================================
    // AUTHENTIFICATION & UTILISATEURS
    // ==========================================
    login: (credentials: any) => ipcRenderer.invoke('login', credentials),
    getUsers: () => ipcRenderer.invoke('get-users'),
    createUser: (data: any) => ipcRenderer.invoke('create-user', data),
    updateUser: (data: any) => ipcRenderer.invoke('update-user', data),

    // ==========================================
    // CATALOGUE & STOCK
    // ==========================================
    getProducts: () => ipcRenderer.invoke('get-products'),
    createProduct: (data: any) => ipcRenderer.invoke('create-product', data),
    createVariant: (data: any) => ipcRenderer.invoke('create-variant', data),
    // Arrivage ajouté depuis la fiche produit (admin) : quantité + prix d'achat + fournisseur + date
    createArrivage: (data: any) => ipcRenderer.invoke('create-arrivage', data),
    updateVariant: (data: any) => ipcRenderer.invoke('update-variant', data),
    transferStock: (data: any) => ipcRenderer.invoke('transfer-stock', data),
    saveImageLocally: (filePath: string) => ipcRenderer.invoke('save-image-locally', filePath),
    printLabel: () => ipcRenderer.invoke('print-label'),
    getItemByBarcode: (barcode: string) => ipcRenderer.invoke('get-item-by-barcode', barcode),
    // Traçabilité (admin) : l'histoire complète d'un article par son code
    getTraceability: (code: string) => ipcRenderer.invoke('get-traceability', code),
    // Traçabilité : activité récente (affichée à l'ouverture) et recherche par nom de produit
    getTraceabilityFeed: () => ipcRenderer.invoke('get-traceability-feed'),
    searchArticles: (query: string) => ipcRenderer.invoke('search-articles', query),
    // Rend le clavier à la fenêtre (après un changement d'utilisateur par exemple)
    focusWindow: () => ipcRenderer.invoke('focus-window'),
    
    // ==========================================
    // LOCATIONS
    // ==========================================
    getActiveRentals: () => ipcRenderer.invoke('get-active-rentals'),
    createRental: (data: any) => ipcRenderer.invoke('create-rental', data),
    returnRental: (data: any) => ipcRenderer.invoke('return-rental', data),
    getAvailableRentStock: (dates: any) => ipcRenderer.invoke('get-available-rent-stock', dates),
    
    // ==========================================
    // DASHBOARD
    // ==========================================
    getDashboardStats: () => ipcRenderer.invoke('get-dashboard-stats'),
    // CAISSE
    createSale: (data: any) => ipcRenderer.invoke('create-sale', data),
// CLIENTS
    getCustomers: () => ipcRenderer.invoke('get-customers'),
    // VENTES & HISTORIQUE
    getSales: () => ipcRenderer.invoke('get-sales'),
    updateSaleStatus: (data: any) => ipcRenderer.invoke('update-sale-status', data),
    // RETOUR / ANNULATION DE VENTE
    getSaleForReturn: (code: string) => ipcRenderer.invoke('get-sale-for-return', code),
    cancelSaleWithRefund: (data: any) => ipcRenderer.invoke('cancel-sale-with-refund', data),
    // RAPPORTS
    getReportsData: (data: any) => ipcRenderer.invoke('get-reports-data', data),
    getMissingPurchasePrices: () => ipcRenderer.invoke('get-missing-purchase-prices'),
    // PARAMÈTRES (CATÉGORIES & TISSUS)
   // PARAMÈTRES (CATÉGORIES & TISSUS)
    getCategories: () => ipcRenderer.invoke('get-categories'),
    addCategory: (name: string) => ipcRenderer.invoke('add-category', name),
    deleteCategory: (id: string) => ipcRenderer.invoke('delete-category', id),
    
    getFabrics: () => ipcRenderer.invoke('get-fabrics'),
    addFabric: (name: string) => ipcRenderer.invoke('add-fabric', name),
    deleteFabric: (id: string) => ipcRenderer.invoke('delete-fabric', id),
    // FOURNISSEURS (liste gérée)
    getSuppliers: () => ipcRenderer.invoke('get-suppliers'),
    createSupplier: (data: any) => ipcRenderer.invoke('create-supplier', data),
    updateSupplier: (data: any) => ipcRenderer.invoke('update-supplier', data),
    setSupplierActive: (data: any) => ipcRenderer.invoke('set-supplier-active', data),
    deleteSupplier: (id: string) => ipcRenderer.invoke('delete-supplier', id),
    // TAILLES (liste gérée)
    getSizes: () => ipcRenderer.invoke('get-sizes'),
    createSize: (data: any) => ipcRenderer.invoke('create-size', data),
    updateSize: (data: any) => ipcRenderer.invoke('update-size', data),
    setSizeActive: (data: any) => ipcRenderer.invoke('set-size-active', data),
    deleteSize: (id: string) => ipcRenderer.invoke('delete-size', id),
    // GESTION DES CLIENTS
    addCustomer: (data: any) => ipcRenderer.invoke('add-customer', data),
    updateCustomer: (data: any) => ipcRenderer.invoke('update-customer', data),
    deleteCustomer: (id: string) => ipcRenderer.invoke('delete-customer', id),

    getCompany: () => ipcRenderer.invoke('get-company'),
    updateCompany: (data: any) => ipcRenderer.invoke('update-company', data),

    // AFFICHEUR CLIENT (afficheur de pôle)
    displayShowTotal: (amount: number) => ipcRenderer.invoke('display-show-total', amount),
    displayClear: () => ipcRenderer.invoke('display-clear'),
    displayTest: () => ipcRenderer.invoke('display-test'),
    displayReinit: () => ipcRenderer.invoke('display-reinit'),
    // TIROIR-CAISSE : 'auto' (après une vente), 'manual' (bouton POS), 'test' (page admin)
    openDrawer: (source: 'auto' | 'manual' | 'test' = 'manual') => ipcRenderer.invoke('drawer-open', source),
    drawerStatus: () => ipcRenderer.invoke('drawer-status'),
    displayListPorts: () => ipcRenderer.invoke('display-list-ports'),
    displayStatus: () => ipcRenderer.invoke('display-status'),

    // SAUVEGARDES DE LA BASE
    backupNow: () => ipcRenderer.invoke('backup-now'),
    listBackups: () => ipcRenderer.invoke('list-backups'),
    openBackupsFolder: () => ipcRenderer.invoke('open-backups-folder'),
    restoreBackup: (sourcePath?: string) => ipcRenderer.invoke('restore-backup', sourcePath),
    chooseBackupFile: () => ipcRenderer.invoke('choose-backup-file'),

    // FICHE CLIENT
    getCustomerDetails: (customerId: string) => ipcRenderer.invoke('get-customer-details', customerId),
    // Réinitialisation complète
resetDatabase: (user: any) => ipcRenderer.invoke('reset-database', user),  })
  
  console.log('✅ window.api EXPOSED SUCCESSFULLY')
} catch (error) {
  console.error('❌ FAILED TO EXPOSE API:', error)
}