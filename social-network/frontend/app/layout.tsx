import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { Providers } from "./providers";
import { Toaster } from 'react-hot-toast'
import ClientConditionalNav from './components/ClientConditionalNav'

const inter = Inter({ subsets: ['latin'] })

// Metadata needs to be in a separate file when using 'use client'
export const metadata: Metadata = {
  title: 'Social Network',
  description: 'Connect with friends and share your moments',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="light">
      <body className={`${inter.className} min-h-screen bg-background`}>
        <Providers>
          <ClientConditionalNav />
          <main>
            {children}
          </main>
          <Toaster />
        </Providers>
      </body>
    </html>
  )
}
