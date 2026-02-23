'use client'

import dynamic from 'next/dynamic'

// Import the ConditionalNavigation component with no SSR
const ConditionalNavigation = dynamic(
  () => import('./ConditionalNavigation'),
  { ssr: false }
)

export default function ClientConditionalNav() {
  return <ConditionalNavigation />
}
