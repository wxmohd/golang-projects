"use client";

import { useEffect, useState } from 'react';
import axios from 'axios';

// Define the base URL directly without relying on process.env
const BASE_URL = 'http://localhost:8080';

const OnlineStatusManager = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Check if user is authenticated before setting status
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await axios.get(`${BASE_URL}/api/session`, {
          withCredentials: true
        });
        
        if (response.data && response.data.valid) {
          setIsAuthenticated(true);
          console.log('User is authenticated, can update online status');
        }
      } catch (error) {
        console.log('User is not authenticated yet');
      }
    };
    
    checkAuth();
  }, []);

  // Function to set user status to online via API
  const setUserOnlineStatus = async (retryCount = 0) => {
    if (!isAuthenticated && retryCount < 3) {
      // Wait and retry if not authenticated yet
      setTimeout(() => setUserOnlineStatus(retryCount + 1), 1000 * (retryCount + 1));
      return;
    }
    
    try {
      console.log('Setting user online via API...');
      const response = await axios.post(`${BASE_URL}/api/user/online`, {}, {
        withCredentials: true,
        headers: {
          'Content-Type': 'application/json'
        }
      });
      console.log('User status set to online via API:', response.data);
    } catch (error) {
      console.error('Failed to set user online status:', error);
      
      // If unauthorized and we haven't retried too many times, wait and try again
      if (axios.isAxiosError(error) && error.response?.status === 401 && retryCount < 3) {
        console.log(`Retrying online status update in ${(retryCount + 1) * 2} seconds...`);
        setTimeout(() => setUserOnlineStatus(retryCount + 1), 2000 * (retryCount + 1));
      }
    }
  };

  useEffect(() => {
    // Only attempt to set online status if authenticated
    if (isAuthenticated) {
      // Set user online when component mounts and authenticated
      setUserOnlineStatus();
    }
    
    // Track if this is an internal navigation or a real page unload
    let isInternalNavigation = false;
    let navigationTimeout: NodeJS.Timeout | null = null;
    
    // Set up a beforeunload event to handle page refresh/close
    const handleBeforeUnload = () => {
      // Only send offline beacon if it's not an internal navigation
      if (!isInternalNavigation && isAuthenticated) {
        const blob = new Blob(["{}"], {type: "application/json"});
        navigator.sendBeacon(`${BASE_URL}/api/user/offline`, blob);
        console.log('Sent offline beacon on page unload');
      }
    };
    
    // Set up a visibility change event to handle tab switching
    const handleVisibilityChange = () => {
      if (!isAuthenticated) return;
      
      if (document.visibilityState === 'visible') {
        setUserOnlineStatus();
        console.log('Tab became visible, setting user online');
      } else if (document.visibilityState === 'hidden') {
        // When tab becomes hidden, we'll set a flag to track if this is internal navigation
        isInternalNavigation = true;
        console.log('Tab hidden, waiting to determine if internal navigation');
        
        // Set a timeout - if we're still in the app after a short delay, it was internal navigation
        // If the page is actually unloaded, this timeout won't run
        if (navigationTimeout) clearTimeout(navigationTimeout);
        navigationTimeout = setTimeout(() => {
          // If we reach this point, the page wasn't unloaded, so it was likely internal navigation
          // or the user just switched tabs
          if (document.visibilityState === 'hidden') {
            // If still hidden after timeout, user probably switched tabs, so set offline
            const blob = new Blob(["{}"], {type: "application/json"});
            navigator.sendBeacon(`${BASE_URL}/api/user/offline`, blob);
            console.log('Tab still hidden after delay, setting user offline');
          }
          isInternalNavigation = false;
        }, 500); // Short delay to detect actual tab switching vs navigation
      }
    };
    
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    // Set up a periodic ping to keep the user online
    const pingInterval = setInterval(() => {
      if (document.visibilityState === 'visible' && isAuthenticated) {
        setUserOnlineStatus();
      }
    }, 30000); // Every 30 seconds
    
    return () => {
      // Clean up event listeners
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (navigationTimeout) clearTimeout(navigationTimeout);
      clearInterval(pingInterval);
    };
  }, [isAuthenticated]); // Re-run when authentication status changes

  // This component doesn't render anything
  return null;
};

export default OnlineStatusManager;
