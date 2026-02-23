'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

export async function checkAuth() {
  try {
    const response = await fetch(`${BASE_URL}/api/session`, {
      credentials: 'include',
    })

    if (!response.ok) {
      return false
    }

    const data = await response.json()
    return data.success && data.loggedIn
  } catch (error) {
    console.error('Error checking auth:', error)
    return false
  }
}

export function withAuth(Component: React.ComponentType<any>) {
  return function ProtectedRoute(props: any) {
    const router = useRouter()

    useEffect(() => {
      async function verifyAuth() {
        const isAuthenticated = await checkAuth()
        if (!isAuthenticated) {
          router.push('/login')
        }
      }
      verifyAuth()
    }, [router])

    return <Component {...props} />
  }
}
