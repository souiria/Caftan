import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'

const Icons = {
  Trash: () => <svg fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>,
  Edit: () => <svg fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>,
  Save: () => <svg fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M8 7H6a2 2 0 00-2 2v9a2 2 0 002 2h9a2 2 0 002-2v-2M8 7l4-4m0 0l4 4m-4-4v12" /></svg>,
  Folder: () => <svg fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" /></svg>,
  Restore: () => <svg fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>,
  Warning: () => <svg fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4M12 17h.01M10.3 3.9L2.4 17a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /></svg>,
  Plus: () => <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
}

const formatBytes = (bytes: number) => {
  if (!bytes || bytes <= 0) return '0 Ko'
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`
}

const formatBackupDate = (value: string | null) => {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' à ' + date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export default function SettingsScreen() {
  const [activeTab, setActiveTab] = useState<'CATEGORIES' | 'FABRICS' | 'CUSTOMERS' | 'SUPPLIERS' | 'SIZES' | 'BACKUP'>('CUSTOMERS')

  const [categories, setCategories] = useState<any[]>([])
  const [fabrics, setFabrics] = useState<any[]>([])
  const [customers, setCustomers] = useState<any[]>([])
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [sizes, setSizes] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(false)

  const [newItemName, setNewItemName] = useState('')
  const [backups, setBackups] = useState<{ folder: string, backups: any[] }>({ folder: '', backups: [] })
  const [isBackingUp, setIsBackingUp] = useState(false)
  const [restoreTarget, setRestoreTarget] = useState<{ path: string, name: string, date?: string | null, sizeBytes?: number } | null>(null)
  const [isRestoring, setIsRestoring] = useState(false)
  const [customerModal, setCustomerModal] = useState<{ isOpen: boolean, mode: 'ADD' | 'EDIT', data: any }>({ isOpen: false, mode: 'ADD', data: {} })
  const [supplierModal, setSupplierModal] = useState<{ isOpen: boolean, mode: 'ADD' | 'EDIT', data: any }>({ isOpen: false, mode: 'ADD', data: {} })
  const [sizeModal, setSizeModal] = useState<{ isOpen: boolean, mode: 'ADD' | 'EDIT', data: any }>({ isOpen: false, mode: 'ADD', data: {} })

  useEffect(() => {
    loadData()
    loadBackups()
  }, [])

  const loadBackups = async () => {
    try {
      if (!(window as any).api.listBackups) return
      const data = await (window as any).api.listBackups()
      setBackups({ folder: data?.folder || '', backups: data?.backups || [] })
    } catch (error) { console.error('Sauvegardes illisibles', error) }
  }

  const handleBackupNow = async () => {
    setIsBackingUp(true)
    try {
      const result = await (window as any).api.backupNow()
      if (result?.ok) toast.success(`Sauvegarde créée (${formatBytes(result.sizeBytes)})`)
      else toast.error(result?.error || 'La sauvegarde a échoué.')
      await loadBackups()
    } catch (error: any) {
      toast.error('La sauvegarde a échoué : ' + (error?.message || ''))
    } finally {
      setIsBackingUp(false)
    }
  }

  const handleOpenBackupFolder = async () => {
    try {
      const result = await (window as any).api.openBackupsFolder()
      if (!result?.ok) toast.error(result?.error || "Impossible d'ouvrir le dossier.")
    } catch (error) {
      toast.error("Impossible d'ouvrir le dossier.")
    }
  }

  // Restauration : on demande toujours confirmation avant de toucher à la base
  const askRestore = (file: { path: string, name: string, date?: string | null, sizeBytes?: number }) => {
    setRestoreTarget(file)
  }

  const handleRestoreFromFile = async () => {
    try {
      if (!(window as any).api.chooseBackupFile) return
      const picked = await (window as any).api.chooseBackupFile()
      if (!picked?.ok || !picked.path) {
        if (picked?.error) toast.error(picked.error)
        return
      }
      const name = String(picked.path).split(/[\\/]/).pop() || String(picked.path)
      setRestoreTarget({ path: picked.path, name, date: null, sizeBytes: undefined })
    } catch (error: any) {
      toast.error("Impossible d'ouvrir le sélecteur de fichier : " + (error?.message || ''))
    }
  }

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return
    setIsRestoring(true)
    try {
      const result = await (window as any).api.restoreBackup(restoreTarget.path)
      if (result?.ok) {
        toast.success("Base restaurée. L'application redémarre...")
        return
      }
      toast.error(result?.error || "La restauration a échoué. Rien n'a été modifié.")
      setIsRestoring(false)
      setRestoreTarget(null)
    } catch (error: any) {
      toast.error('La restauration a échoué : ' + (error?.message || ''))
      setIsRestoring(false)
      setRestoreTarget(null)
    }
  }

  const loadData = async () => {
    setIsLoading(true)
    try {
      if ((window as any).api.getCategories) setCategories(await (window as any).api.getCategories())
      if ((window as any).api.getFabrics) setFabrics(await (window as any).api.getFabrics())
      if ((window as any).api.getCustomers) setCustomers(await (window as any).api.getCustomers())
      if ((window as any).api.getSuppliers) setSuppliers(await (window as any).api.getSuppliers())
      if ((window as any).api.getSizes) setSizes(await (window as any).api.getSizes())
    } catch (error) {
      toast.error('Erreur de chargement des données')
    } finally {
      setIsLoading(false)
    }
  }

  const handleAddSimpleItem = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newItemName.trim()) return
    try {
      if (activeTab === 'CATEGORIES') {
        await (window as any).api.addCategory(newItemName.trim())
      } else {
        await (window as any).api.addFabric(newItemName.trim())
      }
      toast.success('Élément ajouté !')
      setNewItemName('')
      loadData()
    } catch (error) { toast.error('Ce nom existe déjà.') }
  }

  const handleDeleteSimpleItem = async (id: string, type: 'CATEGORIES' | 'FABRICS') => {
    if (!window.confirm('Confirmer la suppression ?')) return
    try {
      if (type === 'CATEGORIES') await (window as any).api.deleteCategory(id)
      else await (window as any).api.deleteFabric(id)
      toast.success('Supprimé avec succès')
      loadData()
    } catch (error) { toast.error('Erreur lors de la suppression.') }
  }

  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (customerModal.mode === 'ADD') {
        await (window as any).api.addCustomer(customerModal.data)
        toast.success('Client ajouté !')
      } else {
        await (window as any).api.updateCustomer(customerModal.data)
        toast.success('Client mis à jour !')
      }
      setCustomerModal({ isOpen: false, mode: 'ADD', data: {} })
      loadData()
    } catch (error) { toast.error("Erreur lors de l'enregistrement du client.") }
  }

  const handleDeleteCustomer = async (id: string) => {
    if (!window.confirm('Supprimer définitivement ce client ? Les ventes liées pourraient être affectées.')) return
    try {
      await (window as any).api.deleteCustomer(id)
      toast.success('Client supprimé !')
      loadData()
    } catch (error) { toast.error('Impossible de supprimer un client ayant des transactions existantes.') }
  }

  const handleSupplierSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = String(supplierModal.data.name || '').trim()
    if (!name) return toast.error('Le nom du fournisseur est obligatoire.')
    try {
      if (supplierModal.mode === 'ADD') {
        await (window as any).api.createSupplier({ name, phone: supplierModal.data.phone, note: supplierModal.data.note })
        toast.success('Fournisseur ajouté !')
      } else {
        await (window as any).api.updateSupplier({
          id: supplierModal.data.id,
          name,
          phone: supplierModal.data.phone,
          note: supplierModal.data.note,
          isActive: supplierModal.data.isActive !== false
        })
        toast.success('Fournisseur mis à jour !')
      }
      setSupplierModal({ isOpen: false, mode: 'ADD', data: {} })
      loadData()
    } catch (error: any) {
      toast.error(error?.message || "Erreur lors de l'enregistrement du fournisseur.")
    }
  }

  // Désactiver ne supprime rien : les anciens articles gardent leur fournisseur,
  // il disparaît seulement des listes de choix.
  const handleToggleSupplier = async (supplier: any) => {
    try {
      await (window as any).api.setSupplierActive({ id: supplier.id, isActive: supplier.isActive === false })
      toast.success(supplier.isActive === false ? 'Fournisseur réactivé' : 'Fournisseur désactivé')
      loadData()
    } catch (error: any) {
      toast.error(error?.message || 'Erreur lors du changement de statut.')
    }
  }

  const handleDeleteSupplier = async (supplier: any) => {
    if (!window.confirm(`Supprimer définitivement « ${supplier.name} » ?`)) return
    try {
      await (window as any).api.deleteSupplier(supplier.id)
      toast.success('Fournisseur supprimé !')
      loadData()
    } catch (error: any) {
      toast.error(error?.message || 'Suppression impossible.')
    }
  }

  const handleSizeSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = String(sizeModal.data.name || '').trim()
    if (!name) return toast.error('Le nom de la taille est obligatoire.')
    try {
      if (sizeModal.mode === 'ADD') {
        await (window as any).api.createSize({ name, sortOrder: sizeModal.data.sortOrder })
        toast.success('Taille ajoutée !')
      } else {
        await (window as any).api.updateSize({
          id: sizeModal.data.id,
          name,
          sortOrder: sizeModal.data.sortOrder,
          isActive: sizeModal.data.isActive !== false
        })
        toast.success('Taille mise à jour !')
      }
      setSizeModal({ isOpen: false, mode: 'ADD', data: {} })
      loadData()
    } catch (error: any) {
      toast.error(error?.message || "Erreur lors de l'enregistrement de la taille.")
    }
  }

  // Désactiver ne supprime rien : les articles déjà créés gardent leur taille,
  // elle disparaît seulement des listes de choix.
  const handleToggleSize = async (size: any) => {
    try {
      await (window as any).api.setSizeActive({ id: size.id, isActive: size.isActive === false })
      toast.success(size.isActive === false ? 'Taille réactivée' : 'Taille désactivée')
      loadData()
    } catch (error: any) {
      toast.error(error?.message || 'Erreur lors du changement de statut.')
    }
  }

  const handleDeleteSize = async (size: any) => {
    if (!window.confirm(`Supprimer définitivement « ${size.name} » ?`)) return
    try {
      await (window as any).api.deleteSize(size.id)
      toast.success('Taille supprimée !')
      loadData()
    } catch (error: any) {
      toast.error(error?.message || 'Suppression impossible.')
    }
  }

  const simpleList = activeTab === 'FABRICS' ? fabrics : categories

  return (
    <div className="ui-page">

      {/* EN-TÊTE */}
      <div className="ui-page-head">
        <div>
          <h1 className="ui-h1">Listes & paramètres</h1>
          <p className="ui-sub">Base clients, listes déroulantes et sauvegardes de l'application.</p>
        </div>
        <div className="ui-head-right">
          <div className="ui-date-box">
            <div className="lbl">Clients</div>
            <div className="val">{customers.length}</div>
          </div>
          <div className="ui-date-box">
            <div className="lbl">Sauvegardes</div>
            <div className="val">{backups.backups.length} / 7</div>
          </div>
        </div>
      </div>

      {/* CARTE PRINCIPALE */}
      <div className="ui-card overflow-hidden flex flex-col ui-page-fill-max">
        <div className="ui-tabs">
          <button onClick={() => setActiveTab('CUSTOMERS')} className={`ui-tab ${activeTab === 'CUSTOMERS' ? 'is-active' : ''}`}>Base clients</button>
          <button onClick={() => setActiveTab('CATEGORIES')} className={`ui-tab ${activeTab === 'CATEGORIES' ? 'is-active' : ''}`}>Noms (produits)</button>
          <button onClick={() => setActiveTab('FABRICS')} className={`ui-tab ${activeTab === 'FABRICS' ? 'is-active' : ''}`}>Tissus (types)</button>
          <button onClick={() => setActiveTab('SUPPLIERS')} className={`ui-tab ${activeTab === 'SUPPLIERS' ? 'is-active' : ''}`}>Fournisseurs</button>
          <button onClick={() => setActiveTab('SIZES')} className={`ui-tab ${activeTab === 'SIZES' ? 'is-active' : ''}`}>Tailles</button>
          <button onClick={() => { setActiveTab('BACKUP'); loadBackups() }} className={`ui-tab ${activeTab === 'BACKUP' ? 'is-active' : ''}`}>Sauvegarde</button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: 16, background: '#FCFCFD' }}>

          {/* BASE CLIENTS */}
          {activeTab === 'CUSTOMERS' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="ui-label">Liste des clients ({customers.length})</span>
                <button onClick={() => setCustomerModal({ isOpen: true, mode: 'ADD', data: {} })} className="ui-btn is-primary">
                  <Icons.Plus /> Nouveau client
                </button>
              </div>
              <div className="ui-card overflow-hidden" style={{ boxShadow: 'none' }}>
                <table className="ui-table">
                  <thead>
                    <tr><th>Nom complet</th><th>Contact</th><th>Ville</th><th>CIN</th><th className="r">Actions</th></tr>
                  </thead>
                  <tbody>
                    {isLoading && customers.length === 0 ? (
                      <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24, fontStyle: 'italic' }}>Chargement...</td></tr>
                    ) : customers.length === 0 ? (
                      <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24, fontStyle: 'italic' }}>Aucun client enregistré.</td></tr>
                    ) : (
                      customers.map((customer: any) => (
                        <tr key={customer.id}>
                          <td className="strong">{customer.fullName}</td>
                          <td>{customer.phone || '-'}</td>
                          <td>{customer.city || '-'}</td>
                          <td>{customer.cin || '-'}</td>
                          <td className="r">
                            <div className="flex items-center justify-end gap-2">
                              <button onClick={() => setCustomerModal({ isOpen: true, mode: 'EDIT', data: customer })} className="ui-btn is-small is-outline" title="Modifier"><Icons.Edit /></button>
                              <button onClick={() => handleDeleteCustomer(customer.id)} className="ui-btn is-small is-danger" title="Supprimer"><Icons.Trash /></button>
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

          {/* FOURNISSEURS */}
          {activeTab === 'SUPPLIERS' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="ui-label">Liste des fournisseurs ({suppliers.length})</span>
                <button onClick={() => setSupplierModal({ isOpen: true, mode: 'ADD', data: {} })} className="ui-btn is-primary">
                  <Icons.Plus /> Nouveau fournisseur
                </button>
              </div>
              <div className="ui-card overflow-hidden" style={{ boxShadow: 'none' }}>
                <table className="ui-table">
                  <thead>
                    <tr><th>Nom</th><th>Téléphone</th><th>Note</th><th>Variantes</th><th>Statut</th><th className="r">Actions</th></tr>
                  </thead>
                  <tbody>
                    {isLoading && suppliers.length === 0 ? (
                      <tr><td colSpan={6} style={{ textAlign: 'center', padding: 24, fontStyle: 'italic' }}>Chargement...</td></tr>
                    ) : suppliers.length === 0 ? (
                      <tr><td colSpan={6} style={{ textAlign: 'center', padding: 24, fontStyle: 'italic' }}>Aucun fournisseur. Ajoutez-en un ici, ou depuis la page Produits.</td></tr>
                    ) : (
                      suppliers.map((supplier: any) => (
                        <tr key={supplier.id}>
                          <td className="strong">{supplier.name}</td>
                          <td>{supplier.phone || '-'}</td>
                          <td>{supplier.note || '-'}</td>
                          <td>{supplier._count?.variants ?? 0}</td>
                          <td>
                            <span className={`ui-chip is-count ${supplier.isActive === false ? 'is-red' : 'is-green'}`}>
                              {supplier.isActive === false ? 'Inactif' : 'Actif'}
                            </span>
                          </td>
                          <td className="r">
                            <div className="flex items-center justify-end gap-2">
                              <button onClick={() => setSupplierModal({ isOpen: true, mode: 'EDIT', data: supplier })} className="ui-btn is-small is-outline" title="Modifier"><Icons.Edit /></button>
                              <button onClick={() => handleToggleSupplier(supplier)} className={`ui-btn is-small ${supplier.isActive === false ? 'is-primary' : 'is-outline'}`} title={supplier.isActive === false ? 'Réactiver' : 'Désactiver'}>
                                {supplier.isActive === false ? 'Réactiver' : 'Désactiver'}
                              </button>
                              {!(supplier._count?.variants > 0) && (
                                <button onClick={() => handleDeleteSupplier(supplier)} className="ui-btn is-small is-danger" title="Supprimer"><Icons.Trash /></button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <p style={{ fontSize: 11, color: 'var(--ui-ink3)', lineHeight: 1.5 }}>
                Un fournisseur désactivé disparaît des listes de choix, mais les articles déjà liés le gardent.
                La suppression n'est proposée que pour un fournisseur encore utilisé par aucune variante.
              </p>
            </div>
          )}

          {/* TAILLES */}
          {activeTab === 'SIZES' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="ui-label">Liste des tailles ({sizes.length})</span>
                <button onClick={() => setSizeModal({ isOpen: true, mode: 'ADD', data: {} })} className="ui-btn is-primary">
                  <Icons.Plus /> Nouvelle taille
                </button>
              </div>
              <div className="ui-card overflow-hidden" style={{ boxShadow: 'none' }}>
                <table className="ui-table">
                  <thead>
                    <tr><th>Taille</th><th>Ordre</th><th>Variantes</th><th>Statut</th><th className="r">Actions</th></tr>
                  </thead>
                  <tbody>
                    {isLoading && sizes.length === 0 ? (
                      <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24, fontStyle: 'italic' }}>Chargement...</td></tr>
                    ) : sizes.length === 0 ? (
                      <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24, fontStyle: 'italic' }}>Aucune taille. Ajoutez-en une ici, ou depuis la page Produits.</td></tr>
                    ) : (
                      sizes.map((size: any) => (
                        <tr key={size.id}>
                          <td className="strong">{size.name}</td>
                          <td>{size.sortOrder ?? 0}</td>
                          <td>{size._count?.variants ?? 0}</td>
                          <td>
                            <span className={`ui-chip is-count ${size.isActive === false ? 'is-red' : 'is-green'}`}>
                              {size.isActive === false ? 'Inactif' : 'Actif'}
                            </span>
                          </td>
                          <td className="r">
                            <div className="flex items-center justify-end gap-2">
                              <button onClick={() => setSizeModal({ isOpen: true, mode: 'EDIT', data: size })} className="ui-btn is-small is-outline" title="Modifier"><Icons.Edit /></button>
                              <button onClick={() => handleToggleSize(size)} className={`ui-btn is-small ${size.isActive === false ? 'is-primary' : 'is-outline'}`} title={size.isActive === false ? 'Réactiver' : 'Désactiver'}>
                                {size.isActive === false ? 'Réactiver' : 'Désactiver'}
                              </button>
                              {!(size._count?.variants > 0) && (
                                <button onClick={() => handleDeleteSize(size)} className="ui-btn is-small is-danger" title="Supprimer"><Icons.Trash /></button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <p style={{ fontSize: 11, color: 'var(--ui-ink3)', lineHeight: 1.5 }}>
                Une taille désactivée disparaît des listes de choix, mais les articles déjà créés la gardent.
                L'ordre décide de l'ordre d'affichage dans les formulaires. Renommer une taille renomme aussi les articles qui l'utilisent.
                La suppression n'est proposée que pour une taille encore utilisée par aucune variante.
              </p>
            </div>
          )}

          {/* NOMS / TISSUS */}
          {(activeTab === 'CATEGORIES' || activeTab === 'FABRICS') && (
            <div className="flex flex-col gap-3">
              <form onSubmit={handleAddSimpleItem} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder={activeTab === 'CATEGORIES' ? 'Nouveau nom de produit' : 'Nouveau type de tissu'}
                  className="ui-input"
                  style={{ maxWidth: 340 }}
                />
                <button type="submit" className="ui-btn is-primary"><Icons.Plus /> Ajouter</button>
              </form>
              <div className="ui-card overflow-hidden" style={{ boxShadow: 'none' }}>
                <table className="ui-table">
                  <thead>
                    <tr><th>Nom</th><th className="r">Action</th></tr>
                  </thead>
                  <tbody>
                    {isLoading && simpleList.length === 0 ? (
                      <tr><td colSpan={2} style={{ textAlign: 'center', padding: 24, fontStyle: 'italic' }}>Chargement...</td></tr>
                    ) : simpleList.length === 0 ? (
                      <tr><td colSpan={2} style={{ textAlign: 'center', padding: 24, fontStyle: 'italic' }}>Aucun élément pour le moment.</td></tr>
                    ) : (
                      simpleList.map((item: any) => (
                        <tr key={item.id}>
                          <td className="strong">{item.name}</td>
                          <td className="r">
                            <button onClick={() => handleDeleteSimpleItem(item.id, activeTab as 'CATEGORIES' | 'FABRICS')} className="ui-btn is-small is-danger" title="Supprimer"><Icons.Trash /></button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SAUVEGARDE */}
          {activeTab === 'BACKUP' && (
            <div className="flex flex-col gap-3">

              <div className="ui-card" style={{ boxShadow: 'none' }}>
                <div className="ui-card-head">
                  <span className="ui-label">Sauvegarde de la base</span>
                  <div className="flex items-center gap-2">
                    <button onClick={handleBackupNow} disabled={isBackingUp} className="ui-btn is-primary">
                      <Icons.Save /> {isBackingUp ? 'Sauvegarde...' : 'Sauvegarder maintenant'}
                    </button>
                    <button onClick={handleOpenBackupFolder} className="ui-btn is-outline">
                      <Icons.Folder /> Ouvrir le dossier
                    </button>
                    <button onClick={handleRestoreFromFile} className="ui-btn is-danger">
                      <Icons.Restore /> Restaurer depuis un fichier...
                    </button>
                  </div>
                </div>
                <div className="px-4 pb-4">
                  <p className="ui-sub" style={{ marginTop: 0 }}>
                    Une copie est faite automatiquement au démarrage, une fois par jour, et les 7 dernières sont gardées.
                    La base contient tout : produits, photos, clients, ventes et locations. Un seul fichier suffit pour tout restaurer.
                  </p>
                  <div className="mt-3 rounded-lg p-3" style={{ background: 'var(--ui-grey-bg)', border: '1px solid var(--ui-line)' }}>
                    <div className="ui-label" style={{ fontSize: 10 }}>Dossier des sauvegardes</div>
                    <div className="ui-num mt-1" style={{ fontSize: 11.5, color: 'var(--ui-ink2)', wordBreak: 'break-all' }}>{backups.folder || 'Calcul en cours...'}</div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                    <div className="rounded-lg p-3" style={{ border: '1px solid var(--ui-line)' }}>
                      <div className="ui-label" style={{ fontSize: 10 }}>Dernière sauvegarde</div>
                      <div className="mt-1" style={{ fontSize: 13, fontWeight: 700, color: 'var(--ui-ink)' }}>{formatBackupDate(backups.backups[0]?.date || null)}</div>
                    </div>
                    <div className="rounded-lg p-3" style={{ border: '1px solid var(--ui-line)' }}>
                      <div className="ui-label" style={{ fontSize: 10 }}>Taille</div>
                      <div className="mt-1" style={{ fontSize: 13, fontWeight: 700, color: 'var(--ui-ink)' }}>{formatBytes(backups.backups[0]?.sizeBytes || 0)}</div>
                    </div>
                    <div className="rounded-lg p-3" style={{ border: '1px solid var(--ui-line)' }}>
                      <div className="ui-label" style={{ fontSize: 10 }}>Copies gardées</div>
                      <div className="mt-1" style={{ fontSize: 13, fontWeight: 700, color: 'var(--ui-ink)' }}>{backups.backups.length} / 7</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="ui-card overflow-hidden" style={{ boxShadow: 'none' }}>
                <div className="ui-card-head">
                  <span className="ui-label">Sauvegardes conservées ({backups.backups.length})</span>
                  <span className="ui-chip is-count">7 maximum</span>
                </div>
                <table className="ui-table">
                  <thead>
                    <tr><th>Fichier</th><th>Date</th><th className="r">Taille</th><th className="r">Action</th></tr>
                  </thead>
                  <tbody>
                    {backups.backups.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ textAlign: 'center', padding: 24, fontStyle: 'italic' }}>
                          Aucune sauvegarde pour le moment. Elle se fera au prochain démarrage, ou cliquez sur « Sauvegarder maintenant ».
                        </td>
                      </tr>
                    ) : (
                      backups.backups.map((file: any) => (
                        <tr key={file.name}>
                          <td className="ticket" style={{ fontSize: 11.5 }}>{file.name}</td>
                          <td>{formatBackupDate(file.date)}</td>
                          <td className="r">{formatBytes(file.sizeBytes)}</td>
                          <td className="r">
                            <button
                              onClick={() => askRestore({ path: file.path, name: file.name, date: file.date, sizeBytes: file.sizeBytes })}
                              className="ui-btn is-small is-danger"
                            >
                              <Icons.Restore /> Restaurer
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <p style={{ fontSize: 11, color: 'var(--ui-ink3)', lineHeight: 1.5 }}>
                Si l'application ne démarre plus du tout : ferme-la, ouvre le dossier du projet et copie un fichier de sauvegarde
                dans <span className="ui-num" style={{ color: 'var(--ui-ink2)' }}>prisma\dev.db</span> (renommé exactement « dev.db »).
                C'est la seule restauration qui ne passe pas par l'application.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* MODALE CLIENT */}
      {customerModal.isOpen && (
        <div className="ui-overlay">
          <div className="ui-modal" style={{ maxWidth: 520 }}>
            <div className="flex items-center justify-between">
              <h3>{customerModal.mode === 'ADD' ? 'Nouveau client' : 'Modifier le client'}</h3>
              <button onClick={() => setCustomerModal({ isOpen: false, mode: 'ADD', data: {} })} className="ui-btn is-small is-outline">✕</button>
            </div>
            <form onSubmit={handleCustomerSubmit} className="flex flex-col gap-3 mt-4">
              <div>
                <div className="ui-label" style={{ fontSize: 10 }}>Nom complet *</div>
                <input type="text" required value={customerModal.data.fullName || ''} onChange={e => setCustomerModal({ ...customerModal, data: { ...customerModal.data, fullName: e.target.value } })} className="ui-input mt-1" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="ui-label" style={{ fontSize: 10 }}>Téléphone</div>
                  <input type="text" value={customerModal.data.phone || ''} onChange={e => setCustomerModal({ ...customerModal, data: { ...customerModal.data, phone: e.target.value } })} className="ui-input mt-1" />
                </div>
                <div>
                  <div className="ui-label" style={{ fontSize: 10 }}>CIN</div>
                  <input type="text" value={customerModal.data.cin || ''} onChange={e => setCustomerModal({ ...customerModal, data: { ...customerModal.data, cin: e.target.value } })} className="ui-input mt-1" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="ui-label" style={{ fontSize: 10 }}>Ville</div>
                  <input type="text" value={customerModal.data.city || ''} onChange={e => setCustomerModal({ ...customerModal, data: { ...customerModal.data, city: e.target.value } })} className="ui-input mt-1" />
                </div>
                <div>
                  <div className="ui-label" style={{ fontSize: 10 }}>Email</div>
                  <input type="email" value={customerModal.data.email || ''} onChange={e => setCustomerModal({ ...customerModal, data: { ...customerModal.data, email: e.target.value } })} className="ui-input mt-1" />
                </div>
              </div>
              <div className="flex justify-end gap-2 mt-2">
                <button type="button" onClick={() => setCustomerModal({ isOpen: false, mode: 'ADD', data: {} })} className="ui-btn is-outline">Annuler</button>
                <button type="submit" className="ui-btn is-primary">Enregistrer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALE FOURNISSEUR */}
      {supplierModal.isOpen && (
        <div className="ui-overlay">
          <div className="ui-modal" style={{ maxWidth: 520 }}>
            <div className="flex items-center justify-between">
              <h3>{supplierModal.mode === 'ADD' ? 'Nouveau fournisseur' : 'Modifier le fournisseur'}</h3>
              <button onClick={() => setSupplierModal({ isOpen: false, mode: 'ADD', data: {} })} className="ui-btn is-small is-outline">✕</button>
            </div>
            <form onSubmit={handleSupplierSubmit} className="flex flex-col gap-3 mt-4">
              <div>
                <div className="ui-label" style={{ fontSize: 10 }}>Nom du fournisseur *</div>
                <input type="text" required value={supplierModal.data.name || ''} onChange={e => setSupplierModal({ ...supplierModal, data: { ...supplierModal.data, name: e.target.value } })} className="ui-input mt-1" placeholder="ex: Atelier Beni Makada" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="ui-label" style={{ fontSize: 10 }}>Téléphone</div>
                  <input type="text" value={supplierModal.data.phone || ''} onChange={e => setSupplierModal({ ...supplierModal, data: { ...supplierModal.data, phone: e.target.value } })} className="ui-input mt-1" placeholder="Optionnel" />
                </div>
                <div>
                  <div className="ui-label" style={{ fontSize: 10 }}>Statut</div>
                  <select value={supplierModal.data.isActive === false ? 'INACTIVE' : 'ACTIVE'} onChange={e => setSupplierModal({ ...supplierModal, data: { ...supplierModal.data, isActive: e.target.value === 'ACTIVE' } })} className="ui-input mt-1">
                    <option value="ACTIVE">Actif</option>
                    <option value="INACTIVE">Inactif</option>
                  </select>
                </div>
              </div>
              <div>
                <div className="ui-label" style={{ fontSize: 10 }}>Note</div>
                <input type="text" value={supplierModal.data.note || ''} onChange={e => setSupplierModal({ ...supplierModal, data: { ...supplierModal.data, note: e.target.value } })} className="ui-input mt-1" placeholder="Adresse, contact, délai... (optionnel)" />
              </div>
              <div className="flex justify-end gap-2 mt-2">
                <button type="button" onClick={() => setSupplierModal({ isOpen: false, mode: 'ADD', data: {} })} className="ui-btn is-outline">Annuler</button>
                <button type="submit" className="ui-btn is-primary">Enregistrer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALE TAILLE */}
      {sizeModal.isOpen && (
        <div className="ui-overlay">
          <div className="ui-modal" style={{ maxWidth: 460 }}>
            <div className="flex items-center justify-between">
              <h3>{sizeModal.mode === 'ADD' ? 'Nouvelle taille' : 'Modifier la taille'}</h3>
              <button onClick={() => setSizeModal({ isOpen: false, mode: 'ADD', data: {} })} className="ui-btn is-small is-outline">✕</button>
            </div>
            <form onSubmit={handleSizeSubmit} className="flex flex-col gap-3 mt-4">
              <div>
                <div className="ui-label" style={{ fontSize: 10 }}>Taille *</div>
                <input type="text" required value={sizeModal.data.name || ''} onChange={e => setSizeModal({ ...sizeModal, data: { ...sizeModal.data, name: e.target.value } })} className="ui-input mt-1" placeholder="ex: M, XL, Standard" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="ui-label" style={{ fontSize: 10 }}>Ordre</div>
                  <input type="number" value={sizeModal.data.sortOrder ?? ''} onChange={e => setSizeModal({ ...sizeModal, data: { ...sizeModal.data, sortOrder: e.target.value === '' ? undefined : Number(e.target.value) } })} className="ui-input mt-1" placeholder="0" />
                </div>
                <div>
                  <div className="ui-label" style={{ fontSize: 10 }}>Statut</div>
                  <select value={sizeModal.data.isActive === false ? 'INACTIVE' : 'ACTIVE'} onChange={e => setSizeModal({ ...sizeModal, data: { ...sizeModal.data, isActive: e.target.value === 'ACTIVE' } })} className="ui-input mt-1">
                    <option value="ACTIVE">Actif</option>
                    <option value="INACTIVE">Inactif</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 mt-2">
                <button type="button" onClick={() => setSizeModal({ isOpen: false, mode: 'ADD', data: {} })} className="ui-btn is-outline">Annuler</button>
                <button type="submit" className="ui-btn is-primary">Enregistrer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALE RESTAURATION */}
      {restoreTarget && (
        <div className="ui-overlay" onClick={() => { if (!isRestoring) setRestoreTarget(null) }}>
          <div className="ui-modal" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start gap-3">
              <div className="ui-ico is-red" style={{ width: 40, height: 40, flex: '0 0 40px', borderRadius: 12 }}>
                <span style={{ width: 20, height: 20, display: 'block', color: 'var(--ui-red)' }}><Icons.Warning /></span>
              </div>
              <div>
                <h3>Restaurer cette sauvegarde ?</h3>
                <p className="mt-1">Toutes les données actuelles seront remplacées.</p>
              </div>
            </div>

            <div className="mt-4 rounded-lg p-3" style={{ background: 'var(--ui-grey-bg)', border: '1px solid var(--ui-line)' }}>
              <div className="ui-label" style={{ fontSize: 10 }}>Fichier choisi</div>
              <div className="ui-num mt-1" style={{ fontSize: 11.5, color: 'var(--ui-ink)', wordBreak: 'break-all' }}>{restoreTarget.name}</div>
              {(restoreTarget.date || restoreTarget.sizeBytes) && (
                <div className="mt-1" style={{ fontSize: 11, color: 'var(--ui-ink3)' }}>
                  {restoreTarget.date ? formatBackupDate(restoreTarget.date) : 'Fichier externe'}
                  {restoreTarget.sizeBytes ? ` · ${formatBytes(restoreTarget.sizeBytes)}` : ''}
                </div>
              )}
            </div>

            <ul className="mt-4 flex flex-col gap-2" style={{ fontSize: 12.5, color: 'var(--ui-ink2)', listStyle: 'none', padding: 0 }}>
              <li className="flex gap-2"><span style={{ color: 'var(--ui-red)', fontWeight: 700 }}>•</span> Toutes les données actuelles (produits, photos, clients, ventes, locations) seront remplacées par celles de cette sauvegarde.</li>
              <li className="flex gap-2"><span style={{ color: 'var(--ui-green)', fontWeight: 700 }}>•</span> Une copie de sécurité de la base actuelle est créée d'abord dans le dossier des sauvegardes.</li>
              <li className="flex gap-2"><span style={{ color: 'var(--ui-green)', fontWeight: 700 }}>•</span> L'application redémarre toute seule à la fin.</li>
            </ul>

            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setRestoreTarget(null)} disabled={isRestoring} className="ui-btn is-outline">Annuler</button>
              <button onClick={handleConfirmRestore} disabled={isRestoring} className="ui-btn is-danger-solid">{isRestoring ? 'Restauration...' : 'Oui, restaurer'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
