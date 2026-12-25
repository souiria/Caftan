import { useState, useEffect } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import toast from 'react-hot-toast'

const Icons = {
  Search: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>,
  Barcode: () => <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm14 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" /></svg>,
  User: () => <svg className="w-4 h-4 mr-2 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>,
  Print: () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>,
  Return: () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a4 4 0 014 4v0a4 4 0 01-4 4H7m-4-8l4-4m-4 4l4 4" /></svg>
}

type CartItem = { barcode: string; name: string; color: string; size: string; price: number; transactionType: 'Vente' | 'Location'; imagePath?: string | null }

// Photo d'une variante : la data URL de la base d'abord, sinon l'ancien fichier sur disque, sinon rien
const variantImageSrc = (variant: { imageUrl?: string | null; imagePath?: string | null } | null | undefined) => {
  if (!variant) return ''
  if (variant.imageUrl) return variant.imageUrl
  const filePath = variant.imagePath
  if (!filePath) return ''
  return filePath.startsWith('http') || filePath.startsWith('data:') ? filePath : `file://${filePath}`
}

// Un ticket de caisse s'identifie par son numéro VNT-...
const looksLikeTicket = (value: string) => /^VNT-/i.test((value || '').trim())

const formatDh = (value: number) => `${Math.round(Number(value || 0) * 100) / 100} DH`

export default function POSScreen() {
  const currentUser = JSON.parse(sessionStorage.getItem('caftan_current_user') || '{}')

  const [barcode, setBarcode] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [customersList, setCustomersList] = useState<any[]>([])
  
  const [companyInfo, setCompanyInfo] = useState<any>({})
  const [receiptData, setReceiptData] = useState<any>(null)
  const [lastReceiptData, setLastReceiptData] = useState<any>(null) // 🔴 NOUVEAU : Sauvegarde le dernier ticket pour réimpression

  // Retour / annulation de vente
  const [isReturnOpen, setIsReturnOpen] = useState(false)
  const [returnCode, setReturnCode] = useState('')
  const [returnSale, setReturnSale] = useState<any>(null)
  const [returnError, setReturnError] = useState('')
  const [isReturnLoading, setIsReturnLoading] = useState(false)
  const [isCancelling, setIsCancelling] = useState(false)

  const [cart, setCart] = useState<CartItem[]>(() => {
    const savedCart = sessionStorage.getItem('pos_cart')
    return savedCart ? JSON.parse(savedCart) : []
  })

  useEffect(() => { 
    sessionStorage.setItem('pos_cart', JSON.stringify(cart)) 
  }, [cart])

  useEffect(() => {
    const fetchData = async () => {
      try {
        if ((window as any).api.getCustomers) {
          const custData = await (window as any).api.getCustomers()
          setCustomersList(custData)
        }
        if ((window as any).api.getCompany) {
          const compData = await (window as any).api.getCompany()
          setCompanyInfo(compData || { name: 'MA BOUTIQUE' })
        }
      } catch (error) { console.error("Erreur", error) }
    }
    fetchData()
  }, [])

  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'TPE' | 'ON_DELIVERY'>('CASH')
  const [discountPercent, setDiscountPercent] = useState<number>(0)
  const [advanceAmount, setAdvanceAmount] = useState<number | ''>('')
  const [customer, setCustomer] = useState({ id: '', fullName: '', phone: '', email: '', city: '' })
  const [showCustomerForm, setShowCustomerForm] = useState(false)

  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [availableItems, setAvailableItems] = useState<any[]>([])

  // ---------- RETOUR / ANNULATION ----------
  const openReturnModal = (code = '') => {
    setReturnCode(code)
    setReturnSale(null)
    setReturnError('')
    setIsReturnOpen(true)
    if (code.trim()) void lookupReturn(code)
  }

  const lookupReturn = async (rawCode?: string) => {
    const code = (rawCode ?? returnCode).trim()
    if (!code) return
    setIsReturnLoading(true)
    setReturnError('')
    setReturnSale(null)
    try {
      const sale = await (window as any).api.getSaleForReturn(code)
      if (!sale) setReturnError("Aucune vente trouvée pour ce ticket.")
      else setReturnSale(sale)
    } catch (error: any) {
      setReturnError("Recherche impossible : " + (error?.message || ''))
    } finally {
      setIsReturnLoading(false)
    }
  }

  const handleConfirmReturn = async () => {
    if (!returnSale || isCancelling) return
    if (returnSale.status === 'CANCELLED') return toast.error("Cette vente est déjà annulée.")
    if (!currentUser.id) return toast.error("Aucun utilisateur connecté.")

    setIsCancelling(true)
    try {
      const result = await (window as any).api.cancelSaleWithRefund({ saleId: returnSale.id, username: currentUser.username })

      const returnReceipt = {
        kind: 'RETURN',
        ticketNumber: result.ticketNumber,
        date: new Date(),
        items: (returnSale.items || []).map((item: any) => ({
          name: `${item.stockItem.variant.product.name} (${item.stockItem.variant.product.type})`,
          barcode: item.stockItem.barcode,
          color: item.stockItem.variant.color,
          size: item.stockItem.variant.size,
          price: item.appliedPrice
        })),
        subTotal: returnSale.totalAmount,
        discountAmount: returnSale.discountAmount,
        finalTotal: result.refundAmount,
        refundAmount: result.refundAmount,
        paymentMethod: returnSale.paymentMethod,
        advanceAmount: returnSale.advanceAmount,
        remainingToPay: 0,
        customerName: returnSale.customer?.fullName || '',
        cashier: returnSale.cancelledBy || currentUser.username,
        restoredItems: result.restoredItems
      }

      setReceiptData(returnReceipt)
      setLastReceiptData(returnReceipt)
      toast.success(`Vente annulée. ${formatDh(result.refundAmount)} à rendre au client.`)

      setIsReturnOpen(false)
      setReturnSale(null)
      setReturnCode('')

      setTimeout(() => {
        window.print()
        setReceiptData(null)
      }, 500)
    } catch (error: any) {
      toast.error(error?.message || "Annulation impossible.")
      // La vente a peut-être été annulée entre-temps : on relit son état réel
      void lookupReturn(returnSale.ticketNumber)
    } finally {
      setIsCancelling(false)
    }
  }

  const handleScan = async (e?: React.FormEvent, manualBarcode?: string) => {
    if (e) e.preventDefault()
    const targetBarcode = (manualBarcode || barcode).trim()
    if (!targetBarcode) return

    // Scanner le ticket d'une vente ouvre le retour au lieu de chercher un article
    if (looksLikeTicket(targetBarcode)) {
      setBarcode('')
      openReturnModal(targetBarcode)
      return
    }

    if (cart.some(item => item.barcode === targetBarcode)) {
      toast.error("Cet article est déjà dans le panier !")
      setBarcode('')
      return
    }

    try {
      const itemData = await (window as any).api.getItemByBarcode(targetBarcode)
      if (!itemData) { toast.error("Code-barres introuvable !"); setBarcode(''); return }
      if (itemData.status !== 'AVAILABLE') { toast.error(`Article non disponible (${itemData.status})`); setBarcode(''); return }

      const variant = itemData.variant
      const itemPrice = itemData.stockType === 'SALE' ? (variant.salePrice || 0) : (variant.rentPrice || 0)

      const newItem: CartItem = {
        barcode: itemData.barcode,
        name: `${variant.product.name} (${variant.product.type})`,
        color: variant.color,
        size: variant.size,
        price: itemPrice,
        transactionType: itemData.stockType === 'SALE' ? 'Vente' : 'Location',
        imagePath: variant.imagePath || null
      }
      // Mise à jour fonctionnelle : deux scans très rapprochés ne s'écrasent plus
      setCart(previous => previous.some(item => item.barcode === newItem.barcode) ? previous : [...previous, newItem])
      setBarcode('')
      setIsSearchModalOpen(false)
    } catch (error) { toast.error("Erreur de scan.") }
  }

  const openSearchModal = async () => {
    setIsSearchModalOpen(true); setSearchTerm('')
    try {
      const data = await (window as any).api.getProducts()
      const itemsList: any[] = []
      data.forEach((p: any) => p.variants.forEach((v: any) => v.stockItems.forEach((s: any) => { if (s.status === 'AVAILABLE') itemsList.push({ ...s, variant: v, product: p }) })))
      setAvailableItems(itemsList)
    } catch (error) { toast.error("Impossible de charger le stock.") }
  }

  const subTotal = cart.reduce((sum, item) => sum + item.price, 0)
  const discountAmount = subTotal * (discountPercent / 100)
  const finalTotal = subTotal - discountAmount
  const remainingToPay = paymentMethod === 'ON_DELIVERY' ? Math.max(0, finalTotal - (Number(advanceAmount) || 0)) : 0

  // Afficheur client : il montre le total que le client doit payer.
  // Le délai anti-rebond est dans le processus principal : plusieurs scans
  // rapprochés n'écrivent qu'une seule trame sur le port série.
  const displayTotal = paymentMethod === 'ON_DELIVERY' ? remainingToPay : finalTotal

  useEffect(() => {
    const api = (window as any).api
    if (!api?.displayShowTotal) return
    void api.displayShowTotal(displayTotal)
  }, [displayTotal])

  // En quittant l'écran de caisse, l'afficheur revient à 0.00
  useEffect(() => {
    return () => {
      const api = (window as any).api
      if (api?.displayShowTotal) void api.displayShowTotal(0)
    }
  }, [])

  const handleCheckout = async () => {
    if (cart.length === 0) return
    if (!currentUser.id) return toast.error("Aucun utilisateur connecté.")
    if (paymentMethod === 'ON_DELIVERY' && (!advanceAmount || Number(advanceAmount) < 0)) return toast.error("Veuillez saisir une avance valide.")
    if (paymentMethod === 'ON_DELIVERY' && !customer.fullName) return toast.error("Le client est obligatoire pour une livraison.")

    setIsLoading(true)
    try {
      const sale = await (window as any).api.createSale({
        items: cart.map(c => ({ barcode: c.barcode, price: c.price, stockType: c.transactionType === 'Vente' ? 'SALE' : 'RENT' })),
        totalAmount: subTotal,
        discountPercent: discountPercent,
        advanceAmount: advanceAmount || 0,
        paymentMethod: paymentMethod,
        customer: customer.fullName ? customer : null,
        userId: currentUser.id
      })

      const newReceipt = {
        kind: 'SALE',
        ticketNumber: sale.ticketNumber,
        date: new Date(),
        items: [...cart],
        subTotal,
        discountAmount,
        finalTotal,
        paymentMethod,
        advanceAmount: advanceAmount || finalTotal,
        remainingToPay,
        customerName: customer.fullName,
        cashier: currentUser.username
      }

      setReceiptData(newReceipt)
      setLastReceiptData(newReceipt) // 🔴 Sauvegarde pour la réimpression

      toast.success("Encaissé avec succès !")
      
      setCart([])
      setCustomer({ id: '', fullName: '', phone: '', email: '', city: '' })
      setDiscountPercent(0); setAdvanceAmount(''); setPaymentMethod('CASH')
      sessionStorage.removeItem('pos_cart') 
      
      if ((window as any).api.getCustomers) {
        setCustomersList(await (window as any).api.getCustomers())
      }

      setTimeout(() => {
        window.print()
        setReceiptData(null)
        // Tiroir-caisse : impulsion juste après le ticket de vente.
        // Pas sur une réimpression ni sur un ticket de retour (document existant).
        void (window as any).api.openDrawer?.('auto')
      }, 500)

    } catch (error: any) { toast.error("Erreur lors de l'encaissement : " + error.message) } 
    finally { setIsLoading(false) }
  }

  // Tiroir-caisse : ouverture manuelle (super admin)
  const handleOpenDrawer = async () => {
    try {
      const result = await (window as any).api.openDrawer?.('manual')
      if (result?.ok) toast.success('Tiroir ouvert.')
      else if (result?.skipped) toast.error(result?.error || "Le tiroir-caisse est désactivé dans les paramètres.")
      else toast.error(result?.error || "Le tiroir n'a pas pu s'ouvrir.")
    } catch (error: any) {
      toast.error('Tiroir impossible : ' + (error?.message || ''))
    }
  }

  // 🔴 NOUVEAU : Fonction de réimpression
  const handleReprint = () => {
    if (!lastReceiptData) return toast.error("Aucun ticket précédent trouvé.")
    
    setReceiptData(lastReceiptData)
    setTimeout(() => {
      window.print()
      setReceiptData(null)
    }, 500)
  }

  const filteredSearchItems = availableItems.filter(item => 
    item.barcode.toLowerCase().includes(searchTerm.toLowerCase()) || item.product.name.toLowerCase().includes(searchTerm.toLowerCase()) || item.variant.color.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const isReturnReceipt = receiptData?.kind === 'RETURN'

  return (
    <>
      {receiptData && (
        <div className="hidden print:block absolute inset-0 bg-white z-[99999] text-black">
          <style>{`
            @media print { 
              @page { size: 80mm auto; margin: 0; } 
              body, html { background: white !important; padding: 0; margin: 0; }
              * { color: black !important; font-family: monospace; }
            }
          `}</style>
          
          <div className="w-[72mm] mx-auto pt-4 pb-10 text-sm">
            <div className="text-center mb-4">
              <h1 className="text-xl font-black uppercase mb-1">{companyInfo.name || 'CAFTAN STORE'}</h1>
              {companyInfo.address && <p className="text-xs">{companyInfo.address}</p>}
              {companyInfo.phone && <p className="text-xs">Tél: {companyInfo.phone}</p>}
              {companyInfo.ice && <p className="text-[10px] mt-1">ICE: {companyInfo.ice}</p>}
            </div>

            {isReturnReceipt && (
              <div className="text-center mb-3">
                <p className="text-base font-black uppercase border-y border-black py-1">Retour - Annulation</p>
              </div>
            )}

            <div className="border-b border-dashed border-black mb-4"></div>

            <div className="text-xs mb-4">
              <p>Ticket N° : {receiptData.ticketNumber}</p>
              <p>Date : {receiptData.date.toLocaleDateString('fr-FR')} à {receiptData.date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute:'2-digit' })}</p>
              <p>{isReturnReceipt ? 'Annulé par' : 'Caissier'} : {receiptData.cashier}</p>
              {receiptData.customerName && <p>Client : {receiptData.customerName}</p>}
            </div>

            {/* QR du ticket : c'est lui qu'on scanne pour un retour */}
            <div className="flex flex-col items-center mb-4">
              <QRCodeSVG value={receiptData.ticketNumber} size={86} level="M" />
              <p className="text-[10px] mt-1 font-mono">{receiptData.ticketNumber}</p>
            </div>

            <div className="border-b border-dashed border-black mb-4"></div>

            <table className="w-full text-xs mb-4">
              <thead>
                <tr className="border-b border-black">
                  <th className="text-left pb-1">Article</th>
                  <th className="text-right pb-1">Prix</th>
                </tr>
              </thead>
              <tbody>
                {receiptData.items.map((item: any, i: number) => (
                  <tr key={i}>
                    <td className="py-1">
                      {item.name}
                      <br/>
                      <span className="text-[10px]">{item.barcode}</span>
                    </td>
                    <td className="text-right align-top py-1 font-bold">{item.price}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-b border-dashed border-black mb-2"></div>

            <div className="text-sm space-y-1 mb-4">
              <div className="flex justify-between">
                <span>Sous-total:</span>
                <span>{receiptData.subTotal} DH</span>
              </div>
              {receiptData.discountAmount > 0 && (
                <div className="flex justify-between">
                  <span>Remise:</span>
                  <span>-{receiptData.discountAmount} DH</span>
                </div>
              )}
              <div className="flex justify-between text-base font-black mt-2">
                <span>{isReturnReceipt ? 'MONTANT REMBOURSÉ:' : 'TOTAL A PAYER:'}</span>
                <span>{receiptData.finalTotal} DH</span>
              </div>

              {isReturnReceipt && (
                <div className="mt-4 pt-2 border-t border-black text-xs space-y-1">
                  <div className="flex justify-between">
                    <span>Articles remis en stock:</span>
                    <span>{receiptData.restoredItems}</span>
                  </div>
                  <p className="pt-2">Signature du client :</p>
                  <p className="pt-6">______________________</p>
                </div>
              )}

              {!isReturnReceipt && receiptData.paymentMethod === 'ON_DELIVERY' && (
                <div className="mt-4 pt-2 border-t border-black text-xs">
                  <div className="flex justify-between font-bold">
                    <span>Avance payée:</span>
                    <span>{receiptData.advanceAmount} DH</span>
                  </div>
                  <div className="flex justify-between font-black text-sm mt-1">
                    <span>RESTE A LA LIVRAISON:</span>
                    <span>{receiptData.remainingToPay} DH</span>
                  </div>
                </div>
              )}
            </div>

            <div className="border-b border-dashed border-black mb-4"></div>

            <div className="text-center text-xs space-y-2">
              <p>{isReturnReceipt ? 'Merci - article repris et remboursé.' : (companyInfo.message || 'Merci de votre visite et à très bientôt !')}</p>
              <p>----------------------</p>
            </div>
          </div>
        </div>
      )}

      {isSearchModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl h-[80vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-[#043927] text-white">
              <h3 className="font-black text-lg">Recherche Manuelle d'Article</h3>
              <button onClick={() => setIsSearchModalOpen(false)} className="text-white/60 hover:text-white font-bold">✕</button>
            </div>
            <div className="p-4 border-b border-slate-200 bg-white">
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><Icons.Search /></div>
                <input type="text" autoFocus value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Chercher..." className="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-xl outline-none focus:border-[#043927] font-medium text-slate-800" />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 bg-slate-50">
              <div className="grid grid-cols-2 gap-3">
                {filteredSearchItems.map(item => (
                  <div key={item.id} onClick={() => handleScan(undefined, item.barcode)} className="cursor-pointer p-3 rounded-xl border border-slate-200 bg-white hover:border-[#043927] hover:bg-emerald-50 transition-all flex gap-3 items-center shadow-sm">
                    {variantImageSrc(item.variant) ? <img src={variantImageSrc(item.variant)} className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0" /> : <div className="w-12 h-12 bg-slate-100 rounded-lg shrink-0 flex items-center justify-center"><Icons.Barcode /></div>}
                    <div className="overflow-hidden">
                      <p className="font-bold text-sm text-slate-800 truncate">{item.product.name}</p>
                      <p className="text-xs text-slate-500 truncate">{item.variant.color} • {item.variant.size}</p>
                      <p className="font-mono text-[10px] text-emerald-700 mt-1 truncate">{item.barcode}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {isReturnOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-red-700 text-white">
              <div>
                <h3 className="font-black text-lg flex items-center gap-2"><Icons.Return /> Retour / Annulation de vente</h3>
                <p className="text-[11px] text-red-100">Scannez le QR du ticket, ou tapez son numéro (VNT-...)</p>
              </div>
              <button onClick={() => setIsReturnOpen(false)} className="text-white/70 hover:text-white font-bold">✕</button>
            </div>

            <div className="p-4 border-b border-slate-200 bg-white">
              <form onSubmit={(e) => { e.preventDefault(); void lookupReturn() }} className="flex gap-2">
                <input
                  type="text"
                  autoFocus
                  value={returnCode}
                  onChange={(e) => setReturnCode(e.target.value)}
                  placeholder="Ticket : scannez le QR ou tapez VNT-..."
                  className="flex-1 p-3 rounded-xl border border-slate-300 outline-none focus:border-red-600 font-mono"
                />
                <button type="submit" disabled={isReturnLoading} className="bg-red-700 hover:bg-red-800 text-white px-5 rounded-xl font-bold disabled:bg-slate-300">
                  {isReturnLoading ? '...' : 'Chercher'}
                </button>
              </form>
              {returnError && <p className="text-sm font-bold text-red-600 mt-2">{returnError}</p>}
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-slate-50">
              {isReturnLoading && <p className="text-center text-slate-400 font-medium py-6">Recherche du ticket...</p>}

              {!isReturnLoading && !returnSale && !returnError && (
                <div className="text-center text-slate-400 py-10">
                  <Icons.Search />
                  <p className="mt-2 font-medium">Aucun ticket sélectionné.</p>
                  <p className="text-xs mt-1">Le QR imprimé sur le ticket permet de le retrouver tout de suite.</p>
                </div>
              )}

              {returnSale && (
                <div className="space-y-4">
                  <div className="bg-white rounded-xl border border-slate-200 p-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-black text-slate-800 font-mono">{returnSale.ticketNumber}</p>
                        <p className="text-xs text-slate-500">{new Date(returnSale.createdAt).toLocaleString('fr-FR')}</p>
                        <p className="text-xs text-slate-500 mt-1">
                          Vendeur : <span className="font-bold">{returnSale.user?.username || '—'}</span>
                          {returnSale.customer?.fullName ? <> · Client : <span className="font-bold">{returnSale.customer.fullName}</span></> : null}
                        </p>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${returnSale.status === 'CANCELLED' ? 'bg-red-100 text-red-700' : returnSale.status === 'PENDING_DELIVERY' ? 'bg-orange-100 text-orange-700' : 'bg-emerald-100 text-emerald-700'}`}>
                        {returnSale.status === 'CANCELLED' ? 'Déjà annulée' : returnSale.status === 'PENDING_DELIVERY' ? 'En attente de livraison' : 'Payée'}
                      </span>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-100 text-slate-500 uppercase text-[10px]">
                        <tr>
                          <th className="text-left p-3">Article</th>
                          <th className="text-left p-3">Code</th>
                          <th className="text-right p-3">Prix</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(returnSale.items || []).map((item: any) => (
                          <tr key={item.id}>
                            <td className="p-3">
                              <p className="font-bold text-slate-800">{item.stockItem.variant.product.name}</p>
                              <p className="text-xs text-slate-500">{item.stockItem.variant.color} · {item.stockItem.variant.size}</p>
                            </td>
                            <td className="p-3 font-mono text-xs text-slate-500">{item.stockItem.barcode}</td>
                            <td className="p-3 text-right font-bold text-slate-800">{item.appliedPrice} DH</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-4 text-sm space-y-1">
                    <div className="flex justify-between"><span className="text-slate-500">Sous-total</span><span className="font-bold">{returnSale.totalAmount} DH</span></div>
                    {Number(returnSale.discountAmount) > 0 && (
                      <div className="flex justify-between"><span className="text-slate-500">Remise</span><span className="font-bold text-red-500">-{returnSale.discountAmount} DH</span></div>
                    )}
                    <div className="flex justify-between"><span className="text-slate-500">Total payé</span><span className="font-bold">{returnSale.finalAmount} DH</span></div>
                    {returnSale.paymentMethod === 'ON_DELIVERY' && (
                      <div className="flex justify-between"><span className="text-slate-500">Avance encaissée (le reste n'a pas été payé)</span><span className="font-bold">{returnSale.advanceAmount} DH</span></div>
                    )}
                    <div className="flex justify-between items-end pt-2 border-t border-slate-100">
                      <span className="font-bold text-slate-700">{returnSale.status === 'CANCELLED' ? 'Déjà remboursé' : 'À rendre au client'}</span>
                      <span className="text-2xl font-black text-red-700">
                        {returnSale.status === 'CANCELLED' ? returnSale.recordedRefund : returnSale.refundAmount} DH
                      </span>
                    </div>
                  </div>

                  {returnSale.status === 'CANCELLED' ? (
                    <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700 font-bold">
                      Cette vente est déjà annulée{returnSale.cancelledAt ? ` le ${new Date(returnSale.cancelledAt).toLocaleString('fr-FR')}` : ''}
                      {returnSale.cancelledBy ? ` par ${returnSale.cancelledBy}` : ''}. Elle ne peut pas être annulée une deuxième fois.
                    </div>
                  ) : (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800">
                      <p className="font-bold">Annulation totale de la vente.</p>
                      <p className="mt-1">
                        Le client est remboursé de ce qu'il a réellement payé, et tous les articles du ticket
                        retournent en stock disponible. Pour un retour partiel : annulez la vente, puis
                        ré-encaissez les articles que le client garde.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-white flex justify-end gap-3">
              <button onClick={() => setIsReturnOpen(false)} className="px-5 py-2.5 rounded-xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors">
                Fermer
              </button>
              <button
                onClick={handleConfirmReturn}
                disabled={!returnSale || returnSale.status === 'CANCELLED' || isCancelling}
                className="px-5 py-2.5 rounded-xl font-black text-white bg-red-700 hover:bg-red-800 transition-colors disabled:bg-slate-300"
              >
                {isCancelling ? 'Annulation...' : 'Confirmer le retour et rembourser'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-[1400px] mx-auto h-[85vh] flex gap-6 animate-in fade-in duration-500 print:hidden">

        <div className="flex-1 bg-white rounded-2xl shadow-sm border border-slate-100 flex flex-col overflow-hidden">
          <div className="p-5 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
            <h2 className="text-xl font-bold text-slate-800">Panier Actuel</h2>
            <button onClick={() => { setCart([]); sessionStorage.removeItem('pos_cart') }} className="text-xs font-bold text-red-400 hover:text-red-600 transition-colors">Vider le panier</button>
          </div>
          <div className="flex-1 p-5 overflow-y-auto bg-slate-50/50">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400">
                <Icons.Search /> <p className="mt-2 font-medium">Panier vide</p>
              </div>
            ) : (
              <div className="space-y-3">
                {cart.map((item, index) => (
                  <div key={index} className="flex justify-between items-center bg-white p-3 rounded-xl border border-slate-200 shadow-sm gap-4">
                    <div className="flex-1">
                      <h4 className="font-bold text-slate-800 text-lg">{item.name}</h4>
                      <p className="text-xs text-slate-500 font-mono mt-0.5">{item.barcode}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg p-1">
                        <input type="number" value={item.price} onChange={(e) => { const newCart = [...cart]; newCart[index].price = Number(e.target.value); setCart(newCart) }} className="w-20 text-right font-black text-slate-800 text-lg bg-transparent outline-none p-1" />
                        <span className="font-bold text-slate-500 pr-2 text-sm">DH</span>
                      </div>
                      <button onClick={() => setCart(cart.filter((_, i) => i !== index))} className="p-2 text-slate-300 hover:text-red-500"><Icons.Barcode /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="w-[450px] flex flex-col gap-4 overflow-y-auto pr-2 pb-10">
          
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 shrink-0">
            <h3 className="text-sm font-bold text-slate-500 uppercase mb-3 flex justify-between items-center">
              Scanner
              <span className="flex gap-2">
                <button onClick={openSearchModal} className="text-[#043927] bg-emerald-50 px-2 py-1 rounded text-[10px] font-bold">Recherche Manuelle</button>
                <button onClick={() => openReturnModal()} className="text-red-700 bg-red-50 hover:bg-red-100 px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1"><Icons.Return /> Retour</button>
              </span>
            </h3>
            <form onSubmit={handleScan} className="flex gap-2">
              <input type="text" autoFocus value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="Code-barres..." className="flex-1 p-3 rounded-xl border border-slate-200 outline-none focus:border-[#043927]" />
              <button type="submit" className="bg-[#043927] hover:bg-emerald-900 text-white px-5 rounded-xl font-bold transition-colors">OK</button>
            </form>
            <p className="text-[10px] text-slate-400 mt-2">Un ticket (VNT-...) scanné ici ouvre directement le retour.</p>
          </div>

          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 shrink-0">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-sm font-bold text-slate-500 uppercase flex items-center"><Icons.User /> Fiche Client</h3>
              <button onClick={() => setShowCustomerForm(!showCustomerForm)} className="text-xs font-bold text-[#043927] bg-emerald-50 px-2 py-1 rounded">
                {showCustomerForm ? 'Masquer' : 'Gérer Client'}
              </button>
            </div>
            
            {showCustomerForm && (
              <div className="grid grid-cols-2 gap-3 mt-4 animate-in slide-in-from-top-2">
                <div className="col-span-2">
                  <select 
                    className="w-full p-2.5 text-sm rounded-lg border border-slate-200 outline-none focus:border-[#043927] bg-emerald-50/50 font-bold text-[#043927]"
                    value={customer.id || 'NEW'}
                    onChange={(e) => {
                      if (e.target.value === 'NEW') {
                        setCustomer({ id: '', fullName: '', phone: '', email: '', city: '' })
                      } else {
                        const selected = customersList.find(c => c.id === e.target.value)
                        if (selected) setCustomer({ id: selected.id, fullName: selected.fullName, phone: selected.phone || '', email: selected.email || '', city: selected.city || '' })
                      }
                    }}
                  >
                    <option value="NEW">+ CRÉER UN NOUVEAU CLIENT</option>
                    <optgroup label="Clients Existants">
                      {customersList.map(c => (
                        <option key={c.id} value={c.id}>{c.fullName} {c.phone ? `(${c.phone})` : ''}</option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <div className="col-span-2">
                  <input type="text" placeholder="Nom Complet *" disabled={!!customer.id} required={paymentMethod === 'ON_DELIVERY'} value={customer.fullName} onChange={e => setCustomer({...customer, fullName: e.target.value})} className="w-full p-2.5 text-sm rounded-lg border border-slate-200 outline-none focus:border-[#043927] disabled:bg-slate-100 disabled:text-slate-500" />
                </div>
                <div><input type="text" placeholder="Téléphone" disabled={!!customer.id} value={customer.phone} onChange={e => setCustomer({...customer, phone: e.target.value})} className="w-full p-2.5 text-sm rounded-lg border border-slate-200 outline-none focus:border-[#043927] disabled:bg-slate-100 disabled:text-slate-500" /></div>
                <div><input type="text" placeholder="Ville" disabled={!!customer.id} value={customer.city} onChange={e => setCustomer({...customer, city: e.target.value})} className="w-full p-2.5 text-sm rounded-lg border border-slate-200 outline-none focus:border-[#043927] disabled:bg-slate-100 disabled:text-slate-500" /></div>
                <div className="col-span-2"><input type="email" placeholder="Email" disabled={!!customer.id} value={customer.email} onChange={e => setCustomer({...customer, email: e.target.value})} className="w-full p-2.5 text-sm rounded-lg border border-slate-200 outline-none focus:border-[#043927] disabled:bg-slate-100 disabled:text-slate-500" /></div>
              </div>
            )}
          </div>

          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 shrink-0">
            <div className="flex gap-2 mb-6 p-1 bg-slate-100 rounded-xl">
              <button onClick={() => setPaymentMethod('CASH')} className={`flex-1 py-2 text-xs font-bold rounded-lg ${paymentMethod === 'CASH' ? 'bg-white shadow text-slate-800' : 'text-slate-500'}`}>Espèces</button>
              <button onClick={() => setPaymentMethod('TPE')} className={`flex-1 py-2 text-xs font-bold rounded-lg ${paymentMethod === 'TPE' ? 'bg-white shadow text-slate-800' : 'text-slate-500'}`}>TPE (Carte)</button>
              <button onClick={() => { setPaymentMethod('ON_DELIVERY'); setShowCustomerForm(true); }} className={`flex-1 py-2 text-xs font-bold rounded-lg ${paymentMethod === 'ON_DELIVERY' ? 'bg-orange-500 shadow text-white' : 'text-slate-500'}`}>Livraison</button>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex justify-between items-center text-sm">
                <span className="text-slate-500">Sous-total</span><span className="font-bold text-slate-700">{subTotal} DH</span>
              </div>
              
              <div className="flex justify-between items-center text-sm border-b border-slate-100 pb-3">
                <span className="text-slate-500">Remise (%)</span>
                <input
                  type="number" min="0" max="100" value={discountPercent}
                  onChange={e => setDiscountPercent(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                  className="w-16 p-1 text-right font-bold text-red-500 bg-red-50 rounded outline-none"
                />
              </div>

              {paymentMethod === 'ON_DELIVERY' && (
                <div className="flex justify-between items-center text-sm pt-2">
                  <span className="text-orange-600 font-bold">Avance (DH)</span>
                  <input type="number" min="0" max={finalTotal} value={advanceAmount} onChange={e => setAdvanceAmount(Number(e.target.value))} placeholder="Montant" className="w-24 p-1.5 text-right font-black text-orange-600 bg-orange-50 border border-orange-200 rounded-lg outline-none" />
                </div>
              )}
            </div>
            
            <div className="flex justify-between items-end mb-6">
              <span className="text-xl font-bold text-slate-800">{paymentMethod === 'ON_DELIVERY' ? 'Reste à payer' : 'Total Net'}</span>
              <span className={`text-4xl font-black tracking-tight ${paymentMethod === 'ON_DELIVERY' ? 'text-orange-600' : 'text-[#043927]'}`}>
                {paymentMethod === 'ON_DELIVERY' ? remainingToPay : finalTotal} <span className="text-lg">DH</span>
              </span>
            </div>

            <button onClick={handleCheckout} disabled={cart.length === 0 || isLoading} className={`w-full text-white font-bold py-4 rounded-xl shadow-lg transition-colors text-lg disabled:bg-slate-300 ${paymentMethod === 'ON_DELIVERY' ? 'bg-orange-500 hover:bg-orange-600' : 'bg-[#043927] hover:bg-emerald-900'}`}>
              {isLoading ? 'Impression en cours...' : (paymentMethod === 'ON_DELIVERY' ? 'Valider et Imprimer' : 'Encaisser et Imprimer')}
            </button>

            {/* 🔴 BOUTON RÉIMPRIMER */}
            {lastReceiptData && (
              <button onClick={handleReprint} className="w-full mt-3 flex items-center justify-center gap-2 bg-slate-50 hover:bg-slate-100 text-slate-600 font-bold py-3 rounded-xl border border-slate-200 transition-colors">
                <Icons.Print /> Réimprimer le dernier ticket
              </button>
            )}

            {/* TIROIR-CAISSE : ouverture manuelle, réservée au super admin */}
            {currentUser.role === 'SUPER_ADMIN' && (
              <button onClick={handleOpenDrawer} className="w-full mt-3 flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-500 font-bold py-2.5 rounded-xl border border-slate-200 transition-colors text-sm">
                Ouvrir le tiroir
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
