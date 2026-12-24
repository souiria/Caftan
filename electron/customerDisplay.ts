// =========================================================
// AFFICHEUR CLIENT (afficheur de pôle / pole display série)
//
// Module Node pur : aucun import d'Electron, donc testable hors
// de l'application (voir test/customerDisplay.test.ts).
//
// L'écriture série passe par PowerShell et System.IO.Ports.SerialPort,
// pas par le module natif `serialport` : celui-ci devrait être recompilé
// pour la version d'Electron utilisée (electron-rebuild), ce qui casse à
// chaque mise à jour d'Electron et ajoute un binaire natif à l'installeur.
// SerialPort est déjà présent dans .NET, sur toutes les machines Windows.
//
// Le port est ouvert UNE fois : un petit hôte PowerShell reste vivant et
// reçoit les octets à écrire sur son entrée standard (une ligne = une
// trame, en hexadécimal). Ouvrir/fermer le port à chaque prix coûterait
// près d'une seconde et bloquerait l'afficheur entre deux ventes.
//
// RÉGLAGES MATÉRIEL (v2) : beaucoup d'afficheurs ne sont pas en 9600 8N1
// ni en CD5220. Les bits de données, la parité, les bits d'arrêt, la trame
// d'initialisation et la largeur de l'écran sont donc réglables depuis la
// page Société, sans toucher au code. Une trame d'initialisation est
// maintenant envoyée à CHAQUE ouverture du port (avant, seul le mode
// CD5220 envoyait ESC @, et le mode texte n'envoyait rien du tout : un
// afficheur qui attend ESC @ restait alors sur son écran d'allumage,
// c'est-à-dire tous les segments allumés, "88888888").
// =========================================================

import { spawn, execFile, type ChildProcessWithoutNullStreams } from 'node:child_process'

export type DisplayProtocol = 'CD5220' | 'TEXT'
export type DisplayParity = 'None' | 'Even' | 'Odd'
// Trame envoyée à l'ouverture du port :
//   ESC_AT_CLEAR : 1B 40 puis 0C  (le plus sûr : réveille puis efface)
//   ESC_AT       : 1B 40 seul
//   CLEAR        : 0C seul
//   NONE         : rien
export type DisplayInit = 'ESC_AT_CLEAR' | 'ESC_AT' | 'CLEAR' | 'NONE'

export interface CustomerDisplaySettings {
  enabled: boolean
  port: string
  baudRate: number
  dataBits: 7 | 8
  parity: DisplayParity
  stopBits: 1 | 2
  protocol: DisplayProtocol
  init: DisplayInit
  decimalSeparator: '.' | ','
  columns: number
}

export const DEFAULT_DISPLAY_SETTINGS: CustomerDisplaySettings = {
  enabled: false,
  port: '',
  baudRate: 9600,
  dataBits: 8,
  parity: 'None',
  stopBits: 1,
  protocol: 'CD5220',
  init: 'ESC_AT_CLEAR',
  decimalSeparator: '.',
  columns: 20
}

export const ALLOWED_BAUD_RATES = [2400, 4800, 9600, 19200, 38400, 57600, 115200]
export const ALLOWED_COLUMNS = [8, 16, 20]

// ---------------------------------------------------------
// 0. Normalisation des réglages (tout ce qui vient de la base ou de l'UI)
// ---------------------------------------------------------

export function normalizeBaudRate(value: unknown, fallback = 9600): number {
  const number = Number(value)
  return ALLOWED_BAUD_RATES.includes(number) ? number : fallback
}

export function normalizeDataBits(value: unknown): 7 | 8 {
  return Number(value) === 7 ? 7 : 8
}

export function normalizeParity(value: unknown): DisplayParity {
  return value === 'Even' || value === 'Odd' ? value : 'None'
}

export function normalizeStopBits(value: unknown): 1 | 2 {
  return Number(value) === 2 ? 2 : 1
}

export function normalizeInit(value: unknown): DisplayInit {
  if (value === 'NONE' || value === 'CLEAR' || value === 'ESC_AT') return value
  return 'ESC_AT_CLEAR'
}

export function normalizeColumns(value: unknown): number {
  const number = Number(value)
  if (!Number.isInteger(number) || number < 1) return 20
  return Math.min(40, number)
}

// Un port COM Windows valide : COM1 ... COM256, éventuellement \\.\COM10.
// Tout le reste est refusé : le nom est injecté dans le script PowerShell.
export function normalizePortName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const value = raw.trim().toUpperCase().replace(/^\\\\\.\\/, '')
  const match = /^COM(\d{1,3})$/.exec(value)
  if (!match) return null
  const number = Number(match[1])
  if (!Number.isInteger(number) || number < 1 || number > 256) return null
  return `COM${number}`
}

// ---------------------------------------------------------
// 1. Trames (partie pure, testée)
// ---------------------------------------------------------

// Montant affiché : 2 décimales, jamais négatif, jamais NaN.
// 12.5 -> "12.50" ; 12.5 avec séparateur "," -> "12,50"
export function formatAmount(value: unknown, decimalSeparator: '.' | ',' = '.'): string {
  const number = typeof value === 'number' ? value : Number(value)
  const safe = Number.isFinite(number) ? Math.max(0, number) : 0
  const text = safe.toFixed(2)
  return decimalSeparator === ',' ? text.replace('.', ',') : text
}

// Le texte est cadré à droite sur la largeur de l'écran (les afficheurs
// 7 segments ignorent les espaces, les VFD alignent le prix).
// columns = 8 pour un afficheur 8 chiffres : on n'envoie alors que les
// caractères que l'écran peut réellement montrer.
export function padForDisplay(text: string, columns = 20): string {
  const width = normalizeColumns(columns)
  const clean = text.replace(/[\r\n]/g, ' ')
  if (clean.length >= width) return clean.slice(0, width)
  return ' '.repeat(width - clean.length) + clean
}

// Séquence d'initialisation, envoyée à chaque ouverture du port.
// CD5220 : ESC @ (1B 40) "starts the display", puis CLR (0C).
// Beaucoup d'afficheurs restent sinon sur leur écran d'allumage
// (tous les segments allumés = 88888888).
export function buildInitSequence(init: DisplayInit = 'ESC_AT_CLEAR'): Buffer {
  switch (normalizeInit(init)) {
    case 'ESC_AT':
      return Buffer.from([0x1b, 0x40])
    case 'CLEAR':
      return Buffer.from([0x0c])
    case 'NONE':
      return Buffer.alloc(0)
    case 'ESC_AT_CLEAR':
    default:
      return Buffer.from([0x1b, 0x40, 0x0c])
  }
}

// Écriture d'une ligne.
// CD5220 : ESC Q A <texte> CR (ligne haute) ou ESC Q B <texte> CR (ligne basse)
//          -> 1B 51 41 / 1B 51 42, texte, 0D
// Texte   : le texte suivi de CR LF
// Le texte est toujours cadré sur `columns` pour effacer l'ancien contenu
// sans avoir à effacer l'écran (pas de clignotement à chaque scan).
export function buildLineSequence(
  text: string,
  options: { protocol: DisplayProtocol; line?: 1 | 2; columns?: number }
): Buffer {
  const protocol = options.protocol
  const line = options.line === 2 ? 2 : 1
  const padded = padForDisplay(text, options.columns ?? 20)
  if (protocol === 'CD5220') {
    return Buffer.concat([
      Buffer.from([0x1b, 0x51, line === 1 ? 0x41 : 0x42]),
      Buffer.from(padded, 'ascii'),
      Buffer.from([0x0d])
    ])
  }
  return Buffer.from(`${padded}\r\n`, 'ascii')
}

// Effacement : CLR (0C) efface l'écran et sort du mode chaîne (CD5220),
// c'est aussi le clear classique en mode texte.
export function buildClearSequence(): Buffer {
  return Buffer.from([0x0c])
}

// Trame complète d'affichage d'un prix : effacement puis ligne 1.
// L'effacement est fait AVANT la ligne : en mode CD5220 le CLR annule le
// mode chaîne, la ligne suivante le réactive proprement.
export function buildAmountSequence(
  amount: unknown,
  settings: Pick<CustomerDisplaySettings, 'protocol' | 'decimalSeparator' | 'columns'>
): Buffer {
  const text = formatAmount(amount, settings.decimalSeparator)
  return Buffer.concat([
    buildClearSequence(),
    buildLineSequence(text, { protocol: settings.protocol, line: 1, columns: settings.columns })
  ])
}

// Ligne hexadécimale envoyée à l'hôte PowerShell ("1B 51 41 ...").
export function toHexLine(bytes: Buffer): string {
  return Array.from(bytes, b => b.toString(16).toUpperCase().padStart(2, '0')).join(' ')
}

// Résumé lisible d'une trame, pour le diagnostic dans la page Société.
export function describeFrame(bytes: Buffer): string {
  if (bytes.length === 0) return '(rien)'
  return `${bytes.length} octets : ${toHexLine(bytes)}`
}

// ---------------------------------------------------------
// 2. Script PowerShell (une seule chaîne, aucune interpolation shell)
// ---------------------------------------------------------

function powershellQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

export function buildHostScript(
  port: string,
  baudRate: number,
  dataBits: 7 | 8 = 8,
  parity: DisplayParity = 'None',
  stopBits: 1 | 2 = 1
): string {
  const safePort = normalizePortName(port)
  if (!safePort) throw new Error(`Port série invalide : ${port}`)
  const safeBaud = normalizeBaudRate(baudRate)
  // Valeurs d'énumération .NET validées : rien d'autre ne peut entrer dans le script.
  const safeParity = normalizeParity(parity)
  const safeDataBits = normalizeDataBits(dataBits)
  const safeStopBits = normalizeStopBits(stopBits) === 2 ? 'Two' : 'One'
  return [
    "$ErrorActionPreference = 'Stop'",
    `$portName = ${powershellQuote(safePort)}`,
    `$baudRate = ${safeBaud}`,
    'try {',
    `  $sp = New-Object System.IO.Ports.SerialPort $portName, $baudRate, ([System.IO.Ports.Parity]::${safeParity}), ${safeDataBits}, ([System.IO.Ports.StopBits]::${safeStopBits})`,
    '  $sp.Handshake = [System.IO.Ports.Handshake]::None',
    '  $sp.DtrEnable = $true',
    '  $sp.RtsEnable = $true',
    '  $sp.WriteTimeout = 2000',
    '  $sp.Open()',
    '  try { $sp.DiscardInBuffer(); $sp.DiscardOutBuffer() } catch {}',
    '} catch {',
    "  [Console]::Out.WriteLine('OPENFAIL ' + $_.Exception.Message)",
    '  exit 2',
    '}',
    "  [Console]::Out.WriteLine('READY')",
    '  [Console]::Out.Flush()',
    'while ($true) {',
    '  $line = [Console]::In.ReadLine()',
    '  if ($null -eq $line) { break }',
    '  $line = $line.Trim()',
    '  if ($line -eq "QUIT") { break }',
    '  if ($line -eq "") { continue }',
    '  try {',
    "    $bytes = [byte[]]($line -split '\\s+' | Where-Object { $_ -ne '' } | ForEach-Object { [Convert]::ToByte($_, 16) })",
    '    $sp.Write($bytes, 0, $bytes.Length)',
    '    $sp.BaseStream.Flush()',
    "    [Console]::Out.WriteLine('OK')",
    '  } catch {',
    "    [Console]::Out.WriteLine('ERR ' + $_.Exception.Message)",
    '  }',
    '  [Console]::Out.Flush()',
    '}',
    'try { $sp.Close() } catch {}'
  ].join('\n')
}

function encodeForPowerShell(script: string): string {
  return Buffer.from(script, 'utf16le').toString('base64')
}

// ---------------------------------------------------------
// 3. Hôte série : ouvre le port, écrit les trames, se relance si besoin
// ---------------------------------------------------------

const WRITE_TIMEOUT_MS = 4000
const OPEN_TIMEOUT_MS = 8000

export class SerialWriter {
  private child: ChildProcessWithoutNullStreams | null = null
  private ready: Promise<void> | null = null
  private pending: { resolve: () => void; reject: (error: Error) => void } | null = null
  private lastError: string | null = null

  constructor(
    private port: string,
    private baudRate: number,
    private dataBits: 7 | 8 = 8,
    private parity: DisplayParity = 'None',
    private stopBits: 1 | 2 = 1
  ) {}

  // "COM2 @ 9600 8N1" : sert aussi de clé pour savoir si le port doit être rouvert.
  get description(): string {
    return `${this.port} @ ${this.baudRate} ${this.dataBits}${this.parity[0]}${this.stopBits}`
  }

  get error(): string | null {
    return this.lastError
  }

  // Ouvre le port (une seule fois). Rejette si le port ne s'ouvre pas.
  open(): Promise<void> {
    if (this.ready) return this.ready
    this.ready = new Promise<void>((resolve, reject) => {
      let settled = false
      let stdout = ''
      const child = spawn(
        'powershell.exe',
        ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodeForPowerShell(buildHostScript(this.port, this.baudRate, this.dataBits, this.parity, this.stopBits))],
        { windowsHide: true }
      )
      this.child = child

      const finish = (error?: Error) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (error) {
          this.lastError = error.message
          this.ready = null
          try { child.kill() } catch { /* déjà terminé */ }
          reject(error)
        } else {
          this.lastError = null
          resolve()
        }
      }

      const timer = setTimeout(() => finish(new Error(`L'afficheur n'a pas répondu sur ${this.port}.`)), OPEN_TIMEOUT_MS)

      child.stdout.setEncoding('utf8')
      child.stdout.on('data', (chunk: string) => {
        stdout += chunk
        const lines = stdout.split(/\r?\n/)
        stdout = lines.pop() || ''
        for (const line of lines) {
          const text = line.trim()
          if (text === 'READY') finish()
          else if (text.startsWith('OPENFAIL')) finish(new Error(`Port ${this.port} impossible à ouvrir : ${text.slice(9).trim()}`))
        }
      })
      child.stderr.setEncoding('utf8')
      child.stderr.on('data', (chunk: string) => {
        const text = String(chunk).trim()
        if (text) this.lastError = text
      })
      child.on('error', (error: Error) => finish(error))
      child.on('exit', () => {
        this.child = null
        this.ready = null
        if (this.pending) {
          const { reject: rejectWrite } = this.pending
          this.pending = null
          rejectWrite(new Error(`Connexion à l'afficheur perdue (${this.port}).`))
        }
        finish(new Error(`Connexion à l'afficheur perdue (${this.port}).`))
      })
    })
    return this.ready
  }

  private waitForAck(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending = null
        this.lastError = "L'afficheur ne répond pas."
        try { this.child?.kill() } catch { /* déjà terminé */ }
        this.child = null
        this.ready = null
        reject(new Error("L'afficheur ne répond pas (délai dépassé)."))
      }, WRITE_TIMEOUT_MS)
      this.pending = {
        resolve: () => { clearTimeout(timer); resolve() },
        reject: (error: Error) => { clearTimeout(timer); reject(error) }
      }
    })
  }

  // Écrit une trame complète. Rouvre le port si l'hôte est tombé.
  async write(bytes: Buffer): Promise<void> {
    if (bytes.length === 0) return
    await this.open()
    const child = this.child
    if (!child) throw new Error("L'afficheur n'est pas connecté.")
    const ack = this.waitForAck()
    child.stdin.write(`${toHexLine(bytes)}\n`)
    await ack
  }

  async close(): Promise<void> {
    const child = this.child
    this.child = null
    this.ready = null
    if (!child) return
    try { child.stdin.write('QUIT\n') } catch { /* ignoré */ }
    await new Promise<void>(resolve => {
      const timer = setTimeout(() => { try { child.kill() } catch { /* ignoré */ }; resolve() }, 1500)
      child.once('exit', () => { clearTimeout(timer); resolve() })
    })
  }
}

// ---------------------------------------------------------
// 4. Gestionnaire utilisé par le processus principal
// ---------------------------------------------------------

export class CustomerDisplay {
  private writer: SerialWriter | null = null
  private settings: CustomerDisplaySettings = { ...DEFAULT_DISPLAY_SETTINGS }
  private timer: NodeJS.Timeout | null = null
  private queuedAmount: string | null = null
  private lastWritten: string | null = null
  private lastFrame: string | null = null
  private lastError: string | null = null

  getSettings(): CustomerDisplaySettings {
    return { ...this.settings }
  }

  getLastError(): string | null {
    return this.lastError
  }

  // Dernière trame réellement envoyée, en hexadécimal (diagnostic).
  getLastFrame(): string | null {
    return this.lastFrame
  }

  // Applique de nouveaux réglages. Le port est refermé si la configuration change.
  async configure(settings: Partial<CustomerDisplaySettings>): Promise<void> {
    const next: CustomerDisplaySettings = {
      ...this.settings,
      ...settings,
      port: normalizePortName(settings.port ?? this.settings.port) || '',
      baudRate: normalizeBaudRate(settings.baudRate, this.settings.baudRate),
      dataBits: normalizeDataBits(settings.dataBits ?? this.settings.dataBits),
      parity: normalizeParity(settings.parity ?? this.settings.parity),
      stopBits: normalizeStopBits(settings.stopBits ?? this.settings.stopBits),
      protocol: (settings.protocol ?? this.settings.protocol) === 'TEXT' ? 'TEXT' : 'CD5220',
      init: normalizeInit(settings.init ?? this.settings.init),
      decimalSeparator: (settings.decimalSeparator ?? this.settings.decimalSeparator) === ',' ? ',' : '.',
      columns: normalizeColumns(settings.columns ?? this.settings.columns)
    }
    // La parité et les bits font partie de la configuration du port :
    // les changer doit rouvrir la liaison, comme le port ou la vitesse.
    const changed = next.port !== this.settings.port
      || next.baudRate !== this.settings.baudRate
      || next.dataBits !== this.settings.dataBits
      || next.parity !== this.settings.parity
      || next.stopBits !== this.settings.stopBits
    this.settings = next
    if (changed || !next.enabled) await this.disconnect()
  }

  private async ensureWriter(): Promise<SerialWriter> {
    if (!this.settings.enabled) throw new Error("L'afficheur client est désactivé.")
    if (!this.settings.port) throw new Error("Aucun port COM n'est choisi pour l'afficheur client.")
    const writer = new SerialWriter(
      this.settings.port,
      this.settings.baudRate,
      this.settings.dataBits,
      this.settings.parity,
      this.settings.stopBits
    )
    if (this.writer && this.writer.description === writer.description) {
      await this.writer.open()
      return this.writer
    }
    await this.disconnect()
    this.writer = writer
    await this.writer.open()
    // Initialisation systématique : sans elle, un afficheur qui attend
    // ESC @ reste sur son écran d'allumage (tous les segments allumés).
    await this.writer.write(buildInitSequence(this.settings.init))
    return this.writer
  }

  // Affiche un montant tout de suite (test, fin de vente, annulation).
  async showAmount(amount: unknown): Promise<{ ok: boolean; error?: string }> {
    return this.writeFrame(buildAmountSequence(amount, this.settings))
  }

  // Affiche un montant après un court délai : chaque nouveau total annule le précédent.
  showAmountDebounced(amount: unknown, delayMs = 350): void {
    const key = formatAmount(amount, this.settings.decimalSeparator)
    this.queuedAmount = key
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = null
      const pending = this.queuedAmount
      this.queuedAmount = null
      if (pending === null) return
      void this.writeFrame(buildAmountSequence(pending.replace(',', '.'), this.settings)).catch(() => undefined)
    }, delayMs)
  }

  async clear(): Promise<{ ok: boolean; error?: string }> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; this.queuedAmount = null }
    this.lastWritten = null
    return this.writeFrame(buildClearSequence())
  }

  // Renvoie la trame d'initialisation seule (bouton "Réinitialiser").
  async reinitialize(): Promise<{ ok: boolean; error?: string }> {
    return this.writeFrame(buildInitSequence(this.settings.init), { force: true })
  }

  // Les écritures passent une par une : deux trames simultanées se
  // mélangeraient sur le port et fausseraient l'accusé de réception.
  private queue: Promise<unknown> = Promise.resolve()

  private writeFrame(frame: Buffer, options: { force?: boolean } = {}): Promise<{ ok: boolean; error?: string }> {
    const run = () => this.writeFrameNow(frame, Boolean(options.force))
    const result = this.queue.then(run, run)
    this.queue = result.catch(() => undefined)
    return result
  }

  private async writeFrameNow(frame: Buffer, force = false): Promise<{ ok: boolean; error?: string }> {
    if (!this.settings.enabled) return { ok: false, error: "L'afficheur client est désactivé." }
    const key = frame.toString('hex')
    if (!force && key === this.lastWritten) return { ok: true }
    try {
      const writer = await this.ensureWriter()
      await writer.write(frame)
      this.lastWritten = key
      this.lastFrame = describeFrame(frame)
      this.lastError = null
      return { ok: true }
    } catch (error: any) {
      this.lastError = String(error?.message || error)
      console.error('[afficheur] écriture impossible :', this.lastError)
      await this.disconnect()
      return { ok: false, error: this.lastError }
    }
  }

  async disconnect(): Promise<void> {
    const writer = this.writer
    this.writer = null
    this.lastWritten = null
    if (writer) await writer.close()
  }
}

// Liste les ports série présents (Device Manager > Ports, en une commande).
export function listSerialPorts(): Promise<string[]> {
  return new Promise(resolve => {
    if (process.platform !== 'win32') return resolve([])
    const script = '[System.IO.Ports.SerialPort]::GetPortNames() | ForEach-Object { $_.Trim().ToUpper() }'
    execFile(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, timeout: 6000 },
      (error, stdout) => {
        if (error) {
          console.error('[afficheur] liste des ports impossible', error.message)
          return resolve([])
        }
        const ports = String(stdout)
          .split(/\r?\n/)
          .map(line => normalizePortName(line))
          .filter((value): value is string => Boolean(value))
        resolve(Array.from(new Set(ports)))
      }
    )
  })
}
