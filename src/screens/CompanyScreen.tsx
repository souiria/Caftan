import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'

const Icons = {
  Store: () => <svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>,
  Save: () => <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" /></svg>
}

export default function CompanyScreen() {
  const [isLoading, setIsLoading] = useState(false)
  const [company, setCompany] = useState({
    name: '', address: '', phone: '', ice: '', message: '', rentalConditions: ''
  })

  // État pour la modale de réinitialisation
  const [isResetModalOpen, setIsResetModalOpen] = useState(false)
  const [resetConfirmText, setResetConfirmText] = useState('')

  const currentUser = JSON.parse(sessionStorage.getItem('caftan_current_user') || '{}')
  const isAbdoo = currentUser.id === 'master-admin' || currentUser.username === 'Abdoo'

  useEffect(() => {
    if ((window as any).api.getCompany) {
      (window as any).api.getCompany().then((data: any) => {
        if (data) {
          setCompany({
            name: data.name || '',
            address: data.address || '',
            phone: data.phone || '',
            ice: data.ice || '',
            message: data.message || '',
            rentalConditions: data.rentalConditions || ''
          })
        }
      })
    }
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    try {
      const dataToSave = {
        name: company.name,
        address: company.address,
        phone: company.phone,
        ice: company.ice,
        message: company.message,
        rentalConditions: company.rentalConditions
      }
      
      await (window as any).api.updateCompany(dataToSave)
      toast.success("Profil de la boutique mis à jour avec succès !")
    } catch (error) {
      console.error(error)
      toast.error("Erreur lors de la sauvegarde du profil.")
    } finally {
      setIsLoading(false)
    }
  }

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault()
    if (resetConfirmText !== 'SUPPRIMER') {
      return toast.error("Veuillez taper exactement : SUPPRIMER")
    }

    setIsLoading(true)
    try {
      await (window as any).api.resetDatabase(currentUser)
      toast.success("Base de données entièrement vidée !")
      setIsResetModalOpen(false)
      setResetConfirmText('')
      setTimeout(() => window.location.reload(), 1000)
    } catch (error: any) {
      toast.error(error.message || "Erreur lors de la réinitialisation.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-500 pb-10">
      <div className="flex justify-between items-end border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-3xl font-extrabold text-[#043927] flex items-center gap-3"><Icons.Store /> Profil Entreprise</h2>
          <p className="text-slate-500 mt-1">Personnalisez les informations affichées sur vos tickets et contrats.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-8 space-y-8">
          
          <div>
            <h3 className="text-lg font-black text-slate-800 border-b border-slate-100 pb-2 mb-4">Informations Générales</h3>
            <div className="grid grid-cols-2 gap-6">
              <div className="col-span-2 md:col-span-1">
                <label className="text-xs font-bold text-slate-500 uppercase">Nom de la Boutique</label>
                <input type="text" value={company.name} onChange={e => setCompany({...company, name: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none" placeholder="Ex: Dar Al Caftan" />
              </div>
              <div className="col-span-2 md:col-span-1">
                <label className="text-xs font-bold text-slate-500 uppercase">Numéro de Téléphone</label>
                <input type="text" value={company.phone} onChange={e => setCompany({...company, phone: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none" placeholder="06..." />
              </div>
              <div className="col-span-2">
                <label className="text-xs font-bold text-slate-500 uppercase">Adresse Physique</label>
                <input type="text" value={company.address} onChange={e => setCompany({...company, address: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none" placeholder="Rue, Ville..." />
              </div>
              <div className="col-span-2 md:col-span-1">
                <label className="text-xs font-bold text-slate-500 uppercase">N° ICE (Optionnel)</label>
                <input type="text" value={company.ice} onChange={e => setCompany({...company, ice: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none" />
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-lg font-black text-slate-800 border-b border-slate-100 pb-2 mb-4">Textes des Tickets & Contrats</h3>
            <div className="space-y-6">
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Message de fin (Pied de page ticket de caisse)</label>
                <input type="text" value={company.message} onChange={e => setCompany({...company, message: e.target.value})} className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none" placeholder="Ex: Merci de votre visite !" />
              </div>
              
              <div>
                <label className="text-xs font-black text-amber-600 uppercase flex items-center gap-2">
                  Conditions de Location (Contrat)
                </label>
                <p className="text-xs text-slate-400 mb-2">Ce texte apparaîtra en bas du contrat thermique de location.</p>
                <textarea 
                  rows={5} 
                  value={company.rentalConditions} 
                  onChange={e => setCompany({...company, rentalConditions: e.target.value})} 
                  className="w-full p-4 rounded-xl border-2 border-amber-100 bg-amber-50 mt-1 focus:border-amber-400 outline-none font-medium text-sm text-slate-800 resize-none" 
                  placeholder="- Tout retard entraînera une pénalité...&#10;- La caution sera restituée...&#10;- Tout dommage..." 
                />
              </div>
            </div>
          </div>

        </div>
        
        <div className="p-6 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button type="submit" disabled={isLoading} className="bg-[#043927] hover:bg-emerald-900 text-white font-bold py-3 px-8 rounded-xl shadow-lg transition-colors flex items-center disabled:bg-slate-400">
            <Icons.Save /> {isLoading ? 'Sauvegarde...' : 'Sauvegarder le Profil'}
          </button>
        </div>
      </form>

      {/* ZONE DE DANGER (UNIQUEMENT POUR ABDOO) */}
      {isAbdoo && (
        <div className="bg-red-50 rounded-2xl border-2 border-red-200 p-6 flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <h3 className="text-lg font-black text-red-700 uppercase">Zone de Danger (Super Admin)</h3>
            <p className="text-sm text-red-600/80 mt-1">
              Supprime toutes les ventes, locations, articles, clients, paramètres et utilisateurs. Action irréversible.
            </p>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => { setResetConfirmText(''); setIsResetModalOpen(true) }}
            className="bg-red-600 hover:bg-red-700 text-white font-black py-3 px-6 rounded-xl shadow-md transition-colors shrink-0 disabled:bg-red-300"
          >
            🗑️ Tout Supprimer (Reset)
          </button>
        </div>
      )}

      {/* MODALE DE CONFIRMATION DE SUPPRESSION */}
      {isResetModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-5 bg-red-600 text-white flex justify-between items-center">
              <h3 className="font-black text-lg uppercase">⚠️ Réinitialisation Totale</h3>
              <button onClick={() => setIsResetModalOpen(false)} className="text-red-200 hover:text-white font-bold">✕</button>
            </div>
            
            <form onSubmit={handleConfirmReset} className="p-6 space-y-5">
              <p className="text-sm text-slate-600 leading-relaxed">
                Cette action va <strong>effacer définitivement</strong> toute la base de données (ventes, locations, stock, clients, utilisateurs et paramètres).
              </p>
              
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">
                  Tapez <span className="text-red-600 font-black">SUPPRIMER</span> pour confirmer
                </label>
                <input
                  type="text"
                  autoFocus
                  value={resetConfirmText}
                  onChange={e => setResetConfirmText(e.target.value)}
                  placeholder="SUPPRIMER"
                  className="w-full p-3 rounded-xl border-2 border-red-200 mt-1.5 font-mono font-bold text-center tracking-widest uppercase focus:border-red-500 outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsResetModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isLoading || resetConfirmText !== 'SUPPRIMER'}
                  className="px-5 py-2.5 rounded-xl font-black text-white bg-red-600 hover:bg-red-700 transition-colors disabled:bg-red-300"
                >
                  {isLoading ? 'Suppression...' : 'Confirmer le Reset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}