/**
 * dataIO —— 数据导出 / 导入
 * 所有 softexam-prep:* 前缀的 localStorage key 打包为 JSON 文件，可下载/上传。
 */
import * as store from '@/storage/localStore'

const PREFIX = 'softexam-prep:'

export interface ExportPayload {
  version: number          // 格式版本号，当前 1
  exportedAt: string       // ISO
  entries: Record<string, unknown>
}

export function exportData(): ExportPayload {
  const entries: Record<string, unknown> = {}
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (!k || !k.startsWith(PREFIX)) continue
    const short = k.slice(PREFIX.length)
    try {
      entries[short] = JSON.parse(localStorage.getItem(k) || 'null')
    } catch {
      entries[short] = localStorage.getItem(k)
    }
  }
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    entries,
  }
}

export function downloadExport(filename?: string): void {
  const payload = exportData()
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const date = new Date().toISOString().slice(0, 10)
  a.href = url
  a.download = filename ?? `softexam-backup-${date}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export interface ImportResult {
  loaded: number
  skipped: number
  total: number
}

export function importFromJSON(jsonText: string): ImportResult {
  const data = JSON.parse(jsonText) as ExportPayload
  let loaded = 0
  let skipped = 0
  const total = Object.keys(data.entries ?? {}).length
  for (const [short, val] of Object.entries(data.entries ?? {})) {
    try {
      store.set(short, val)
      loaded++
    } catch {
      skipped++
    }
  }
  return { loaded, skipped, total }
}

/** 浏览器文件选择器 → 解析并导入 */
export function triggerImport(): Promise<ImportResult> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'application/json,.json'
    input.onchange = () => {
      const file = input.files?.[0]
      if (!file) { reject(new Error('未选择文件')); return }
      const reader = new FileReader()
      reader.onload = () => {
        try {
          const r = importFromJSON(reader.result as string)
          resolve(r)
        } catch (e) {
          reject(e)
        }
      }
      reader.onerror = () => reject(reader.error)
      reader.readAsText(file)
    }
    input.click()
  })
}
