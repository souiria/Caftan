import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'

const Icons = {
  Trash: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>,
  Edit: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>,
  Database: () => <svg className="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" /></svg>,
  Save: () => <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H6a2 2 0 00-2 2v9a2 2 0 002 2h9a2 2 0 002-2v-2M8 7l4-4m0 0l4 4m-4-4v12" /></svg>,
  Folder: () => <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" /></svg>,
  Restore: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>,
  Warning: () => <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>,
  Shield: () => <svg className="w-6 h-6 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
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
  const [activeTab, setActiveTab] = useState<'CATEGORIES' | 'FABRICS' | 'CUSTOMERS' | 'BACKUP'>('CUSTOMERS')
  
  const [categories, setCategories] = useState<any[]>([])
  const [fabrics, setFabrics] = useState<any[]>([])
  const [customers, setCustomers] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(false)

  const [newItemName, setNewItemName] = useState('')
  const [backups, setBackups] = useState<{ folder: string, backups: any[] }>({ folder: '', backups: [] })
  const [isBackingUp, setIsBackingUp] = useState(false)
  const [restoreTarget, setRestoreTarget] = useState<{ path: string, name: string, date?: string | null, sizeBytes?: number } | null>(null)
  const [isRestoring, setIsRestoring] = useState(false)
  const [customerModal, setCustomerModal] = useState<{isOpen: boolean, mode: 'ADD' | 'EDIT', data: any}>({ isOpen: false, mode: 'ADD', data: {} })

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
      else toast.error(result?.error || "La sauvegarde a échoué.")
      await loadBackups()
    } catch (error: any) {
      toast.error("La sauvegarde a échoué : " + (error?.message || ''))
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
        // L'application redémarre d'elle-même : on ne ferme pas la fenêtre ici.
        return
      }
      toast.error(result?.error || 'La restauration a échoué. Rien n\'a été modifié.')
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
    } catch (error) {
      toast.error("Erreur de chargement des données")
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
      toast.success("Élément ajouté !")
      setNewItemName('')
      loadData()
    } catch (error) { toast.error("Ce nom existe déjà.") }
  }

  // CORRECTION ICI : 'CATEGORIES' | 'FABRICS' au pluriel
  const handleDeleteSimpleItem = async (id: string, type: 'CATEGORIES' | 'FABRICS') => {
    if (!window.confirm("Confirmer la suppression ?")) return
    try {
      if (type === 'CATEGORIES') await (window as any).api.deleteCategory(id)
      else await (window as any).api.deleteFabric(id)
      toast.success("Supprimé avec succès")
      loadData()
    } catch (error) { toast.error("Erreur lors de la suppression.") }
  }

  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (customerModal.mode === 'ADD') {
        await (window as any).api.addCustomer(customerModal.data)
        toast.success("Client ajouté !")
      } else {
        await (window as any).api.updateCustomer(customerModal.data)
        toast.success("Client mis à jour !")
      }
      setCustomerModal({ isOpen: false, mode: 'ADD', data: {} })
      loadData()
    } catch (error) { toast.error("Erreur lors de l'enregistrement du client.") }
  }

  const handleDeleteCustomer = async (id: string) => {
    if (!window.confirm("Supprimer définitivement ce client ? Les ventes liées pourraient être affectées.")) return
    try {
      await (window as any).api.deleteCustomer(id)
      toast.success("Client supprimé !")
      loadData()
    } catch (error) { toast.error("Impossible de supprimer un client ayant des transactions existantes.") }
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in duration-500 pb-10">
      
      {customerModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-[500px] overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="font-black text-slate-800 text-lg">{customerModal.mode === 'ADD' ? 'Nouveau Client' : 'Modifier Client'}</h3>
              <button onClick={() => setCustomerModal({ isOpen: false, mode: 'ADD', data: {} })} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
            </div>
            <form onSubmit={handleCustomerSubmit} className="p-6 space-y-4">
              <div><label className="text-xs font-bold text-slate-500 uppercase">Nom Complet *</label><input type="text" required value={customerModal.data.fullName || ''} onChange={e => setCustomerModal({...customerModal, data: {...customerModal.data, fullName: e.target.value}})} className="w-full p-2.5 rounded-lg border border-slate-300 mt-1" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="text-xs font-bold text-slate-500 uppercase">Téléphone</label><input type="text" value={customerModal.data.phone || ''} onChange={e => setCustomerModal({...customerModal, data: {...customerModal.data, phone: e.target.value}})} className="w-full p-2.5 rounded-lg border border-slate-300 mt-1" /></div>
                <div><label className="text-xs font-bold text-slate-500 uppercase">CIN</label><input type="text" value={customerModal.data.cin || ''} onChange={e => setCustomerModal({...customerModal, data: {...customerModal.data, cin: e.target.value}})} className="w-full p-2.5 rounded-lg border border-slate-300 mt-1" /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="text-xs font-bold text-slate-500 uppercase">Ville</label><input type="text" value={customerModal.data.city || ''} onChange={e => setCustomerModal({...customerModal, data: {...customerModal.data, city: e.target.value}})} className="w-full p-2.5 rounded-lg border border-slate-300 mt-1" /></div>
                <div><label className="text-xs font-bold text-slate-500 uppercase">Email</label><input type="email" value={customerModal.data.email || ''} onChange={e => setCustomerModal({...customerModal, data: {...customerModal.data, email: e.target.value}})} className="w-full p-2.5 rounded-lg border border-slate-300 mt-1" /></div>
              </div>
              <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow-lg mt-4">Enregistrer</button>
            </form>
          </div>
        </div>
      )}

      <div className="flex justify-between items-end border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-3xl font-extrabold text-slate-800 flex items-center gap-3"><Icons.Database /> Données & Paramètres</h2>
          <p className="text-slate-500 mt-1">Gérez votre base de clients et les listes déroulantes de l'application.</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col h-[70vh]">
        <div className="flex bg-slate-50 border-b border-slate-100 p-2 gap-2">
          <button onClick={() => setActiveTab('CUSTOMERS')} className={`px-6 py-3 text-sm font-bold rounded-xl transition-colors ${activeTab === 'CUSTOMERS' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}>Base Clients</button>
          <button onClick={() => setActiveTab('CATEGORIES')} className={`px-6 py-3 text-sm font-bold rounded-xl transition-colors ${activeTab === 'CATEGORIES' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}>Noms (Produits)</button>
          <button onClick={() => setActiveTab('FABRICS')} className={`px-6 py-3 text-sm font-bold rounded-xl transition-colors ${activeTab === 'FABRICS' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}>Tissus (Types)</button>
          <button onClick={() => { setActiveTab('BACKUP'); loadBackups() }} className={`px-6 py-3 text-sm font-bold rounded-xl transition-colors ${activeTab === 'BACKUP' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}>Sauvegarde</button>
        </div>

        <div className="p-6 flex-1 overflow-y-auto bg-slate-50/30">
          
          {activeTab === 'CUSTOMERS' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-black text-slate-800">Liste des Clients ({customers.length})</h3>
                <button onClick={() => setCustomerModal({ isOpen: true, mode: 'ADD', data: {} })} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-bold shadow-md">+ Nouveau Client</button>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-xs">
                    <tr><th className="p-4">Nom Complet</th><th className="p-4">Contact</th><th className="p-4">Ville</th><th className="p-4 text-center">Actions</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? <tr><td colSpan={4} className="p-8 text-center">Chargement...</td></tr> : customers.length === 0 ? <tr><td colSpan={4} className="p-8 text-center text-slate-400">Aucun client.</td></tr> : (
                      customers.map(c => (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="p-4 font-bold text-slate-700">
                            {c.fullName} <span className="block text-xs font-normal text-slate-400 font-mono mt-0.5">{c.cin ? `CIN: ${c.cin}` : ''}</span>
                          </td>
                          <td className="p-4"><p className="font-medium text-slate-700">{c.phone || '-'}</p><p className="text-xs text-slate-400">{c.email}</p></td>
                          <td className="p-4 text-slate-600 font-medium">{c.city || '-'}</td>
                          <td className="p-4 text-center">
                            <button onClick={() => setCustomerModal({ isOpen: true, mode: 'EDIT', data: c })} className="p-2 text-indigo-400 hover:text-indigo-600"><Icons.Edit /></button>
                            <button onClick={() => handleDeleteCustomer(c.id)} className="p-2 text-red-400 hover:text-red-600"><Icons.Trash /></button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(activeTab === 'CATEGORIES' || activeTab === 'FABRICS') && (
            <div className="max-w-2xl mx-auto space-y-6">
              <form onSubmit={handleAddSimpleItem} className="flex gap-2">
                <input type="text" value={newItemName} onChange={e => setNewItemName(e.target.value)} placeholder={`Nouveau ${activeTab === 'CATEGORIES' ? 'nom de produit' : 'tissu'}...`} className="flex-1 p-3 rounded-xl border border-slate-300 outline-none focus:border-indigo-500 font-medium" />
                <button type="submit" className="bg-indigo-600 text-white px-6 rounded-xl font-bold hover:bg-indigo-700 shadow-md">Ajouter</button>
              </form>
              
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left text-sm">
                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? <tr><td className="p-8 text-center">Chargement...</td></tr> : (activeTab === 'CATEGORIES' ? categories : fabrics).length === 0 ? <tr><td className="p-8 text-center text-slate-400">Liste vide.</td></tr> : (
                      (activeTab === 'CATEGORIES' ? categories : fabrics).map(item => (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="p-4 font-bold text-slate-700">{item.name}</td>
                          <td className="p-4 text-right">
                            {/* CORRECTION ICI : as 'CATEGORIES' | 'FABRICS' */}
                            <button onClick={() => handleDeleteSimpleItem(item.id, activeTab as 'CATEGORIES' | 'FABRICS')} className="p-2 text-red-400 hover:text-red-600 bg-red-50 rounded-lg"><Icons.Trash /></button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'BACKUP' && (
            <div className="max-w-4xl mx-auto space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100"><Icons.Shield /></div>
                    <div>
                      <h3 className="text-lg font-black text-slate-800">Sauvegarde de la base</h3>
                      <p className="text-sm text-slate-500 mt-1 max-w-xl">
                        Une copie est faite automatiquement au démarrage, une fois par jour, et les 7 dernières sont gardées.
                        La base contient tout : produits, photos, clients, ventes et locations. Un seul fichier suffit pour tout restaurer.
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={handleBackupNow} disabled={isBackingUp} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-lg font-bold shadow-md transition-colors disabled:bg-slate-300 flex items-center">
                      <Icons.Save /> {isBackingUp ? 'Sauvegarde...' : 'Sauvegarder maintenant'}
                    </button>
                    <button onClick={handleOpenBackupFolder} className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2.5 rounded-lg font-bold transition-colors flex items-center">
                      <Icons.Folder /> Ouvrir le dossier
                    </button>
                    <button onClick={handleRestoreFromFile} className="bg-white hover:bg-red-50 text-red-600 border border-red-200 px-4 py-2.5 rounded-lg font-bold transition-colors flex items-center gap-2">
                      <Icons.Restore /> Restaurer depuis un fichier...
                    </button>
                  </div>
                </div>

                <div className="mt-5 rounded-lg bg-slate-50 border border-slate-200 p-3">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">Dossier des sauvegardes</p>
                  <p className="text-xs font-mono text-slate-700 break-all">{backups.folder || 'Calcul en cours...'}</p>
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Dernière sauvegarde</p>
                    <p className="text-sm font-bold text-slate-800 mt-1">{formatBackupDate(backups.backups[0]?.date || null)}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Taille</p>
                    <p className="text-sm font-bold text-slate-800 mt-1">{formatBytes(backups.backups[0]?.sizeBytes || 0)}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Copies gardées</p>
                    <p className="text-sm font-bold text-slate-800 mt-1">{backups.backups.length} / 7</p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                  <h4 className="text-sm font-black text-slate-700 uppercase tracking-wider">Sauvegardes conservées ({backups.backups.length})</h4>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">7 maximum</span>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                    <tr><th className="p-4">Fichier</th><th className="p-4">Date</th><th className="p-4 text-right">Taille</th><th className="p-4 text-right">Action</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {backups.backups.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-slate-400 italic">
                          Aucune sauvegarde pour le moment. Elle se fera au prochain démarrage, ou cliquez sur « Sauvegarder maintenant ».
                        </td>
                      </tr>
                    ) : (
                      backups.backups.map((file: any) => (
                        <tr key={file.name} className="hover:bg-slate-50">
                          <td className="p-4 font-mono text-xs text-slate-700">{file.name}</td>
                          <td className="p-4 text-slate-600 font-medium">{formatBackupDate(file.date)}</td>
                          <td className="p-4 text-right font-bold text-slate-700">{formatBytes(file.sizeBytes)}</td>
                          <td className="p-4 text-right">
                            <button
                              onClick={() => askRestore({ path: file.path, name: file.name, date: file.date, sizeBytes: file.sizeBytes })}
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-lg transition-colors"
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

              <p className="text-xs text-slate-400 leading-relaxed">
                Si l'application ne démarre plus du tout : ferme-la, ouvre le dossier du projet et copie un fichier de sauvegarde
                dans <span className="font-mono text-slate-500">prisma\dev.db</span> (renommé exactement « dev.db »). C'est la seule
                restauration qui ne passe pas par l'application.
              </p>
            </div>
          )}

        </div>
      </div>

      {restoreTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => { if (!isRestoring) setRestoreTarget(null) }}
        >
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start gap-3">
              <div className="p-3 bg-red-50 rounded-xl border border-red-100"><Icons.Warning /></div>
              <div>
                <h3 className="text-lg font-black text-slate-800">Restaurer cette sauvegarde ?</h3>
                <p className="text-sm text-slate-500 mt-1">Toutes les données actuelles seront remplacées.</p>
              </div>
            </div>

            <div className="mt-4 rounded-lg bg-slate-50 border border-slate-200 p-3">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">Fichier choisi</p>
              <p className="text-xs font-mono text-slate-700 break-all">{restoreTarget.name}</p>
              {(restoreTarget.date || restoreTarget.sizeBytes) && (
                <p className="text-xs text-slate-500 mt-1">
                  {restoreTarget.date ? formatBackupDate(restoreTarget.date) : 'Fichier externe'}
                  {restoreTarget.sizeBytes ? ` • ${formatBytes(restoreTarget.sizeBytes)}` : ''}
                </p>
              )}
            </div>

            <ul className="mt-4 space-y-2 text-sm text-slate-600">
              <li className="flex gap-2"><span className="text-red-500 font-black">•</span> Toutes les données actuelles (produits, photos, clients, ventes, locations) seront remplacées par celles de cette sauvegarde.</li>
              <li className="flex gap-2"><span className="text-emerald-600 font-black">•</span> Une copie de sécurité de la base actuelle est créée d'abord dans le dossier des sauvegardes.</li>
              <li className="flex gap-2"><span className="text-emerald-600 font-black">•</span> L'application redémarre toute seule à la fin.</li>
            </ul>

            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setRestoreTarget(null)}
                disabled={isRestoring}
                className="px-4 py-2.5 rounded-lg font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                onClick={handleConfirmRestore}
                disabled={isRestoring}
                className="px-4 py-2.5 rounded-lg font-bold bg-red-600 hover:bg-red-700 text-white shadow-md transition-colors disabled:bg-red-300"
              >
                {isRestoring ? 'Restauration...' : 'Oui, restaurer'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}