/**
 * localStorage 统一封装层。
 * 所有持久化读写必须经过此模块，禁止组件直接访问 localStorage。
 */

const PREFIX = 'softexam-prep:'

function key(name: string): string {
  return PREFIX + name
}

export function get<T>(name: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key(name))
    if (raw === null) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function set<T>(name: string, value: T): void {
  try {
    localStorage.setItem(key(name), JSON.stringify(value))
  } catch {
    // TODO(design): 可扩展为触发存储超限提示
  }
}

export function remove(name: string): void {
  localStorage.removeItem(key(name))
}

export function exportAll(): string {
  const dump: Record<string, unknown> = {}
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (k && k.startsWith(PREFIX)) {
      try {
        dump[k.slice(PREFIX.length)] = JSON.parse(localStorage.getItem(k)!)
      } catch {
        dump[k.slice(PREFIX.length)] = localStorage.getItem(k)
      }
    }
  }
  return JSON.stringify(dump, null, 2)
}

export function importAll(jsonText: string): void {
  const data = JSON.parse(jsonText) as Record<string, unknown>
  // 先清空已有的 softexam-prep 条目
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i)
    if (k && k.startsWith(PREFIX)) localStorage.removeItem(k)
  }
  for (const [name, value] of Object.entries(data)) {
    localStorage.setItem(key(name), JSON.stringify(value))
  }
}

export function clearAll(): void {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i)
    if (k && k.startsWith(PREFIX)) localStorage.removeItem(k)
  }
}
