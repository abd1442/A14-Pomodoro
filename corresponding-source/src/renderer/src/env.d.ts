/// <reference types="vite/client" />
declare module 'virtual:study-copy/*' {
  import type { StudyCopyBundle } from '@core/studyCopyRegistry'
  const bundle: StudyCopyBundle
  export default bundle
}
