/// <reference types="vite/client" />

// js-yaml 类型声明（v5 使用 named export）
declare module 'js-yaml' {
  export function load<T = unknown>(content: string): T
  export function dump(content: unknown): string
  const jsyaml: { load: typeof load; dump: typeof dump }
  export default jsyaml
}

// YAML 原始文本导入
declare module '*.yaml?raw' {
  const content: string
  export default content
}

declare module '*.yml?raw' {
  const content: string
  export default content
}

// 纯文本导入兜底
declare module '*.yaml' {
  const content: string
  export default content
}
