import { app, BrowserWindow, ipcMain, Menu, nativeImage, shell, dialog } from 'electron'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import crypto from 'node:crypto' 

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const { PrismaClient } = require('../prisma/generated/client')

const isDev = !app.isPackaged
let dbPath = path.join(__dirname, '../prisma/dev.db') 

if (!isDev) {
  dbPath = path.join(app.getPath('userData'), 'caftan-store.db')
  if (!fs.existsSync(dbPath)) {
    const sourceDb = path.join(process.resourcesPath, 'prisma', 'dev.db')
    if (fs.existsSync(sourceDb)) {
      fs.copyFileSync(sourceDb, dbPath)
    }
  }
}

const prisma = new PrismaClient({
  datasources: { db: { url: `file:${dbPath}` } }
})

// =========================================================
// PHOTOS DES VARIANTES : stockées DANS la base (ProductVariant.imageData)
// Plus de copie dans un dossier uploads : la photo suit la base de données.
// =========================================================
const MAX_IMAGE_WIDTH = 800
const JPEG_QUALITY = 80

// Octets stockés en base -> data URL utilisable directement dans <img src>
function bufferToImageDataUrl(buffer?: Uint8Array | Buffer | null): string | null {
  if (!buffer || buffer.length === 0) return null
  return `data:image/jpeg;base64,${Buffer.from(buffer).toString('base64')}`
}

// Compresse un fichier image en JPEG : largeur max 800px (ratio gardé), qualité 80
function compressImageToJpegBuffer(sourcePath: string): Buffer | null {
  try {
    let image = nativeImage.createFromPath(sourcePath)
    if (image.isEmpty()) image = nativeImage.createFromBuffer(fs.readFileSync(sourcePath))
    if (image.isEmpty()) return null
    const size = image.getSize()
    const resized = size.width > MAX_IMAGE_WIDTH ? image.resize({ width: MAX_IMAGE_WIDTH, quality: 'good' }) : image
    const jpeg = resized.toJPEG(JPEG_QUALITY)
    return jpeg && jpeg.length > 0 ? jpeg : null
  } catch (err) {
    console.error('[image] compression impossible :', sourcePath, err)
    return null
  }
}

// Décode le data URL déjà compressé par le renderer en Buffer pour la base
function dataUrlToImageBuffer(dataUrl: string): Buffer | null {
  try {
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return null
    const commaIndex = dataUrl.indexOf(',')
    if (commaIndex === -1) return null
    const meta = dataUrl.slice(0, commaIndex)
    const payload = dataUrl.slice(commaIndex + 1)
    const buffer = meta.includes(';base64') ? Buffer.from(payload, 'base64') : Buffer.from(decodeURIComponent(payload))
    return buffer.length > 0 ? buffer : null
  } catch (err) {
    console.error('[image] data URL invalide', err)
    return null
  }
}

// Variante envoyée au renderer : les octets sont remplacés par une data URL (champ imageUrl)
function variantForRenderer(variant: any) {
  if (!variant) return variant
  const copy: any = { ...variant }
  copy.imageUrl = bufferToImageDataUrl(copy.imageData)
  delete copy.imageData
  return copy
}

// Lignes de vente / location : la variante imbriquée est convertie en imageUrl
function itemsWithVariantForRenderer(items: any[]) {
  return (items || []).map((item: any) => {
    const stockItem = item?.stockItem
    if (!stockItem || !stockItem.variant) return item
    return { ...item, stockItem: { ...stockItem, variant: variantForRenderer(stockItem.variant) } }
  })
}

// MIGRATION AUTOMATIQUE SÉCURISÉE
// Ajoute la colonne imageData aux bases existantes (aucun `prisma migrate` en production)
async function ensureImageColumn() {
  try {
    const columns: any[] = await prisma.$queryRawUnsafe(`PRAGMA table_info("ProductVariant");`)
    const hasImageData = Array.isArray(columns) && columns.some((c: any) => c.name === 'imageData')
    if (!hasImageData) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "ProductVariant" ADD COLUMN "imageData" BLOB;`)
      console.log('[db] colonne ProductVariant.imageData ajoutée')
    }
  } catch (err) {
    console.error('[db] vérification de la colonne imageData impossible', err)
  }
}

// Importe les anciennes photos disque dans la base, une seule fois.
// Idempotent : ne traite que les variantes avec un imagePath et sans imageData.
// Un fichier absent est ignoré : le démarrage ne plante jamais.
async function migrateImagesIntoDatabase() {
  let migrated = 0
  let missing = 0
  let failed = 0
  try {
    const variants = await prisma.productVariant.findMany({
      where: { imagePath: { not: null }, imageData: null },
      select: { id: true, imagePath: true }
    })
    for (const variant of variants) {
      const filePath = variant.imagePath || ''
      if (!filePath || filePath.startsWith('http') || filePath.startsWith('data:')) { missing++; continue }
      if (!fs.existsSync(filePath)) { missing++; continue }
      const jpeg = compressImageToJpegBuffer(filePath)
      if (!jpeg) { failed++; continue }
      try {
        await prisma.productVariant.update({ where: { id: variant.id }, data: { imageData: jpeg } })
        migrated++
      } catch (err) {
        failed++
        console.error('[image-migration] écriture impossible', variant.id, err)
      }
    }
    console.log(`[image-migration] ${migrated} photo(s) importée(s) dans la base, ${missing} fichier(s) introuvable(s), ${failed} échec(s)`)
  } catch (err) {
    console.error('[image-migration] migration ignorée', err)
  }
}

// =========================================================
// SAUVEGARDES DE LA BASE (les photos sont dedans, un fichier = tout)
// =========================================================
const BACKUP_KEEP = 7

function backupsFolder() {
  return path.join(app.getPath('documents'), 'Caftan', 'backups')
}

const pad2 = (value: number) => String(value).padStart(2, '0')
const dayStamp = (date = new Date()) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
const fullStamp = (date = new Date()) => `${dayStamp(date)}-${pad2(date.getHours())}${pad2(date.getMinutes())}`

// Liste des sauvegardes, la plus récente en premier (le nom est triable)
function listBackupFiles() {
  try {
    const folder = backupsFolder()
    if (!fs.existsSync(folder)) return []
    return fs.readdirSync(folder)
      .filter((name) => /^caftan-store-\d{4}-\d{2}-\d{2}-\d{4}(-\d+)?\.db$/.test(name))
      .map((name) => {
        const filePath = path.join(folder, name)
        const stat = fs.statSync(filePath)
        return { name, path: filePath, sizeBytes: stat.size, date: stat.mtime.toISOString() }
      })
      .sort((a, b) => b.name.localeCompare(a.name))
  } catch (err) {
    console.error('[backup] lecture du dossier impossible', err)
    return []
  }
}

// Ne garde que les BACKUP_KEEP sauvegardes les plus récentes
function pruneBackups() {
  const files = listBackupFiles()
  for (const file of files.slice(BACKUP_KEEP)) {
    try {
      fs.unlinkSync(file.path)
      console.log('[backup] ancienne sauvegarde supprimée :', file.name)
    } catch (err) {
      console.error('[backup] suppression impossible :', file.name, err)
    }
  }
}

// Copie la base. force = false : une seule sauvegarde par jour (appel automatique).
async function createBackup(force = false) {
  try {
    const folder = backupsFolder()
    fs.mkdirSync(folder, { recursive: true })

    const today = dayStamp()
    if (!force) {
      const existing = listBackupFiles().find((file) => file.name.includes(`-${today}-`))
      if (existing) return { ok: true, skipped: true, path: existing.path, sizeBytes: existing.sizeBytes, error: null }
    }

    let target = path.join(folder, `caftan-store-${fullStamp()}.db`)
    if (fs.existsSync(target)) target = path.join(folder, `caftan-store-${fullStamp()}-${Date.now()}.db`)

    // VACUUM INTO : copie cohérente même si la base est ouverte (mode WAL)
    try {
      const escaped = target.replace(/\\/g, '\\\\').replace(/'/g, "''")
      await prisma.$executeRawUnsafe(`VACUUM INTO '${escaped}'`)
    } catch (err) {
      console.error('[backup] VACUUM INTO impossible, copie simple du fichier', err)
      fs.copyFileSync(dbPath, target)
    }

    pruneBackups()
    const sizeBytes = fs.existsSync(target) ? fs.statSync(target).size : 0
    console.log('[backup] sauvegarde créée :', target, sizeBytes, 'octets')
    return { ok: true, skipped: false, path: target, sizeBytes, error: null }
  } catch (err: any) {
    console.error('[backup] échec de la sauvegarde', err)
    return { ok: false, skipped: false, path: null, sizeBytes: 0, error: String(err?.message || err) }
  }
}

// Une sauvegarde au démarrage, puis une vérification par heure (une seule copie par jour)
function scheduleDailyBackup() {
  createBackup(false)
  setInterval(() => { createBackup(false) }, 60 * 60 * 1000)
}

async function upgradeDatabase() {
  await ensureImageColumn()
  if (!isDev) {
    try { await prisma.$executeRawUnsafe(`ALTER TABLE "Reservation" ADD COLUMN "cautionAmount" REAL NOT NULL DEFAULT 0;`) } catch (e) {}
    try { await prisma.$executeRawUnsafe(`ALTER TABLE "Reservation" ADD COLUMN "cautionType" TEXT DEFAULT 'ESPECES';`) } catch (e) {}
    try { await prisma.$executeRawUnsafe(`ALTER TABLE "CompanySettings" ADD COLUMN "rentalConditions" TEXT;`) } catch (e) {}
  }
  // En arrière-plan : la fenêtre s'ouvre tout de suite et les anciennes photos
  // restent visibles depuis le disque (imagePath) pendant l'import.
  migrateImagesIntoDatabase()
}

process.env.APP_ROOT = path.join(__dirname, '..')
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')
process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null = null

function createWindow() {
  const possiblePreloads = [path.join(__dirname, 'preload.cjs'), path.join(__dirname, 'preload.js'), path.join(__dirname, 'preload.mjs')]
  let preloadPath = possiblePreloads.find(p => fs.existsSync(p)) || path.join(__dirname, 'preload.cjs')

  win = new BrowserWindow({
    icon: path.join(process.env.VITE_PUBLIC!, 'electron-vite.svg'),
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: false 
    }
  })

  Menu.setApplicationMenu(null)
  win.maximize()
  if (isDev) win.webContents.openDevTools()
  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }
}

function setupDatabaseIPC() {
  const handlers = ['login', 'get-users', 'create-user', 'update-user', 'get-products', 'create-product', 'create-variant', 'update-variant', 'save-image-locally', 'get-item-by-barcode', 'transfer-stock', 'get-active-rentals', 'create-rental', 'return-rental', 'get-available-rent-stock', 'get-dashboard-stats', 'create-sale', 'get-sales', 'update-sale-status', 'get-reports-data', 'get-missing-purchase-prices', 'get-categories', 'add-category', 'delete-category', 'get-fabrics', 'add-fabric', 'delete-fabric', 'get-customers', 'add-customer', 'update-customer', 'delete-customer', 'get-company', 'update-company', 'backup-now', 'list-backups', 'open-backups-folder', 'restore-backup', 'choose-backup-file', 'get-customer-details']
  handlers.forEach(h => ipcMain.removeHandler(h))

  // La photo choisie est compressée en JPEG (max 800px, qualité 80) et renvoyée en data URL.
  // Aucune copie sur le disque : le renderer transmet ce data URL à create-variant / update-variant
  // (champ imageDataUrl) et la base garde les octets.
  ipcMain.handle('save-image-locally', async (_, sourcePath) => {
    if (!sourcePath || typeof sourcePath !== 'string') return { dataUrl: null, error: 'Aucun fichier sélectionné.' }
    if (sourcePath.startsWith('data:')) {
      const buffer = dataUrlToImageBuffer(sourcePath)
      return { dataUrl: bufferToImageDataUrl(buffer), error: buffer ? null : 'Image illisible.' }
    }
    if (sourcePath.startsWith('http')) return { dataUrl: null, error: 'Les images par lien ne sont pas supportées.' }
    const jpeg = compressImageToJpegBuffer(sourcePath)
    if (!jpeg) return { dataUrl: null, error: "Format d'image non supporté (JPG, PNG ou BMP attendu)." }
    return { dataUrl: `data:image/jpeg;base64,${jpeg.toString('base64')}`, error: null }
  })

  const hashPassword = (password: string) => crypto.createHash('sha256').update(password).digest('hex')

  // --- Impression directe des etiquettes 50 x 25 mm ---
// Le format est impose a la printer : on ne depend plus des preferences Windows.
ipcMain.handle('print-label', async () => {
  const wc = win?.webContents
  if (!wc) return { ok: false, error: 'Fenetre introuvable' }
  return await new Promise<{ ok: boolean, error?: string }>((resolve) => {
    wc.print(
      {
        silent: true,
        printBackground: true,
        margins: { marginType: 'none' },
        pageSize: { width: 50000, height: 25000 },
        dpi: { horizontal: 203, vertical: 203 }
      },
      (success: boolean, failureReason: string) => {
        resolve({ ok: success, error: success ? undefined : failureReason })
      }
    )
  })
})

ipcMain.handle('login', async (_, data) => {
    const { username, password } = data
    if (username === 'Abdoo' && password === 'Abdoo.863') return { id: 'master-admin', username: 'Abdoo', role: 'SUPER_ADMIN', isActive: true }
    const user = await prisma.user.findFirst({ where: { username: username.toLowerCase() } })
    if (!user) throw new Error("Utilisateur introuvable.")
    if (!user.isActive) throw new Error("Compte désactivé.")
    if (user.passwordHash !== hashPassword(password)) throw new Error("Mot de passe incorrect.")
    return { id: user.id, username: user.username, role: user.role, isActive: user.isActive }
  }) 

  ipcMain.handle('get-users', async () => await prisma.user.findMany({ orderBy: { createdAt: 'desc' }, select: { id: true, username: true, role: true, isActive: true, createdAt: true } }))
  ipcMain.handle('create-user', async (_, data) => await prisma.user.create({ data: { username: data.username, passwordHash: hashPassword(data.password), role: data.role, isActive: true } }))
  ipcMain.handle('update-user', async (_, data) => {
    const { id, username, password, role, isActive } = data
    const updateData: any = { username, role, isActive }
    if (password && password.trim() !== '') updateData.passwordHash = hashPassword(password)
    return await prisma.user.update({ where: { id }, data: updateData })
  })

  ipcMain.handle('get-products', async () => {
    const products = await prisma.product.findMany({ include: { variants: { include: { stockItems: true } } }, orderBy: { name: 'asc' } })
    return products.map((product: any) => ({ ...product, variants: (product.variants || []).map(variantForRenderer) }))
  })
  ipcMain.handle('create-product', async (_, data) => {
    let product = await prisma.product.findFirst({ where: { name: data.name, type: data.type } })
    if (!product) product = await prisma.product.create({ data: { name: data.name, type: data.type, description: data.description } })
    return product
  })

  ipcMain.handle('create-variant', async (_, data) => {
    const imageBuffer = data.imageDataUrl ? dataUrlToImageBuffer(data.imageDataUrl) : null
    return await prisma.$transaction(async (tx: any) => {
      const variant = await tx.productVariant.create({ data: { productId: data.productId, color: data.color, size: data.size, purchasePrice: data.purchasePrice, salePrice: data.salePrice, rentPrice: data.rentPrice, priceStatus: 'VALID', imagePath: null, imageData: imageBuffer } })
      const stockItemsData = []
      for (let i = 1; i <= data.quantity; i++) {
        stockItemsData.push({ barcode: `${data.barcodePrefix}-${String(i).padStart(3, '0')}`, variantId: variant.id, stockType: data.stockType, status: 'AVAILABLE' })
      }
      await tx.stockItem.createMany({ data: stockItemsData })
      return variantForRenderer(variant)
    })
  })

  ipcMain.handle('update-variant', async (_, updateData) => {
    const { variantId, purchasePrice, salePrice, rentPrice, imageDataUrl, newQuantity } = updateData
    const imageBuffer = imageDataUrl ? dataUrlToImageBuffer(imageDataUrl) : null
    return await prisma.$transaction(async (tx: any) => {
      // imagePath n'est plus jamais réécrit : la photo vit dans imageData (imageBuffer si nouvelle photo)
      const dataToUpdate: any = { purchasePrice, salePrice, rentPrice }
      if (imageBuffer) dataToUpdate.imageData = imageBuffer
      const variant = await tx.productVariant.update({ where: { id: variantId }, data: dataToUpdate, include: { stockItems: true } })
      const currentItems = variant.stockItems
      const currentQty = currentItems.length
      if (newQuantity > currentQty) {
        const diff = newQuantity - currentQty
        const baseBarcode = currentItems[0].barcode.substring(0, currentItems[0].barcode.lastIndexOf('-'))
        const maxSuffix = Math.max(...currentItems.map((i: any) => parseInt(i.barcode.split('-').pop() || '0')))
        for (let i = 1; i <= diff; i++) await tx.stockItem.create({ data: { barcode: `${baseBarcode}-${String(maxSuffix + i).padStart(3, '0')}`, variantId: variant.id, stockType: currentItems[0].stockType, status: 'AVAILABLE' } })
      } else if (newQuantity < currentQty) {
        const diff = currentQty - newQuantity
        const availableItems = currentItems.filter((i: any) => i.status === 'AVAILABLE')
        if (availableItems.length < diff) throw new Error(`Impossible de réduire le stock.`)
        const itemsToDelete = availableItems.slice(-diff)
        for (const item of itemsToDelete) await tx.stockItem.delete({ where: { id: item.id } })
      }
      return variantForRenderer(variant)
    })
  })

  ipcMain.handle('transfer-stock', async (_, tData) => {
    return await prisma.$transaction(async (tx: any) => {
      const availableItems = await tx.stockItem.findMany({ where: { variantId: tData.variantId, stockType: tData.fromType, status: 'AVAILABLE' }, take: tData.quantity })
      if (availableItems.length < tData.quantity) throw new Error(`Pas assez d'articles.`)
      await tx.stockItem.updateMany({ where: { id: { in: availableItems.map((item: any) => item.id) } }, data: { stockType: tData.toType } })
      return true
    })
  })

  ipcMain.handle('get-item-by-barcode', async (_, barcodeText) => {
    let stockItem = await prisma.stockItem.findUnique({ where: { barcode: barcodeText }, include: { variant: { include: { product: true } } } })
    if (!stockItem) stockItem = await prisma.stockItem.findFirst({ where: { barcode: { startsWith: barcodeText }, status: 'AVAILABLE' }, include: { variant: { include: { product: true } } } })
    if (!stockItem) return stockItem
    return { ...stockItem, variant: variantForRenderer(stockItem.variant) }
  })

  ipcMain.handle('get-active-rentals', async () => {
    const rentals = await prisma.reservation.findMany({ where: { status: 'ACTIVE_RENT' }, include: { customer: true, items: { include: { stockItem: { include: { variant: { include: { product: true } } } } } } }, orderBy: { endDate: 'asc' } })
    return rentals.map((rental: any) => ({ ...rental, items: itemsWithVariantForRenderer(rental.items) }))
  })
  
  ipcMain.handle('get-available-rent-stock', async (_, dates) => {
    if (!dates?.startDate || !dates?.endDate) return []
    const stockItems = await prisma.stockItem.findMany({
      where: { 
        stockType: 'RENT', status: { not: 'SOLD' },
        reservationItems: { none: { reservation: { status: { in: ['ACTIVE_RENT', 'RESERVED'] }, AND: [{ startDate: { lt: new Date(dates.endDate) } }, { endDate: { gt: new Date(dates.startDate) } }] } } }
      },
      include: { variant: { include: { product: true } } }
    })
    return stockItems.map((item: any) => ({ ...item, variant: variantForRenderer(item.variant) }))
  })

  ipcMain.handle('create-rental', async (_, data) => {
    return await prisma.$transaction(async (tx: any) => {
      let defaultUser = await tx.user.findFirst()
      if (!defaultUser) defaultUser = await tx.user.create({ data: { username: 'admin', passwordHash: '123456', role: 'SUPER_ADMIN' } })
      let customerId = data.customerId
      if (!customerId) {
        const customer = await tx.customer.create({ data: { fullName: data.fullName, phone: data.phone || '' } })
        customerId = customer.id
      }
      const reservation = await tx.reservation.create({
        data: {
          reservationNum: `LOC-${Date.now()}`, customerId: customerId, startDate: new Date(data.startDate), endDate: new Date(data.endDate), totalAmount: Number(data.totalAmount), advanceAmount: Number(data.advanceAmount), remainingAmount: Number(data.totalAmount) - Number(data.advanceAmount), 
          cautionAmount: Number(data.cautionAmount || 0), cautionType: data.cautionType || 'ESPECES',
          status: 'ACTIVE_RENT', userId: defaultUser.id,
          items: { create: [{ stockItemId: data.stockItemId, appliedRentPrice: Number(data.totalAmount) }] }
        },
        include: { customer: true, items: { include: { stockItem: { include: { variant: { include: { product: true } } } } } } }
      })
      await tx.stockItem.update({ where: { id: data.stockItemId }, data: { status: 'RENTED' } })
      return { ...reservation, items: itemsWithVariantForRenderer(reservation.items) }
    })
  })

  ipcMain.handle('return-rental', async (_, data) => {
    return await prisma.$transaction(async (tx: any) => {
      const reservation = await tx.reservation.update({ where: { id: data.reservationId }, data: { status: 'COMPLETED', actualReturnDate: new Date(), totalAmount: { increment: Number(data.lateFee || 0) } } })
      await tx.stockItem.update({ where: { id: data.stockItemId }, data: { status: 'AVAILABLE' } })
      return reservation
    })
  })

  ipcMain.handle('create-sale', async (_, data) => {
    const { items, totalAmount, discountPercent, advanceAmount, paymentMethod, customer, userId } = data
    return await prisma.$transaction(async (tx: any) => {
      let validUserId = userId === 'master-admin' ? (await tx.user.findFirst() || await tx.user.create({ data: { username: 'System', passwordHash: '123456', role: 'SUPER_ADMIN' } })).id : userId
      let customerId = customer?.id || null
      if (!customerId && customer && customer.fullName) customerId = (await tx.customer.create({ data: { fullName: customer.fullName, phone: customer.phone || '', email: customer.email || '', city: customer.city || '' } })).id
      
      const finalAmt = Number(totalAmount) * (1 - (Number(discountPercent) / 100))
      const remainAmt = paymentMethod === 'ON_DELIVERY' ? finalAmt - Number(advanceAmount) : 0
      const sale = await tx.sale.create({
        data: {
          ticketNumber: `VNT-${Date.now()}`, totalAmount: Number(totalAmount), discountPercent: Number(discountPercent), discountAmount: Number(totalAmount) - finalAmt, finalAmount: finalAmt, advanceAmount: paymentMethod === 'ON_DELIVERY' ? Number(advanceAmount) : finalAmt, remainingAmount: Math.max(0, remainAmt), paymentMethod, status: paymentMethod === 'ON_DELIVERY' ? 'PENDING_DELIVERY' : 'COMPLETED', userId: validUserId, customerId,
          items: { create: items.map((item: any) => ({ stockItem: { connect: { barcode: item.barcode } }, appliedPrice: item.price })) }
        }
      })
      for (const item of items) await tx.stockItem.update({ where: { barcode: item.barcode }, data: { status: item.stockType === 'SALE' ? 'SOLD' : 'RENTED' } })
      return sale
    })
  })

  ipcMain.handle('get-sales', async () => {
    const sales = await prisma.sale.findMany({ orderBy: { createdAt: 'desc' }, include: { user: true, customer: true, items: { include: { stockItem: { include: { variant: { include: { product: true } } } } } } } })
    return sales.map((sale: any) => ({ ...sale, items: itemsWithVariantForRenderer(sale.items) }))
  })

  ipcMain.handle('update-sale-status', async (_, data) => {
    return await prisma.$transaction(async (tx: any) => {
      const sale = await tx.sale.findUnique({ where: { id: data.saleId }, include: { items: true } })
      if (!sale) throw new Error("Vente introuvable")
      if (data.action === 'VALIDATE') return await tx.sale.update({ where: { id: data.saleId }, data: { status: 'COMPLETED', remainingAmount: 0 } })
      if (data.action === 'CANCEL') {
        const updatedSale = await tx.sale.update({ where: { id: data.saleId }, data: { status: 'CANCELLED' } })
        for (const item of sale.items) await tx.stockItem.update({ where: { id: item.stockItemId }, data: { status: 'AVAILABLE' } })
        return updatedSale
      }
    })
  })

  ipcMain.handle('get-dashboard-stats', async (_, data) => {
    const { userId, role } = data || {}
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1)
    const salesWhere = role === 'SUPER_ADMIN' ? {} : { userId: userId }
    const todaySales = await prisma.sale.findMany({ where: { ...salesWhere, createdAt: { gte: today }, status: { in: ['COMPLETED', 'PENDING_DELIVERY', 'CANCELLED'] } } })
    const activeRentals = await prisma.reservation.findMany({ where: { status: 'ACTIVE_RENT' }, include: { customer: true, items: { include: { stockItem: { include: { variant: { include: { product: true } } } } } } } })
    const recentSales = await prisma.sale.findMany({ where: salesWhere, orderBy: { createdAt: 'desc' }, take: 10, include: { user: true, customer: { select: { fullName: true } } } })

    // RESTE À ENCAISSER : ventes en attente de livraison, même filtre de rôle que le CA du jour
    const pendingSales = await prisma.sale.findMany({
      where: { ...salesWhere, status: 'PENDING_DELIVERY' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, ticketNumber: true, remainingAmount: true, createdAt: true, customer: { select: { fullName: true, phone: true } } }
    })
    const receivableTotal = pendingSales.reduce((acc: number, sale: any) => acc + Number(sale.remainingAmount || 0), 0)
    const receivableItems = pendingSales.slice(0, 5).map((sale: any) => ({
      id: sale.id,
      ticketNumber: sale.ticketNumber,
      label: sale.customer?.fullName || sale.ticketNumber,
      customerName: sale.customer?.fullName || null,
      amount: Number(sale.remainingAmount || 0),
      createdAt: sale.createdAt
    }))

    // RETOURS AUJOURD'HUI : location active dont la date de retour tombe dans la journée (pas encore en retard)
    const dueToday = activeRentals
      .filter((rental: any) => {
        const endTime = new Date(rental.endDate).getTime()
        return endTime >= today.getTime() && endTime < tomorrow.getTime()
      })
      .sort((a: any, b: any) => new Date(a.endDate).getTime() - new Date(b.endDate).getTime())
      .map((rental: any) => ({
        id: rental.id,
        reservationNum: rental.reservationNum,
        customerName: rental.customer?.fullName || '',
        phone: rental.customer?.phone || '',
        productName: rental.items?.[0]?.stockItem?.variant?.product?.name || '',
        color: rental.items?.[0]?.stockItem?.variant?.color || '',
        size: rental.items?.[0]?.stockItem?.variant?.size || '',
        endDate: rental.endDate
      }))

    // CA DES 7 DERNIERS JOURS : ventes + locations, une entrée par jour (graphe du tableau de bord)
    const rentalsWhere = role === 'SUPER_ADMIN' ? {} : { userId: userId }
    const start7 = new Date(today); start7.setDate(start7.getDate() - 6)
    const [sales7, rentals7] = await Promise.all([
      prisma.sale.findMany({
        where: { ...salesWhere, createdAt: { gte: start7 }, status: { in: ['COMPLETED', 'PENDING_DELIVERY'] } },
        select: { finalAmount: true, createdAt: true }
      }),
      prisma.reservation.findMany({
        where: { ...rentalsWhere, createdAt: { gte: start7 }, status: { in: ['RESERVED', 'ACTIVE_RENT', 'COMPLETED'] } },
        select: { totalAmount: true, createdAt: true }
      })
    ])
    const JOURS_COURTS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
    const revenue7d = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(start7); day.setDate(start7.getDate() + index)
      const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime()
      const dayEnd = dayStart + 24 * 60 * 60 * 1000
      const inDay = (value: any) => { const time = new Date(value).getTime(); return time >= dayStart && time < dayEnd }
      const value = sales7.filter((sale: any) => inDay(sale.createdAt)).reduce((acc: number, sale: any) => acc + Number(sale.finalAmount || 0), 0)
        + rentals7.filter((rental: any) => inDay(rental.createdAt)).reduce((acc: number, rental: any) => acc + Number(rental.totalAmount || 0), 0)
      return { label: `${JOURS_COURTS[day.getDay()]} ${pad2(day.getDate())}/${pad2(day.getMonth() + 1)}`, value }
    })

    // Pièces physiquement en location (pour la barre d'occupation du stock)
    const rentedStock = await prisma.stockItem.count({ where: { status: 'RENTED' } })

    // Locations récentes : la table des dernières transactions mélange ventes et locations
    const recentReservations = await prisma.reservation.findMany({
      where: rentalsWhere,
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: { customer: { select: { fullName: true } } }
    })

    // select explicite : on n'a besoin que du nom / couleur / taille (inutile de charger les photos)
    const allProducts = await prisma.product.findMany({ select: { name: true, variants: { select: { color: true, size: true, stockItems: { select: { stockType: true, status: true } } } } } })
    const lowStockAlerts: any[] = []
    allProducts.forEach((p: any) => {
      p.variants.forEach((v: any) => {
        const saleItems = v.stockItems.filter((i: any) => i.stockType === 'SALE')
        if (saleItems.length > 0 && saleItems.filter((i: any) => i.status === 'AVAILABLE').length === 0) lowStockAlerts.push({ product: p.name, color: v.color, size: v.size })
      })
    })

    return {
      todayRevenue: todaySales.reduce((acc: number, sale: any) => acc + (sale.status === 'CANCELLED' ? sale.advanceAmount : sale.finalAmount), 0),
      activeRentalsCount: activeRentals.length,
      totalStock: await prisma.stockItem.count({ where: { status: 'AVAILABLE' } }),
      lateRentals: activeRentals
        .filter((r: any) => new Date(r.endDate).getTime() < new Date().getTime())
        .map((r: any) => ({ ...r, items: itemsWithVariantForRenderer(r.items) })),
      lowStockAlerts, 
      recentActivity: [
        ...recentSales.map((s: any) => ({
          type: 'SALE',
          title: `Vente ${s.ticketNumber}`,
          reference: s.ticketNumber,
          customerName: s.customer?.fullName || null,
          date: s.createdAt,
          amount: s.status === 'CANCELLED' ? s.advanceAmount : s.finalAmount,
          status: s.status
        })),
        ...recentReservations.map((r: any) => ({
          type: 'RENT',
          title: `Location ${r.reservationNum}`,
          reference: r.reservationNum,
          customerName: r.customer?.fullName || null,
          date: r.createdAt,
          amount: Number(r.totalAmount || 0),
          status: r.status
        }))
      ].sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 8),
      revenue7d,
      rentedStock,
      todaySalesCount: todaySales.filter((sale: any) => sale.status !== 'CANCELLED').length,
      receivable: { total: receivableTotal, count: pendingSales.length, items: receivableItems },
      dueToday
    }
  })

  ipcMain.handle('get-reports-data', async (_, data) => {
    const { startDate, endDate, userId } = data
    let whereClause: any = { status: { in: ['COMPLETED', 'PENDING_DELIVERY', 'CANCELLED'] } }
    if (startDate && endDate) whereClause.createdAt = { gte: new Date(`${startDate}T00:00:00.000Z`), lte: new Date(`${endDate}T23:59:59.999Z`) }
    if (userId && userId !== 'ALL') whereClause.userId = userId
    const sales = await prisma.sale.findMany({ where: whereClause, include: { user: true, items: { include: { stockItem: { include: { variant: { include: { product: true } } } } } } }, orderBy: { createdAt: 'desc' } })
    return {
      sales: sales.map((sale: any) => ({ ...sale, items: itemsWithVariantForRenderer(sale.items) })),
      users: await prisma.user.findMany({ select: { id: true, username: true, role: true } })
    }
  })

  ipcMain.handle('get-missing-purchase-prices', async () => {
    const variants = await prisma.productVariant.findMany({ where: { OR: [{ purchasePrice: null }, { purchasePrice: 0 }] }, include: { product: true } })
    return variants.map(variantForRenderer)
  })

  ipcMain.handle('get-categories', async () => await prisma.category.findMany({ orderBy: { name: 'asc' } }))
  ipcMain.handle('add-category', async (_, name) => await prisma.category.create({ data: { name } }))
  ipcMain.handle('delete-category', async (_, id) => await prisma.category.delete({ where: { id } }))
  ipcMain.handle('get-fabrics', async () => await prisma.fabric.findMany({ orderBy: { name: 'asc' } }))
  ipcMain.handle('add-fabric', async (_, name) => await prisma.fabric.create({ data: { name } }))
  ipcMain.handle('delete-fabric', async (_, id) => await prisma.fabric.delete({ where: { id } }))
  ipcMain.handle('get-customers', async () => await prisma.customer.findMany({ orderBy: { fullName: 'asc' } }))
  ipcMain.handle('add-customer', async (_, data) => await prisma.customer.create({ data: { fullName: data.fullName, phone: data.phone || '', email: data.email || '', city: data.city || '', cin: data.cin || null } }))
  ipcMain.handle('update-customer', async (_, data) => { const { id, ...rest } = data; return await prisma.customer.update({ where: { id }, data: rest }) })
  ipcMain.handle('delete-customer', async (_, id) => await prisma.customer.delete({ where: { id } }))

  ipcMain.handle('get-company', async () => {
    let company = await prisma.companySettings.findUnique({ where: { id: "1" } })
    if (!company) company = await prisma.companySettings.create({ data: { id: "1", name: "Ma Boutique", message: "Merci de votre visite !" } })
    return company
  })
// =========================================================
  // SAUVEGARDES
  // =========================================================
  ipcMain.handle('backup-now', async () => await createBackup(true))
  ipcMain.handle('list-backups', async () => ({ folder: backupsFolder(), backups: listBackupFiles() }))
  ipcMain.handle('open-backups-folder', async () => {
    try {
      const folder = backupsFolder()
      fs.mkdirSync(folder, { recursive: true })
      const error = await shell.openPath(folder)
      return { ok: !error, error: error || null }
    } catch (err: any) {
      return { ok: false, error: String(err?.message || err) }
    }
  })

  // =========================================================
  // RESTAURATION : remet un fichier de sauvegarde à la place de la base actuelle
  // =========================================================
  // Un vrai fichier SQLite commence par "SQLite format 3" (15 caractères + un octet nul)
  const isSqliteFile = (filePath: string) => {
    try {
      const fd = fs.openSync(filePath, 'r')
      const header = Buffer.alloc(16)
      const read = fs.readSync(fd, header, 0, 16, 0)
      fs.closeSync(fd)
      return read >= 15 && header.toString('utf8', 0, 15) === 'SQLite format 3'
    } catch (err) {
      return false
    }
  }

  const openBackupDialog = async () => {
    return await dialog.showOpenDialog({
      title: 'Choisir un fichier de sauvegarde',
      buttonLabel: 'Choisir',
      properties: ['openFile'],
      filters: [
        { name: 'Sauvegarde Caftan (.db)', extensions: ['db'] },
        { name: 'Tous les fichiers', extensions: ['*'] }
      ]
    })
  }

  // Ouvre seulement le sélecteur de fichier (aucune modification de la base)
  ipcMain.handle('choose-backup-file', async () => {
    try {
      const result = await openBackupDialog()
      if (result.canceled || result.filePaths.length === 0) return { ok: false, canceled: true, path: null, error: null }
      return { ok: true, canceled: false, path: result.filePaths[0], error: null }
    } catch (err: any) {
      return { ok: false, canceled: false, path: null, error: String(err?.message || err) }
    }
  })

  ipcMain.handle('restore-backup', async (_, sourcePath?: string) => {
    try {
      let chosen: string | null = typeof sourcePath === 'string' && sourcePath.length > 0 ? sourcePath : null
      if (!chosen) {
        const result = await openBackupDialog()
        if (result.canceled || result.filePaths.length === 0) return { ok: false, canceled: true, error: null }
        chosen = result.filePaths[0]
      }

      if (!chosen || !fs.existsSync(chosen)) return { ok: false, error: 'Fichier de sauvegarde introuvable.' }
      if (!isSqliteFile(chosen)) {
        return { ok: false, error: "Ce fichier n'est pas une sauvegarde Caftan : ce n'est pas une base SQLite." }
      }

      // 1. Copie de sécurité de la base actuelle. Le nom "pre-restore-*" la sort de la
      //    rotation des 7 : elle n'est ni comptée ni supprimée automatiquement.
      const folder = backupsFolder()
      fs.mkdirSync(folder, { recursive: true })
      const safetyPath = path.join(folder, `pre-restore-${fullStamp()}.db`)
      let safetyOk = false
      try {
        const escaped = safetyPath.replace(/\\/g, '\\\\').replace(/'/g, "''")
        await prisma.$executeRawUnsafe(`VACUUM INTO '${escaped}'`)
        safetyOk = true
      } catch (err) {
        console.error('[restore] VACUUM INTO impossible, copie simple du fichier', err)
        try {
          fs.copyFileSync(dbPath, safetyPath)
          safetyOk = true
        } catch (copyErr) {
          console.error('[restore] copie de sécurité impossible', copyErr)
        }
      }
      if (!safetyOk) return { ok: false, error: "Impossible de créer la copie de sécurité. Restauration annulée, rien n'a été modifié." }

      // 2. Fermer la base, retirer les fichiers WAL résiduels, poser le fichier choisi
      await prisma.$disconnect()
      for (const suffix of ['-wal', '-shm']) {
        const side = `${dbPath}${suffix}`
        try {
          if (fs.existsSync(side)) fs.unlinkSync(side)
        } catch (err) {
          console.error('[restore] fichier annexe non supprimé', side, err)
        }
      }
      fs.copyFileSync(chosen, dbPath)

      console.log('[restore] base restaurée depuis', chosen, '| copie de sécurité :', safetyPath)
      app.relaunch()
      app.exit(0)
      return { ok: true, path: chosen, safetyPath, error: null }
    } catch (err: any) {
      console.error('[restore] échec de la restauration', err)
      return { ok: false, error: String(err?.message || err) }
    }
  })

  // =========================================================
  // FICHE CLIENT : achats, locations et totaux
  // =========================================================
  ipcMain.handle('get-customer-details', async (_, customerId) => {
    const customer = await prisma.customer.findUnique({ where: { id: customerId } })
    if (!customer) throw new Error('Client introuvable.')

    const sales = await prisma.sale.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, ticketNumber: true, createdAt: true, totalAmount: true, finalAmount: true, remainingAmount: true, status: true, paymentMethod: true }
    })

    const reservationsRaw = await prisma.reservation.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, reservationNum: true, createdAt: true, startDate: true, endDate: true, status: true,
        cautionAmount: true, cautionType: true, totalAmount: true, remainingAmount: true,
        items: { select: { appliedRentPrice: true, stockItem: { select: { barcode: true, variant: { select: { color: true, size: true, product: { select: { name: true } } } } } } } }
      }
    })

    const reservations = reservationsRaw.map((reservation: any) => ({
      id: reservation.id,
      reservationNum: reservation.reservationNum,
      createdAt: reservation.createdAt,
      startDate: reservation.startDate,
      endDate: reservation.endDate,
      status: reservation.status,
      cautionAmount: Number(reservation.cautionAmount || 0),
      cautionType: reservation.cautionType || null,
      totalAmount: Number(reservation.totalAmount || 0),
      remainingAmount: Number(reservation.remainingAmount || 0),
      // pas de colonne lateFee en base : la pénalité est ajoutée au totalAmount au retour
      items: (reservation.items || []).map((item: any) => ({
        barcode: item.stockItem?.barcode || '',
        productName: item.stockItem?.variant?.product?.name || '',
        color: item.stockItem?.variant?.color || '',
        size: item.stockItem?.variant?.size || '',
        appliedRentPrice: Number(item.appliedRentPrice || 0)
      }))
    }))

    const totalSpent = sales.filter((sale: any) => sale.status === 'COMPLETED').reduce((acc: number, sale: any) => acc + Number(sale.finalAmount || 0), 0)
    const totalOutstanding = sales.filter((sale: any) => sale.status === 'PENDING_DELIVERY').reduce((acc: number, sale: any) => acc + Number(sale.remainingAmount || 0), 0)
    const visitDates = [
      ...sales.map((sale: any) => new Date(sale.createdAt).getTime()),
      ...reservations.map((reservation: any) => new Date(reservation.createdAt).getTime())
    ].filter((time) => !Number.isNaN(time))
    const lastVisit = visitDates.length > 0 ? new Date(Math.max(...visitDates)).toISOString() : null

    return {
      customer,
      sales,
      reservations,
      totals: {
        totalSpent,
        totalOutstanding,
        rentalsCount: reservations.length,
        purchasesCount: sales.length,
        lastVisit
      }
    }
  })

  // =========================================================
  // RÉINITIALISATION COMPLÈTE (RÉSERVÉ À ABDOO)
  // =========================================================
  ipcMain.handle('reset-database', async (_, user) => {
    if (user?.id !== 'master-admin' && user?.username !== 'Abdoo') {
      throw new Error("Accès refusé. Seul le compte maître peut effectuer cette action.")
    }

    // Suppression dans l'ordre exact pour respecter les clés étrangères (Foreign Keys)
    return await prisma.$transaction([
      prisma.saleItem.deleteMany(),
      prisma.reservationItem.deleteMany(),
      prisma.stockMovement.deleteMany(),
      prisma.auditLog.deleteMany(),
      prisma.sale.deleteMany(),
      prisma.reservation.deleteMany(),
      prisma.stockItem.deleteMany(),
      prisma.productVariant.deleteMany(),
      prisma.product.deleteMany(),
      prisma.customer.deleteMany(),
      prisma.category.deleteMany(),
      prisma.fabric.deleteMany(),
      prisma.user.deleteMany(),
      prisma.companySettings.deleteMany()
    ])
  })
  ipcMain.handle('update-company', async (_, data) => {
    // 🔴 DÉFINITION EXPLICITE DES CHAMPS POUR ÉVITER L'ERREUR DE VALIDATION
    const updatePayload = {
      name: data.name || '',
      address: data.address || '',
      phone: data.phone || '',
      ice: data.ice || '',
      message: data.message || '',
      rentalConditions: data.rentalConditions || ''
    }

    return await prisma.companySettings.upsert({ 
      where: { id: "1" }, 
      update: updatePayload, 
      create: { id: "1", ...updatePayload } 
    })
  })
}

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.whenReady().then(async () => {
  await upgradeDatabase()
  setupDatabaseIPC()
  createWindow()
  scheduleDailyBackup()
})
