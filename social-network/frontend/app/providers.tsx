'use client'

import { NextUIProvider } from '@nextui-org/react'
import { useRouter } from 'next/navigation'
import { WebSocketProvider } from '@/contexts/WebSocketContext'
import { UnreadMessagesProvider } from '@/contexts/UnreadMessagesContext'
import { ActiveChatProvider } from '@/contexts/ActiveChatContext'

export function Providers({ children }: { children: React.ReactNode }) {
  const router = useRouter()

  return (
    <NextUIProvider>
      <UnreadMessagesProvider>
        <ActiveChatProvider>
          <WebSocketProvider>
            {children}
          </WebSocketProvider>
        </ActiveChatProvider>
      </UnreadMessagesProvider>
    </NextUIProvider>
  )
}
