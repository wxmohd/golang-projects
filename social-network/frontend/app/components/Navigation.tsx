'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Home, Search, MessageCircle, User, Users, Plus, ArrowLeft } from 'lucide-react';
import ChatNavigationBadge from './ChatNavigationBadge';
import LogoutButton from './LogoutButton';
import GlobalNotifications from './GlobalNotifications';
import dynamic from 'next/dynamic';

// Dynamically import the CreatePostModal to avoid SSR issues
const CreatePostModal = dynamic(() => import('@/app/home/components/CreatePostModal'), {
  ssr: false,
});

export default function Navigation() {
  const pathname = usePathname();
  const router = useRouter();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  
  const isActive = (path: string) => {
    return pathname === path || pathname?.startsWith(path + '/');
  };
  
  return (
    <>
      {isCreateModalOpen && (
        <CreatePostModal 
          isOpen={isCreateModalOpen} 
          onClose={() => setIsCreateModalOpen(false)}
          onPostCreated={() => {
            setIsCreateModalOpen(false);
            // Refresh the page if we're on the home page
            if (isActive('/home')) {
              window.location.reload();
            }
          }}
        />
      )}
      
      <div className="fixed bottom-0 left-0 right-0 bg-background border-t border-border p-2 flex justify-around items-center md:top-0 md:bottom-auto md:flex-col md:w-16 md:h-screen md:border-r md:border-t-0 z-10">
        <button 
          onClick={() => router.back()}
          className="p-2 rounded-full hover:bg-accent transition-colors md:mt-2"
          aria-label="Go back"
        >
          <ArrowLeft className="h-6 w-6" />
        </button>
        <Link href="/home" className={`p-2 rounded-full ${isActive('/home') ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>
          <Home className="h-6 w-6" />
        </Link>
        
        <Link href="/search" className={`p-2 rounded-full ${isActive('/search') ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>
          <Search className="h-6 w-6" />
        </Link>
        
        <Link href="/chat" className={`p-2 rounded-full relative ${isActive('/chat') ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>
          <MessageCircle className="h-6 w-6" />
          <div className="absolute -top-1 -right-1">
            <ChatNavigationBadge />
          </div>
        </Link>
        
        <button 
          onClick={() => setIsCreateModalOpen(true)}
          className="p-2 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          <Plus className="h-6 w-6" />
        </button>
        
        <button 
          onClick={() => window.location.href = '/group?refresh=true'}
          className={`p-2 rounded-full ${isActive('/group') ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}
        >
          <Users className="h-6 w-6" />
        </button>
        
        <div className="p-2 rounded-full relative">
          <GlobalNotifications />
        </div>
        
        <Link href="/profile" className={`p-2 rounded-full ${isActive('/profile') ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>
          <User className="h-6 w-6" />
        </Link>
        
        <div className="mt-auto hidden md:block">
          <LogoutButton />
        </div>
      </div>
    </>
  );
}
