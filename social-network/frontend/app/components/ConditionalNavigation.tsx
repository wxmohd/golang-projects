'use client'

import { usePathname } from 'next/navigation'
import ClientOnlineStatusWrapper from './ClientOnlineStatusWrapper'
import ClientNavigation from './ClientNavigation'
import BannerNotifications from './BannerNotifications'

export default function ConditionalNavigation() {
  const pathname = usePathname()
  
  // Check if the current page is an auth page (login or register)
  // The (auth) route group creates URLs without the group name in the path
  const isAuthPage = pathname === '/login' || pathname === '/register'
  
  // Apply the navigation class to the body element based on auth status
  if (typeof document !== 'undefined') {
    if (isAuthPage) {
      document.body.classList.remove('has-navigation')
    } else {
      document.body.classList.add('has-navigation')
    }
  }
  
  // Don't render navigation on auth pages
  if (isAuthPage) {
    return null
  }
  
  // Render navigation on all other pages
  return (
    <>
      <ClientOnlineStatusWrapper />
      <ClientNavigation />
      <BannerNotifications />
    </>
  )
}
