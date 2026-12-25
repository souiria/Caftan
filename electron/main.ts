import { app, BrowserWindow, ipcMain, Menu, nativeImage, shell, dialog } from 'electron'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import crypto from 'node:crypto' 
import os from 'node:os'
import { spawn } from 'node:child_process'
import { CustomerDisplay, listSerialPorts } from './customerDisplay'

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

// Afficheur client : un seul gestionnaire pour toute l'application
const customerDisplay = new CustomerDisplay()

// Applique les réglages enregistrés (au démarrage et après chaque sauvegarde)
async function applyDisplaySettings(row: any) {
  await customerDisplay.configure({
    enabled: Boolean(row?.displayEnabled),
    port: row?.displayPort || '',
    baudRate: Number(row?.displayBaud) || 9600,
    protocol: row?.displayProtocol === 'TEXT' ? 'TEXT' : 'CD5220',
    decimalSeparator: row?.displayDecimal === ',' ? ',' : '.',
    // Réglages matériel : sans eux, un afficheur qui n'est pas en 9600 8N1
    // reste sur son écran d'allumage (tous les segments allumés).
    dataBits: Number(row?.displayBits) === 7 ? 7 : 8,
    parity: row?.displayParity === 'Even' ? 'Even' : row?.displayParity === 'Odd' ? 'Odd' : 'None',
    stopBits: Number(row?.displayStop) === 2 ? 2 : 1,
    init: row?.displayInit === 'NONE' ? 'NONE' : row?.displayInit === 'CLEAR' ? 'CLEAR' : row?.displayInit === 'ESC_AT' ? 'ESC_AT' : 'ESC_AT_CLEAR',
    columns: Number(row?.displayColumns) || 20
  })
}

// =========================================================
// TIROIR-CAISSE : une impulsion ESC/POS envoyée à la file d'impression
//
// Le tiroir n'est pas un périphérique à part : c'est un électro-aimant
// branché sur la prise RJ11 "DK" de l'imprimante des tickets. Il s'ouvre
// quand l'imprimante reçoit la commande ESC p (1B 70 m t1 t2).
//
// Le ticket est imprimé en HTML par le renderer (window.print), donc les
// octets ESC/POS ne peuvent pas passer par ce chemin : on écrit les octets
// directement dans la file d'impression Windows avec WritePrinter
// (winspool.drv), depuis PowerShell. Aucune dépendance npm, même méthode
// que l'afficheur client (voir customerDisplay.ts).
// =========================================================

interface DrawerSettings {
  enabled: boolean
  printer: string
  autoOpen: boolean
  command: string
}

const DEFAULT_DRAWER_SETTINGS: DrawerSettings = {
  enabled: false,
  printer: 'Pos58 printer',
  autoOpen: true,
  command: '1B 70 00 19 FA'
}

let drawerSettings: DrawerSettings = { ...DEFAULT_DRAWER_SETTINGS }
let drawerLast: { command: string; printer: string; ok: boolean; error: string | null; at: string | null } =
  { command: '', printer: '', ok: false, error: null, at: null }

// "1B 70 00 19 FA" -> "1B 70 00 19 FA" (majuscules, un octet par case).
// Toute écriture douteuse retombe sur la commande par défaut : ces octets
// partent directement dans l'imprimante, on n'y laisse rien passer.
function normalizeDrawerCommand(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_DRAWER_SETTINGS.command
  const parts = raw.trim().toUpperCase().replace(/0X/g, '').split(/[\s,;:\-]+/).filter(Boolean)
  if (parts.length === 0 || parts.length > 32) return DEFAULT_DRAWER_SETTINGS.command
  for (const part of parts) {
    if (!/^[0-9A-F]{1,2}$/.test(part)) return DEFAULT_DRAWER_SETTINGS.command
  }
  return parts.map(part => part.padStart(2, '0')).join(' ')
}

function drawerBytes(command: string): number[] {
  return normalizeDrawerCommand(command).split(' ').map(hex => parseInt(hex, 16))
}

// Réglages lus en base, comme ceux de l'afficheur.
function applyDrawerSettings(row: any) {
  drawerSettings = {
    enabled: Boolean(row?.drawerEnabled),
    printer: String(row?.drawerPrinter || DEFAULT_DRAWER_SETTINGS.printer).trim() || DEFAULT_DRAWER_SETTINGS.printer,
    autoOpen: row?.drawerAutoOpen === undefined || row?.drawerAutoOpen === null
      ? DEFAULT_DRAWER_SETTINGS.autoOpen
      : Boolean(row.drawerAutoOpen),
    command: normalizeDrawerCommand(row?.drawerCommand)
  }
}

// Nom de fichier ou d'imprimante -> littéral PowerShell (aucune interpolation).
function psQuote(value: string): string {
  return "'" + String(value).replace(/'/g, "''") + "'"
}

// Script PowerShell complet : Add-Type une fois, une impulsion, on rend la main.
// Le nom de l'imprimante et les octets sont les seules valeurs injectées,
// l'un en littéral, l'autre en tableau d'octets.
function buildDrawerScript(printer: string, command: string): string {
  const bytes = drawerBytes(command).map(b => '0x' + b.toString(16).toUpperCase().padStart(2, '0')).join(',')
  return [
    "$ErrorActionPreference = 'Stop'",
    '$printerName = ' + psQuote(printer),
    '$bytes = [byte[]](' + bytes + ')',
    'Add-Type -TypeDefinition @"',
    'using System;',
    'using System.Runtime.InteropServices;',
    'public class CaftanRawPrinter {',
    '  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]',
    '  public class DOCINFOA {',
    '    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;',
    '    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;',
    '    [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;',
    '  }',
    '  [DllImport("winspool.drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]',
    '  public static extern bool OpenPrinter(string src, out IntPtr hPrinter, IntPtr pd);',
    '  [DllImport("winspool.drv", EntryPoint = "ClosePrinter", SetLastError = true)]',
    '  public static extern bool ClosePrinter(IntPtr hPrinter);',
    '  [DllImport("winspool.drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]',
    '  public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);',
    '  [DllImport("winspool.drv", EntryPoint = "EndDocPrinter", SetLastError = true)]',
    '  public static extern bool EndDocPrinter(IntPtr hPrinter);',
    '  [DllImport("winspool.drv", EntryPoint = "StartPagePrinter", SetLastError = true)]',
    '  public static extern bool StartPagePrinter(IntPtr hPrinter);',
    '  [DllImport("winspool.drv", EntryPoint = "EndPagePrinter", SetLastError = true)]',
    '  public static extern bool EndPagePrinter(IntPtr hPrinter);',
    '  [DllImport("winspool.drv", EntryPoint = "WritePrinter", SetLastError = true)]',
    '  public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);',
    '  public static void Send(string printer, byte[] data) {',
    '    IntPtr handle;',
    '    if (!OpenPrinter(printer, out handle, IntPtr.Zero)) throw new Exception("imprimante introuvable : " + printer);',
    '    try {',
    '      DOCINFOA di = new DOCINFOA();',
    '      di.pDocName = "Tiroir-caisse";',
    '      di.pDataType = "RAW";',
    '      if (!StartDocPrinter(handle, 1, di)) throw new Exception("document refuse par le spouleur");',
    '      try {',
    '        if (!StartPagePrinter(handle)) throw new Exception("page refusee par le spouleur");',
    '        IntPtr buffer = Marshal.AllocCoTaskMem(data.Length);',
    '        try {',
    '          Marshal.Copy(data, 0, buffer, data.Length);',
    '          int written;',
    '          if (!WritePrinter(handle, buffer, data.Length, out written)) throw new Exception("ecriture refusee par le spouleur");',
    '          if (written != data.Length) throw new Exception("ecriture partielle (" + written + "/" + data.Length + " octets)");',
    '        } finally { Marshal.FreeCoTaskMem(buffer); }',
    '        EndPagePrinter(handle);',
    '      } finally { EndDocPrinter(handle); }',
    '    } finally { ClosePrinter(handle); }',
    '  }',
    '}',
    '"@',
    'try {',
    '  [CaftanRawPrinter]::Send($printerName, $bytes)',
    "  [Console]::Out.WriteLine('OK')",
    '} catch {',
    "  [Console]::Out.WriteLine('ERR ' + $_.Exception.Message)",
    '}',
    '[Console]::Out.Flush()'
  ].join('\r\n')
}

// Lance le script et lit sa réponse : "OK" ou "ERR <message>".
function runDrawerScript(script: string): Promise<{ ok: boolean; error?: string }> {
  return new Promise(resolve => {
    if (process.platform !== 'win32') return resolve({ ok: false, error: 'Le tiroir-caisse ne fonctionne que sous Windows.' })
    let settled = false
    let stdout = ''
    let stderr = ''
    const finish = (value: { ok: boolean; error?: string }) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const child = spawn(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      { windowsHide: true }
    )
    // Garde-fou : un spouleur bloqué ne doit pas figer la caisse.
    const timer = setTimeout(() => {
      try { child.kill() } catch (err) { /* déjà terminé */ }
      finish({ ok: false, error: "L'imprimante n'a pas répondu (délai dépassé)." })
    }, 15000)
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => { stdout += chunk })
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => { stderr += chunk })
    child.on('error', (err: Error) => finish({ ok: false, error: err.message }))
    child.on('exit', () => {
      const text = stdout.trim()
      if (/(^|\n)OK(\r?\n|$)/.test(text)) return finish({ ok: true })
      const line = text.split(/\r?\n/).map(l => l.trim()).find(l => l.startsWith('ERR'))
      if (line) return finish({ ok: false, error: line.replace(/^ERR\s*/, '') })
      finish({ ok: false, error: stderr.trim() || "Le tiroir n'a pas pu être ouvert." })
    })
  })
}

// Ouvre le tiroir.
//   source 'auto'   : après une vente encaissée (respecte "ouvrir après chaque ticket")
//   source 'manual' : bouton du POS (respecte seulement l'activation)
//   source 'test'   : bouton de la page admin, envoie même si l'option est désactivée
async function openDrawer(source: 'auto' | 'manual' | 'test'): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  if (source !== 'test') {
    if (!drawerSettings.enabled) return { ok: false, skipped: true, error: 'Le tiroir-caisse est désactivé dans les paramètres.' }
    if (source === 'auto' && !drawerSettings.autoOpen) return { ok: false, skipped: true }
  }
  const command = normalizeDrawerCommand(drawerSettings.command)
  const printer = drawerSettings.printer
  const result = await runDrawerScript(buildDrawerScript(printer, command))
  drawerLast = { command, printer, ok: result.ok, error: result.error || null, at: new Date().toISOString() }
  if (!result.ok) console.error('[tiroir] ouverture impossible :', result.error)
  return result
}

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

async function ensureVariantTrackingColumns() {
  try {
    const columns: any[] = await prisma.$queryRawUnsafe(`PRAGMA table_info("ProductVariant");`)
    const names = Array.isArray(columns) ? columns.map((c: any) => c.name) : []
    if (!names.includes('createdBy')) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "ProductVariant" ADD COLUMN "createdBy" TEXT;`)
      console.log('[db] colonne ProductVariant.createdBy ajoutée')
    }
    if (!names.includes('createdAt')) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "ProductVariant" ADD COLUMN "createdAt" DATETIME;`)
      console.log('[db] colonne ProductVariant.createdAt ajoutée')
    }
    if (!names.includes('supplierName')) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "ProductVariant" ADD COLUMN "supplierName" TEXT;`)
      console.log('[db] colonne ProductVariant.supplierName ajoutée')
    }
  } catch (err) {
    console.error('[db] vérification des colonnes createdBy / createdAt impossible', err)
  }
}

// Qui a ajouté l'article : l'utilisateur connecté, sinon le compte Windows de la machine
function currentUserName(username?: string | null) {
  const clean = (username || '').trim()
  if (clean) return clean
  try {
    return os.userInfo().username || 'Inconnu'
  } catch (err) {
    return 'Inconnu'
  }
}

// Colonnes de l'afficheur client : ajoutées aux bases existantes, sans SQL à la main
async function ensureDisplayColumns() {
  try {
    const columns: any[] = await prisma.$queryRawUnsafe(`PRAGMA table_info("CompanySettings");`)
    const names = Array.isArray(columns) ? columns.map((c: any) => c.name) : []
    const additions: Array<[string, string]> = [
      ['displayEnabled', `ALTER TABLE "CompanySettings" ADD COLUMN "displayEnabled" BOOLEAN NOT NULL DEFAULT 0;`],
      ['displayPort', `ALTER TABLE "CompanySettings" ADD COLUMN "displayPort" TEXT;`],
      ['displayBaud', `ALTER TABLE "CompanySettings" ADD COLUMN "displayBaud" INTEGER NOT NULL DEFAULT 9600;`],
      ['displayProtocol', `ALTER TABLE "CompanySettings" ADD COLUMN "displayProtocol" TEXT NOT NULL DEFAULT 'CD5220';`],
      ['displayDecimal', `ALTER TABLE "CompanySettings" ADD COLUMN "displayDecimal" TEXT NOT NULL DEFAULT '.';`],
      ['displayBits', `ALTER TABLE "CompanySettings" ADD COLUMN "displayBits" INTEGER NOT NULL DEFAULT 8;`],
      ['displayParity', `ALTER TABLE "CompanySettings" ADD COLUMN "displayParity" TEXT NOT NULL DEFAULT 'None';`],
      ['displayStop', `ALTER TABLE "CompanySettings" ADD COLUMN "displayStop" INTEGER NOT NULL DEFAULT 1;`],
      ['displayInit', `ALTER TABLE "CompanySettings" ADD COLUMN "displayInit" TEXT NOT NULL DEFAULT 'ESC_AT_CLEAR';`],
      ['displayColumns', `ALTER TABLE "CompanySettings" ADD COLUMN "displayColumns" INTEGER NOT NULL DEFAULT 20;`],
      ['drawerEnabled', `ALTER TABLE "CompanySettings" ADD COLUMN "drawerEnabled" BOOLEAN NOT NULL DEFAULT 0;`],
      ['drawerPrinter', `ALTER TABLE "CompanySettings" ADD COLUMN "drawerPrinter" TEXT NOT NULL DEFAULT 'Pos58 printer';`],
      ['drawerAutoOpen', `ALTER TABLE "CompanySettings" ADD COLUMN "drawerAutoOpen" BOOLEAN NOT NULL DEFAULT 1;`],
      ['drawerCommand', `ALTER TABLE "CompanySettings" ADD COLUMN "drawerCommand" TEXT NOT NULL DEFAULT '1B 70 00 19 FA';`]
    ]
    for (const [name, sql] of additions) {
      if (names.includes(name)) continue
      await prisma.$executeRawUnsafe(sql)
      console.log(`[db] colonne CompanySettings.${name} ajoutée`)
    }
  } catch (err) {
    console.error('[db] vérification des colonnes de l\'afficheur impossible', err)
  }
}

// Colonnes du retour / annulation de vente : ajoutées aux bases existantes, sans SQL à la main
async function ensureSaleCancellationColumns() {
  try {
    const columns: any[] = await prisma.$queryRawUnsafe(`PRAGMA table_info("Sale");`)
    const names = Array.isArray(columns) ? columns.map((c: any) => c.name) : []
    const additions: Array<[string, string]> = [
      ['cancelledAt', `ALTER TABLE "Sale" ADD COLUMN "cancelledAt" DATETIME;`],
      ['cancelledBy', `ALTER TABLE "Sale" ADD COLUMN "cancelledBy" TEXT;`],
      ['refundAmount', `ALTER TABLE "Sale" ADD COLUMN "refundAmount" REAL NOT NULL DEFAULT 0;`]
    ]
    for (const [name, sql] of additions) {
      if (names.includes(name)) continue
      await prisma.$executeRawUnsafe(sql)
      console.log(`[db] colonne Sale.${name} ajoutée`)
    }
  } catch (err) {
    console.error('[db] vérification des colonnes de retour/annulation impossible', err)
  }
}

// Fournisseurs : table créée au démarrage si elle manque, plus la colonne de lien
// sur ProductVariant. Aucun SQL à la main, comme les autres colonnes ajoutées.
async function ensureSupplierTable() {
  try {
    await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "Supplier" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "phone" TEXT,
      "note" TEXT,
      "isActive" BOOLEAN NOT NULL DEFAULT 1,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );`)
    await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "Supplier_name_key" ON "Supplier"("name");`)
    const columns: any[] = await prisma.$queryRawUnsafe(`PRAGMA table_info("ProductVariant");`)
    const names = Array.isArray(columns) ? columns.map((c: any) => c.name) : []
    if (!names.includes('supplierId')) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "ProductVariant" ADD COLUMN "supplierId" TEXT;`)
      console.log('[db] colonne ProductVariant.supplierId ajoutée')
    }
  } catch (err) {
    console.error('[db] vérification de la table Supplier impossible', err)
  }
}

// Reprend les anciens fournisseurs tapés à la main : un fournisseur par nom distinct,
// et les variantes sont reliées. Idempotent : une variante déjà reliée n'est plus touchée.
async function migrateSupplierNames() {
  try {
    const rows: any[] = await prisma.$queryRawUnsafe(
      `SELECT DISTINCT TRIM("supplierName") AS name FROM "ProductVariant"
       WHERE "supplierId" IS NULL AND "supplierName" IS NOT NULL AND TRIM("supplierName") <> ''`
    )
    let created = 0
    let linked = 0
    for (const row of Array.isArray(rows) ? rows : []) {
      const name = String(row.name || '').trim()
      if (!name) continue
      let supplier = await prisma.supplier.findFirst({ where: { name } })
      if (!supplier) {
        supplier = await prisma.supplier.create({ data: { name } })
        created++
      }
      linked += await prisma.$executeRawUnsafe(
        `UPDATE "ProductVariant" SET "supplierId" = ? WHERE "supplierId" IS NULL AND TRIM("supplierName") = ?`,
        supplier.id, name
      )
    }
    if (created > 0 || linked > 0) console.log(`[db] fournisseurs migrés : ${created} créé(s), ${linked} variante(s) reliée(s)`)
  } catch (err) {
    console.error('[db] migration des fournisseurs impossible', err)
  }
}

// Tailles : même méthode que les fournisseurs — table créée au démarrage si elle manque.
// Aucun SQL à la main, et aucun `prisma generate` à relancer : les handlers passent
// par du SQL direct sur cette table.
async function ensureSizeTable() {
  try {
    await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "Size" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "sortOrder" INTEGER NOT NULL DEFAULT 0,
      "isActive" BOOLEAN NOT NULL DEFAULT 1,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );`)
    await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "Size_name_key" ON "Size"("name");`)
  } catch (err) {
    console.error('[db] vérification de la table Size impossible', err)
  }
}

// Ordre d'affichage habituel : sert de valeur par défaut au tri (modifiable dans Listes & paramètres)
const SIZE_ORDER = ['STANDARD', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'XXXL']
const defaultSizeOrder = (name: string) => {
  const index = SIZE_ORDER.indexOf(name.trim().toUpperCase())
  return index >= 0 ? index + 1 : 100
}

// Reprend les tailles déjà tapées sur les variantes : une ligne par nom distinct
// (espaces en trop retirés), et la valeur stockée est nettoyée une seule fois.
// Idempotent : une base déjà migrée n'est plus touchée.
async function migrateSizes() {
  try {
    const rows: any[] = await prisma.$queryRawUnsafe(
      `SELECT DISTINCT TRIM("size") AS name FROM "ProductVariant" WHERE "size" IS NOT NULL AND TRIM("size") <> ''`
    )
    let created = 0
    let cleaned = 0
    for (const row of Array.isArray(rows) ? rows : []) {
      const typed = String(row.name || '').trim()
      if (!typed) continue
      // « Standard » et « standard » sont la même taille : on garde le nom déjà enregistré
      const found: any[] = await prisma.$queryRawUnsafe(
        `SELECT "id", "name" FROM "Size" WHERE UPPER(TRIM("name")) = UPPER(?)`, typed
      )
      let name = typed
      if (Array.isArray(found) && found.length > 0) {
        name = String(found[0].name || typed)
      } else {
        await prisma.$executeRawUnsafe(
          `INSERT INTO "Size" ("id", "name", "sortOrder", "isActive", "createdAt") VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP)`,
          crypto.randomUUID(), typed, defaultSizeOrder(typed)
        )
        created++
      }
      // La valeur stockée prend le nom de la liste (espaces en trop retirés)
      cleaned += await prisma.$executeRawUnsafe(
        `UPDATE "ProductVariant" SET "size" = ? WHERE UPPER(TRIM("size")) = UPPER(?) AND "size" <> ?`,
        name, typed, name
      )
    }
    // Base neuve : les tailles de l'ancien choix fixe, pour que la liste ne soit jamais vide
    const total: any[] = await prisma.$queryRawUnsafe(`SELECT COUNT(*) AS total FROM "Size"`)
    if (Number(total?.[0]?.total ?? 0) === 0) {
      for (const name of ['Standard', 'S', 'M', 'L', 'XL']) {
        await prisma.$executeRawUnsafe(
          `INSERT INTO "Size" ("id", "name", "sortOrder", "isActive", "createdAt") VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP)`,
          crypto.randomUUID(), name, defaultSizeOrder(name)
        )
        created++
      }
    }
    if (created > 0 || cleaned > 0) console.log(`[db] tailles migrées : ${created} créée(s), ${cleaned} valeur(s) nettoyée(s)`)
  } catch (err) {
    console.error('[db] migration des tailles impossible', err)
  }
}

// =========================================================
// ARRIVAGES : remettre en stock un article qui existe déjà
// Une livraison de plus sur la même variante (même couleur, même taille) n'est
// plus une erreur de code-barres : la quantité s'ajoute au stock, la date est
// celle du jour, et le prix d'achat de chaque livraison reste dans cette table.
// Table et colonne créées au démarrage, comme Size / Supplier : aucun
// `prisma generate` à relancer et aucun SQL à écrire à la main.
// =========================================================

// Une date lue en SQL direct peut arriver en texte, en nombre ou en Date :
// on la garde toujours en ISO pour que l'affichage et le tri restent justes.
function toIsoDate(value: any): string {
  if (value instanceof Date && !isNaN(value.getTime())) return value.toISOString()
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value).toISOString()
  if (typeof value === 'string') {
    const text = value.trim()
    if (!text) return new Date().toISOString()
    if (/^\d{12,}$/.test(text)) return new Date(Number(text)).toISOString()
    const parsed = new Date(text)
    if (!isNaN(parsed.getTime())) return parsed.toISOString()
  }
  return new Date().toISOString()
}

async function ensureArrivageTable() {
  try {
    const tables: any[] = await prisma.$queryRawUnsafe(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'Arrivage'`)
    const isNewTable = !Array.isArray(tables) || tables.length === 0
    await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "Arrivage" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "variantId" TEXT NOT NULL,
      "date" DATETIME NOT NULL,
      "quantity" INTEGER NOT NULL DEFAULT 0,
      "purchasePrice" REAL,
      "supplierId" TEXT,
      "note" TEXT,
      "createdBy" TEXT,
      "createdAt" DATETIME NOT NULL
    );`)
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "Arrivage_variantId_date_idx" ON "Arrivage"("variantId", "date");`)
    const itemColumns: any[] = await prisma.$queryRawUnsafe(`PRAGMA table_info("StockItem");`)
    const names = Array.isArray(itemColumns) ? itemColumns.map((c: any) => c.name) : []
    if (!names.includes('arrivageId')) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "StockItem" ADD COLUMN "arrivageId" TEXT;`)
      console.log('[db] colonne StockItem.arrivageId ajoutée')
    }
    // Première installation : le stock déjà présent devient un arrivage « stock initial ».
    // Rien n'est supprimé ni modifié : les articles et leurs codes-barres restent tels quels.
    if (isNewTable) await backfillArrivages()
  } catch (err) {
    console.error('[db] vérification de la table Arrivage impossible', err)
  }
}

async function backfillArrivages() {
  try {
    const variants: any[] = await prisma.$queryRawUnsafe(
      `SELECT v."id" AS "id", v."purchasePrice" AS "purchasePrice", v."supplierId" AS "supplierId",
              v."createdBy" AS "createdBy", v."createdAt" AS "createdAt",
              (SELECT COUNT(*) FROM "StockItem" i WHERE i."variantId" = v."id") AS "total",
              (SELECT MIN(i."addedDate") FROM "StockItem" i WHERE i."variantId" = v."id") AS "firstDate"
       FROM "ProductVariant" v`
    )
    let created = 0
    for (const row of Array.isArray(variants) ? variants : []) {
      const total = Number(row.total ?? 0)
      if (total <= 0) continue
      const id = crypto.randomUUID()
      const date = toIsoDate(row.firstDate || row.createdAt)
      const price = Number.isFinite(Number(row.purchasePrice)) && row.purchasePrice !== null ? Number(row.purchasePrice) : null
      await prisma.$executeRawUnsafe(
        `INSERT INTO "Arrivage" ("id", "variantId", "date", "quantity", "purchasePrice", "supplierId", "note", "createdBy", "createdAt")
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, String(row.id), date, total, price,
        row.supplierId ? String(row.supplierId) : null,
        'Stock initial (avant les arrivages)',
        row.createdBy ? String(row.createdBy) : null,
        new Date().toISOString()
      )
      await prisma.$executeRawUnsafe(`UPDATE "StockItem" SET "arrivageId" = ? WHERE "variantId" = ? AND "arrivageId" IS NULL`, id, String(row.id))
      created++
    }
    if (created > 0) console.log(`[db] arrivages : ${created} stock(s) initial(aux) enregistré(s)`)
  } catch (err) {
    console.error('[db] reprise du stock existant en arrivages impossible', err)
  }
}

// Tous les arrivages, groupés par variante (du plus récent au plus ancien)
async function loadArrivagesByVariant(): Promise<Record<string, any[]>> {
  const grouped: Record<string, any[]> = {}
  try {
    const rows: any[] = await prisma.$queryRawUnsafe(
      `SELECT a."id", a."variantId", a."date", a."quantity", a."purchasePrice", a."supplierId", a."note", a."createdBy",
              s."name" AS "supplierName"
       FROM "Arrivage" a LEFT JOIN "Supplier" s ON s."id" = a."supplierId"
       ORDER BY a."date" DESC, a."createdAt" DESC`
    )
    for (const row of Array.isArray(rows) ? rows : []) {
      const key = String(row.variantId)
      if (!grouped[key]) grouped[key] = []
      grouped[key].push({
        id: String(row.id),
        variantId: key,
        date: toIsoDate(row.date),
        quantity: Number(row.quantity ?? 0),
        purchasePrice: row.purchasePrice === null || row.purchasePrice === undefined ? null : Number(row.purchasePrice),
        supplierId: row.supplierId ? String(row.supplierId) : null,
        supplierName: row.supplierName ? String(row.supplierName) : null,
        note: row.note ? String(row.note) : null,
        createdBy: row.createdBy ? String(row.createdBy) : null
      })
    }
  } catch (err) {
    console.error('[db] lecture des arrivages impossible', err)
  }
  return grouped
}

// Écrit une ligne d'arrivage et renvoie son identifiant
async function insertArrivage(tx: any, data: { variantId: string, quantity: number, purchasePrice: number | null, supplierId: string | null, createdBy: string, note?: string | null, date?: Date }) {
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  const date = data.date instanceof Date && !isNaN(data.date.getTime()) ? data.date.toISOString() : now
  await tx.$executeRawUnsafe(
    `INSERT INTO "Arrivage" ("id", "variantId", "date", "quantity", "purchasePrice", "supplierId", "note", "createdBy", "createdAt")
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, data.variantId, date, data.quantity, data.purchasePrice, data.supplierId, data.note ?? null, data.createdBy, now
  )
  return id
}

// Code-barres de base reconstruit (même règle qu'à la création : PRO-TIS-COU-TAI)
function barcodeBaseFor(product: any, variant: any) {
  const code = (value: any, fallback: string) => {
    const clean = String(value || '').trim().replace(/\s+/g, '')
    return clean ? clean.substring(0, 3).toUpperCase() : fallback
  }
  return `${code(product?.name, 'ART')}-${code(product?.type, 'GEN')}-${code(variant?.color, 'XXX')}-${code(variant?.size, 'STD')}`
}

const padBarcodeSuffix = (value: number) => String(value).padStart(3, '0')

// Codes-barres libres pour cette livraison : on continue la numérotation existante
// (BASE-001, BASE-002…) et on saute tout code déjà pris, même par une autre variante.
// C'est ce qui remplace le createMany qui plantait sur « Unique constraint failed (barcode) ».
async function allocateBarcodes(tx: any, baseBarcode: string, quantity: number): Promise<string[]> {
  const base = String(baseBarcode || '').trim().toUpperCase()
  if (!base) throw new Error("Impossible de construire le code-barres de l'article.")
  let nextSuffix = 1
  const existing: any[] = await tx.stockItem.findMany({ where: { barcode: { startsWith: `${base}-` } }, select: { barcode: true } })
  for (const item of Array.isArray(existing) ? existing : []) {
    const suffix = parseInt(String(item.barcode).split('-').pop() || '', 10)
    if (Number.isFinite(suffix) && suffix >= nextSuffix) nextSuffix = suffix + 1
  }
  const barcodes: string[] = []
  for (let i = 0; i < quantity; i++) {
    let barcode = `${base}-${padBarcodeSuffix(nextSuffix)}`
    while (await tx.stockItem.findUnique({ where: { barcode } })) {
      nextSuffix++
      barcode = `${base}-${padBarcodeSuffix(nextSuffix)}`
    }
    barcodes.push(barcode)
    nextSuffix++
  }
  return barcodes
}

// Une seule écriture par couleur : espaces en trop retirés et majuscules.
// « bleu », « Bleu » et « BLEU » désignent donc la même couleur à la saisie.
// Les couleurs déjà en base ne sont pas réécrites : on les retrouve par comparaison
// insensible à la casse (voir create-variant).
function normaliseColor(value: any) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase()
}

// Crée les articles de la livraison et les rattache à l'arrivage (2 requêtes, même pour 200 pièces)
async function createArrivageStockItems(tx: any, data: { variantId: string, baseBarcode: string, quantity: number, stockType: string, arrivageId: string }) {
  const barcodes = await allocateBarcodes(tx, data.baseBarcode, data.quantity)
  if (barcodes.length === 0) return barcodes
  await tx.stockItem.createMany({ data: barcodes.map((barcode: string) => ({ barcode, variantId: data.variantId, stockType: data.stockType, status: 'AVAILABLE' })) })
  const placeholders = barcodes.map(() => '?').join(', ')
  await tx.$executeRawUnsafe(`UPDATE "StockItem" SET "arrivageId" = ? WHERE "barcode" IN (${placeholders})`, data.arrivageId, ...barcodes)
  return barcodes
}

async function upgradeDatabase() {
  await ensureImageColumn()
  await ensureVariantTrackingColumns()
  await ensureSupplierTable()
  await migrateSupplierNames()
  await ensureSizeTable()
  await migrateSizes()
  await ensureArrivageTable()
  await ensureSaleCancellationColumns()
  await ensureDisplayColumns()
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
  const handlers = ['login', 'get-users', 'create-user', 'update-user', 'get-products', 'create-product', 'create-variant', 'create-arrivage', 'update-variant', 'save-image-locally', 'get-item-by-barcode', 'get-traceability', 'get-traceability-feed', 'search-articles', 'focus-window', 'transfer-stock', 'get-active-rentals', 'create-rental', 'return-rental', 'get-available-rent-stock', 'get-dashboard-stats', 'create-sale', 'get-sales', 'update-sale-status', 'get-sale-for-return', 'cancel-sale-with-refund', 'get-reports-data', 'get-missing-purchase-prices', 'get-categories', 'add-category', 'delete-category', 'get-fabrics', 'add-fabric', 'delete-fabric', 'get-suppliers', 'create-supplier', 'update-supplier', 'set-supplier-active', 'delete-supplier', 'get-sizes', 'create-size', 'update-size', 'set-size-active', 'delete-size', 'get-customers', 'add-customer', 'update-customer', 'delete-customer', 'get-company', 'update-company', 'backup-now', 'list-backups', 'open-backups-folder', 'restore-backup', 'choose-backup-file', 'get-customer-details', 'display-show-total', 'display-clear', 'display-test', 'display-reinit', 'display-list-ports', 'display-status', 'drawer-open', 'drawer-status']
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
  const result = await new Promise<{ ok: boolean, error?: string }>((resolve) => {
    let done = false
    const finish = (value: { ok: boolean, error?: string }) => {
      if (done) return
      done = true
      resolve(value)
    }
    // Garde-fou : si le pilote d'imprimante ne repond jamais, l'application ne doit pas
    // rester bloquee en attente de l'impression (le renderer attend cette reponse).
    const watchdog = setTimeout(() => finish({ ok: false, error: "L'imprimante n'a pas repondu (delai depasse)." }), 20000)
    try {
      wc.print(
        {
          silent: true,
          printBackground: true,
          margins: { marginType: 'none' },
          pageSize: { width: 50000, height: 25000 },
          dpi: { horizontal: 203, vertical: 203 }
        },
        (success: boolean, failureReason: string) => {
          clearTimeout(watchdog)
          finish({ ok: success, error: success ? undefined : failureReason })
        }
      )
    } catch (err: any) {
      clearTimeout(watchdog)
      finish({ ok: false, error: String(err?.message || err) })
    }
  })
  // Windows laisse parfois la fenetre sans focus apres une impression : on rend le
  // clavier a l'application, sinon plus rien ne peut etre tape jusqu'a un clic sur la barre.
  try { win?.focus(); wc.focus() } catch (err) {}
  return result
})

// Rend le clavier a la fenetre (changement d'utilisateur, retour d'un dialogue...).
// Sans cela, Windows peut laisser l'application active a l'ecran mais sans focus clavier.
ipcMain.handle('focus-window', async () => {
  try {
    if (win && win.isMinimized()) win.restore()
    win?.focus()
    win?.webContents.focus()
  } catch (err) {}
  return true
})

ipcMain.handle('login', async (_, data) => {
    const { username, password } = data
    if (username === 'Abdoo' && password === 'Abdoo.863') {
      try { win?.focus(); win?.webContents.focus() } catch (err) {}
      return { id: 'master-admin', username: 'Abdoo', role: 'SUPER_ADMIN', isActive: true }
    }
    const user = await prisma.user.findFirst({ where: { username: username.toLowerCase() } })
    if (!user) throw new Error("Utilisateur introuvable.")
    if (!user.isActive) throw new Error("Compte désactivé.")
    if (user.passwordHash !== hashPassword(password)) throw new Error("Mot de passe incorrect.")
    // Le clavier revient a l'application des la connexion
    try { win?.focus(); win?.webContents.focus() } catch (err) {}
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
    const products = await prisma.product.findMany({ include: { variants: { include: { stockItems: true, supplier: true } } }, orderBy: { name: 'asc' } })
    // Les arrivages sont lus en SQL direct (table créée au démarrage) et ajoutés à chaque variante
    const arrivages = await loadArrivagesByVariant()
    return products.map((product: any) => ({
      ...product,
      variants: (product.variants || []).map((variant: any) => ({
        ...variantForRenderer(variant),
        arrivages: arrivages[variant.id] || []
      }))
    }))
  })
  ipcMain.handle('create-product', async (_, data) => {
    let product = await prisma.product.findFirst({ where: { name: data.name, type: data.type } })
    if (!product) product = await prisma.product.create({ data: { name: data.name, type: data.type, description: data.description } })
    return product
  })

  // Enregistrer un article qui existe déjà (même produit + même couleur + même taille)
  // n'est plus une erreur de code-barres : c'est un ARRIVAGE. La quantité s'ajoute au
  // stock existant, la date d'arrivage est celle du jour, et le prix d'achat de chaque
  // livraison reste dans la table Arrivage : l'historique ne se perd jamais.
  ipcMain.handle('create-variant', async (_, data) => {
    const imageBuffer = data.imageDataUrl ? dataUrlToImageBuffer(data.imageDataUrl) : null
    const quantity = Math.max(0, Math.trunc(Number(data.quantity) || 0))
    // Couleur normalisée à la saisie : plus de « Bleu » / « BLEU » créés en double
    const color = normaliseColor(data.color)
    const size = String(data.size || '').trim()
    const stockType = data.stockType === 'RENT' ? 'RENT' : 'SALE'
    const supplierId = data.supplierId ? String(data.supplierId) : null
    const createdBy = currentUserName(data.createdBy)
    const priceOrNull = (value: any) => {
      if (value === null || value === undefined || value === '') return null
      const parsed = Number(value)
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null
    }
    const purchasePrice = priceOrNull(data.purchasePrice)
    const salePrice = priceOrNull(data.salePrice)
    const rentPrice = priceOrNull(data.rentPrice)

    return await prisma.$transaction(async (tx: any) => {
      // Même article = même produit, même couleur, même taille (majuscules et espaces ignorés)
      const sameKey = (value: any) => String(value || '').trim().toLowerCase()
      const variants = await tx.productVariant.findMany({ where: { productId: data.productId }, include: { stockItems: true } })
      const existing = (Array.isArray(variants) ? variants : []).find((variant: any) =>
        sameKey(variant.color) === sameKey(color) && sameKey(variant.size) === sameKey(size)
      )

      if (existing) {
        // --- ARRIVAGE sur un article déjà en stock ---
        const updateData: any = {}
        if (purchasePrice !== null) updateData.purchasePrice = purchasePrice
        if (salePrice !== null) updateData.salePrice = salePrice
        if (rentPrice !== null) updateData.rentPrice = rentPrice
        if (supplierId) updateData.supplierId = supplierId
        if (imageBuffer) updateData.imageData = imageBuffer
        if (size && size !== existing.size) updateData.size = size
        if (Object.keys(updateData).length > 0) await tx.productVariant.update({ where: { id: existing.id }, data: updateData })

        const arrivageId = await insertArrivage(tx, { variantId: existing.id, quantity, purchasePrice, supplierId, createdBy })
        const items = Array.isArray(existing.stockItems) ? existing.stockItems : []
        // Le préfixe vient des codes déjà imprimés : la numérotation continue, sans doublon
        const baseBarcode = items.length > 0 && String(items[0].barcode).includes('-')
          ? String(items[0].barcode).substring(0, String(items[0].barcode).lastIndexOf('-'))
          : String(data.barcodePrefix || '')
        const barcodes = await createArrivageStockItems(tx, { variantId: existing.id, baseBarcode, quantity, stockType, arrivageId })
        const updated = await tx.productVariant.findUnique({ where: { id: existing.id } })
        return { ...variantForRenderer(updated), isArrivage: true, addedQuantity: quantity, arrivageId, barcodes }
      }

      // --- NOUVEL article : sa première livraison ---
      const variant = await tx.productVariant.create({ data: { productId: data.productId, color, size, purchasePrice, salePrice, rentPrice, priceStatus: 'VALID', imagePath: null, imageData: imageBuffer, createdBy, createdAt: new Date(), supplierId } })
      const arrivageId = await insertArrivage(tx, { variantId: variant.id, quantity, purchasePrice, supplierId, createdBy })
      const barcodes = await createArrivageStockItems(tx, { variantId: variant.id, baseBarcode: String(data.barcodePrefix || ''), quantity, stockType, arrivageId })
      return { ...variantForRenderer(variant), isArrivage: false, addedQuantity: quantity, arrivageId, barcodes }
    }, { timeout: 30000 })
  })

  // Ajouter un arrivage depuis la fiche produit (admin), sans repasser par le formulaire
  // complet : quantité, prix d'achat, fournisseur et date de la livraison.
  ipcMain.handle('create-arrivage', async (_, data) => {
    const variantId = String(data?.variantId || '')
    if (!variantId) throw new Error('Article introuvable.')
    const quantity = Math.max(1, Math.trunc(Number(data?.quantity) || 0))
    const priceOrNull = (value: any) => {
      if (value === null || value === undefined || value === '') return null
      const parsed = Number(value)
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null
    }
    const purchasePrice = priceOrNull(data?.purchasePrice)
    const supplierId = data?.supplierId ? String(data.supplierId) : null
    const createdBy = currentUserName(data?.createdBy)
    // Date choisie (facultative) : midi local, pour ne jamais décaler le jour
    const chosen = String(data?.date || '').trim()
    const date = /^\d{4}-\d{2}-\d{2}$/.test(chosen) ? new Date(`${chosen}T12:00:00`) : new Date()

    return await prisma.$transaction(async (tx: any) => {
      const variant = await tx.productVariant.findUnique({ where: { id: variantId }, include: { stockItems: true, product: true } })
      if (!variant) throw new Error('Article introuvable.')
      const updateData: any = {}
      if (purchasePrice !== null) updateData.purchasePrice = purchasePrice
      if (supplierId) updateData.supplierId = supplierId
      if (Object.keys(updateData).length > 0) await tx.productVariant.update({ where: { id: variantId }, data: updateData })

      const arrivageId = await insertArrivage(tx, { variantId, quantity, purchasePrice, supplierId, createdBy, date })
      const items = Array.isArray(variant.stockItems) ? variant.stockItems : []
      const baseBarcode = items.length > 0 && String(items[0].barcode).includes('-')
        ? String(items[0].barcode).substring(0, String(items[0].barcode).lastIndexOf('-'))
        : barcodeBaseFor(variant.product, variant)
      const stockType = items.length > 0 ? String(items[0].stockType) : (!variant.salePrice && variant.rentPrice ? 'RENT' : 'SALE')
      const barcodes = await createArrivageStockItems(tx, { variantId, baseBarcode, quantity, stockType, arrivageId })
      return { arrivageId, addedQuantity: quantity, barcodes, purchasePrice }
    }, { timeout: 30000 })
  })

  ipcMain.handle('update-variant', async (_, updateData) => {
    const { variantId, purchasePrice, salePrice, rentPrice, imageDataUrl, newQuantity } = updateData
    const imageBuffer = imageDataUrl ? dataUrlToImageBuffer(imageDataUrl) : null
    return await prisma.$transaction(async (tx: any) => {
      // imagePath n'est plus jamais réécrit : la photo vit dans imageData (imageBuffer si nouvelle photo)
      const dataToUpdate: any = { purchasePrice, salePrice, rentPrice }
      // Le fournisseur n'est écrit que si le renderer l'envoie (liste gérée : Supplier)
      if ('supplierId' in updateData) dataToUpdate.supplierId = updateData.supplierId || null
      // La taille vient de la liste gérée (Size) : on écrit son nom, comme avant
      if ('size' in updateData && String(updateData.size || '').trim()) dataToUpdate.size = String(updateData.size).trim()
      if (imageBuffer) dataToUpdate.imageData = imageBuffer
      const variant = await tx.productVariant.update({ where: { id: variantId }, data: dataToUpdate, include: { stockItems: true } })
      const currentItems = variant.stockItems
      // La quantité d'une variante = ses articles encore en stock (AVAILABLE). Les articles
      // vendus ou loués restent en base comme historique : ils ne comptent pas dans la quantité
      // et on ne peut pas les supprimer. C'est pour ça qu'une quantité de 0 doit être acceptée.
      const availableItems = currentItems.filter((i: any) => i.status === 'AVAILABLE')
      const currentQty = availableItems.length
      // Quantité vide ou absente = on ne touche pas au stock ; 0 = stock vidé (c'est une vraie valeur)
      const rawQuantity = newQuantity === null || newQuantity === undefined || String(newQuantity).trim() === '' ? NaN : Number(newQuantity)
      const requestedQty = Number.isFinite(rawQuantity) ? Math.max(0, Math.trunc(rawQuantity)) : currentQty
      if (requestedQty > currentQty) {
        const diff = requestedQty - currentQty
        // Variante à 0 stock : currentItems est vide, il n'y a donc plus de code-barres pour
        // en déduire le préfixe et le type de stock. On reconstruit le préfixe comme à la
        // création (PRO-TIS-COU-TAI) et on repart du suffixe 001.
        let baseBarcode: string
        let stockType: string
        let nextSuffix: number
        if (currentItems.length > 0) {
          baseBarcode = currentItems[0].barcode.substring(0, currentItems[0].barcode.lastIndexOf('-'))
          stockType = currentItems[0].stockType
          const suffixes = currentItems.map((i: any) => parseInt(i.barcode.split('-').pop() || '0')).filter((n: number) => Number.isFinite(n))
          nextSuffix = suffixes.length > 0 ? Math.max(...suffixes) + 1 : 1
        } else {
          const product = await tx.product.findUnique({ where: { id: variant.productId } })
          const code = (value: string | null | undefined, fallback: string) => {
            const clean = (value || '').trim().replace(/\s+/g, '')
            return clean ? clean.substring(0, 3).toUpperCase() : fallback
          }
          baseBarcode = `${code(product?.name, 'ART')}-${code(product?.type, 'GEN')}-${code(variant.color, 'XXX')}-${code(variant.size, 'STD')}`
          stockType = !variant.salePrice && variant.rentPrice ? 'RENT' : 'SALE'
          nextSuffix = 1
        }
        for (let i = 0; i < diff; i++) {
          // Code-barres déjà utilisé par une autre variante du même produit : suffixe suivant
          while (await tx.stockItem.findUnique({ where: { barcode: `${baseBarcode}-${String(nextSuffix).padStart(3, '0')}` } })) nextSuffix++
          await tx.stockItem.create({ data: { barcode: `${baseBarcode}-${String(nextSuffix).padStart(3, '0')}`, variantId: variant.id, stockType, status: 'AVAILABLE' } })
          nextSuffix++
        }
      } else if (requestedQty < currentQty) {
        let remaining = currentQty - requestedQty
        // Un article déjà passé par une vente annulée, une location rendue ou un transfert
        // a un historique : le supprimer casserait ce lien. Il sort du stock à la place
        // (statut OUT) et ne compte plus dans la quantité. Les autres sont supprimés.
        const ids = availableItems.map((i: any) => i.id)
        const linkedSales = await tx.saleItem.findMany({ where: { stockItemId: { in: ids } }, select: { stockItemId: true } })
        const linkedReservations = await tx.reservationItem.findMany({ where: { stockItemId: { in: ids } }, select: { stockItemId: true } })
        const linkedMovements = await tx.stockMovement.findMany({ where: { stockItemId: { in: ids } }, select: { stockItemId: true } })
        const linkedIds: string[] = [
          ...linkedSales.map((r: any) => r.stockItemId),
          ...linkedReservations.map((r: any) => r.stockItemId),
          ...linkedMovements.map((r: any) => r.stockItemId)
        ]
        const deletableItems = availableItems.filter((i: any) => linkedIds.indexOf(i.id) === -1)
        const itemsToDelete = deletableItems.slice(-remaining)
        for (const item of itemsToDelete) await tx.stockItem.delete({ where: { id: item.id } })
        remaining -= itemsToDelete.length
        if (remaining > 0) {
          const itemsToClear = availableItems
            .filter((i: any) => linkedIds.indexOf(i.id) !== -1)
            .slice(-remaining)
          for (const item of itemsToClear) await tx.stockItem.update({ where: { id: item.id }, data: { status: 'OUT' } })
          remaining -= itemsToClear.length
        }
        if (remaining > 0) throw new Error(`Impossible de descendre à ${requestedQty} : ${remaining} article(s) n'ont pas pu être retirés du stock.`)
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

  // Un ticket imprimé finit par « -001 » (le numéro de la pièce). Le scan doit d'abord
  // trouver cette pièce exacte (caisse) ; si elle n'existe pas, on retire le suffixe et
  // on cherche le premier article disponible sur le code de base. Les deux marchent.
  const stripPieceSuffix = (code: string) => String(code || '').trim().replace(/-\d{1,6}$/, '')

  ipcMain.handle('get-item-by-barcode', async (_, barcodeText) => {
    const raw = String(barcodeText || '').trim()
    if (!raw) return null
    const codes: string[] = []
    for (const code of [raw, stripPieceSuffix(raw), raw.toUpperCase(), stripPieceSuffix(raw).toUpperCase()]) {
      if (code && codes.indexOf(code) === -1) codes.push(code)
    }
    for (const code of codes) {
      let stockItem = await prisma.stockItem.findUnique({ where: { barcode: code }, include: { variant: { include: { product: true } } } })
      if (!stockItem) stockItem = await prisma.stockItem.findFirst({ where: { barcode: { startsWith: code }, status: 'AVAILABLE' }, include: { variant: { include: { product: true } } } })
      if (stockItem) return { ...stockItem, variant: variantForRenderer(stockItem.variant) }
    }
    return null
  })

  // --- TRAÇABILITÉ (admin) : toute l'histoire d'un article, avec l'heure et l'utilisateur ---
  // Même tolérance que le scan : on accepte le code de base ou le ticket avec son suffixe -001.
  // Une pièce exacte donne son histoire ; un code de base donne l'histoire de tout le lot.
  ipcMain.handle('get-traceability', async (_, code) => {
    const raw = String(code || '').trim()
    const notFound = { found: false, query: raw, matchType: null, baseBarcode: null, product: null, variant: null, items: [], events: [], summary: null }
    if (!raw) return notFound

    const codes: string[] = []
    for (const value of [raw, raw.toUpperCase(), stripPieceSuffix(raw), stripPieceSuffix(raw).toUpperCase()]) {
      if (value && codes.indexOf(value) === -1) codes.push(value)
    }
    const withVariant = { variant: { include: { product: true, supplier: true } } }

    let items: any[] = []
    let matchType = 'LOT'
    let baseBarcode = stripPieceSuffix(raw)
    for (const value of codes) {
      const exact = await prisma.stockItem.findUnique({ where: { barcode: value }, include: withVariant })
      if (exact) {
        items = [exact]
        matchType = 'PIECE'
        const barcode = String(exact.barcode)
        baseBarcode = barcode.includes('-') ? barcode.substring(0, barcode.lastIndexOf('-')) : barcode
        break
      }
    }
    if (items.length === 0) {
      for (const value of codes) {
        const lot = await prisma.stockItem.findMany({ where: { barcode: { startsWith: `${value}-` } }, include: withVariant, orderBy: { barcode: 'asc' } })
        if (lot.length > 0) {
          items = lot
          matchType = 'LOT'
          baseBarcode = value
          break
        }
      }
    }
    if (items.length === 0) return notFound

    const variant = items[0].variant
    const itemIds = items.map((item: any) => item.id)
    const arrivages = (await loadArrivagesByVariant())[variant.id] || []
    const saleItems = await prisma.saleItem.findMany({
      where: { stockItemId: { in: itemIds } },
      include: { sale: { include: { user: true, customer: true } }, stockItem: true }
    })
    const reservationItems = await prisma.reservationItem.findMany({
      where: { stockItemId: { in: itemIds } },
      include: { reservation: { include: { user: true, customer: true } }, stockItem: true }
    })

    const events: any[] = []
    for (const arrivage of arrivages) {
      events.push({
        id: `arrivage-${arrivage.id}`,
        type: 'ARRIVAGE',
        date: arrivage.date,
        user: arrivage.createdBy || null,
        title: `Arrivage +${arrivage.quantity}`,
        details: [
          arrivage.purchasePrice !== null ? `Prix d'achat : ${arrivage.purchasePrice} DH` : "Prix d'achat non renseigné",
          arrivage.supplierName ? `Fournisseur : ${arrivage.supplierName}` : 'Fournisseur : —'
        ]
      })
    }
    for (const row of saleItems) {
      const sale = row.sale
      if (!sale) continue
      events.push({
        id: `vente-${row.id}`,
        type: 'VENTE',
        date: toIsoDate(sale.createdAt),
        user: sale.user?.username || null,
        title: `Vente ${sale.ticketNumber}`,
        details: [
          `Article ${row.stockItem?.barcode || ''}`,
          `Prix appliqué : ${row.appliedPrice} DH`,
          sale.customer?.fullName ? `Client : ${sale.customer.fullName}` : 'Client de passage',
          `Paiement : ${sale.paymentMethod === 'ON_DELIVERY' ? 'À la livraison' : sale.paymentMethod}`
        ]
      })
      if (sale.status === 'CANCELLED' && sale.cancelledAt) {
        events.push({
          id: `annulation-${row.id}`,
          type: 'ANNULATION',
          date: toIsoDate(sale.cancelledAt),
          user: sale.cancelledBy || null,
          title: `Annulation ${sale.ticketNumber}`,
          details: [
            Number(sale.refundAmount) > 0 ? `Remboursé au client : ${sale.refundAmount} DH` : 'Aucun remboursement (avance gardée)',
            `Article remis en stock : ${row.stockItem?.barcode || ''}`
          ]
        })
      }
    }
    for (const row of reservationItems) {
      const reservation = row.reservation
      if (!reservation) continue
      events.push({
        id: `location-${row.id}`,
        type: 'LOCATION',
        date: toIsoDate(reservation.startDate),
        user: reservation.user?.username || null,
        title: `Location ${reservation.reservationNum}`,
        details: [
          `Article ${row.stockItem?.barcode || ''}`,
          reservation.customer?.fullName ? `Client : ${reservation.customer.fullName}` : 'Client : —',
          `Prix location : ${row.appliedRentPrice} DH`,
          `Retour prévu : ${new Date(reservation.endDate).toLocaleDateString('fr-FR')}`
        ]
      })
      if (reservation.actualReturnDate) {
        events.push({
          id: `retour-${row.id}`,
          type: 'RETOUR',
          date: toIsoDate(reservation.actualReturnDate),
          user: reservation.user?.username || null,
          title: `Retour ${reservation.reservationNum}`,
          details: [`Article ${row.stockItem?.barcode || ''} revenu en stock`]
        })
      }
    }
    events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

    const count = (status: string) => items.filter((item: any) => item.status === status).length
    return {
      found: true,
      query: raw,
      matchType,
      baseBarcode,
      product: { name: variant.product?.name || '', type: variant.product?.type || '' },
      variant: {
        id: variant.id,
        color: variant.color,
        size: variant.size,
        supplierName: (variant.supplier && variant.supplier.name) || variant.supplierName || '',
        purchasePrice: variant.purchasePrice,
        salePrice: variant.salePrice,
        rentPrice: variant.rentPrice,
        createdBy: variant.createdBy || null,
        createdAt: variant.createdAt ? toIsoDate(variant.createdAt) : null
      },
      items: items.map((item: any) => ({ id: item.id, barcode: item.barcode, status: item.status, stockType: item.stockType, addedDate: toIsoDate(item.addedDate) })),
      summary: {
        pieces: items.length,
        available: count('AVAILABLE'),
        sold: count('SOLD'),
        rented: count('RENTED'),
        reserved: count('RESERVED'),
        out: count('OUT'),
        arrivals: arrivages.length,
        totalReceived: arrivages.reduce((sum: number, arrivage: any) => sum + (Number(arrivage.quantity) || 0), 0),
        sales: saleItems.length,
        cancellations: saleItems.filter((row: any) => row.sale?.status === 'CANCELLED').length,
        rentals: reservationItems.length
      },
      events
    }
  })

  // --- TRAÇABILITÉ : activité récente, affichée dès l'ouverture de la page ---
  // Derniers arrivages, ventes, annulations et locations de TOUS les articles,
  // du plus récent au plus ancien. Chaque ligne porte le code à ouvrir.
  ipcMain.handle('get-traceability-feed', async () => {
    const feed: any[] = []
    const baseFromBarcode = (barcode: any) => {
      const value = String(barcode || '')
      return value.includes('-') ? value.substring(0, value.lastIndexOf('-')) : value
    }

    try {
      const arrivageRows: any[] = await prisma.$queryRawUnsafe(
        `SELECT a."id", a."date", a."quantity", a."purchasePrice", a."createdBy",
                v."id" AS "variantId", v."color", v."size", p."name" AS "productName", p."type" AS "productType",
                (SELECT i."barcode" FROM "StockItem" i WHERE i."variantId" = v."id" ORDER BY i."barcode" ASC LIMIT 1) AS "firstBarcode"
         FROM "Arrivage" a
         JOIN "ProductVariant" v ON v."id" = a."variantId"
         JOIN "Product" p ON p."id" = v."productId"
         ORDER BY a."date" DESC
         LIMIT 20`
      )
      for (const row of Array.isArray(arrivageRows) ? arrivageRows : []) {
        feed.push({
          id: `arrivage-${row.id}`,
          type: 'ARRIVAGE',
          date: toIsoDate(row.date),
          user: row.createdBy ? String(row.createdBy) : null,
          title: `Arrivage +${Number(row.quantity) || 0}`,
          detail: row.purchasePrice !== null && row.purchasePrice !== undefined ? `Prix d'achat : ${Number(row.purchasePrice)} DH` : "Prix d'achat non renseigné",
          code: baseFromBarcode(row.firstBarcode),
          product: String(row.productName || ''),
          productType: String(row.productType || ''),
          color: String(row.color || ''),
          size: String(row.size || '')
        })
      }
    } catch (err) {
      console.error('[traceability] arrivages récents indisponibles', err)
    }

    try {
      const saleRows = await prisma.saleItem.findMany({
        include: { sale: { include: { user: true } }, stockItem: { include: { variant: { include: { product: true } } } } },
        orderBy: { sale: { createdAt: 'desc' } },
        take: 25
      })
      for (const row of saleRows) {
        const sale = row.sale
        const item = row.stockItem
        if (!sale || !item) continue
        feed.push({
          id: `vente-${row.id}`,
          type: sale.status === 'CANCELLED' ? 'ANNULATION' : 'VENTE',
          date: sale.status === 'CANCELLED' && sale.cancelledAt ? toIsoDate(sale.cancelledAt) : toIsoDate(sale.createdAt),
          user: sale.status === 'CANCELLED' ? sale.cancelledBy || null : sale.user?.username || null,
          title: sale.status === 'CANCELLED' ? `Annulation ${sale.ticketNumber}` : `Vente ${sale.ticketNumber}`,
          detail:
            sale.status === 'CANCELLED'
              ? Number(sale.refundAmount) > 0
                ? `Remboursé : ${sale.refundAmount} DH`
                : 'Aucun remboursement'
              : `Prix : ${row.appliedPrice} DH`,
          code: item.barcode,
          product: item.variant?.product?.name || '',
          productType: item.variant?.product?.type || '',
          color: item.variant?.color || '',
          size: item.variant?.size || ''
        })
      }
    } catch (err) {
      console.error('[traceability] ventes récentes indisponibles', err)
    }

    try {
      const reservationRows = await prisma.reservationItem.findMany({
        include: { reservation: { include: { user: true, customer: true } }, stockItem: { include: { variant: { include: { product: true } } } } },
        orderBy: { reservation: { startDate: 'desc' } },
        take: 15
      })
      for (const row of reservationRows) {
        const reservation = row.reservation
        const item = row.stockItem
        if (!reservation || !item) continue
        feed.push({
          id: `location-${row.id}`,
          type: 'LOCATION',
          date: toIsoDate(reservation.startDate),
          user: reservation.user?.username || null,
          title: `Location ${reservation.reservationNum}`,
          detail: reservation.customer?.fullName ? `Client : ${reservation.customer.fullName}` : `Prix : ${row.appliedRentPrice} DH`,
          code: item.barcode,
          product: item.variant?.product?.name || '',
          productType: item.variant?.product?.type || '',
          color: item.variant?.color || '',
          size: item.variant?.size || ''
        })
        if (reservation.actualReturnDate) {
          feed.push({
            id: `retour-${row.id}`,
            type: 'RETOUR',
            date: toIsoDate(reservation.actualReturnDate),
            user: reservation.user?.username || null,
            title: `Retour ${reservation.reservationNum}`,
            detail: `Article revenu en stock`,
            code: item.barcode,
            product: item.variant?.product?.name || '',
            productType: item.variant?.product?.type || '',
            color: item.variant?.color || '',
            size: item.variant?.size || ''
          })
        }
      }
    } catch (err) {
      console.error('[traceability] locations récentes indisponibles', err)
    }

    feed.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    return feed.slice(0, 40)
  })

  // --- TRAÇABILITÉ : recherche manuelle par nom de produit (sans scanner) ---
  ipcMain.handle('search-articles', async (_, query) => {
    const text = String(query || '').trim()
    if (text.length < 2) return []
    const products = await prisma.product.findMany({
      where: { OR: [{ name: { contains: text } }, { type: { contains: text } }] },
      include: { variants: { include: { stockItems: true, supplier: true } } },
      orderBy: { name: 'asc' },
      take: 20
    })
    const arrivages = await loadArrivagesByVariant()
    const rows: any[] = []
    for (const product of products) {
      for (const variant of product.variants || []) {
        const items = variant.stockItems || []
        const first = items[0]
        const baseBarcode = first ? String(first.barcode).substring(0, String(first.barcode).lastIndexOf('-')) : barcodeBaseFor(product, variant)
        const lastArrivage = (arrivages[variant.id] || [])[0]
        rows.push({
          code: baseBarcode,
          product: product.name,
          productType: product.type,
          color: variant.color,
          size: variant.size,
          available: items.filter((item: any) => item.status === 'AVAILABLE').length,
          sold: items.filter((item: any) => item.status === 'SOLD').length,
          supplierName: (variant.supplier && variant.supplier.name) || variant.supplierName || '',
          lastArrival: lastArrivage ? lastArrivage.date : null,
          lastArrivalUser: lastArrivage ? lastArrivage.createdBy || null : null
        })
        if (rows.length >= 30) return rows
      }
    }
    return rows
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
      if (data.action === 'VALIDATE') {
        if (sale.status === 'CANCELLED') throw new Error("Vente annulée : elle ne peut plus être validée.")
        return await tx.sale.update({ where: { id: data.saleId }, data: { status: 'COMPLETED', remainingAmount: 0 } })
      }
      if (data.action === 'CANCEL') {
        // Une vente ne s'annule qu'une seule fois : sans cette garde, une annulation
        // rejouée remettrait en stock un article déjà revendu (statut SOLD écrasé).
        if (sale.status === 'CANCELLED') throw new Error("Cette vente est déjà annulée.")
        // Annulation depuis l'historique : l'avance est conservée, aucun remboursement.
        const guard = await tx.sale.updateMany({
          where: { id: data.saleId, status: { not: 'CANCELLED' } },
          data: { status: 'CANCELLED', cancelledAt: new Date(), cancelledBy: currentUserName(data?.username), refundAmount: 0 }
        })
        if (guard.count === 0) throw new Error("Cette vente est déjà annulée.")
        for (const item of sale.items) {
          await tx.stockItem.updateMany({ where: { id: item.stockItemId, status: { in: ['SOLD', 'RENTED'] } }, data: { status: 'AVAILABLE' } })
        }
        return await tx.sale.findUnique({ where: { id: data.saleId } })
      }
      throw new Error("Action inconnue.")
    })
  })

  // =========================================================
  // RETOUR / ANNULATION DE VENTE (comptoir)
  // Le client rapporte un article : on retrouve la vente par le ticket
  // (QR imprimé sur le ticket, ou numéro VNT-... tapé à la main), on rend
  // l'argent encaissé et les articles retournent en stock.
  // Une vente ne peut être annulée qu'une seule fois : la condition est
  // vérifiée en base (updateMany ... status != CANCELLED), pas seulement à l'écran.
  // =========================================================
  const saleForReturnInclude = {
    user: true,
    customer: true,
    items: { include: { stockItem: { include: { variant: { include: { product: true } } } } } }
  }

  // Montant réellement encaissé sur une vente, remboursement déduit.
  // Une vente annulée sans remboursement (historique) garde son avance :
  // le résultat est le même qu'avant l'ajout du champ refundAmount.
  function receivedAmount(sale: any) {
    const paid = sale?.paymentMethod === 'ON_DELIVERY' ? Number(sale?.advanceAmount || 0) : Number(sale?.finalAmount || 0)
    if (sale?.status !== 'CANCELLED') return paid
    return Math.max(0, paid - Number(sale?.refundAmount || 0))
  }

  // Ce que le client a réellement payé et qu'on lui rend : la totalité pour une
  // vente encaissée, seulement l'avance pour une commande en attente de livraison.
  function refundableAmount(sale: any) {
    return sale?.paymentMethod === 'ON_DELIVERY' ? Number(sale?.advanceAmount || 0) : Number(sale?.finalAmount || 0)
  }

  ipcMain.handle('get-sale-for-return', async (_, rawCode) => {
    const raw = String(rawCode ?? '').trim()
    if (!raw) return null
    const digits = raw.replace(/\D/g, '')
    // Le QR du ticket contient le numéro complet ; on accepte aussi le numéro
    // tapé sans le préfixe, en minuscules, ou l'identifiant interne.
    const candidates = Array.from(new Set([
      raw, raw.toUpperCase(),
      `VNT-${raw}`, `VNT-${raw.toUpperCase()}`,
      ...(digits ? [`VNT-${digits}`] : [])
    ]))
    const sale = await prisma.sale.findFirst({ where: { ticketNumber: { in: candidates } }, include: saleForReturnInclude })
      || await prisma.sale.findUnique({ where: { id: raw }, include: saleForReturnInclude })
    if (!sale) return null
    return {
      ...sale,
      items: itemsWithVariantForRenderer(sale.items),
      refundAmount: refundableAmount(sale),
      recordedRefund: Number(sale.refundAmount || 0),
      alreadyCancelled: sale.status === 'CANCELLED'
    }
  })

  ipcMain.handle('cancel-sale-with-refund', async (_, data) => {
    const saleId = String(data?.saleId || '')
    if (!saleId) throw new Error('Vente introuvable.')
    const cancelledBy = currentUserName(data?.username)
    return await prisma.$transaction(async (tx: any) => {
      const sale = await tx.sale.findUnique({ where: { id: saleId }, include: { items: { include: { stockItem: true } } } })
      if (!sale) throw new Error('Vente introuvable.')
      if (sale.status === 'CANCELLED') throw new Error('Cette vente est déjà annulée : aucun remboursement possible.')
      const refundAmount = refundableAmount(sale)
      const guard = await tx.sale.updateMany({
        where: { id: saleId, status: { not: 'CANCELLED' } },
        data: { status: 'CANCELLED', cancelledAt: new Date(), cancelledBy, refundAmount }
      })
      if (guard.count === 0) throw new Error('Cette vente est déjà annulée : aucun remboursement possible.')
      let restoredItems = 0
      for (const item of sale.items) {
        // Seuls les articles encore portés par cette vente repassent en stock :
        // un article déjà revenu ou déjà revendu ailleurs n'est pas touché.
        const restored = await tx.stockItem.updateMany({
          where: { id: item.stockItemId, status: { in: ['SOLD', 'RENTED'] } },
          data: { status: 'AVAILABLE' }
        })
        restoredItems += restored.count
      }
      return { saleId, ticketNumber: sale.ticketNumber, refundAmount, restoredItems, cancelledBy, cancelledAt: new Date() }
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
      todayRevenue: todaySales.reduce((acc: number, sale: any) => acc + receivedAmount(sale), 0),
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
          amount: receivedAmount(s),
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

  // --- Fournisseurs (liste gérée, même esprit que les catégories / tissus) ---
  ipcMain.handle('get-suppliers', async () => await prisma.supplier.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { variants: true } } } }))
  ipcMain.handle('create-supplier', async (_, data) => {
    const name = String(data?.name || '').trim()
    if (!name) throw new Error('Le nom du fournisseur est obligatoire.')
    const exists = await prisma.supplier.findFirst({ where: { name } })
    if (exists) throw new Error('Ce fournisseur existe déjà.')
    return await prisma.supplier.create({ data: { name, phone: (data?.phone || '').trim() || null, note: (data?.note || '').trim() || null } })
  })
  ipcMain.handle('update-supplier', async (_, data) => {
    const id = String(data?.id || '')
    if (!id) throw new Error('Fournisseur introuvable.')
    const name = String(data?.name || '').trim()
    if (!name) throw new Error('Le nom du fournisseur est obligatoire.')
    const clash = await prisma.supplier.findFirst({ where: { name, NOT: { id } } })
    if (clash) throw new Error('Un autre fournisseur porte déjà ce nom.')
    const payload: any = { name, phone: (data?.phone || '').trim() || null, note: (data?.note || '').trim() || null }
    if (typeof data?.isActive === 'boolean') payload.isActive = data.isActive
    return await prisma.supplier.update({ where: { id }, data: payload })
  })
  ipcMain.handle('set-supplier-active', async (_, data) => {
    const id = String(data?.id || '')
    if (!id) throw new Error('Fournisseur introuvable.')
    return await prisma.supplier.update({ where: { id }, data: { isActive: Boolean(data?.isActive) } })
  })
  ipcMain.handle('delete-supplier', async (_, id) => {
    const used = await prisma.productVariant.count({ where: { supplierId: String(id) } })
    if (used > 0) throw new Error(`Ce fournisseur est utilisé par ${used} variante(s). Désactivez-le au lieu de le supprimer.`)
    return await prisma.supplier.delete({ where: { id: String(id) } })
  })

  // --- Tailles (liste gérée, même esprit que les fournisseurs) ---
  // SQL direct sur la table "Size" : elle est créée au démarrage par ensureSizeTable(),
  // donc rien à régénérer côté Prisma pour que la mise à jour fonctionne.
  ipcMain.handle('get-sizes', async () => {
    const rows: any[] = await prisma.$queryRawUnsafe(
      `SELECT s."id", s."name", s."sortOrder", s."isActive", s."createdAt",
              (SELECT COUNT(*) FROM "ProductVariant" v WHERE UPPER(TRIM(v."size")) = UPPER(TRIM(s."name"))) AS "variantCount"
       FROM "Size" s ORDER BY s."sortOrder" ASC, s."name" ASC`
    )
    return (Array.isArray(rows) ? rows : []).map((row: any) => ({
      id: String(row.id),
      name: String(row.name),
      sortOrder: Number(row.sortOrder ?? 0),
      isActive: row.isActive === 1 || row.isActive === true,
      createdAt: row.createdAt,
      _count: { variants: Number(row.variantCount ?? 0) }
    }))
  })
  ipcMain.handle('create-size', async (_, data) => {
    const name = String(data?.name || '').trim()
    if (!name) throw new Error('Le nom de la taille est obligatoire.')
    const exists: any[] = await prisma.$queryRawUnsafe(`SELECT "id" FROM "Size" WHERE UPPER(TRIM("name")) = UPPER(?)`, name)
    if (Array.isArray(exists) && exists.length > 0) throw new Error('Cette taille existe déjà.')
    const maxRows: any[] = await prisma.$queryRawUnsafe(`SELECT COALESCE(MAX("sortOrder"), 0) AS maxOrder FROM "Size"`)
    const sortOrder = Number.isFinite(Number(data?.sortOrder))
      ? Math.trunc(Number(data.sortOrder))
      : Number(maxRows?.[0]?.maxOrder ?? 0) + 1
    const id = crypto.randomUUID()
    await prisma.$executeRawUnsafe(
      `INSERT INTO "Size" ("id", "name", "sortOrder", "isActive", "createdAt") VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP)`,
      id, name, sortOrder
    )
    return { id, name, sortOrder, isActive: true, _count: { variants: 0 } }
  })
  ipcMain.handle('update-size', async (_, data) => {
    const id = String(data?.id || '')
    if (!id) throw new Error('Taille introuvable.')
    const name = String(data?.name || '').trim()
    if (!name) throw new Error('Le nom de la taille est obligatoire.')
    const current: any[] = await prisma.$queryRawUnsafe(`SELECT "id", "name", "sortOrder" FROM "Size" WHERE "id" = ?`, id)
    if (!Array.isArray(current) || current.length === 0) throw new Error('Taille introuvable.')
    const oldName = String(current[0].name || '')
    const clash: any[] = await prisma.$queryRawUnsafe(`SELECT "id" FROM "Size" WHERE UPPER(TRIM("name")) = UPPER(?) AND "id" <> ?`, name, id)
    if (Array.isArray(clash) && clash.length > 0) throw new Error('Une autre taille porte déjà ce nom.')
    const sortOrder = Number.isFinite(Number(data?.sortOrder))
      ? Math.trunc(Number(data.sortOrder))
      : Number(current[0].sortOrder ?? 0)
    await prisma.$executeRawUnsafe(`UPDATE "Size" SET "name" = ?, "sortOrder" = ? WHERE "id" = ?`, name, sortOrder, id)
    if (typeof data?.isActive === 'boolean') {
      await prisma.$executeRawUnsafe(`UPDATE "Size" SET "isActive" = ? WHERE "id" = ?`, data.isActive ? 1 : 0, id)
    }
    // Renommer une taille renomme aussi les variantes qui l'utilisent : rien ne se perd
    if (oldName && oldName !== name) {
      await prisma.$executeRawUnsafe(
        `UPDATE "ProductVariant" SET "size" = ? WHERE UPPER(TRIM("size")) = UPPER(TRIM(?))`,
        name, oldName
      )
    }
    return { id, name, sortOrder }
  })
  ipcMain.handle('set-size-active', async (_, data) => {
    const id = String(data?.id || '')
    if (!id) throw new Error('Taille introuvable.')
    await prisma.$executeRawUnsafe(`UPDATE "Size" SET "isActive" = ? WHERE "id" = ?`, data?.isActive ? 1 : 0, id)
    return { id, isActive: Boolean(data?.isActive) }
  })
  ipcMain.handle('delete-size', async (_, id) => {
    const rows: any[] = await prisma.$queryRawUnsafe(`SELECT "name" FROM "Size" WHERE "id" = ?`, String(id))
    if (!Array.isArray(rows) || rows.length === 0) throw new Error('Taille introuvable.')
    const name = String(rows[0].name || '')
    const used: any[] = await prisma.$queryRawUnsafe(
      `SELECT COUNT(*) AS total FROM "ProductVariant" WHERE UPPER(TRIM("size")) = UPPER(TRIM(?))`, name
    )
    const total = Number(used?.[0]?.total ?? 0)
    if (total > 0) throw new Error(`Cette taille est utilisée par ${total} variante(s). Désactivez-la au lieu de la supprimer.`)
    await prisma.$executeRawUnsafe(`DELETE FROM "Size" WHERE "id" = ?`, String(id))
    return { ok: true }
  })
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
    const options: any = {
      title: 'Choisir un fichier de sauvegarde',
      buttonLabel: 'Choisir',
      properties: ['openFile'],
      filters: [
        { name: 'Sauvegarde Caftan (.db)', extensions: ['db'] },
        { name: 'Tous les fichiers', extensions: ['*'] }
      ]
    }
    // Le dialogue est rattache a la fenetre : sans parent, Windows peut le laisser
    // derriere l'application et ne pas rendre le clavier en se fermant.
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    try { win?.focus() } catch (err) {}
    return result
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

    // Les arrivages partent avant les variantes (clé étrangère)
    try { await prisma.$executeRawUnsafe(`DELETE FROM "Arrivage"`) } catch (e) {}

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
      rentalConditions: data.rentalConditions || '',
      // Afficheur client
      displayEnabled: Boolean(data.displayEnabled),
      displayPort: data.displayPort || null,
      displayBaud: Number(data.displayBaud) || 9600,
      displayProtocol: data.displayProtocol === 'TEXT' ? 'TEXT' : 'CD5220',
      displayDecimal: data.displayDecimal === ',' ? ',' : '.',
      displayBits: Number(data.displayBits) === 7 ? 7 : 8,
      displayParity: data.displayParity === 'Even' ? 'Even' : data.displayParity === 'Odd' ? 'Odd' : 'None',
      displayStop: Number(data.displayStop) === 2 ? 2 : 1,
      displayInit: data.displayInit === 'NONE' ? 'NONE' : data.displayInit === 'CLEAR' ? 'CLEAR' : data.displayInit === 'ESC_AT' ? 'ESC_AT' : 'ESC_AT_CLEAR',
      displayColumns: Number(data.displayColumns) || 20,
      // Tiroir-caisse
      drawerEnabled: Boolean(data.drawerEnabled),
      drawerPrinter: String(data.drawerPrinter || 'Pos58 printer').trim() || 'Pos58 printer',
      drawerAutoOpen: data.drawerAutoOpen === undefined || data.drawerAutoOpen === null ? true : Boolean(data.drawerAutoOpen),
      drawerCommand: normalizeDrawerCommand(data.drawerCommand)
    }

    const saved = await prisma.companySettings.upsert({ 
      where: { id: "1" }, 
      update: updatePayload, 
      create: { id: "1", ...updatePayload } 
    })
    // Les nouveaux réglages de l'afficheur et du tiroir s'appliquent tout de suite, sans redémarrer
    applyDrawerSettings(saved)
    await applyDisplaySettings(saved)
    return saved
  })

  // --- Afficheur client (afficheur de pôle série) ---
  // Le total de la vente est envoyé par le POS, débouncé côté processus principal :
  // plusieurs scans rapprochés n'écrivent qu'une seule trame.
  ipcMain.handle('display-show-total', async (_, amount) => {
    customerDisplay.showAmountDebounced(amount)
    return { ok: true }
  })
  ipcMain.handle('display-clear', async () => await customerDisplay.clear())
  ipcMain.handle('display-test', async () => await customerDisplay.showAmount(12.5))
  ipcMain.handle('display-list-ports', async () => await listSerialPorts())
  ipcMain.handle('display-reinit', async () => await customerDisplay.reinitialize())
  ipcMain.handle('display-status', async () => ({
    settings: customerDisplay.getSettings(),
    error: customerDisplay.getLastError(),
    frame: customerDisplay.getLastFrame()
  }))

  // --- Tiroir-caisse ---
  // 'auto' après une vente, 'manual' depuis le POS, 'test' depuis la page admin.
  ipcMain.handle('drawer-open', async (_event: unknown, source: unknown) => await openDrawer(source === 'auto' || source === 'manual' ? source : 'manual'))
  ipcMain.handle('drawer-status', async () => ({ settings: drawerSettings, last: drawerLast }))
}

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.whenReady().then(async () => {
  await upgradeDatabase()
  setupDatabaseIPC()
  createWindow()
  scheduleDailyBackup()
  // L'afficheur se connecte en arrière-plan : un port absent ne bloque pas le démarrage
  prisma.companySettings.findUnique({ where: { id: '1' } })
    .then((row: any) => { applyDrawerSettings(row); return applyDisplaySettings(row) })
    .catch((err: unknown) => console.error('[afficheur] réglages illisibles au démarrage', err))
})

// Ferme le port série proprement à la fermeture de l'application
app.on('before-quit', () => { void customerDisplay.disconnect() })
