// The Proof card (Proof.tsx), loaded with the first proof there is to show: most turns have none
import { type ComponentProps, lazy, Suspense } from 'react'

const Proof = lazy(() => import('./Proof'))
export const ProofList = (p: ComponentProps<typeof Proof>) => <Suspense fallback={null}><Proof {...p} /></Suspense>
