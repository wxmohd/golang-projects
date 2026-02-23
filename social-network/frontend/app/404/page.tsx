'use client';

import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { HomeIcon, ArrowLeftIcon, SearchIcon } from "lucide-react";
import Link from 'next/link';

export default function NotFoundPage() {
  const router = useRouter();

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4">
      <div className="text-center max-w-md mx-auto">
        <div className="mb-6">
          <div className="relative">
            <div className="text-[150px] font-bold text-gray-200 dark:text-gray-800">404</div>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-4xl font-bold text-gray-800 dark:text-gray-200">Error 404</div>
            </div>
          </div>
        </div>
        
        <p className="text-gray-600 dark:text-gray-400 mb-8">
          The page you are looking for does not exist or may have been removed.
        </p>
        
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Button
            onClick={() => router.back()}
            variant="outline"
            className="flex items-center gap-2"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            Go Back
          </Button>
          
          <Link href="/search">
            <Button
              variant="outline"
              className="flex items-center gap-2"
            >
              <SearchIcon className="h-4 w-4" />
              Find Users
            </Button>
          </Link>
          
          <Link href="/home">
            <Button
              className="flex items-center gap-2 bg-gray-800 hover:bg-gray-700 text-white"
            >
              <HomeIcon className="h-4 w-4" />
              Go Home
            </Button>
          </Link>
        </div>
      </div>
      
      {/* Add a sidebar for consistent navigation */}
      <aside className="fixed left-0 top-0 bottom-0 w-64 bg-white dark:bg-gray-900 shadow-md p-4 hidden md:block">
        <div className="text-xl font-bold mb-6">Social Network</div>
        <nav className="flex flex-col gap-2">
          <Link href="/home" className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-md flex items-center gap-2">
            <span className="text-lg">🏠</span> Home
          </Link>
          <Link href="/search" className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-md flex items-center gap-2">
            <span className="text-lg">🔍</span> Search
          </Link>
          <Link href="/chat" className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-md flex items-center gap-2">
            <span className="text-lg">💬</span> Messages
          </Link>
          <Link href="/notifications" className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-md flex items-center gap-2">
            <span className="text-lg">❤️</span> Notifications
          </Link>
          <Link href="/profile" className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-md flex items-center gap-2">
            <span className="text-lg">👤</span> Profile
          </Link>
        </nav>
      </aside>
    </div>
  );
}
