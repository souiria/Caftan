import { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { QRCodeSVG } from 'qrcode.react'
import toast from 'react-hot-toast'

const Icons = {
  Plus: () => <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>,
  Trash: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>,
  Image: () => <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>,
  Edit: () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>,
  Print: () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>,
  Transfer: () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>,
  Alert: () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>,
  Settings: () => <svg className="w-4 h-4 text-slate-500 hover:text-indigo-600 cursor-pointer" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
}

type VariantForm = { color: string; size: string; quantity: number; imagePath: string; previewUrl: string }
// Ajout rapide sans quitter la page : un fournisseur ou une taille
type QuickAddKind = 'SUPPLIER' | 'SIZE'
type QuickAddState = { isOpen: boolean; kind: QuickAddKind; target: 'NEW' | 'EDIT' | 'ARRIVAGE'; index: number; name: string; phone: string }
const closedQuickAdd: QuickAddState = { isOpen: false, kind: 'SUPPLIER', target: 'NEW', index: -1, name: '', phone: '' }
type StockItem = { id: string; barcode: string; variantId: string; stockType: string; status: string }
// Un arrivage = une livraison : quantité reçue, date, et prix d'achat de CE lot (l'historique des prix)
type Arrivage = { id: string; variantId: string; date: string; quantity: number; purchasePrice: number | null; supplierId?: string | null; supplierName?: string | null; note?: string | null; createdBy?: string | null }
type ProductVariant = { id: string; productId: string; color: string; size: string; purchasePrice: number | null; salePrice: number | null; rentPrice: number | null; priceStatus: string; imagePath: string | null; imageUrl?: string | null; createdBy?: string | null; createdAt?: string | null; supplierName?: string | null; supplierId?: string | null; supplier?: { id: string; name: string; isActive?: boolean } | null; stockItems: StockItem[]; arrivages?: Arrivage[] }
type Product = { id: string; name: string; type: string; description: string | null; variants: ProductVariant[] }

// Photo d'une variante : la data URL de la base d'abord, sinon l'ancien fichier sur disque, sinon rien
const variantImageSrc = (variant: { imageUrl?: string | null; imagePath?: string | null } | null | undefined) => {
  if (!variant) return ''
  if (variant.imageUrl) return variant.imageUrl
  const filePath = variant.imagePath
  if (!filePath) return ''
  return filePath.startsWith('http') || filePath.startsWith('data:') ? filePath : `file://${filePath}`
}

// Couleurs utilisées en boutique : suggestions seulement, le champ reste libre
// (les anciennes valeurs comme « Vert Émeraude » continuent de fonctionner).
const STORE_COLORS: { name: string; swatch: string }[] = [
  { name: 'BLEU', swatch: '#1e40af' },
  { name: 'BLEU CIEL', swatch: '#60a5fa' },
  { name: 'BLEU NUIT', swatch: '#1e3a8a' },
  { name: 'BLEU MARINE', swatch: '#172554' },
  { name: 'BLANC', swatch: '#ffffff' },
  { name: 'IVOIRE', swatch: '#fffff0' },
  { name: 'CREME', swatch: '#f5f0dc' },
  { name: 'NOIR', swatch: '#111827' },
  { name: 'ROUGE', swatch: '#dc2626' },
  { name: 'BORDEAUX', swatch: '#7f1d1d' },
  { name: 'ROSE', swatch: '#f472b6' },
  { name: 'ROSE PALE', swatch: '#fbcfe8' },
  { name: 'FUCHSIA', swatch: '#d946ef' },
  { name: 'VIOLET', swatch: '#7c3aed' },
  { name: 'MAUVE', swatch: '#a78bfa' },
  { name: 'LILAS', swatch: '#c4b5fd' },
  { name: 'VERT', swatch: '#16a34a' },
  { name: 'VERT EMERAUDE', swatch: '#10b981' },
  { name: 'VERT OLIVE', swatch: '#6b7f3a' },
  { name: 'KAKI', swatch: '#8a8f5a' },
  { name: 'JAUNE', swatch: '#facc15' },
  { name: 'DORE', swatch: '#d4af37' },
  { name: 'ARGENT', swatch: '#c0c0c0' },
  { name: 'ORANGE', swatch: '#f97316' },
  { name: 'CORAIL', swatch: '#ff7f50' },
  { name: 'PECHE', swatch: '#ffdab9' },
  { name: 'MARRON', swatch: '#78350f' },
  { name: 'TAUPE', swatch: '#8b7d6b' },
  { name: 'BEIGE', swatch: '#e8dcc8' },
  { name: 'GRIS', swatch: '#9ca3af' },
  { name: 'TURQUOISE', swatch: '#40e0d0' },
  { name: 'MULTICOLORE', swatch: 'conic-gradient(#dc2626, #facc15, #16a34a, #1e40af, #dc2626)' },
]

// « bl » doit trouver BLEU / BLANC / BLEU CIEL : on compare sans accents ni casse
const normalizeColor = (value: string) => (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim()

type SuggestOption = { name: string; swatch?: string }

// Les noms les plus courts d'abord (« bl » -> BLEU, BLANC, puis BLEU CIEL...)
const suggestNames = (value: string, options: SuggestOption[]): SuggestOption[] => {
  const query = normalizeColor(value)
  if (!query) return []
  const byLength = (a: SuggestOption, b: SuggestOption) => a.name.length - b.name.length || a.name.localeCompare(b.name)
  const starts = options.filter(o => normalizeColor(o.name).startsWith(query)).sort(byLength)
  const contains = options.filter(o => !normalizeColor(o.name).startsWith(query) && normalizeColor(o.name).includes(query)).sort(byLength)
  return [...starts, ...contains].slice(0, 6)
}

const formatAddedAt = (variant: { createdAt?: string | null }) => {
  if (!variant?.createdAt) return null
  const date = new Date(variant.createdAt)
  if (isNaN(date.getTime())) return null
  return date.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// Date d'un arrivage (jour seulement) : « 23/12/2026 »
const formatArrivageDate = (value?: string | null) => {
  if (!value) return ''
  const date = new Date(value)
  if (isNaN(date.getTime())) return ''
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

// Dernier arrivage d'une variante (le plus récent en premier côté base)
const lastArrivageOf = (variant: { arrivages?: Arrivage[] } | null | undefined): Arrivage | null => {
  if (!variant?.arrivages || variant.arrivages.length === 0) return null
  return variant.arrivages[0]
}

// Prix d'achat dans l'ordre des livraisons (du plus ancien au plus récent)
const purchasePriceHistory = (variant: { arrivages?: Arrivage[] } | null | undefined) => {
  return (variant?.arrivages || [])
    .filter(arrivage => arrivage.purchasePrice !== null && arrivage.purchasePrice !== undefined)
    .slice()
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
}

// Date du jour au format attendu par <input type="date"> (yyyy-mm-dd)
const todayInputValue = () => {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

// Les articles créés avant cette version n'ont pas la date : on le dit clairement
const addedByLabel = (variant: { createdBy?: string | null; createdAt?: string | null; arrivages?: Arrivage[] }) => {
  const when = formatAddedAt(variant)
  if (!when) {
    // Article créé avant le suivi : on donne au moins la date du premier stock connu
    const oldest = variant.arrivages && variant.arrivages.length > 0 ? variant.arrivages[variant.arrivages.length - 1] : null
    const firstDate = oldest ? formatArrivageDate(oldest.date) : ''
    return firstDate ? `Ajouté avant le suivi · 1er stock le ${firstDate}` : 'Ajouté avant le suivi'
  }
  return `Ajouté par ${variant.createdBy || '—'} · ${when}`
}

function SuggestInput({ value, onChange, options, placeholder, required = true }: { value: string; onChange: (value: string) => void; options: SuggestOption[]; placeholder?: string; required?: boolean }) {
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  const suggestions = useMemo(() => suggestNames(value, options), [value, options])

  const pick = (name: string) => {
    onChange(name)
    setIsOpen(false)
  }

  return (
    <div className="relative">
      <input
        type="text" required={required} value={value}
        onChange={e => { onChange(e.target.value); setIsOpen(true); setActiveIndex(0) }}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setTimeout(() => setIsOpen(false), 120)}
        onKeyDown={e => {
          if (!isOpen || suggestions.length === 0) return
          if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIndex(i => (i + 1) % suggestions.length) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIndex(i => (i - 1 + suggestions.length) % suggestions.length) }
          else if (e.key === 'Enter') { e.preventDefault(); pick(suggestions[Math.min(activeIndex, suggestions.length - 1)].name) }
          else if (e.key === 'Escape') { setIsOpen(false) }
        }}
        placeholder={placeholder}
        autoComplete="off"
        className="w-full p-2.5 rounded-lg border border-slate-300 mt-1 text-sm"
      />
      {isOpen && suggestions.length > 0 && (
        <ul className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden">
          {suggestions.map((option, index) => (
            <li key={option.name}>
              <button
                type="button"
                onMouseDown={e => { e.preventDefault(); pick(option.name) }}
                className={`w-full flex items-center gap-2 px-3 py-2 text-left text-sm ${index === activeIndex ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-700 hover:bg-slate-50'}`}
              >
                {option.swatch && <span className="w-4 h-4 rounded-full border border-slate-300 shrink-0" style={{ background: option.swatch }} />}
                {option.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ColorInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <SuggestInput value={value} onChange={onChange} options={STORE_COLORS} placeholder="ex: bleu" />
}

// Fournisseur : liste gérée (table Supplier), plus un bouton pour en ajouter un sans quitter la page
// size="md" = style des champs de la section 1 (Informations Communes), size="sm" = celui des modals
function SupplierSelect({ value, onChange, suppliers, onAdd, size = 'sm' }: { value: string; onChange: (id: string) => void; suppliers: any[]; onAdd: () => void; size?: 'sm' | 'md' }) {
  // Un fournisseur désactivé reste visible seulement s'il est déjà choisi sur cette ligne
  const choices = suppliers.filter(s => s.isActive !== false || s.id === value)
  const fieldClass = size === 'md'
    ? 'flex-1 min-w-0 p-3 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-200 font-bold text-slate-700'
    : 'flex-1 min-w-0 p-2.5 rounded-lg border border-slate-300 text-sm bg-white'
  const addClass = size === 'md'
    ? 'px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 font-bold shrink-0'
    : 'px-2.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 font-bold shrink-0'
  return (
    <div className={size === 'md' ? 'flex gap-1' : 'flex gap-1 mt-1'}>
      <select value={value} onChange={e => onChange(e.target.value)} className={fieldClass}>
        <option value="">— Aucun —</option>
        {choices.map(s => <option key={s.id} value={s.id}>{s.name}{s.isActive === false ? ' (inactif)' : ''}</option>)}
      </select>
      <button type="button" onClick={onAdd} title="Ajouter un fournisseur" className={addClass}>+</button>
    </div>
  )
}

// Taille : liste gérée (table Size), même principe que le fournisseur — liste + bouton « + »
function SizeSelect({ value, onChange, sizes, onAdd, size = 'sm' }: { value: string; onChange: (name: string) => void; sizes: any[]; onAdd: () => void; size?: 'sm' | 'md' }) {
  // Une taille désactivée reste visible seulement si elle est déjà choisie sur cette ligne
  const choices = sizes.filter(s => s.isActive !== false || s.name === value)
  const fieldClass = size === 'md'
    ? 'flex-1 min-w-0 p-3 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-200 font-bold text-slate-700'
    : 'w-full p-2.5 rounded-lg border border-slate-300 mt-1 text-sm bg-white'
  const addClass = size === 'md'
    ? 'px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 font-bold shrink-0'
    : 'px-2.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 font-bold shrink-0'
  return (
    <div className="flex gap-1">
      <select value={value} onChange={e => onChange(e.target.value)} className={fieldClass}>
        <option value="">— Choisir —</option>
        {choices.map(s => <option key={s.id} value={s.name}>{s.name}{s.isActive === false ? ' (inactif)' : ''}</option>)}
      </select>
      <button type="button" onClick={onAdd} title="Ajouter une taille" className={addClass}>+</button>
    </div>
  )
}

export default function ProductsScreen() {
  // 🔴 OPTIMISATION : On parse l'utilisateur une seule fois au montage de la page pour éviter de ralentir la frappe
  const currentUser = useMemo(() => {
    try {
      const savedUser = sessionStorage.getItem('caftan_current_user') || localStorage.getItem('caftan_current_user')
      return savedUser ? JSON.parse(savedUser) : {}
    } catch (e) {
      return {}
    }
  }, [])
  const currentUserRole = currentUser.role || 'USER'

  const [isPageLoading, setIsPageLoading] = useState(true) // 🔴 NOUVEAU : Gère le spinner initial
  const [isLoading, setIsLoading] = useState(false)
  const [products, setProducts] = useState<Product[]>([])

  const [dbCategories, setDbCategories] = useState<{id: string, name: string}[]>([])
  const [dbFabrics, setDbFabrics] = useState<{id: string, name: string}[]>([])
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<'CATEGORY' | 'FABRIC'>('CATEGORY')
  const [newItemName, setNewItemName] = useState('')

  const [name, setName] = useState('')
  const [type, setType] = useState('')
  const [description, setDescription] = useState('')
  // Un seul fournisseur par article : il est saisi dans la section 1 et recopié sur chaque variante créée
  const [supplierId, setSupplierId] = useState('')
  const [stockType, setStockType] = useState('SALE')
  const [purchasePrice, setPurchasePrice] = useState('')
  const [salePrice, setSalePrice] = useState('')
  const [rentPrice, setRentPrice] = useState('')
  const [variants, setVariants] = useState<VariantForm[]>([{ color: '', size: '', quantity: 1, imagePath: '', previewUrl: '' }])
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [sizes, setSizes] = useState<any[]>([])
  // Taille proposée par défaut sur une nouvelle ligne : la première de la liste
  const defaultSizeName = sizes.find((s: any) => s.isActive !== false)?.name || ''
  const [quickAdd, setQuickAdd] = useState<QuickAddState>(closedQuickAdd)

  const [editingVariant, setEditingVariant] = useState<any>(null)
  const [editData, setEditData] = useState({ purchasePrice: '', salePrice: '', rentPrice: '', quantity: 1, supplierId: '', size: '', imagePath: '', previewUrl: '' })
  // Petit formulaire d'arrivage dans la fiche produit : quantité, prix d'achat, fournisseur, date
  const [arrivageForm, setArrivageForm] = useState({ quantity: 1, purchasePrice: '', supplierId: '', date: '' })
  
  const [transferVariant, setTransferVariant] = useState<ProductVariant | null>(null)
  const [transferQty, setTransferQty] = useState(1)
  const [transferDirection, setTransferDirection] = useState('SALE_TO_RENT')

  const [printData, setPrintData] = useState<{product: Product, variant: ProductVariant, items: StockItem[]} | null>(null)
  const [printPicker, setPrintPicker] = useState<{product: Product, variant: ProductVariant, items: StockItem[]} | null>(null)
  const [showMissingPriceFilter, setShowMissingPriceFilter] = useState(false)
  // Les produits à 0 (plus rien en stock) sont masqués par défaut pour garder la liste courte
  const [showZeroStock, setShowZeroStock] = useState(false)

  // 🔴 OPTIMISATION : Décalage du chargement pour laisser le menu s'animer sans figer l'écran
  useEffect(() => { 
    const initData = async () => {
      setIsPageLoading(true)
      await Promise.all([loadProducts(), loadDropdownSettings(), loadSuppliers(), loadSizes()])
      setIsPageLoading(false)
    }

    const timer = setTimeout(() => {
      initData()
    }, 150) // Micro-délai magique pour éviter le freeze !

    return () => clearTimeout(timer)
  }, [])

  const loadProducts = async () => {
    try {
      const data = await (window as any).api.getProducts()
      setProducts(data)
    } catch (error) { console.error('Erreur produits', error) }
  }

  const loadSuppliers = async () => {
    try {
      if (!(window as any).api.getSuppliers) return
      setSuppliers(await (window as any).api.getSuppliers())
    } catch (error) { console.error('Erreur fournisseurs', error) }
  }

  const loadSizes = async () => {
    try {
      if (!(window as any).api.getSizes) return
      const list = await (window as any).api.getSizes()
      setSizes(list || [])
      // Une ligne encore vide, ou dont la taille a disparu de la liste, prend la première taille active
      const first = (list || []).find((s: any) => s.isActive !== false)
      if (first) {
        setVariants(previous => previous.map(variant => (
          variant.size && (list || []).some((s: any) => s.name === variant.size) ? variant : { ...variant, size: first.name }
        )))
      }
    } catch (error) { console.error('Erreur tailles', error) }
  }

  const loadDropdownSettings = async () => {
    try {
      if (!(window as any).api.getCategories) return;
      const cats = await (window as any).api.getCategories()
      const fabs = await (window as any).api.getFabrics()
      setDbCategories(cats)
      setDbFabrics(fabs)
      
      if (cats.length > 0) setName(prev => prev || cats[0].name)
      if (fabs.length > 0) setType(prev => prev || fabs[0].name)
    } catch (error) { console.error('Erreur chargement paramètres', error) }
  }

  const handleAddSetting = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newItemName.trim()) return

    try {
      if (settingsTab === 'CATEGORY') {
        await (window as any).api.addCategory(newItemName.trim())
        toast.success("Catégorie ajoutée !")
      } else {
        await (window as any).api.addFabric(newItemName.trim())
        toast.success("Tissu ajouté !")
      }
      setNewItemName('')
      await loadDropdownSettings()
    } catch (error) {
      toast.error("Erreur, ce nom existe peut-être déjà.")
    }
  }

  const handleDeleteSetting = async (id: string, tab: 'CATEGORY' | 'FABRIC') => {
    if (!window.confirm("Supprimer cet élément de la liste de choix ? (Les anciens produits le garderont)")) return
    try {
      if (tab === 'CATEGORY') {
        await (window as any).api.deleteCategory(id)
      } else {
        await (window as any).api.deleteFabric(id)
      }
      toast.success("Élément supprimé !")
      await loadDropdownSettings()
    } catch (error) { toast.error("Erreur de suppression.") }
  }

  // Ajout rapide d'un fournisseur ou d'une taille, sans quitter la page
  const openQuickAdd = (kind: QuickAddKind, target: 'NEW' | 'EDIT' | 'ARRIVAGE', index = -1) => {
    setQuickAdd({ isOpen: true, kind, target, index, name: '', phone: '' })
  }
  const closeQuickAdd = () => setQuickAdd(closedQuickAdd)

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = quickAdd.name.trim()
    if (!name) return toast.error(quickAdd.kind === 'SUPPLIER' ? 'Le nom du fournisseur est obligatoire.' : 'Le nom de la taille est obligatoire.')
    setIsLoading(true)
    try {
      if (quickAdd.kind === 'SUPPLIER') {
        const created = await (window as any).api.createSupplier({ name, phone: quickAdd.phone })
        await loadSuppliers()
        if (quickAdd.target === 'EDIT') setEditData(previous => ({ ...previous, supplierId: created.id }))
        else if (quickAdd.target === 'ARRIVAGE') setArrivageForm(previous => ({ ...previous, supplierId: created.id }))
        else setSupplierId(created.id)
        toast.success('Fournisseur ajouté !')
      } else {
        const created = await (window as any).api.createSize({ name })
        await loadSizes()
        if (quickAdd.target === 'EDIT') setEditData(previous => ({ ...previous, size: created.name }))
        else updateVariant(quickAdd.index, 'size', created.name)
        toast.success('Taille ajoutée !')
      }
      closeQuickAdd()
    } catch (error: any) {
      toast.error(error?.message || "Impossible d'ajouter cet élément.")
    } finally {
      setIsLoading(false)
    }
  }

  const tableRows = useMemo(() => {
    const rows: any[] = []
    products.forEach(p => {
      p.variants?.forEach(v => {
        const saleItems = v.stockItems?.filter(i => i.stockType === 'SALE') || []
        const rentItems = v.stockItems?.filter(i => i.stockType === 'RENT') || []
        
        if (saleItems.length > 0) rows.push({ product: p, variant: v, stockType: 'SALE', items: saleItems })
        if (rentItems.length > 0) rows.push({ product: p, variant: v, stockType: 'RENT', items: rentItems })
        if (saleItems.length === 0 && rentItems.length === 0) rows.push({ product: p, variant: v, stockType: 'AUCUN', items: [] })
      })
    })
    return rows
  }, [products])

  // Un lot est « à 0 » quand il n'a plus rien : ni disponible, ni en location, ni réservé.
  // Les articles vendus ne comptent pas (ils restent en base pour l'historique).
  const isZeroStockRow = (row: { items: StockItem[] }) =>
    row.items.filter(item => item.status === 'AVAILABLE' || item.status === 'RENTED' || item.status === 'RESERVED').length === 0

  const zeroStockCount = useMemo(() => tableRows.filter(isZeroStockRow).length, [tableRows])

  const filteredRows = useMemo(() => {
    return tableRows.filter(row => {
      if (!showZeroStock && isZeroStockRow(row)) return false
      if (showMissingPriceFilter && currentUserRole === 'SUPER_ADMIN') {
        return !row.variant.purchasePrice || row.variant.purchasePrice <= 0;
      }
      return true;
    })
  }, [tableRows, showMissingPriceFilter, showZeroStock, currentUserRole])

  const availableForTransfer = transferVariant?.stockItems.filter((i:any) => 
    i.status === 'AVAILABLE' && i.stockType === (transferDirection === 'SALE_TO_RENT' ? 'SALE' : 'RENT')
  ).length || 0

  const handlePrint = (product: Product, variant: ProductVariant, itemsToPrint: StockItem[]) => {
    setPrintData({ product, variant, items: itemsToPrint })
    setTimeout(async () => {
      try {
        const api = (window as any).api
        if (api?.printLabel) {
          const res = await api.printLabel()
          if (res && res.ok === false) toast.error(res.error || "L'impression a echoue.")
        } else {
          window.print()
        }
      } catch (e) {
        toast.error("L'impression a echoue.")
      } finally {
        setPrintData(null)
      }
    }, 600)
  }

  const openPrintPicker = (product: Product, variant: ProductVariant, itemsToPrint: StockItem[]) => {
    if (itemsToPrint.length <= 1) { handlePrint(product, variant, itemsToPrint); return }
    setPrintPicker({ product, variant, items: itemsToPrint })
  }

  const addVariantRow = () => setVariants([...variants, { color: '', size: defaultSizeName, quantity: 1, imagePath: '', previewUrl: '' }])
  const removeVariantRow = (index: number) => { const newVariants = [...variants]; newVariants.splice(index, 1); setVariants(newVariants) }
  const updateVariant = (index: number, field: keyof VariantForm, value: string | number) => { const newVariants = [...variants]; newVariants[index] = { ...newVariants[index], [field]: value }; setVariants(newVariants) }
  
  const handleImageSelect = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0]
      const newVariants = [...variants]
      newVariants[index] = { ...newVariants[index], imagePath: (file as any).path || '', previewUrl: URL.createObjectURL(file) }
      setVariants(newVariants)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (variants.length === 0) return toast.error('Veuillez ajouter au moins une variante.')
    if (!name) return toast.error("Veuillez sélectionner un nom de produit.")
    if (!type) return toast.error("Veuillez sélectionner un type de tissu.")
    if (variants.some(v => !v.size.trim())) return toast.error("Choisissez une taille pour chaque couleur.")

    if (stockType === 'SALE' && (!salePrice || Number(salePrice) <= 0)) {
      return toast.error("Le prix de vente est obligatoire pour un article destiné à la vente.")
    }
    if (stockType === 'RENT' && (!rentPrice || Number(rentPrice) <= 0)) {
      return toast.error("Le prix de location est obligatoire pour un article destiné à la location.")
    }

    // Même produit + même couleur + même taille = arrivage : on le dit avant d'enregistrer
    const key = (value: string) => (value || '').trim().toLowerCase()
    const existingProduct = products.find(product => key(product.name) === key(name) && key(product.type) === key(type))
    const arrivageRows = variants.filter(variant => existingProduct?.variants?.some(
      existing => key(existing.color) === key(variant.color) && key(existing.size) === key(variant.size)
    ))
    if (arrivageRows.length > 0) {
      const lines = arrivageRows.map(variant => `• ${variant.color} (${variant.size}) : +${variant.quantity} en stock`).join('\n')
      const confirmed = window.confirm(
        `Cet article existe déjà dans le stock.\n\n${lines}\n\nUn arrivage sera enregistré : la quantité s'ajoute, la date d'arrivage devient aujourd'hui, et le prix d'achat actuel est gardé dans l'historique.\n\nContinuer ?`
      )
      if (!confirmed) return
    }

    setIsLoading(true)

    try {
      const newProduct = await (window as any).api.createProduct({ name: name.trim(), type: type.trim(), description: description || null })
      const pCode = name.substring(0, 3).toUpperCase()
      const tCode = type.substring(0, 3).toUpperCase()
      const results: string[] = []

      for (let i = 0; i < variants.length; i++) {
        const v = variants[i]
        // La photo est compressée puis enregistrée dans la base (plus aucune copie sur le disque)
        let imageDataUrl: string | null = null
        if (v.imagePath) {
          const saved = await (window as any).api.saveImageLocally(v.imagePath)
          imageDataUrl = saved?.dataUrl || null
          if (!imageDataUrl) toast.error(saved?.error || "La photo n'a pas pu être enregistrée.")
        }
        const cCode = v.color.substring(0, 3).toUpperCase()
        const sCode = v.size.substring(0, 3).toUpperCase()
        const barcodePrefix = `${pCode}-${tCode}-${cCode}-${sCode}`

        const created = await (window as any).api.createVariant({
          productId: newProduct.id, barcodePrefix, color: v.color, size: v.size, quantity: Number(v.quantity), stockType, imageDataUrl,
          createdBy: currentUser?.username || null,
          supplierId: supplierId || null,
          purchasePrice: purchasePrice.trim() !== '' ? Number(purchasePrice) : null,
          salePrice: salePrice.trim() !== '' ? Number(salePrice) : null,
          rentPrice: rentPrice.trim() !== '' ? Number(rentPrice) : null
        })
        results.push(created?.isArrivage
          ? `Arrivage +${created.addedQuantity} : ${v.color} (${v.size})`
          : `Nouveau : ${v.color} (${v.size}) x${created?.addedQuantity ?? v.quantity}`)
      }
      toast.success(results.join(' · '), { duration: 7000 })
      setVariants([{ color: '', size: defaultSizeName, quantity: 1, imagePath: '', previewUrl: '' }])
      setPurchasePrice(''); setSalePrice(''); setRentPrice(''); setSupplierId('');
      await loadProducts()
    } catch (error: any) { 
      toast.error('Erreur : ' + error.message) 
    } finally { 
      setIsLoading(false) 
    }
  }

  const openEditModal = (v: ProductVariant) => {
    setEditingVariant(v)
    setEditData({
      purchasePrice: v.purchasePrice ? String(v.purchasePrice) : '',
      salePrice: v.salePrice ? String(v.salePrice) : '',
      rentPrice: v.rentPrice ? String(v.rentPrice) : '',
      quantity: v.stockItems?.filter(i => i.status === 'AVAILABLE').length || 0,
      supplierId: v.supplierId || '',
      size: v.size || '',
      imagePath: '', // vide = photo inchangée
      previewUrl: variantImageSrc(v)
    })
    // Arrivage prérempli avec l'article : il ne reste que la quantité (et le prix s'il change)
    setArrivageForm({
      quantity: 1,
      purchasePrice: v.purchasePrice ? String(v.purchasePrice) : '',
      supplierId: v.supplierId || '',
      date: todayInputValue()
    })
  }

  // Ajouter un arrivage sans repasser par le formulaire complet du produit
  const handleAddArrivage = async () => {
    if (!editingVariant) return
    const quantity = Math.trunc(Number(arrivageForm.quantity) || 0)
    if (quantity <= 0) return toast.error("Indiquez une quantité supérieure à zéro.")
    setIsLoading(true)
    try {
      const created = await (window as any).api.createArrivage({
        variantId: editingVariant.id,
        quantity,
        purchasePrice: arrivageForm.purchasePrice.trim() !== '' ? Number(arrivageForm.purchasePrice) : null,
        supplierId: arrivageForm.supplierId || null,
        date: arrivageForm.date || null,
        createdBy: currentUser?.username || null
      })
      const fresh = await (window as any).api.getProducts()
      setProducts(fresh)
      const updated = (fresh as Product[]).flatMap(product => product.variants || []).find(variant => variant.id === editingVariant.id)
      if (updated) {
        setEditingVariant(updated)
        setEditData(previous => ({
          ...previous,
          quantity: updated.stockItems?.filter(item => item.status === 'AVAILABLE').length || 0,
          purchasePrice: updated.purchasePrice ? String(updated.purchasePrice) : previous.purchasePrice
        }))
      }
      setArrivageForm(previous => ({ ...previous, quantity: 1, date: todayInputValue() }))
      toast.success(`Arrivage ajouté : +${created?.addedQuantity ?? quantity} article(s) en stock`, { duration: 5000 })
    } catch (error: any) {
      toast.error('Erreur : ' + (error?.message || "arrivage non enregistré"))
    } finally {
      setIsLoading(false)
    }
  }

  const handleEditImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0]
      setEditData({ ...editData, imagePath: (file as any).path || '', previewUrl: URL.createObjectURL(file) })
    }
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const hasSalePrice = Number(editData.salePrice) > 0
    const hasRentPrice = Number(editData.rentPrice) > 0
    const variantStockItems: StockItem[] = editingVariant?.stockItems ?? []
    const hasSaleStock = variantStockItems.some(item => item.stockType === 'SALE')
    // Un article de location n'a pas de prix de vente : on ne l'exige que pour du stock destiné à la vente
    if (!hasSalePrice && (hasSaleStock || !hasRentPrice)) {
      return toast.error("Le prix de vente ne peut pas être vide ou à zéro.")
    }

    setIsLoading(true)
    try {
      // Photo inchangée si aucun nouveau fichier n'a été choisi
      let imageDataUrl: string | null = null
      if (editData.imagePath) {
        const saved = await (window as any).api.saveImageLocally(editData.imagePath)
        imageDataUrl = saved?.dataUrl || null
        if (!imageDataUrl) toast.error(saved?.error || "La photo n'a pas pu être enregistrée.")
      }
      await (window as any).api.updateVariant({
        variantId: editingVariant.id,
        purchasePrice: editData.purchasePrice.trim() !== '' ? Number(editData.purchasePrice) : null,
        salePrice: editData.salePrice.trim() !== '' ? Number(editData.salePrice) : null,
        rentPrice: editData.rentPrice.trim() !== '' ? Number(editData.rentPrice) : null,
        newQuantity: Number(editData.quantity),
        supplierId: editData.supplierId || null,
        size: editData.size || null,
        imageDataUrl
      })
      toast.success('Produit mis à jour avec succès !')
      setEditingVariant(null)
      await loadProducts()
    } catch (error: any) { 
      toast.error("Erreur :\n" + error.message) 
    } finally { 
      setIsLoading(false) 
    }
  }

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!transferVariant) return
    if (transferQty <= 0 || transferQty > availableForTransfer) return toast.error("Quantité invalide ou insuffisante.")
    setIsLoading(true)
    try {
      await (window as any).api.transferStock({
        variantId: transferVariant.id, quantity: transferQty,
        fromType: transferDirection === 'SALE_TO_RENT' ? 'SALE' : 'RENT',
        toType: transferDirection === 'SALE_TO_RENT' ? 'RENT' : 'SALE'
      })
      toast.success('Transfert de stock réussi !')
      setTransferVariant(null)
      await loadProducts() 
    } catch (error: any) { 
      toast.error("Erreur de transfert : " + error.message) 
    } finally { 
      setIsLoading(false) 
    }
  }

  return (
    <>
      {/* 🔴 NOUVEAU : SPINNER DE CHARGEMENT PENDANT L'OUVERTURE DE LA PAGE */}
      {isPageLoading ? (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-slate-50">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-200 border-t-indigo-600 mb-4"></div>
          <p className="text-slate-500 font-bold animate-pulse">Chargement du catalogue...</p>
        </div>
      ) : (
        <>
          {/* TOUT LE RESTE DU CODE (MODALS ET PAGE) RESTE EXACTEMENT PAREIL */}
          
          {isSettingsModalOpen && currentUserRole === 'SUPER_ADMIN' && (
            <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 print:hidden">
              <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                  <h3 className="font-black text-slate-800 text-lg">Gestion des Listes</h3>
                  <button onClick={() => setIsSettingsModalOpen(false)} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
                </div>
                
                <div className="flex bg-slate-100 p-2">
                  <button onClick={() => setSettingsTab('CATEGORY')} className={`flex-1 py-2 text-xs font-bold rounded-lg ${settingsTab === 'CATEGORY' ? 'bg-white shadow text-indigo-600' : 'text-slate-500'}`}>Noms (Produits)</button>
                  <button onClick={() => setSettingsTab('FABRIC')} className={`flex-1 py-2 text-xs font-bold rounded-lg ${settingsTab === 'FABRIC' ? 'bg-white shadow text-indigo-600' : 'text-slate-500'}`}>Tissus (Types)</button>
                </div>

                <div className="p-5">
                  <form onSubmit={handleAddSetting} className="flex gap-2 mb-6">
                    <input type="text" value={newItemName} onChange={e => setNewItemName(e.target.value)} placeholder="Ajouter un élément..." className="flex-1 p-2 rounded-lg border border-slate-300 outline-none focus:border-indigo-500 text-sm font-medium" />
                    <button type="submit" className="bg-indigo-600 text-white px-4 rounded-lg font-bold hover:bg-indigo-700">+</button>
                  </form>

                  <div className="h-64 overflow-y-auto border border-slate-100 rounded-lg p-2 bg-slate-50 space-y-1">
                    {(settingsTab === 'CATEGORY' ? dbCategories : dbFabrics).length === 0 ? (
                      <p className="text-center text-xs text-slate-400 py-10 italic">Aucun élément.</p>
                    ) : (
                      (settingsTab === 'CATEGORY' ? dbCategories : dbFabrics).map(item => (
                        <div key={item.id} className="flex justify-between items-center bg-white p-2 rounded border border-slate-100 shadow-sm">
                          <span className="text-sm font-bold text-slate-700">{item.name}</span>
                          <button onClick={() => handleDeleteSetting(item.id, settingsTab)} className="text-red-400 hover:text-red-600 p-1"><Icons.Trash /></button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {printPicker && (
            <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 print:hidden">
              <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                  <h3 className="font-black text-slate-800 text-lg">Imprimer une etiquette</h3>
                  <button onClick={() => setPrintPicker(null)} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
                </div>
                <div className="p-4 max-h-80 overflow-y-auto space-y-2">
                  {printPicker.items.map((it) => (
                    <div key={it.id} className="flex items-center justify-between gap-3 border border-slate-200 rounded-lg p-2">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-bold text-slate-700 truncate">{it.barcode}</p>
                        <p className="text-[10px] font-bold uppercase text-slate-400">{it.status}</p>
                      </div>
                      <button
                        onClick={() => {
                          const p = printPicker
                          if (!p) return
                          setPrintPicker(null)
                          handlePrint(p.product, p.variant, [it])
                        }}
                        className="px-3 py-1.5 bg-slate-800 text-white text-xs font-bold rounded-lg shrink-0"
                      >Imprimer</button>
                    </div>
                  ))}
                </div>
                <div className="p-4 border-t border-slate-100 flex justify-end gap-2">
                  <button onClick={() => setPrintPicker(null)} className="px-3 py-2 text-xs font-bold text-slate-500">Annuler</button>
                  <button
                    onClick={() => {
                      const p = printPicker
                      if (!p) return
                      setPrintPicker(null)
                      handlePrint(p.product, p.variant, p.items)
                    }}
                    className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-lg"
                  >Imprimer tout ({printPicker.items.length})</button>
                </div>
              </div>
            </div>
          )}

          {printData && createPortal(
            <div className="hidden print:block bg-white text-black label-print-root">
              <style>{`
                @media print {
                  @page { size: 50mm 25mm; margin: 0; }
                  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
                  #root { display: none !important; }
                  .label-print-root { display: block !important; width: 50mm; }
                  .label-50x25 { width: 50mm; height: 25mm; box-sizing: border-box; padding: 6mm 4mm 4mm 4mm; overflow: hidden; display: flex; flex-direction: row; align-items: stretch; gap: 2mm; page-break-after: always; break-after: page; }
                  .label-50x25:last-child { page-break-after: auto; break-after: auto; }
                  .label-50x25 .l-bc { flex: 0 0 15mm; width: 15mm; height: 15mm; align-self: center; display: flex; align-items: center; justify-content: center; overflow: hidden; }
                  .label-50x25 .l-bc svg { display: block; width: 15mm; height: 15mm; }
                  .label-50x25 .l-txt { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; justify-content: space-between; gap: 0.7mm; }
                  .label-50x25 .l-name { font: 800 8pt/1.05 Arial, sans-serif; width: 100%; overflow: hidden; text-align: left; text-transform: uppercase; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; margin-top: -0.3mm; }
                  .label-50x25 .l-price { font: 800 14pt/1 Arial, sans-serif; width: 100%; white-space: nowrap; overflow: hidden; margin-bottom: -0.76mm; }
                }
              `}</style>
              {printData.items.map((item) => {
                const unitPrice = item.stockType === 'RENT' ? printData.variant.rentPrice : printData.variant.salePrice
                return (
                  <div key={item.id} className="label-50x25">
                    <div className="l-bc"><QRCodeSVG value={item.barcode} level="M" /></div>
                    <div className="l-txt">
                      <span className="l-name">{printData.product.name} {printData.product.type} {printData.variant.size}</span>
                      {unitPrice != null && <span className="l-price">{Math.round(Number(unitPrice))} DH</span>}
                    </div>
                  </div>
                )
              })}
            </div>,
            document.body
          )}

          <div className="max-w-7xl mx-auto space-y-8 pb-10 animate-in fade-in duration-500 relative print:hidden">
            
            {quickAdd.isOpen && (
              <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
                  <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                    <h3 className="font-black text-slate-800 text-lg">{quickAdd.kind === 'SUPPLIER' ? 'Nouveau fournisseur' : 'Nouvelle taille'}</h3>
                    <button onClick={closeQuickAdd} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
                  </div>
                  <form onSubmit={handleQuickAddSubmit} className="p-5 space-y-4">
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase">{quickAdd.kind === 'SUPPLIER' ? 'Nom du fournisseur *' : 'Taille *'}</label>
                      <input type="text" required autoFocus value={quickAdd.name} onChange={e => setQuickAdd({ ...quickAdd, name: e.target.value })} placeholder={quickAdd.kind === 'SUPPLIER' ? 'ex: Atelier Beni Makada' : 'ex: M, XL, Standard'} className="w-full p-2.5 rounded-lg border border-slate-300 mt-1 text-sm" />
                    </div>
                    {quickAdd.kind === 'SUPPLIER' && (
                      <div>
                        <label className="text-xs font-bold text-slate-500 uppercase">Téléphone</label>
                        <input type="text" value={quickAdd.phone} onChange={e => setQuickAdd({ ...quickAdd, phone: e.target.value })} placeholder="Optionnel" className="w-full p-2.5 rounded-lg border border-slate-300 mt-1 text-sm" />
                      </div>
                    )}
                    <p className="text-[11px] text-slate-400">
                      {quickAdd.kind === 'SUPPLIER'
                        ? "Il est ajouté à la liste et sélectionné comme fournisseur de cet article (toutes ses couleurs). La liste complète est dans Listes & paramètres."
                        : "Elle est ajoutée à la liste et sélectionnée sur cette ligne. La liste complète est dans Listes & paramètres (onglet Tailles)."}
                    </p>
                    <div className="flex justify-end gap-2 pt-1">
                      <button type="button" onClick={closeQuickAdd} className="px-4 py-2 rounded-lg text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200">Annuler</button>
                      <button type="submit" disabled={isLoading} className="px-4 py-2 rounded-lg text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300">Ajouter</button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {editingVariant && currentUserRole === 'SUPER_ADMIN' && (
              <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center">
                <div className="bg-white rounded-2xl shadow-xl w-[520px] max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-200">
                  <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                    <h3 className="font-black text-slate-800 text-lg">Éditer le produit (ADMIN)</h3>
                    <button onClick={() => setEditingVariant(null)} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
                  </div>
                  <form onSubmit={handleEditSubmit} className="p-6 space-y-5">
                    <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <p className="m-0">{editingVariant ? addedByLabel(editingVariant) : ''}</p>
                      {(editingVariant?.supplier?.name || editingVariant?.supplierName) && <p className="m-0">Fournisseur : {editingVariant?.supplier?.name || editingVariant?.supplierName}</p>}
                      {lastArrivageOf(editingVariant) && (
                        <p className="m-0">
                          Dernier arrivage : {formatArrivageDate(lastArrivageOf(editingVariant)?.date)} (+{lastArrivageOf(editingVariant)?.quantity})
                          {lastArrivageOf(editingVariant)?.createdBy ? ` · par ${lastArrivageOf(editingVariant)?.createdBy}` : ''}
                        </p>
                      )}
                    </div>

                    {/* Historique des arrivages : le prix d'achat de chaque livraison reste enregistré */}
                    {(editingVariant?.arrivages?.length || 0) > 0 && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="px-3 py-2 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                          Historique des arrivages ({editingVariant?.arrivages?.length})
                        </div>
                        <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                          {editingVariant?.arrivages?.map((arrivage: Arrivage) => (
                            <div key={arrivage.id} className="flex items-center gap-2 px-3 py-1.5 text-[11px] text-slate-600">
                              <span className="font-bold w-20 shrink-0">{formatArrivageDate(arrivage.date)}</span>
                              <span className="w-12 shrink-0 text-slate-500">+{arrivage.quantity}</span>
                              <span className="flex-1 text-slate-500">Achat : {arrivage.purchasePrice !== null && arrivage.purchasePrice !== undefined ? `${arrivage.purchasePrice} DH` : '—'}</span>
                              <span className="w-20 shrink-0 truncate text-slate-400" title={arrivage.supplierName || ''}>{arrivage.supplierName || ''}</span>
                              {/* Qui a enregistré cette livraison */}
                              <span className="w-16 shrink-0 truncate text-right text-slate-500 font-bold" title={`Enregistré par ${arrivage.createdBy || '—'}`}>
                                {arrivage.createdBy || '—'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {/* Évolution du prix d'achat dans le temps */}
                    {purchasePriceHistory(editingVariant).length > 1 && (
                      <div className="text-[11px] bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-amber-800">
                        <span className="font-bold uppercase text-[10px]">Évolution du prix d'achat</span>
                        <div className="mt-1 font-bold text-sm">
                          {purchasePriceHistory(editingVariant).map(arrivage => `${arrivage.purchasePrice} DH`).join(' → ')}
                        </div>
                        <div className="text-[10px] text-amber-700">
                          {purchasePriceHistory(editingVariant).length} prix enregistrés — le prix courant est celui du dernier arrivage.
                        </div>
                      </div>
                    )}

                    {/* Nouvel arrivage : prérempli avec l'article, seule la quantité est à saisir */}
                    <div className="border border-indigo-200 bg-indigo-50/60 rounded-lg p-3 space-y-2">
                      <p className="text-[11px] font-black uppercase text-indigo-700">Ajouter un arrivage</p>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 uppercase">Quantité reçue</label>
                          <input type="number" min="1" value={arrivageForm.quantity} onChange={e => setArrivageForm({ ...arrivageForm, quantity: Math.max(1, Number(e.target.value)) })} className="w-full p-2 rounded-lg border border-slate-300 mt-1 text-sm font-bold text-indigo-700 outline-none focus:border-indigo-500" />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 uppercase">Prix d'achat (DH)</label>
                          <input type="number" min="0" value={arrivageForm.purchasePrice} onChange={e => setArrivageForm({ ...arrivageForm, purchasePrice: e.target.value })} placeholder="Prix de ce lot" className="w-full p-2 rounded-lg border border-slate-300 mt-1 text-sm outline-none focus:border-indigo-500" />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 uppercase">Date d'arrivage</label>
                          <input type="date" value={arrivageForm.date} onChange={e => setArrivageForm({ ...arrivageForm, date: e.target.value })} className="w-full p-2 rounded-lg border border-slate-300 mt-1 text-sm outline-none focus:border-indigo-500" />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-slate-500 uppercase">Fournisseur</label>
                          <SupplierSelect value={arrivageForm.supplierId} onChange={value => setArrivageForm({ ...arrivageForm, supplierId: value })} suppliers={suppliers} onAdd={() => openQuickAdd('SUPPLIER', 'ARRIVAGE')} />
                        </div>
                      </div>
                      <button type="button" onClick={handleAddArrivage} disabled={isLoading} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 rounded-lg text-sm disabled:bg-slate-300">
                        {isLoading ? 'Ajout...' : `Ajouter +${arrivageForm.quantity} au stock`}
                      </button>
                      <p className="text-[10px] text-indigo-700/70 leading-tight">
                        La quantité s'ajoute au stock, la date devient celle de l'arrivage, et le prix d'achat de ce lot est gardé dans l'historique.
                      </p>
                    </div>
                    <div className="flex gap-4">
                      <div className="w-24 h-24 bg-slate-100 border border-slate-200 rounded-lg flex flex-col items-center justify-center relative overflow-hidden group cursor-pointer">
                        {editData.previewUrl ? <img src={editData.previewUrl} alt="preview" className="w-full h-full object-cover" /> : <Icons.Image />}
                        <input type="file" accept="image/*" onChange={handleEditImageSelect} className="absolute inset-0 opacity-0 cursor-pointer" title="Changer l'image" />
                      </div>
                      <div className="flex-1 space-y-2">
                        <div>
                          <label className="text-xs font-bold text-slate-500 uppercase">Quantité en stock (disponible)</label>
                          <input type="number" min="0" required value={editData.quantity} onChange={e => setEditData({...editData, quantity: Math.max(0, Number(e.target.value))})} className="w-full p-2 rounded-lg border border-slate-300 mt-1 text-sm font-bold text-indigo-700 outline-none focus:border-indigo-500" />
                          <p className="text-[10px] text-slate-400 mt-1">Articles disponibles seulement (les ventes et locations passées ne comptent pas)</p>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                      <div>
                        <label className="text-xs font-bold text-slate-500 uppercase">Prix Achat (DH)</label>
                        <input type="number" value={editData.purchasePrice} onChange={e => setEditData({...editData, purchasePrice: e.target.value})} className="w-full p-2 rounded-lg border border-slate-300 mt-1 text-sm outline-none focus:border-indigo-500" />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-500 uppercase">Prix Vente (DH) *</label>
                        <input type="number" value={editData.salePrice} onChange={e => setEditData({...editData, salePrice: e.target.value})} className="w-full p-2 rounded-lg border border-slate-300 mt-1 text-sm outline-none focus:border-indigo-500" />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-500 uppercase">Prix Location (DH)</label>
                        <input type="number" value={editData.rentPrice} onChange={e => setEditData({...editData, rentPrice: e.target.value})} className="w-full p-2 rounded-lg border border-slate-300 mt-1 text-sm outline-none focus:border-indigo-500" />
                      </div>
                      <div className="col-span-2">
                        <label className="text-xs font-bold text-slate-500 uppercase">Taille</label>
                        <SizeSelect value={editData.size} onChange={value => setEditData({ ...editData, size: value })} sizes={sizes} onAdd={() => openQuickAdd('SIZE', 'EDIT')} />
                      </div>
                      <div className="col-span-2">
                        <label className="text-xs font-bold text-slate-500 uppercase">Fournisseur</label>
                        <SupplierSelect value={editData.supplierId} onChange={value => setEditData({ ...editData, supplierId: value })} suppliers={suppliers} onAdd={() => openQuickAdd('SUPPLIER', 'EDIT')} />
                      </div>
                    </div>
                    <button type="submit" disabled={isLoading} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow-lg mt-6">
                      {isLoading ? 'Sauvegarde...' : 'Valider les modifications'}
                    </button>
                  </form>
                </div>
              </div>
            )}

            {transferVariant && currentUserRole === 'SUPER_ADMIN' && (
              <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center">
                <div className="bg-white rounded-2xl shadow-xl w-[450px] overflow-hidden animate-in zoom-in-95 duration-200">
                  <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-orange-50">
                    <h3 className="font-black text-orange-800 text-lg flex items-center gap-2"><Icons.Transfer /> Transférer du stock</h3>
                    <button onClick={() => setTransferVariant(null)} className="text-orange-400 hover:text-orange-700 font-bold">✕</button>
                  </div>
                  <form onSubmit={handleTransferSubmit} className="p-6 space-y-5">
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase">Sens du transfert</label>
                      <select value={transferDirection} onChange={e => { setTransferDirection(e.target.value); setTransferQty(1); }} className="w-full p-3 rounded-xl border border-slate-200 mt-1 bg-slate-50 outline-none focus:ring-2 focus:ring-orange-200 font-semibold text-slate-700">
                        <option value="SALE_TO_RENT">De la VENTE vers la LOCATION</option>
                        <option value="RENT_TO_SALE">De la LOCATION vers la VENTE</option>
                      </select>
                    </div>
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-sm">
                      Disponibles pour ce transfert : <span className="font-black text-orange-600 ml-2 text-lg">{availableForTransfer}</span>
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase">Quantité à transférer</label>
                      <input type="number" min="1" max={availableForTransfer || 1} required disabled={availableForTransfer === 0} value={transferQty} onChange={e => setTransferQty(Number(e.target.value))} className="w-full p-3 rounded-xl border border-slate-300 mt-1 text-xl text-center font-black text-slate-800 outline-none focus:border-orange-500" />
                    </div>
                    <button type="submit" disabled={isLoading || availableForTransfer === 0} className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-3 rounded-xl shadow-lg mt-6 disabled:bg-slate-300">
                      {isLoading ? 'Transfert en cours...' : 'Confirmer le transfert'}
                    </button>
                  </form>
                </div>
              </div>
            )}

            <div className="border-b border-slate-200 pb-4"><h2 className="text-3xl font-extrabold text-slate-800">Ajouter un Article & Stock</h2></div>

            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
                <h3 className="text-lg font-bold text-slate-800 mb-4 border-b pb-2">1. Informations Communes du Produit</h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-4">
                  
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-sm font-semibold text-slate-600">Nom du Produit</label>
                      {currentUserRole === 'SUPER_ADMIN' && <div onClick={() => { setSettingsTab('CATEGORY'); setIsSettingsModalOpen(true); }}><Icons.Settings /></div>}
                    </div>
                    <select value={name} onChange={e => setName(e.target.value)} required className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-200 font-bold text-slate-700">
                      <option value="" disabled>-- Choisir --</option>
                      {dbCategories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-sm font-semibold text-slate-600">Type / Tissu</label>
                      {currentUserRole === 'SUPER_ADMIN' && <div onClick={() => { setSettingsTab('FABRIC'); setIsSettingsModalOpen(true); }}><Icons.Settings /></div>}
                    </div>
                    <select value={type} onChange={e => setType(e.target.value)} required className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-200 font-bold text-slate-700">
                      <option value="" disabled>-- Choisir --</option>
                      {dbFabrics.map(f => <option key={f.id} value={f.name}>{f.name}</option>)}
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-sm font-semibold text-slate-600">Fournisseur</label>
                    </div>
                    <SupplierSelect value={supplierId} onChange={setSupplierId} suppliers={suppliers} onAdd={() => openQuickAdd('SUPPLIER', 'NEW')} size="md" />
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-sm font-semibold text-slate-600">Description</label>
                    </div>
                    <input type="text" value={description} onChange={e => setDescription(e.target.value)} placeholder="Détails (Optionnel)" className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-200" />
                  </div>
                </div>
                
                <div className={`grid grid-cols-1 gap-6 pt-4 border-t border-slate-100 ${currentUserRole === 'SUPER_ADMIN' ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
                  <div>
                    <label className="text-sm font-semibold text-slate-600">Destination Stock</label>
                    <select value={stockType} onChange={e => setStockType(e.target.value)} className="w-full p-3 rounded-xl border border-slate-200 mt-1 bg-slate-50">
                      <option value="SALE">Vente (VNT)</option><option value="RENT">Location (LOC)</option>
                    </select>
                  </div>
                  
                  {currentUserRole === 'SUPER_ADMIN' && (
                    <div>
                      <label className="text-sm font-semibold text-slate-600">Prix d'Achat</label>
                      <input type="number" min="0" value={purchasePrice} onChange={e => setPurchasePrice(e.target.value)} placeholder="DH" className="w-full p-3 rounded-xl border border-slate-200 mt-1 bg-slate-50" />
                    </div>
                  )}

                  <div>
                    <label className="text-sm font-semibold text-slate-600">Prix de Vente {stockType === 'SALE' ? '*' : ''}</label>
                    <input type="number" min="0" required={stockType === 'SALE'} value={salePrice} onChange={e => setSalePrice(e.target.value)} placeholder="DH" className={`w-full p-3 rounded-xl mt-1 bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-200 ${stockType === 'SALE' ? 'border-2 border-indigo-300' : 'border border-slate-200'}`} />
                  </div>
                  
                  <div>
                    <label className="text-sm font-semibold text-slate-600">Prix de Location {stockType === 'RENT' ? '*' : ''}</label>
                    <input type="number" min="0" required={stockType === 'RENT'} value={rentPrice} onChange={e => setRentPrice(e.target.value)} placeholder="DH" className={`w-full p-3 rounded-xl mt-1 bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-200 ${stockType === 'RENT' ? 'border-2 border-indigo-300' : 'border border-slate-200'}`} />
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
                <div className="flex justify-between items-center mb-4 border-b pb-2">
                  <h3 className="text-lg font-bold text-slate-800">2. Déclinaisons (Couleurs, Photos, Quantités)</h3>
                  <button type="button" onClick={addVariantRow} className="text-sm bg-indigo-50 text-indigo-700 font-bold py-2 px-4 rounded-lg hover:bg-indigo-100 flex items-center"><Icons.Plus /> Ajouter une couleur</button>
                </div>
                <div className="space-y-4">
                  {variants.map((variant, index) => (
                    <div key={index} className="flex gap-4 items-center bg-slate-50 p-4 rounded-xl border border-slate-200 relative">
                      <div className="w-20 h-20 bg-white border-2 border-dashed border-slate-300 rounded-lg flex flex-col items-center justify-center relative overflow-hidden">
                        {variant.previewUrl ? <img src={variant.previewUrl} alt="preview" className="w-full h-full object-cover" /> : <Icons.Image />}
                        <input type="file" accept="image/*" onChange={(e) => handleImageSelect(index, e)} className="absolute inset-0 opacity-0 cursor-pointer" />
                      </div>
                      <div className="flex-1 grid grid-cols-2 md:grid-cols-3 gap-4">
                        <div><label className="text-xs font-bold text-slate-500 uppercase">Couleur</label><ColorInput value={variant.color} onChange={value => updateVariant(index, 'color', value)} /></div>
                        <div>
                          <label className="text-xs font-bold text-slate-500 uppercase">Taille</label>
                          <SizeSelect value={variant.size} onChange={value => updateVariant(index, 'size', value)} sizes={sizes} onAdd={() => openQuickAdd('SIZE', 'NEW', index)} />
                        </div>
                        <div><label className="text-xs font-bold text-slate-500 uppercase">Quantité Globale</label><input type="number" min="1" required value={variant.quantity} onChange={e => updateVariant(index, 'quantity', Math.max(1, Number(e.target.value)))} className="w-full p-2.5 rounded-lg border border-slate-300 mt-1 text-sm font-bold text-indigo-700" /><p className="text-[10px] text-slate-400 mt-1 leading-tight">Si l'article existe déjà (même couleur et même taille), la quantité s'ajoute : un arrivage est enregistré.</p></div>
                      </div>
                      {variants.length > 1 && <button type="button" onClick={() => removeVariantRow(index)} className="p-2 text-red-400 hover:bg-red-50 rounded-lg"><Icons.Trash /></button>}
                    </div>
                  ))}
                </div>
              </div>
              <button type="submit" disabled={isLoading} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 rounded-xl shadow-lg transition-all text-lg disabled:bg-slate-400">
                {isLoading ? 'Enregistrement...' : 'Enregistrer le Produit'}
              </button>
            </form>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mt-10">
              <div className="p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                <h3 className="font-bold text-slate-700">Catalogue Actuel (Regroupé par Destination)</h3>
                
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowZeroStock(!showZeroStock)}
                    className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-colors ${
                      showZeroStock
                        ? 'bg-slate-700 text-white shadow-md'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                    }`}
                    title="Produits dont le stock est à 0"
                  >
                    {showZeroStock ? 'Masquer les produits à 0' : `Afficher les produits à 0${zeroStockCount > 0 ? ` (${zeroStockCount})` : ''}`}
                  </button>

                  {currentUserRole === 'SUPER_ADMIN' && (
                    <button
                      onClick={() => setShowMissingPriceFilter(!showMissingPriceFilter)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-2 transition-colors ${
                        showMissingPriceFilter
                          ? 'bg-red-500 text-white shadow-md'
                          : 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-200'
                      }`}
                    >
                      <Icons.Alert />
                      {showMissingPriceFilter ? 'Afficher tout le catalogue' : 'Filtrer Prix Achat Manquant'}
                    </button>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-100 text-slate-500 uppercase text-xs">
                    <tr>
                      <th className="p-4">Image</th>
                      <th className="p-4">Produit</th>
                      <th className="p-4">Couleur / Taille</th>
                      <th className="p-4 text-center">Destination</th>
                      <th className="p-4 text-center">Qté</th>
                      <th className="p-4 text-center">Dernier arrivage</th>
                      <th className="p-4 text-center">{currentUserRole === 'SUPER_ADMIN' ? 'Prix (A/V/L)' : 'Prix (V/L)'}</th>
                      <th className="p-4 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-8 text-center text-slate-400">
                          {showMissingPriceFilter
                            ? "Aucun prix d'achat manquant ! Parfait."
                            : zeroStockCount > 0 && !showZeroStock
                              ? `Aucun produit en stock (${zeroStockCount} produit(s) à 0 masqué(s) — cliquez sur « Afficher les produits à 0 »).`
                              : "Aucun produit généré."}
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row, idx) => {
                        const isMissingPrice = !row.variant.purchasePrice || row.variant.purchasePrice <= 0;
                        const dernierArrivage = lastArrivageOf(row.variant)
                        const nombreArrivages = row.variant.arrivages?.length || 0
                        const rowClass = (currentUserRole === 'SUPER_ADMIN' && isMissingPrice) 
                          ? 'bg-red-50/50 hover:bg-red-50 transition-colors border-l-2 border-red-400' 
                          : 'hover:bg-slate-50 transition-colors';

                        return (
                          <tr key={`${row.variant.id}-${row.stockType}-${idx}`} className={rowClass}>
                            <td className="p-4">
                              {variantImageSrc(row.variant) ? (
                                <img src={variantImageSrc(row.variant)} alt="Produit" className="w-10 h-10 rounded object-cover border border-slate-200" />
                              ) : (
                                <div className="w-10 h-10 bg-slate-100 border border-slate-200 rounded flex items-center justify-center text-xs text-slate-400">N/A</div>
                              )}
                            </td>
                            <td className="p-4">
                              <p className="font-bold text-slate-700">{row.product.name}</p>
                              <p className="text-xs text-slate-400 font-mono">Base: {row.items.length > 0 ? row.items[0].barcode.substring(0, row.items[0].barcode.lastIndexOf('-')) : 'N/A'}</p>
                              <p className="text-[10px] text-slate-400">{addedByLabel(row.variant)}</p>
                              {(row.variant.supplier?.name || row.variant.supplierName) && <p className="text-[10px] text-slate-400">Fournisseur : {row.variant.supplier?.name || row.variant.supplierName}</p>}
                            </td>
                            <td className="p-4">
                              <span className="font-bold text-slate-700">{row.variant.color}</span>
                              <span className="text-slate-400 text-xs ml-2">({row.variant.size})</span>
                            </td>
                            <td className="p-4 text-center">
                              <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${row.stockType === 'SALE' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                                {row.stockType === 'SALE' ? 'Vente' : 'Location'}
                              </span>
                            </td>
                            <td className="p-4 font-black text-slate-800 text-base text-center">{row.items.filter((i: any) => i.status === 'AVAILABLE').length}</td>

                            <td className="p-4 text-center text-[10px] text-slate-500">
                              {dernierArrivage ? (
                                <>
                                  <div className="font-bold text-slate-600">{formatArrivageDate(dernierArrivage.date)}</div>
                                  <div>+{dernierArrivage.quantity} reçu(s)</div>
                                  {dernierArrivage.createdBy && <div className="text-[9px] text-slate-400">par {dernierArrivage.createdBy}</div>}
                                  {nombreArrivages > 1 && <div className="text-[9px] text-slate-400">{nombreArrivages} arrivages</div>}
                                </>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            
                            <td className="p-4 text-center text-[10px] font-bold text-slate-500">
                              {currentUserRole === 'SUPER_ADMIN' && (
                                isMissingPrice ? (
                                  <div className="text-red-600 mb-1 flex items-center justify-center gap-1 font-black"><Icons.Alert /> Achat ?</div>
                                ) : (
                                  <div className="text-slate-400 mb-1">A: {row.variant.purchasePrice} DH</div>
                                )
                              )}
                              
                              {row.variant.salePrice ? <div>V: {row.variant.salePrice} DH</div> : null}
                              {row.variant.rentPrice ? <div>L: {row.variant.rentPrice} DH</div> : null}
                            </td>
                            
                            <td className="p-4 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <button onClick={() => openPrintPicker(row.product, row.variant, row.items)} className="p-2 bg-slate-100 text-slate-600 hover:bg-slate-800 hover:text-white rounded-lg transition-colors" title={`Imprimer codes ${row.stockType === 'SALE' ? 'Vente' : 'Location'}`}>
                                  <Icons.Print />
                                </button>
                                
                                {currentUserRole === 'SUPER_ADMIN' && (
                                  <>
                                    <button onClick={() => { setTransferVariant(row.variant); setTransferQty(1); setTransferDirection(row.stockType === 'SALE' ? 'SALE_TO_RENT' : 'RENT_TO_SALE'); }} className="p-2 bg-orange-50 text-orange-600 hover:bg-orange-600 hover:text-white rounded-lg transition-colors" title="Transférer Vente ↔ Location">
                                      <Icons.Transfer />
                                    </button>
                                    <button onClick={() => openEditModal(row.variant)} className={`p-2 rounded-lg transition-colors ${isMissingPrice ? 'bg-red-100 text-red-600 hover:bg-red-600 hover:text-white animate-pulse' : 'bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white'}`} title="Éditer Prix et Quantité">
                                      <Icons.Edit />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  )
}
