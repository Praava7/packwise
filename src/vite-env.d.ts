/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_APP_MODE?: 'public' | 'personal'
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
