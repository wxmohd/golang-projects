'use client';

import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import axios from 'axios';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

interface LogoutButtonProps {
  className?: string;
  tooltipSide?: 'top' | 'right' | 'bottom' | 'left';
  showTooltip?: boolean;
  size?: number;
  onBeforeLogout?: () => void;
  children?: React.ReactNode;
}

export default function LogoutButton({
  className = 'h-9 w-9 p-0 inline-flex items-center justify-center rounded-md border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground',
  tooltipSide = 'top',
  showTooltip = true,
  size = 5,
  onBeforeLogout,
  children,
}: LogoutButtonProps) {
  const router = useRouter();

  const handleLogout = async () => {
    try {
      // Execute any pre-logout actions (like closing WebSocket connections)
      if (onBeforeLogout) {
        onBeforeLogout();
      }

      // Call logout endpoint
      await axios.post(`${BASE_URL}/api/logout`, {}, {
        withCredentials: true
      });

      // Redirect to login page
      router.push('/login');
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  const button = (
    <button
      type="button"
      className={className}
      onClick={handleLogout}
    >
      {children ? children : <LogOut className={`h-${size} w-${size}`} />}
    </button>
  );

  if (!showTooltip) {
    return button;
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          {button}
        </TooltipTrigger>
        <TooltipContent side={tooltipSide}>Logout</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
