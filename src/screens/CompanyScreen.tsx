import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'

const Icons = {
  Store: () => <svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>,
  Save: () => <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" /></svg>
}

export default function CompanyScreen() {
  const [isLoading, setIsLoading] = useState(false)
  const [company, setCompany] = useState({
    name: '', address: '', phone: '', ice: '', message: '', rentalConditions: '',
    displayEnabled: false, displayPort: '', displayBaud: 9600, displayProtocol: 'CD5220', displayDecimal: '.',
    displayBits: 8, displayParity: 'None', displayStop: 1, displayInit: 'ESC_AT_CLEAR', displayColumns: 20,
    drawerEnabled: false, drawerPrinter: 'Pos58 printer', drawerAutoOpen: true, drawerCommand: '1B 70 00 19 FA'
  })
  const [detectedPorts, setDetectedPorts] = useState<string[]>([])
  const [isDetecting, setIsDetecting] = useState(false)
  const [isTestingDisplay, setIsTestingDisplay] = useState(false)
  const [isTestingDrawer, setIsTestingDrawer] = useState(false)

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
            rentalConditions: data.rentalConditions || '',
            displayEnabled: Boolean(data.displayEnabled),
            displayPort: data.displayPort || '',
            displayBaud: Number(data.displayBaud) || 9600,
            displayProtocol: data.displayProtocol === 'TEXT' ? 'TEXT' : 'CD5220',
            displayDecimal: data.displayDecimal === ',' ? ',' : '.',
            displayBits: Number(data.displayBits) === 7 ? 7 : 8,
            displayParity: data.displayParity === 'Even' ? 'Even' : data.displayParity === 'Odd' ? 'Odd' : 'None',
            displayStop: Number(data.displayStop) === 2 ? 2 : 1,
            displayInit: data.displayInit === 'NONE' ? 'NONE' : data.displayInit === 'CLEAR' ? 'CLEAR' : data.displayInit === 'ESC_AT' ? 'ESC_AT' : 'ESC_AT_CLEAR',
            displayColumns: Number(data.displayColumns) || 20,
            drawerEnabled: Boolean(data.drawerEnabled),
            drawerPrinter: data.drawerPrinter || 'Pos58 printer',
            drawerAutoOpen: data.drawerAutoOpen === undefined || data.drawerAutoOpen === null ? true : Boolean(data.drawerAutoOpen),
            drawerCommand: data.drawerCommand || '1B 70 00 19 FA'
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
        rentalConditions: company.rentalConditions,
        displayEnabled: company.displayEnabled,
        displayPort: company.displayPort,
        displayBaud: company.displayBaud,
        displayProtocol: company.displayProtocol,
        displayDecimal: company.displayDecimal,
        displayBits: company.displayBits,
        displayParity: company.displayParity,
        displayStop: company.displayStop,
        displayInit: company.displayInit,
        displayColumns: company.displayColumns,
        drawerEnabled: company.drawerEnabled,
        drawerPrinter: company.drawerPrinter,
        drawerAutoOpen: company.drawerAutoOpen,
        drawerCommand: company.drawerCommand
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

  // Afficheur client : liste les ports COM présents, puis teste l'écriture
  const handleDetectPorts = async () => {
    setIsDetecting(true)
    try {
      const ports = await (window as any).api.displayListPorts()
      setDetectedPorts(Array.isArray(ports) ? ports : [])
      if (!ports || ports.length === 0) toast.error('Aucun port COM détecté. Vérifiez le câble et le pilote de l\'afficheur.')
      else toast.success(`Port(s) détecté(s) : ${ports.join(', ')}`)
    } catch (error: any) {
      toast.error('Détection impossible : ' + (error?.message || ''))
    } finally {
      setIsDetecting(false)
    }
  }

  // Enregistre les réglages afficheur + tiroir (sans toucher au reste du profil)
  const saveHardwareSettings = async () => {
    await (window as any).api.updateCompany({
      name: company.name, address: company.address, phone: company.phone, ice: company.ice,
      message: company.message, rentalConditions: company.rentalConditions,
      displayEnabled: company.displayEnabled, displayPort: company.displayPort,
      displayBaud: company.displayBaud, displayProtocol: company.displayProtocol,
      displayDecimal: company.displayDecimal, displayBits: company.displayBits,
      displayParity: company.displayParity, displayStop: company.displayStop,
      displayInit: company.displayInit, displayColumns: company.displayColumns,
      drawerEnabled: company.drawerEnabled, drawerPrinter: company.drawerPrinter,
      drawerAutoOpen: company.drawerAutoOpen, drawerCommand: company.drawerCommand
    })
  }

  const handleTestDisplay = async () => {
    setIsTestingDisplay(true)
    try {
      // Le test utilise les réglages affichés, même avant l'enregistrement
      await saveHardwareSettings()
      const result = await (window as any).api.displayTest()
      if (result?.ok) toast.success('Prix de test envoyé à l\'afficheur (12.50).')
      else toast.error(result?.error || "L'afficheur n'a pas répondu.")
    } catch (error: any) {
      toast.error('Test impossible : ' + (error?.message || ''))
    } finally {
      setIsTestingDisplay(false)
    }
  }

  // Efface l'écran de l'afficheur (0C), avec les réglages affichés
  const handleClearDisplay = async () => {
    setIsTestingDisplay(true)
    try {
      await saveHardwareSettings()
      const result = await (window as any).api.displayClear()
      if (result?.ok) toast.success('Écran de l\'afficheur effacé.')
      else toast.error(result?.error || "L'afficheur n'a pas répondu.")
    } catch (error: any) {
      toast.error('Effacement impossible : ' + (error?.message || ''))
    } finally {
      setIsTestingDisplay(false)
    }
  }

  // Renvoie la trame d'initialisation seule (ESC @ + effacement)
  const handleReinitDisplay = async () => {
    setIsTestingDisplay(true)
    try {
      await saveHardwareSettings()
      const result = await (window as any).api.displayReinit()
      if (result?.ok) toast.success('Liaison réinitialisée (ESC @ + effacement envoyés).')
      else toast.error(result?.error || "L'afficheur n'a pas répondu.")
    } catch (error: any) {
      toast.error('Réinitialisation impossible : ' + (error?.message || ''))
    } finally {
      setIsTestingDisplay(false)
    }
  }

  // Test du tiroir-caisse : enregistre d'abord les réglages affichés
  const handleTestDrawer = async () => {
    setIsTestingDrawer(true)
    try {
      await saveHardwareSettings()
      const result = await (window as any).api.openDrawer('test')
      if (result?.ok) toast.success('Impulsion envoyée au tiroir.')
      else toast.error(result?.error || "Le tiroir n'a pas pu s'ouvrir.")
    } catch (error: any) {
      toast.error('Test impossible : ' + (error?.message || ''))
    } finally {
      setIsTestingDrawer(false)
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


          <div>
            <h3 className="text-lg font-black text-slate-800 border-b border-slate-100 pb-2 mb-4">Afficheur Client (prix côté client)</h3>
            <p className="text-xs text-slate-400 mb-4">
              L'écran de la caisse affiche le total pendant la vente et revient à 0.00 après l'encaissement.
              Laissez désactivé si aucun afficheur n'est branché.
            </p>
            <div className="grid grid-cols-2 gap-6">
              <div className="col-span-2">
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={company.displayEnabled}
                    onChange={e => setCompany({ ...company, displayEnabled: e.target.checked })}
                    className="w-5 h-5 accent-[#043927]"
                  />
                  <span className="text-sm font-bold text-slate-700">Activer l'afficheur client</span>
                </label>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Port COM</label>
                <div className="flex gap-2 mt-1">
                  <input
                    type="text"
                    list="detected-com-ports"
                    value={company.displayPort}
                    onChange={e => setCompany({ ...company, displayPort: e.target.value.toUpperCase() })}
                    placeholder="COM3"
                    className="flex-1 p-3 rounded-xl border border-slate-200 focus:border-[#043927] outline-none font-mono"
                  />
                  <datalist id="detected-com-ports">
                    {detectedPorts.map(port => <option key={port} value={port} />)}
                  </datalist>
                  <button
                    type="button"
                    onClick={handleDetectPorts}
                    disabled={isDetecting}
                    className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors disabled:text-slate-400"
                  >
                    {isDetecting ? '...' : 'Détecter'}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Vitesse (baud)</label>
                <select
                  value={company.displayBaud}
                  onChange={e => setCompany({ ...company, displayBaud: Number(e.target.value) })}
                  className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none bg-white"
                >
                  {[2400, 4800, 9600, 19200, 38400, 57600, 115200].map(rate => (
                    <option key={rate} value={rate}>{rate}{rate === 9600 ? ' (par défaut)' : ''}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Protocole</label>
                <select
                  value={company.displayProtocol}
                  onChange={e => setCompany({ ...company, displayProtocol: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none bg-white"
                >
                  <option value="CD5220">CD5220 / ESC-POS (le plus courant)</option>
                  <option value="TEXT">Texte simple (sans commandes)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Séparateur décimal</label>
                <select
                  value={company.displayDecimal}
                  onChange={e => setCompany({ ...company, displayDecimal: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none bg-white"
                >
                  <option value=".">Point (12.50)</option>
                  <option value=",">Virgule (12,50)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Bits de données</label>
                <select
                  value={company.displayBits}
                  onChange={e => setCompany({ ...company, displayBits: Number(e.target.value) })}
                  className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none bg-white"
                >
                  <option value={8}>8 bits (le plus courant)</option>
                  <option value={7}>7 bits</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Parité</label>
                <select
                  value={company.displayParity}
                  onChange={e => setCompany({ ...company, displayParity: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none bg-white"
                >
                  <option value="None">Aucune (N)</option>
                  <option value="Even">Paire (E)</option>
                  <option value="Odd">Impaire (O)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Bits d'arrêt</label>
                <select
                  value={company.displayStop}
                  onChange={e => setCompany({ ...company, displayStop: Number(e.target.value) })}
                  className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none bg-white"
                >
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Initialisation du port</label>
                <select
                  value={company.displayInit}
                  onChange={e => setCompany({ ...company, displayInit: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none bg-white"
                >
                  <option value="ESC_AT_CLEAR">ESC @ + effacement (1B 40 0C)</option>
                  <option value="ESC_AT">ESC @ seul (1B 40)</option>
                  <option value="CLEAR">Effacement seul (0C)</option>
                  <option value="NONE">Aucune</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Largeur de l'écran (caractères)</label>
                <select
                  value={company.displayColumns}
                  onChange={e => setCompany({ ...company, displayColumns: Number(e.target.value) })}
                  className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none bg-white"
                >
                  <option value={8}>8 (afficheur 8 chiffres)</option>
                  <option value={16}>16</option>
                  <option value={20}>20 (le plus courant)</option>
                </select>
              </div>

              <div className="col-span-2">
                <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleTestDisplay}
                  disabled={isTestingDisplay}
                  className="bg-emerald-50 hover:bg-emerald-100 text-[#043927] font-bold py-2.5 px-5 rounded-xl text-sm transition-colors disabled:text-slate-400"
                >
                  {isTestingDisplay ? 'Envoi...' : "Tester l'afficheur (12.50)"}
                </button>
                <button
                  type="button"
                  onClick={handleClearDisplay}
                  disabled={isTestingDisplay}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 px-5 rounded-xl text-sm transition-colors disabled:text-slate-400"
                >
                  Effacer l'écran
                </button>
                <button
                  type="button"
                  onClick={handleReinitDisplay}
                  disabled={isTestingDisplay}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 px-5 rounded-xl text-sm transition-colors disabled:text-slate-400"
                >
                  Réinitialiser la liaison
                </button>
                </div>
                <p className="text-xs text-slate-400 mt-2">
                  Le test enregistre d'abord les réglages ci-dessus, puis envoie 12.50 à l'afficheur.
                </p>
                <p className="text-xs text-slate-400 mt-2">
                  Afficheur qui montre 88888888 ou des chiffres fous : la vitesse, la parité ou l'initialisation ne correspondent pas.
                  Essayez dans l'ordre 2400 puis 4800 bauds, le protocole CD5220, puis 7 bits avec parité paire.
                  Le mode « Texte simple » n'envoie aucune commande : un afficheur CD5220 y reste muet.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-8 border-t border-slate-100">
            <h3 className="text-lg font-black text-slate-800 border-b border-slate-100 pb-2 mb-4">Tiroir-caisse</h3>
            <p className="text-xs text-slate-400 mb-4">
              Le tiroir s'ouvre par une impulsion ESC/POS envoyée à l'imprimante des tickets (prise RJ11 « DK »).
              Le nom de l'imprimante doit être exactement celui de Windows (Imprimantes et scanners).
            </p>
            <div className="grid grid-cols-2 gap-6">
              <div className="col-span-2">
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={company.drawerEnabled}
                    onChange={e => setCompany({ ...company, drawerEnabled: e.target.checked })}
                    className="w-5 h-5 accent-[#043927]"
                  />
                  <span className="text-sm font-bold text-slate-700">Activer le tiroir-caisse</span>
                </label>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Imprimante (file d'impression)</label>
                <input
                  type="text"
                  value={company.drawerPrinter}
                  onChange={e => setCompany({ ...company, drawerPrinter: e.target.value })}
                  placeholder="Pos58 printer"
                  className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-500 uppercase">Commande (hexadécimal)</label>
                <input
                  type="text"
                  value={company.drawerCommand}
                  onChange={e => setCompany({ ...company, drawerCommand: e.target.value.toUpperCase() })}
                  placeholder="1B 70 00 19 FA"
                  className="w-full p-3 rounded-xl border border-slate-200 mt-1 focus:border-[#043927] outline-none font-mono"
                />
                <p className="text-xs text-slate-400 mt-1">1B 70 00 19 FA = broche 2 (par défaut), 1B 70 01 19 FA = broche 5.</p>
              </div>

              <div className="col-span-2">
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={company.drawerAutoOpen}
                    onChange={e => setCompany({ ...company, drawerAutoOpen: e.target.checked })}
                    className="w-5 h-5 accent-[#043927]"
                  />
                  <span className="text-sm font-bold text-slate-700">Ouvrir après chaque ticket de vente</span>
                </label>
                <p className="text-xs text-slate-400 mt-1">
                  Ne s'applique ni à la réimpression du dernier ticket ni aux tickets de retour ou d'annulation.
                </p>
              </div>

              <div className="col-span-2">
                <button
                  type="button"
                  onClick={handleTestDrawer}
                  disabled={isTestingDrawer}
                  className="bg-emerald-50 hover:bg-emerald-100 text-[#043927] font-bold py-2.5 px-5 rounded-xl text-sm transition-colors disabled:text-slate-400"
                >
                  {isTestingDrawer ? 'Envoi...' : 'Tester le tiroir'}
                </button>
                <p className="text-xs text-slate-400 mt-2">
                  Le test enregistre d'abord les réglages ci-dessus, puis envoie la commande à l'imprimante.
                </p>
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