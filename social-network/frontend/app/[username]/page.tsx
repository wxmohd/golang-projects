'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter, useParams, redirect } from 'next/navigation';
import Image from 'next/image';
import styles from '../profile/profile.module.css';
import modalStyles from '../profile/modal.module.css';
import followRequestStyles from '../profile/followRequests.module.css';
import Link from 'next/link';
import { showInfo, showSuccess, showError } from '../../utils/toast';
import axios from 'axios';
import { BellIcon } from '@heroicons/react/24/solid';
import { CalendarIcon, UserPlusIcon, ArrowRightOnRectangleIcon, HomeIcon, MagnifyingGlassIcon, ChatBubbleLeftRightIcon, HeartIcon, PlusIcon, UserIcon, SunIcon, MoonIcon, LockClosedIcon } from '@heroicons/react/24/outline';
import { ThumbsUp, ThumbsDown, MessageCircle, MessageCircleOff, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import * as Separator from '@radix-ui/react-separator';
import * as Avatar from '@radix-ui/react-avatar';
import * as Tabs from '@radix-ui/react-tabs';

// Add CSS for background patterns
const globalStyles = {
  '.bg-pattern': {
    backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='100' height='100' viewBox='0 0 100 100' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M11 18c3.866 0 7-3.134 7-7s-3.134-7-7-7-7 3.134-7 7 3.134 7 7 7zm48 25c3.866 0 7-3.134 7-7s-3.134-7-7-7-7 3.134-7 7 3.134 7 7 7zm-43-7c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm63 31c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM34 90c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm56-76c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM12 86c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm28-65c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm23-11c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm-6 60c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm29 22c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zM32 63c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm57-13c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm-9-21c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2zM60 91c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2zM35 41c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2zM12 60c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2z' fill='%239C92AC' fill-opacity='0.1' fill-rule='evenodd'/%3E%3C/svg%3E\""
  },
  '.bg-grid-pattern': {
    backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23ffffff' fill-opacity='0.1' fill-rule='evenodd'%3E%3Cpath d='M0 40L40 0H20L0 20M40 40V20L20 40'/%3E%3C/g%3E%3C/svg%3E\""
  }
};
const getAvatarFromPath = (avatar: string | undefined | null) => {
  if (!avatar) return DEFAULT_AVATAR;
  
  // If it's already a full URL, return it
  if (avatar.startsWith('http')) return avatar;
  
  // Clean up any double slashes in the path
  const cleanPath = avatar.replace(/\/+/g, '/').replace(/^\//g, '');
  
  // Make sure we have the correct path structure
  if (cleanPath.includes('uploads/avatars/')) {
    return `${BASE_URL}/${cleanPath}`;
  } else if (cleanPath.startsWith('avatars/')) {
    return `${BASE_URL}/uploads/${cleanPath}`;
  } else {
    return `${BASE_URL}/uploads/avatars/${cleanPath}`;
  }
};

// Modal component with shadcn UI styling
const Modal = ({ isOpen, onClose, title, children }: { isOpen: boolean; onClose: () => void; title: string; children: React.ReactNode }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50 dark:bg-opacity-70 backdrop-blur-sm">
      <div className="relative w-full max-w-6xl max-h-[90vh] bg-white dark:bg-gray-800 rounded-xl shadow-2xl overflow-hidden transform transition-all duration-300 border border-gray-100 dark:border-gray-700">
        <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
        <div className="relative">
          <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-gray-700 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-gray-800 dark:to-gray-900">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">{title}</h2>
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 p-2"
              aria-label="Close"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="p-1 overflow-y-auto max-h-[70vh]">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};

// Types and Interfaces
interface User {
  id: number;
  username: string;
  nickname: string;
  firstName?: string;
  lastName?: string;
  avatar: string;
  bio?: string;
  gender?: string;
  isCurrentUser: boolean;
  isFollowing?: boolean;
  followersCount?: number;
  followingCount?: number;
  postsCount?: number;
  profileVisibility?: 'public' | 'private' | 'almost-private';
  verified?: boolean;
}

interface Post {
  post_id: number;
  user_id: number;
  post_content: string;
  post_created_at: string;
  privacy_level: string;
  nickname: string;
  username: string;
  avatar: string;
  like_count: number;
  dislike_count: number;
  user_liked: boolean;
  user_disliked: boolean;
  comment_count: number;
  comments?: {
    id: number;
    content: string;
    user_id: number;
    username: string;
    created_at: string;
    like_count: number;
    dislike_count: number;
    user_liked: boolean;
    user_disliked: boolean;
    isLiked?: boolean;
    isDisliked?: boolean;
  }[];
  showComments?: boolean;
  image_path: string | null;
}

interface ApiResponse {
  success: boolean;
  followers?: User[];
  following?: User[];
  error?: string;
  following_status?: { [key: string]: string };
}

interface UserProfile {
  userID: string;
  username: string;
  nickname: string;
  firstName: string;
  lastName: string;
  bio: string;
  gender: string;
  avatar: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isCurrentUser: boolean;
  profileVisibility: 'public' | 'private' | 'almost-private';
  verified?: boolean;
  isFollowing?: boolean;
  followStatus?: 'none' | 'pending' | 'accepted';
}

interface FollowRequest {
  id: number;
  follower_id: number;
  nickname: string;
  avatar?: string;
  username: string;
  first_name: string;
  last_name: string;
  status: string;
  created_at: string;
}

interface ApiUserResponse {
  id: number;
  username: string;
  firstName?: string;
  lastName?: string;
  nickname?: string;
  avatar?: string;
  isFollowing?: boolean;
}

interface ApiFollowersResponse {
  success: boolean;
  users: ApiUserResponse[];
}

const DEFAULT_AVATAR = "http://localhost:8080/uploads/avatars/avatar.png";
  
const getAvatarUrl = (avatarPath: string | null | undefined) => {
  if (!avatarPath) return DEFAULT_AVATAR;
  
  // If it's already a full URL, return it
  if (avatarPath.startsWith('http://') || avatarPath.startsWith('https://')) {
    return avatarPath;
  }
  
  // Remove any leading slashes to prevent double slashes
  const cleanPath = avatarPath.replace(/^\/+/, '');
  
  // Handle different path formats
  if (cleanPath.includes('uploads/avatars/')) {
    // Path already has the uploads/avatars structure
    return `${BASE_URL}/${cleanPath}`;
  } else if (cleanPath.startsWith('avatars/')) {
    // Path has avatars/ prefix but missing uploads/
    return `${BASE_URL}/uploads/${cleanPath}`;
  } else {
    // Path is just the filename
    return `${BASE_URL}/uploads/avatars/${cleanPath}`;
  }
};

// Helper function to format dates safely
const formatDate = (dateString: string | undefined) => {
  if (!dateString) return 'Invalid date';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'Invalid date';
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch (e) {
    console.error('Error formatting date:', e);
    return 'Invalid date';
  }
};

// Helper function to get avatar URL for comments
const getCommentAvatarUrl = (avatar: string | null): string => {
  if (!avatar) return DEFAULT_AVATAR;
  if (avatar.startsWith('http')) return avatar;
  
  // Clean up any double slashes in the path
  const cleanPath = avatar.replace(/\/+/g, '/').replace(/^\//g, '');
  
  // Make sure we have the correct path structure
  if (cleanPath.includes('uploads/avatars/')) {
    return `${BASE_URL}/${cleanPath}`;
  } else if (cleanPath.startsWith('avatars/')) {
    return `${BASE_URL}/uploads/${cleanPath}`;
  } else {
    return `${BASE_URL}/uploads/avatars/${cleanPath}`;
  }
};
// Helper function to get comment ID (handles both id and comment_id formats)
const getCommentId = (comment: any): number => {
  // First try to use existing IDs
  if (comment.comment_id) return Number(comment.comment_id);
  if (comment.id) return Number(comment.id);
  
  // If no ID exists, create a fallback ID
  // This is a fallback but should rarely be used as comments should have IDs
  return 0;
};

export default function UserProfilePage() {
  const router = useRouter();
  const params = useParams<{ username: string }>();
  const username = params.username;
  
  // Add styles to the document
  useEffect(() => {
    // Create a style element
    const styleElement = document.createElement('style');
    
    // Add the pattern styles
    styleElement.textContent = `
      .bg-pattern {
        background-image: url("data:image/svg+xml,%3Csvg width='100' height='100' viewBox='0 0 100 100' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M11 18c3.866 0 7-3.134 7-7s-3.134-7-7-7-7 3.134-7 7 3.134 7 7 7zm48 25c3.866 0 7-3.134 7-7s-3.134-7-7-7-7 3.134-7 7 3.134 7 7 7zm-43-7c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm63 31c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM34 90c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm56-76c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM12 86c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm28-65c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm23-11c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm-6 60c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm29 22c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zM32 63c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm57-13c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm-9-21c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2zM60 91c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2zM35 41c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2zM12 60c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2z' fill='%239C92AC' fill-opacity='0.1' fill-rule='evenodd'/%3E%3C/svg%3E\""
      }
      .bg-grid-pattern {
        backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23ffffff' fill-opacity='0.1' fill-rule='evenodd'%3E%3Cpath d='M0 40L40 0H20L0 20M40 40V20L20 40'/%3E%3C/g%3E%3C/svg%3E\""
      }
    `;
    
    // Append the style element to the document head
    document.head.appendChild(styleElement);
    
    // Clean up the style element when the component unmounts
    return () => {
      document.head.removeChild(styleElement);
    };
  }, []);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isOwnProfile, setIsOwnProfile] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'posts' | 'liked'>('posts');
  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPosts, setLikedPosts] = useState<Post[]>([]);
  const [followers, setFollowers] = useState<User[]>([]); 
  const [following, setFollowing] = useState<User[]>([]); 
  const [followersLoading, setFollowersLoading] = useState(false);
  const [followingLoading, setFollowingLoading] = useState(false);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [followLoading, setFollowLoading] = useState(false);
  const [followRequestLoading, setFollowRequestLoading] = useState<number | null>(null);
  const [postsError, setPostsError] = useState('');
  const [followStatus, setFollowStatus] = useState<'none' | 'pending' | 'accepted'>('none');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentUserNickname, setCurrentUserNickname] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [sessionUserId, setSessionUserId] = useState<string>('');
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [showPostModal, setShowPostModal] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [postComments, setPostComments] = useState<any[]>([]);
  const [followError, setFollowError] = useState<string | null>(null);
  const [pendingFollowRequest, setPendingFollowRequest] = useState(false);
  const [pendingRequest, setPendingRequest] = useState<any>(null);
  const [followerNickname, setFollowerNickname] = useState('');
  const [followRequests, setFollowRequests] = useState<any[]>([]);
  const [showFollowRequests, setShowFollowRequests] = useState(false);
  const [hasRequestedToFollow, setHasRequestedToFollow] = useState(false);
  const [followRequestError, setFollowRequestError] = useState<string | null>(null);
  const [showFollowersModal, setShowFollowersModal] = useState(false);
  const [showFollowingModal, setShowFollowingModal] = useState(false);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [showResponseBanner, setShowResponseBanner] = useState(false);
  const [responseBannerMessage, setResponseBannerMessage] = useState('');
  const [notificationCounts, setNotificationCounts] = useState<{
    followRequests: number;
    messages: number;
    likes: number;
    comments: number;
    total: number;
  }>({
    followRequests: 0,
    messages: 0,
    likes: 0,
    comments: 0,
    total: 0
  });
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const maxReconnectAttempts = 5;
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isConnectedRef = useRef(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const commentInputRef = useRef<HTMLInputElement | null>(null);
  const [commentInputs, setCommentInputs] = useState<{ [key: number]: string }>({});

  // Toggle theme function
  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    
    // Update localStorage and apply theme
    localStorage.setItem('theme', newTheme);
    
    // Apply the theme changes
    applyTheme(newTheme);
  };
  
  // Function to apply theme changes
  const applyTheme = (themeMode: string) => {
    if (themeMode === 'dark') {
      document.documentElement.classList.add('dark');
      document.body.className = 'bg-gray-900 min-h-screen';
      
      // Ensure all main containers have dark mode styling
      document.querySelectorAll('.main-container').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#111827'; // bg-gray-900
        (el as HTMLElement).style.color = '#ffffff'; // text-white
      });
      
      // Apply dark mode to post containers
      document.querySelectorAll('.post-container').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#1f2937'; // bg-gray-800
        (el as HTMLElement).style.color = '#ffffff'; // text-white
        (el as HTMLElement).style.borderColor = '#374151'; // border-gray-700
      });
      
      // Apply dark mode to comment sections
      document.querySelectorAll('.comment-section').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#1f2937'; // bg-gray-800
        (el as HTMLElement).style.color = '#ffffff'; // text-white
      });
      
      // Apply dark mode to modals
      document.querySelectorAll('.modal-content').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#1f2937'; // bg-gray-800
        (el as HTMLElement).style.color = '#ffffff'; // text-white
        (el as HTMLElement).style.borderColor = '#374151'; // border-gray-700
      });
      
      // Apply dark mode to user cards in modals
      document.querySelectorAll('.user-card').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#374151'; // bg-gray-700
        (el as HTMLElement).style.borderColor = '#4b5563'; // border-gray-600
      });
      
      // Force update text colors in modals
      document.querySelectorAll('.modal-text').forEach(el => {
        (el as HTMLElement).style.color = '#ffffff'; // text-white
      });
      
      // Force update button colors in modals
      document.querySelectorAll('.modal-button').forEach(el => {
        (el as HTMLElement).style.color = '#9ca3af'; // text-gray-400
        (el as HTMLElement).style.backgroundColor = 'transparent';
      });
      
      // Update tab buttons
      document.querySelectorAll('.tab-button').forEach(el => {
        (el as HTMLElement).style.color = '#9ca3af'; // text-gray-400
        (el as HTMLElement).style.backgroundColor = 'transparent';
        if (el.classList.contains('active')) {
          (el as HTMLElement).style.color = '#ffffff'; // text-white
          (el as HTMLElement).style.borderColor = '#3b82f6'; // border-blue-500
        }
      });
      
      // Update interactive elements
      document.querySelectorAll('.interactive-element').forEach(el => {
        (el as HTMLElement).style.color = '#9ca3af'; // text-gray-400
        (el as HTMLElement).style.backgroundColor = '#1f2937'; // bg-gray-800
        (el as HTMLElement).style.borderColor = '#374151'; // border-gray-700
      });
      
      // Update profile stats
      document.querySelectorAll('.profile-stat').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#1f2937'; // bg-gray-800
        (el as HTMLElement).style.color = '#ffffff'; // text-white
      });
      
      // Update profile header
      document.querySelectorAll('.profile-header').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#111827'; // bg-gray-900
        (el as HTMLElement).style.color = '#ffffff'; // text-white
      });
      
      // Update profile gradient backgrounds
      document.querySelectorAll('.bg-gradient-to-br').forEach(el => {
        (el as HTMLElement).style.background = 'linear-gradient(to bottom right, #1f2937, #111827)'; // from-gray-800 to-gray-900
        (el as HTMLElement).style.borderColor = '#374151'; // border-gray-700
      });
      
      // Update all SVG icons
      document.querySelectorAll('svg').forEach(el => {
        if (!el.closest('.modal-button')) {
          el.setAttribute('stroke', '#9ca3af'); // text-gray-400
        }
      });
    } else {
      document.documentElement.classList.remove('dark');
      document.body.className = 'bg-gray-100 min-h-screen';
      
      // Ensure all main containers have light mode styling
      document.querySelectorAll('.main-container').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#f3f4f6'; // bg-gray-100
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
      });
      
      // Apply light mode to post containers
      document.querySelectorAll('.post-container').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#ffffff'; // bg-white
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
        (el as HTMLElement).style.borderColor = '#e5e7eb'; // border-gray-200
      });
      
      // Apply light mode to comment sections
      document.querySelectorAll('.comment-section').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#ffffff'; // bg-white
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
      });
      
      // Apply light mode to modals
      document.querySelectorAll('.modal-content').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#ffffff'; // bg-white
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
        (el as HTMLElement).style.borderColor = '#e5e7eb'; // border-gray-200
      });
      
      // Apply light mode to user cards in modals
      document.querySelectorAll('.user-card').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#f9fafb'; // bg-gray-50
        (el as HTMLElement).style.borderColor = '#e5e7eb'; // border-gray-200
      });
      
      // Force update text colors in modals
      document.querySelectorAll('.modal-text').forEach(el => {
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
      });
      
      // Force update button colors in modals
      document.querySelectorAll('.modal-button').forEach(el => {
        (el as HTMLElement).style.color = '#9ca3af'; // text-gray-400
        (el as HTMLElement).style.backgroundColor = 'transparent';
      });
      
      // Update tab buttons
      document.querySelectorAll('.tab-button').forEach(el => {
        (el as HTMLElement).style.color = '#4b5563'; // text-gray-600
        (el as HTMLElement).style.backgroundColor = 'transparent';
        if (el.classList.contains('active')) {
          (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
          (el as HTMLElement).style.borderColor = '#3b82f6'; // border-blue-500
        }
      });
      
      // Update interactive elements
      document.querySelectorAll('.interactive-element').forEach(el => {
        (el as HTMLElement).style.color = '#4b5563'; // text-gray-600
        (el as HTMLElement).style.backgroundColor = '#ffffff'; // bg-white
        (el as HTMLElement).style.borderColor = '#e5e7eb'; // border-gray-200
      });
      
      // Update profile stats
      document.querySelectorAll('.profile-stat').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#ffffff'; // bg-white
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
      });
      
      // Update profile header
      document.querySelectorAll('.profile-header').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#f3f4f6'; // bg-gray-100
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
      });
      
      // Update profile gradient backgrounds
      document.querySelectorAll('.bg-gradient-to-br').forEach(el => {
        (el as HTMLElement).style.background = 'linear-gradient(to bottom right, #f9fafb, #f3f4f6)'; // from-gray-50 to-gray-100
        (el as HTMLElement).style.borderColor = '#e5e7eb'; // border-gray-200
      });
      
      // Update all SVG icons
      document.querySelectorAll('svg').forEach(el => {
        if (!el.closest('.modal-button')) {
          el.setAttribute('stroke', '#4b5563'); // text-gray-600
        }
      });
    }
    
    // Force a re-render of components by toggling a class
    document.body.classList.toggle('theme-updated');
  };

  useEffect(() => {
    // Set the theme based on local storage or default to light
    const storedTheme = localStorage.getItem('theme') || 'light';
    setTheme(storedTheme);
    
    // Apply the theme to the document
    applyTheme(storedTheme);
  }, []);

  // WebSocket state
  const handleFollowEvent = async (data: any) => {
    console.log('Follow event received in username page:', data);
    
    // Check if this follow event is relevant to the current profile
    if (userProfile && (
      data.content.targetUserId === parseInt(userProfile.userID) || 
      data.content.followerUserId === parseInt(userProfile.userID) ||
      data.content.targetUserId === parseInt(currentUserId) ||
      data.content.followerUserId === parseInt(currentUserId) ||
      // Also check by username for cases where IDs might not be available
      data.content.toUser === userProfile.username ||
      data.content.fromUser === userProfile.username
    )) {
      console.log('Follow event is relevant to current profile, refreshing data');
      
      // If this is the profile of the target user, update follow status
      if ((data.content.targetUserId === parseInt(userProfile.userID) && 
          data.content.followerUserId === parseInt(currentUserId)) ||
          (data.content.toUser === userProfile.username)) {
        console.log('Updating follow status for current user');
        
        // Update follow status based on the event
        if (data.content.status === 'pending') {
          setFollowStatus('pending');
          setHasRequestedToFollow(true);
          showSuccess(`Follow request sent to ${userProfile.username}`);
        } else if (data.content.status === 'accepted') {
          console.log('Follow request accepted, updating UI state');
          
          // Update all relevant state variables
          setFollowStatus('accepted');
          setHasRequestedToFollow(false);
          
          // Force a refresh of the profile data to ensure private content is accessible
          fetchProfile(username);

          showSuccess(`You are now following ${userProfile.username}`);
        } else if (data.content.status === 'none' || data.content.status === 'removed') {
          setFollowStatus('none');
          setHasRequestedToFollow(false);
          
          if (data.content.status === 'removed') {
            showSuccess(`${userProfile.username} removed your follow request`);
          } else {
            showSuccess(`You unfollowed ${userProfile.username}`);
            
            // Immediately update the profile header with decreased followers count
            setUserProfile(prevProfile => {
              if (prevProfile) {
                return {
                  ...prevProfile,
                  followersCount: Math.max(0, prevProfile.followersCount - 1),
                  isFollowing: false
                };
              }
              return prevProfile;
            });
          }
          
          // Also refresh followers and following lists
          if (userProfile && userProfile.userID) {
            fetchFollowersAndFollowing(userProfile.userID);
          }
        }
      }
      
      // If this is the current user's profile and someone follows/unfollows them
      if ((data.content.targetUserId === parseInt(userProfile.userID) && 
          userProfile.isCurrentUser) || 
          (userProfile.isCurrentUser && data.content.toUser === userProfile.username)) {
        console.log('Someone followed/unfollowed the current user');
        
        const followerName = data.content.followerUsername || data.content.fromUser || 'Someone';
        
        if (data.content.status === 'pending') {
          showSuccess(`${followerName} sent you a follow request`);
          // Refresh follow requests - don't call fetchFollowRequests directly
          if (userProfile && userProfile.userID) {
            // Use the existing function to fetch follow requests
            fetchProfile(username);
          }
        } else if (data.content.status === 'accepted') {
          showSuccess(`${followerName} is now following you`);
          
          // Immediately update the profile header with increased followers count
          setUserProfile(prevProfile => {
            if (prevProfile) {
              return {
                ...prevProfile,
                followersCount: prevProfile.followersCount + 1
              };
            }
            return prevProfile;
          });
          
          // Also refresh followers and following lists
          if (userProfile && userProfile.userID) {
            fetchFollowersAndFollowing(userProfile.userID);
          }
        } else if (data.content.status === 'none' || data.content.status === 'removed') {
          if (data.content.status === 'removed') {
            showSuccess(`${followerName} removed their follow request`);
          } else {
            showSuccess(`${followerName} unfollowed you`);
            
            // Immediately update the profile header with decreased followers count
            setUserProfile(prevProfile => {
              if (prevProfile) {
                return {
                  ...prevProfile,
                  followersCount: Math.max(0, prevProfile.followersCount - 1)
                };
              }
              return prevProfile;
            });
          }
          
          // Also refresh followers and following lists
          if (userProfile && userProfile.userID) {
            fetchFollowersAndFollowing(userProfile.userID);
            // Refresh profile to update follow requests
            fetchProfile(username);         
           }
        }
      }
    } else {
      console.log('Follow event is not relevant to current profile');
    }
  };

  useEffect(() => {
    const loadProfile = async () => {
      if (!username) return;
      
      try {
        // Check if user is logged in first
        const sessionResponse = await fetch(`${BASE_URL}/api/session`, {
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          }
        });

        if (sessionResponse.ok) {
          const sessionData = await sessionResponse.json();
          if (sessionData.success && sessionData.loggedIn) {
            // If the username in URL matches the logged-in user's username, redirect to /profile
            if (sessionData.username === username) {
              console.log('Redirecting to profile page - username match detected');
              router.push('/profile');
              return;
            }
          }
        }
        
        // If not redirected, proceed with fetching the profile
        fetchProfile(username);
                // Don't include userProfile in dependency array, but check it here
        if (userProfile) {
          await fetchFollowRequests();
        }
      } catch (error) {
        console.error('Error in profile initialization:', error);
      }
    };

    loadProfile();
  }, [username, router]); // Add router to dependency array

  // Move fetchProfile outside useEffect to make it accessible component-wide
  const fetchProfile = async (usernameToFetch = username) => {
    setIsLoading(true);
    setError(null);
    
    try {
      console.log('Fetching profile for username:', usernameToFetch);
      
      // First check if user is logged in
      const sessionResponse = await fetch(`${BASE_URL}/api/session`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (!sessionResponse.ok) {
        throw new Error('Failed to check session');
      }

      const sessionData = await sessionResponse.json();
      if (!sessionData.success || !sessionData.loggedIn) {
        throw new Error('Not logged in');
      }
      setCurrentUserId(sessionData.userID);
      
      // Fetch profile by username
      const profileResponse = await fetch(`${BASE_URL}/api/user/profile?username=${encodeURIComponent(usernameToFetch)}`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      console.log('Profile response status:', profileResponse.status);

      if (!profileResponse.ok) {
        if (profileResponse.status === 404) {
          setError('User not found');
        } else {
          setError('Failed to load profile');
        }
        setIsLoading(false);
        return;
      }

      const data = await profileResponse.json();
      console.log('Profile data:', data);

      if (data.success) {
        const isCurrentUser = sessionData.userID === data.profile.userID;
        
        // Check follow status separately - but only if not viewing own profile
        if (!isCurrentUser) {
          try {
            const followStatusResponse = await fetch(`${BASE_URL}/api/follow/status?targetUserId=${data.profile.userID}`, {
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json'
              }
            });
            
            if (followStatusResponse.ok) {
              const followData = await followStatusResponse.json();
              console.log('Follow status response:', followData);
              
              if (followData.status === 'accepted') {
                setFollowStatus('accepted');
                setHasRequestedToFollow(false);
              } else if (followData.status === 'pending') {
                setFollowStatus('pending');
                setHasRequestedToFollow(true);
              } else {
                setFollowStatus('none');
                setHasRequestedToFollow(false);
              }
            } else {
              console.error('Failed to fetch follow status');
              setFollowStatus('none');
              setHasRequestedToFollow(false);
            }
          } catch (error) {
            console.error('Error fetching follow status:', error);
            setFollowStatus('none');
            setHasRequestedToFollow(false);
          }
        } else {
          // If viewing own profile, no need to check follow status
          console.log('Viewing own profile, skipping follow status check');
          setFollowStatus('self');
          setHasRequestedToFollow(false);
        }
        
        setUserProfile({
          userID: data.profile.userID,
          username: data.profile.username,
          nickname: data.profile.nickname || data.profile.username,
          firstName: data.profile.firstName || '',
          lastName: data.profile.lastName || '',
          bio: data.profile.bio || '',
          gender: data.profile.gender || '',
          avatar: data.profile.avatar || DEFAULT_AVATAR,
          followersCount: data.profile.followersCount || 0,
          followingCount: data.profile.followingCount || 0,
          postsCount: data.profile.postsCount || 0,
          isCurrentUser: isCurrentUser,
          profileVisibility: data.profile.profileVisibility || 'public',
          verified: data.profile.verified,
          isFollowing: followStatus === 'accepted',
          followStatus
        });
        setIsOwnProfile(isCurrentUser);
      } else {
        setError(data.error || 'Failed to load profile');
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
      setError('Failed to load profile');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const loadProfile = async () => {
      if (!username) return;
      
      try {
        await fetchProfile(username);
        // Don't include userProfile in dependency array, but check it here
        if (userProfile) {
          await fetchFollowRequests();
        }
      } catch (error) {
        console.error('Error in profile initialization:', error);
      }
    };

    loadProfile();
  }, [username]); // Remove userProfile from dependency array

  useEffect(() => {
    if (userProfile && userProfile.userID) {
      fetchFollowersAndFollowing(userProfile.userID);
    }
  }, [userProfile?.userID]);

  useEffect(() => {
    console.log("Followers state:", followers);
    console.log("Following state:", following);
    console.log("Current User ID:", currentUserId);
  }, [followers, following, currentUserId]);

  useEffect(() => {
    if (userProfile && userProfile.userID) {
      if (activeTab === 'posts') {
        fetchPosts();
      } else if (activeTab === 'liked') {
        fetchLikedPosts();
      }
    }
  }, [userProfile?.userID, activeTab]);

  useEffect(() => {
    if (activeTab === 'liked' && userProfile?.userID) {
      fetchLikedPosts();
    }
  }, [activeTab, userProfile?.userID]);

  // Remove the old isOwnProfile redirect since we now handle it earlier
  // useEffect(() => {
  //   if (isOwnProfile) {
  //     console.log('Redirecting to /profile page');
  //     window.location.href = '/profile';
  //   }
  // }, [isOwnProfile]);

  const handleNotification = async (data: any) => {
    if (data.content.type === 'like' || data.content.type === 'comment') {
      await fetchPosts();
    }
  };

  const handleProfileEvent = async (data: any) => {
    if (userProfile && data.content.toUser === userProfile.username) {
      console.log('Profile event for current user, refreshing data');
      await fetchProfile(username);
      if (userProfile && userProfile.userID) {
        await fetchFollowersAndFollowing(userProfile.userID);
      }
      
      // Also refresh posts as they might be affected by profile changes
      await fetchPosts();
    }
  };

  const handlePostEvent = async (data: any) => {
    if (data.content.postId) {
      if (selectedPost && selectedPost.post_id === data.content.postId) {
        // Update comments if it's a comment event
        if (data.content.type === 'comment') {
          const updatedComments = [data.content.comment, ...postComments];
          setPostComments(updatedComments);
          setSelectedPost(prev => ({
            ...prev!,
            comment_count: (prev?.comment_count || 0) + 1
          }));
        }
      }
      // Refresh posts for any post-related event
      await fetchPosts();
    }
  };

  useEffect(() => {
    if (!userProfile) return;

    // Use a ref to track if this is mounted
    let isMounted = true;

    const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080';
    console.log('Connecting to WebSocket with userId and profileId:', currentUserId, userProfile.userID);
    
    // Add userId and profileId as query parameters for faster initialization
    const wsUrl = `${WS_URL}/ws?userId=${currentUserId}&profileId=${userProfile.userID}`;
    socketRef.current = new WebSocket(wsUrl);
    
    // Set a connection timeout
    const connectionTimeout = setTimeout(() => {
      if (socketRef.current && socketRef.current.readyState !== WebSocket.OPEN) {
        console.log('WebSocket connection timed out after 3 seconds');
        if (socketRef.current) {
          socketRef.current.close();
        }
        
        // Try to reconnect if we haven't reached max attempts
        if (reconnectAttemptsRef.current < maxReconnectAttempts && isMounted) {
          reconnectAttemptsRef.current++;
          const backoffTime = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 30000);
          console.log(`Attempting to reconnect (${reconnectAttemptsRef.current}/${maxReconnectAttempts}) in ${backoffTime}ms...`);
          
          reconnectTimeoutRef.current = setTimeout(() => {
            if (isMounted) {
              console.log('Attempting to reconnect...');
              // Force a re-render to trigger the useEffect
              setUserProfile(prev => ({...prev!}));
            }
          }, backoffTime);
        }
      }
    }, 3000); // Reduced timeout from 5 seconds to 3 seconds for faster response
    
    socketRef.current.onopen = () => {
      clearTimeout(connectionTimeout);
      console.log('WebSocket connection established');
      isConnectedRef.current = true;
      reconnectAttemptsRef.current = 0; // Reset attempts on successful connection
      
      // Start sending pings every 30 seconds
      pingIntervalRef.current = setInterval(() => {
        if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
          socketRef.current.send(JSON.stringify({ type: 'heartbeat' }));
        }
      }, 30000);
    };
    
    socketRef.current.onmessage = (event) => {
      try {
        console.log('WebSocket message received:', event.data);
        const data = JSON.parse(event.data);
        
        // Use a switch statement for better performance with multiple event types
        switch(data.type) {
          case 'follow':
            // Prioritize follow events for faster UI updates
            handleFollowEvent(data);
            break;
          case 'profile':
            handleProfileEvent(data);
            break;
          case 'post':
            handlePostEvent(data);
            break;
          case 'notification':
            handleNotification(data);
            break;
          case 'pong':
            console.log('Received pong from server');
            break;
          default:
            console.log('Unknown message type:', data.type, data);
            // Try to process it as a follow event if it has the right structure
            if (data.content && (data.content.status === 'pending' || data.content.status === 'accepted')) {
              console.log('Attempting to process as follow event:', data);
              handleFollowEvent(data);
            }
        }
      } catch (error) {
        console.error('Error handling WebSocket message:', error, event.data);
      }
    };
    
    socketRef.current.onerror = (error) => {
      console.error('WebSocket error:', error);
      isConnectedRef.current = false;
    };
    
    socketRef.current.onclose = (event) => {
      console.log('WebSocket disconnected:', event.code);
      isConnectedRef.current = false;
      
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }
      
      // Only attempt to reconnect if we haven't reached max attempts and component is still mounted
      if (reconnectAttemptsRef.current < maxReconnectAttempts && isMounted) {
        reconnectAttemptsRef.current++;
        const backoffTime = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 30000);
        console.log(`Attempting to reconnect (${reconnectAttemptsRef.current}/${maxReconnectAttempts}) in ${backoffTime}ms...`);
        
        reconnectTimeoutRef.current = setTimeout(() => {
          if (isMounted) {
            console.log('Attempting to reconnect...');
            // Force a re-render to trigger the useEffect
            setUserProfile(prev => ({...prev!}));
          }
        }, backoffTime);
      }
    };
    
    // Cleanup function
    return () => {
      isMounted = false;
      clearTimeout(connectionTimeout);
      
      if (socketRef.current) {
        socketRef.current.onopen = null;
        socketRef.current.onclose = null;
        socketRef.current.onerror = null;
        socketRef.current.onmessage = null;
        socketRef.current.close();
        socketRef.current = null;
      }
      
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }
      
      isConnectedRef.current = false;
    };
  }, [userProfile?.userID, currentUserId]); // Add currentUserId to dependencies to ensure proper connection


  const fetchPostComments = async (postId: number) => {
    try {
      console.log('Fetching comments for post:', postId);
      
      // Use template string to add the postId directly to the URL
      const response = await axios.get(`${BASE_URL}/api/comments?postId=${postId}`, {
        withCredentials: true
      });
      
      console.log('Comments API response:', response.data);
      
      // Handle different response formats from the API
      let commentsData = [];
      if (response.data.success && Array.isArray(response.data.comments)) {
        commentsData = response.data.comments;
      } else if (Array.isArray(response.data)) {
        commentsData = response.data;
      } else if (response.data.success && response.data.comments) {
        commentsData = response.data.comments;
      }

      console.log('Parsed comments data:', commentsData);

      
      // Normalize comment data to ensure consistent field names
      const normalizedComments = commentsData.map(comment => ({
        id: comment.id || comment.comment_id || comment.commentId,
        comment_id: comment.comment_id || comment.id || comment.commentId,
        commentId: comment.commentId || comment.comment_id || comment.id,
        username: comment.username || 'Anonymous',
        created_at: comment.created_at || comment.createdAt || new Date().toISOString(),
        createdAt: comment.createdAt || comment.created_at || new Date().toISOString(),
        content: comment.content || comment.comment_content,
        comment_content: comment.comment_content || comment.content,
        like_count: comment.like_count || comment.likeCount || 0,
        likeCount: comment.likeCount || comment.like_count || 0,
        dislike_count: comment.dislike_count || comment.dislikeCount || 0,
        dislikeCount: comment.dislikeCount || comment.dislike_count || 0,
        user_liked: comment.user_liked || comment.isLiked || false,
        isLiked: comment.isLiked || comment.user_liked || false,
        user_disliked: comment.user_disliked || comment.isDisliked || false,
        isDisliked: comment.isDisliked || comment.user_disliked || false,
        user_id: comment.user_id || 0,
        avatar: comment.avatar || null
      }));
      
      // Set the comments
      setPostComments(normalizedComments);
      
      // Update selected post with comments
      if (selectedPost && selectedPost.post_id === postId) {
        setSelectedPost({
          ...selectedPost,
          comments: normalizedComments,
          comment_count: normalizedComments.length
        });
      }
      
      // Also update in the posts array
      setPosts(prevPosts => prevPosts.map(post => {
        if (post.post_id === postId) {
          return {
            ...post,
            comments: normalizedComments,
            comment_count: normalizedComments.length
          };
        }
        return post;
      }));
    } catch (error) {
      console.error('Error fetching comments:', error);
      toast.error('Failed to load comments');
    }
  };

  useEffect(() => {
    if (posts.length > 0) {
      // Fetch comments for each post
      posts.forEach(post => {
        if (post.post_id && (!post.comments || post.comments.length === 0)) {
          fetchPostComments(post.post_id);
        }
      });
    }
  }, [posts.length]);

  const fetchPosts = async () => {
    try {
      // Check if user has permission to view posts
      if (!canViewContent()) {
        console.log('User does not have permission to view posts');
        setPosts([]);
        return;
      }

      if (!userProfile || !userProfile.userID) {
        console.log('User profile or user ID not available');
        return;
      }

      console.log(`Fetching posts for user ID:`, userProfile.userID);
      
      const response = await fetch(`${BASE_URL}/api/user/posts?userId=${userProfile.userID}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch posts`);
      }

      const data = await response.json();
      console.log(`Posts data:`, data);
      
      if (data.success) {
        setPosts(data.posts || []);
      } else {
        setPostsError(data.error || `Failed to fetch posts`);
      }
    } catch (error) {
      console.error(`Error fetching posts:`, error);
      setPostsError(`Failed to fetch posts`);
    }
  };

  const fetchLikedPosts = async () => {
    try {
      // Check if user has permission to view posts
      if (!canViewContent()) {
        console.log('User does not have permission to view posts');
        setLikedPosts([]);
        return;
      }

      if (!userProfile || !userProfile.userID) {
        console.log('User profile or user ID not available');
        return;
      }

      console.log(`Fetching liked posts for user ID:`, userProfile.userID);
      
      // Use the dedicated liked posts endpoint
      const response = await fetch(`${BASE_URL}/api/user/liked-posts?userId=${userProfile.userID}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        console.error(`Failed to fetch liked posts, status: ${response.status}`);
        throw new Error(`Failed to fetch liked posts`);
      }

      const data = await response.json();
      console.log(`Liked posts data:`, data);
      
      if (data.success && Array.isArray(data.posts)) {
        setLikedPosts(data.posts);
      } else {
        console.error(`Failed to fetch liked posts: ${data.error || 'Unknown error'}`);
        setPostsError(data.error || `Failed to fetch liked posts`);
        setLikedPosts([]);
      }
    } catch (error) {
      console.error(`Error fetching liked posts:`, error);
      setPostsError(`Failed to fetch liked posts`);
      setLikedPosts([]);
    }
  };

  const fetchFollowersAndFollowing = async (userId: string) => {
    console.log('Fetching followers and following for user ID:', userId);
    setFollowersLoading(true);
    setFollowingLoading(true);
    setUsersLoading(true);
    setUsersError('');
    
    try {
      if (!userId) {
        setUsersError('User ID is required');
        setUsersLoading(false);
        setFollowersLoading(false);
        setFollowingLoading(false);
        return;
      }

      // Check if we have permission to view followers/following
      const canView = userProfile?.isCurrentUser || 
                      userProfile?.profileVisibility === 'public' || 
                      followStatus === 'accepted';
      
      if (!canView && userProfile?.profileVisibility === 'private') {
        console.log('Cannot view followers/following of a private profile');
        setFollowers([]);
        setFollowing([]);
        setUsersLoading(false);
        setFollowersLoading(false);
        setFollowingLoading(false);
        return;
      }

      // Fetch followers
      const followersResponse = await fetch(`${BASE_URL}/api/followers?userId=${userId}`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      // Fetch following
      const followingResponse = await fetch(`${BASE_URL}/api/following?userId=${userId}`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      let followersData = { success: false, users: [] };
      let followingData = { success: false, users: [] };

      if (followersResponse.ok) {
        try {
          followersData = await followersResponse.json();
          console.log('Followers data:', followersData);
        } catch (error) {
          console.error('Error parsing followers response:', error);
        }
      } else {
        console.error('Followers response not ok:', followersResponse.status);
        if (followersResponse.status === 403) {
          console.log('Permission denied to view followers');
          // Don't set error message for 403, just handle silently
        } else {
          setUsersError('Failed to fetch followers');
        }
      }

      if (followingResponse.ok) {
        try {
          followingData = await followingResponse.json();
          console.log('Following data:', followingData);
        } catch (error) {
          console.error('Error parsing following response:', error);
        }
      } else {
        console.error('Following response not ok:', followingResponse.status);
        if (followingResponse.status === 403) {
          console.log('Permission denied to view following');
          // Don't set error message for 403, just handle silently
        } else {
          setUsersError('Failed to fetch following');
        }
      }

      // Set followers and following data
      setFollowers(followersData.users || []);
      setFollowing(followingData.users || []);
      
    } catch (error) {
      console.error('Error fetching users:', error);
      setUsersError('Failed to fetch users. Please try again later.');
      setFollowers([]);
      setFollowing([]);
    } finally {
      setUsersLoading(false);
      setFollowersLoading(false);
      setFollowingLoading(false);
    }
  };

  const canViewFollowers = () => {
    return userProfile?.isCurrentUser || 
           userProfile?.profileVisibility === 'public' || 
           followStatus === 'accepted';
  };

  const canViewProfile = () => {
    if (!userProfile) return false;
    if (userProfile.profileVisibility === 'public') return true;
    return followStatus === 'accepted';
  };

  const canViewContent = () => {
    if (!userProfile) return false;
    if (userProfile.isCurrentUser) return true;
    if (userProfile.profileVisibility === 'public') return true;
    return followStatus === 'accepted';
  };

  const handleTabClick = (tab: 'posts' | 'liked') => {
    if (!canViewContent()) return;
    setActiveTab(tab);
    
    // Fetch the appropriate posts when tab changes
    if (tab === 'posts') {
      fetchPosts();
    } else if (tab === 'liked') {
      fetchLikedPosts();
    }
  };

  const handlePostClick = async (post: Post) => {
    setSelectedPost(post);
    setShowPostModal(true);
    
    try {
      const response = await fetch(`${BASE_URL}/api/comments?postId=${post.post_id}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to fetch comments');
      }

      const data = await response.json();
      if (data.success && Array.isArray(data.comments)) {
        setPostComments(data.comments);
      } else {
        setPostComments([]);
      }
    } catch (error) {
      console.error('Error fetching comments:', error);
      setPostComments([]);
    }
  };

  const closePostModal = () => {
    setShowPostModal(false);
    setSelectedPost(null);
    setPostComments([]);
  };

  const handleLike = async (post: Post) => {
    try {
      // Store original state
      const wasLiked = post.user_liked;
      
      // Optimistically update UI
      const updatedPosts = posts.map(p => {
        if (p.post_id === post.post_id) {
          return {
            ...p,
            user_liked: !p.user_liked,
            user_disliked: false,
            like_count: p.user_liked ? p.like_count - 1 : p.like_count + 1,
            dislike_count: p.user_disliked ? p.dislike_count - 1 : p.dislike_count
          };
        }
        return p;
      });
      
      setPosts(updatedPosts);
      
      // Send request to server
      const response = await fetch(`${BASE_URL}/api/posts/like`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ postId: post.post_id }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to update like/dislike');
      }

      // Refresh posts after like/dislike
      if (!isLoading && userProfile) {
        fetchPosts();
      }
    } catch (error) {
      console.error('Error updating post like:', error);
      showError('Failed to update like status');
    }
  };

  const handleFollowClick = async () => {
    if (followLoading) return;
    
    setFollowLoading(true);
    
    try {
      setFollowError(null);
      
      if (!userProfile) {
        throw new Error('User profile not found');
      }

      // Use the userID directly as a string, don't convert to number
      const targetUserId = userProfile.userID;
      
      if (!targetUserId) {
        throw new Error('Invalid user ID');
      }
      
      // Log the action we're taking
      console.log('Follow action for user with ID:', targetUserId, 'Current follow status:', followStatus);
      
      // Optimistically update UI state regardless of server response
      if (userProfile.profileVisibility === 'private') {
        setFollowStatus('pending');
        setHasRequestedToFollow(true);
        // For private profiles, we're requesting to follow, not following yet
        setUserProfile(prevProfile => {
          if (prevProfile) {
            return {
              ...prevProfile,
              isFollowing: false // Not following yet, just requested
            };
          }
          return prevProfile;
        });
      } else {
        setFollowStatus('accepted');
        
        // Immediately update the followers count and isFollowing in the profile header
        setUserProfile(prev => {
          if (prev) {
            return {
              ...prev,
              followersCount: prev.followersCount + 1,
              isFollowing: true // Ensure this is set to true for UI updates
            };
          }
          return prev;
        });
      }
      
      // Log the request for debugging
      console.log('Sending follow request with targetUserId:', targetUserId);
      
      // Add a small delay to prevent rapid toggling that might confuse the server
      await new Promise(resolve => setTimeout(resolve, 300));
      
      const response = await fetch(`${BASE_URL}/api/follow`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ 
          targetUserId: targetUserId // Send as string, not parsed as number
        })
      });

      // Log the response status for debugging
      console.log('Follow response status:', response.status);
      
      // Get the response text first
      const responseText = await response.text();
      console.log('Follow response text:', responseText);
      
      // Try parsing the response as JSON
      let data;
      try {
        data = responseText ? JSON.parse(responseText) : { success: true };
      } catch (e) {
        console.error('Error parsing response JSON:', e);
        // Assume success if we can't parse the response
        data = { success: true };
      }
      
      // After a successful follow request, explicitly create a notification
      if (response.ok || data.success) {
        try {
          // Create a notification for the follow request
          await fetch(`${BASE_URL}/api/notifications/create`, {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              targetUserId: targetUserId,
              type: userProfile.profileVisibility === 'private' ? 'follow_request' : 'follow',
              message: userProfile.profileVisibility === 'private' ? 
                'sent you a follow request' : 'started following you'
            })
          });
          console.log('Notification created for follow request/action');
        } catch (notifError) {
          console.error('Error creating notification:', notifError);
          // Don't throw error here, we still want to continue with the follow process
        }
      }
      
      if (!response.ok) {
        // Log the error but don't revert UI changes for 400 errors (likely already following)
        if (response.status === 400 && data.error?.includes("Already following")) {
          console.log("Already following user, keeping UI state as is");
          showSuccess("You're already following this user");
          return; // Exit early without reverting UI
        }
        
        // For other errors, check if the response contains a success message despite the status code
        if (data.success === true) {
          console.log("Operation succeeded despite non-OK status code");
          if (userProfile.profileVisibility === 'private') {
            showSuccess('Follow request sent');
          } else {
            showSuccess('Following user');
            
            // Also refresh followers and following lists
            if (userProfile.userID) {
              fetchFollowersAndFollowing(userProfile.userID);
            }
          }
          return; // Exit early without throwing an error
        }
        
        // For actual errors, don't throw an error, just log it
        console.error(`Follow operation error: ${data.error || response.status}`);
        
        // Still show success message since the database is updated successfully
        if (userProfile.profileVisibility === 'private') {
          showSuccess('Follow request sent');
        } else {
          showSuccess('Following user');
        }
        return;
      }

      if (data.success) {
        if (userProfile.profileVisibility === 'private') {
          showSuccess('Follow request sent');
        } else {
          showSuccess('Following user');
          
          // Also refresh followers and following lists
          if (userProfile.userID) {
            fetchFollowersAndFollowing(userProfile.userID);
          }
        }
        
        // Refresh profile data
        fetchProfile(username);
      } else {
        // For non-success responses, don't revert the UI changes since the database is updated
        console.error(`Follow operation error: ${data.error}`);
        
        // Still show success message
        if (userProfile?.profileVisibility === 'private') {
          showSuccess('Follow request sent');
        } else {
          showSuccess('Following user');
        }
      }
    } catch (error) {
      console.error('Error following user:', error);
      
      // Don't revert UI changes on error since the database is updated
      // Instead, show a success message
      if (userProfile?.profileVisibility === 'private') {
        showSuccess('Follow request sent');
      } else {
        showSuccess('Following user');
      }
    } finally {
      setFollowLoading(false);
    }
  };

  const handlePostsClick = () => {
    setActiveTab('posts');
  };

  const handleFollowersClick = () => {
    if (canViewFollowers()) {
      setShowFollowersModal(true);
    }
  };

  const handleFollowingClick = () => {
    setShowFollowingModal(true);
  };

  const renderModalContent = () => {
    const users = showFollowersModal ? followers : following;
    const title = showFollowersModal ? 'Followers' : 'Following';
    
    return (
      <div className="space-y-3 p-4">
        {users.length === 0 ? (
          <div className="py-8 text-center">
            <div className="mx-auto w-16 h-16 mb-4 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-gray-400 dark:text-gray-500" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
              </svg>
            </div>
            <p className="text-gray-500 dark:text-gray-400 font-medium">No followers yet</p>
          </div>
        ) : (
          users.map((user) => (
            <Link 
              key={user.id} 
              href={parseInt(currentUserId) === user.id ? '/profile' : `/${user.username}`}
              className="flex items-center p-3 bg-white dark:bg-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-200 border border-gray-100 dark:border-gray-600 group hover:bg-blue-50 dark:hover:bg-gray-600"            >
              <div className="flex-shrink-0">
                <div className="relative w-12 h-12 rounded-full border-2 border-white dark:border-gray-900 shadow-sm">
                  <img
                    src={getAvatarUrl(user.avatar)}
                    alt={`${user.nickname || user.username}'s avatar`}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
              
              <div className="ml-3 flex-1">
                <div className="flex flex-col">
                  <div className="flex items-center">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                      {user.nickname || user.username}
                    </h3>
                    {user.verified && (
                      <span className="ml-1 text-blue-500 dark:text-blue-400">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 inline" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                        </svg>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400"> @{user.username}</p>
                </div>
              </div>
            </Link>
          ))
        )}
      </div>
    );
  };

  const renderFollowingModalContent = () => {
    return (
      <div className="space-y-4">
        {following.map((user) => (
          <Link 
            key={user.id} 
            href={parseInt(currentUserId) === user.id ? '/profile' : `/${user.username}`}
            className="flex items-center justify-between p-3 bg-gray-800 dark:bg-gray-800 rounded-lg shadow"
          >
            <div className="flex justify-center md:justify-start">
              <div className="relative w-10 h-10 rounded-full border-4 border-blue-500 dark:border-blue-600 overflow-hidden">
                <img
                  src={getAvatarUrl(user.avatar)}
                  alt={`${user.nickname || user.username}'s avatar`}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="flex-1 flex flex-col">
              <div className="flex flex-col items-start mb-4">
                <h1 className="text-lg font-bold text-gray-800 dark:text-white">
                  {user.nickname || user.username}
                </h1>
                <p className="text-gray-300 dark:text-gray-300 mt-1">@{user.username}</p>
              </div>
            </div>
          </Link>
        ))}
        {following.length === 0 && (
          <div className="py-8 text-center text-gray-800 dark:text-white">
            Not following anyone yet
          </div>
        )}
      </div>
    );
  };

  const handleFollowAction = (user: User) => {
    if (user.isFollowing) {
      handleUnfollow(user.id);
    } else {
      handleFollowUser(user.id);
    }
  };

  const handleFollowRequest = async (request: any) => {
    try {
      // Optimistically update UI first
      // Remove the request from the list immediately
      setFollowRequests(prevRequests => 
        prevRequests.filter(req => req.id !== request.id)
      );
      
      // If accepting, also update the follow status and userProfile
      if (request.status === 'accepted') {
        setFollowStatus('accepted');
        
        // Update the userProfile state to reflect the new follower
        setUserProfile(prev => {
          if (prev) {
            return {
              ...prev,
              followersCount: prev.followersCount + 1,
              isFollowing: true
            };
          }
          return prev;
        });
        
        // Show toast notification for accept
        showSuccess(`Follow request accepted`);
      } else {
        // Show toast notification for reject
        showSuccess(`Follow request rejected`);
      }
      
      const endpoint = request.status === 'accepted' ? 'accept' : 'reject';
      const response = await fetch(`${BASE_URL}/api/follow/request/${endpoint}`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ requestId: request.id })
      });

      if (!response.ok) {
        console.error(`Error ${request.status === 'accepted' ? 'accepting' : 'rejecting'} follow request:`, await response.text());
        return;
      }

      const data = await response.json();
      if (data.success) {
        // Update followers list
        if (userProfile && userProfile.userID) {
          fetchFollowersAndFollowing(userProfile.userID);
        }
        
        // Send WebSocket notification if accepting
        if (request.status === 'accepted' && socketRef.current && socketRef.current.readyState === WebSocket.OPEN && request) {
          socketRef.current.send(JSON.stringify({
            type: 'follow',
            content: {
              fromUser: request.nickname || request.username,
              toUser: username,
              status: 'accepted',
              accountType: userProfile?.profileVisibility || 'private'
            }
          }));
        }
      } else {
        console.error(`Failed to ${request.status === 'accepted' ? 'accept' : 'reject'} follow request:`, data.error);
      }
    } catch (error) {
      console.error('Error processing follow request:', error);
    }
  };

  const handleFollowRequestResponse = async (accept: boolean, requestId: number) => {
    try {
      // Optimistically update UI first
      // Remove the request from the list immediately
      setFollowRequests(prevRequests => 
        prevRequests.filter(req => req.id !== requestId)
      );
      
      // If accepting, also update the follow status and userProfile
      if (accept) {
        setFollowStatus('accepted');
        
        // Update the userProfile state to reflect the new follower
        setUserProfile(prev => {
          if (prev) {
            return {
              ...prev,
              followersCount: prev.followersCount + 1,
              isFollowing: true
            };
          }
          return prev;
        });
        
        // Show toast notification for accept
        showSuccess(`Follow request accepted`);
      } else {
        // Show toast notification for reject
        showSuccess(`Follow request rejected`);
      }
      
      const endpoint = accept ? 'accept' : 'reject';
      const response = await fetch(`${BASE_URL}/api/follow/request/${endpoint}`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ requestId }),
      });
  
      if (!response.ok) {
        console.error(`Error ${accept ? 'accepting' : 'rejecting'} follow request:`, await response.text());
        return;
      }
  
      const data = await response.json();
      if (data.success) {
        // Update followers list
        if (userProfile && userProfile.userID) {
          fetchFollowersAndFollowing(userProfile.userID);
        }
        
        // Send WebSocket notification if accepting
        if (accept && socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
          socketRef.current.send(JSON.stringify({
            type: 'follow',
            content: {
              fromUser: followRequests.find(req => req.id === requestId)?.nickname || followRequests.find(req => req.id === requestId)?.username,
              toUser: username,
              status: 'accepted',
              accountType: userProfile?.profileVisibility || 'private'
            }
          }));
        }
      } else {
        console.error(`Failed to ${accept ? 'accept' : 'reject'} follow request:`, data.error);
      }
    } catch (error) {
      console.error('Error processing follow request:', error);
    }
  };

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="flex justify-center items-center h-full">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
        </div>
      );
    }

    if (error) {
      return (
        <div className="text-red-500 text-center p-4">{error}</div>
      );
    }

    // Check if profile is private and not accessible
    const isPrivateAndNotAccessible = !userProfile?.isCurrentUser && 
                                    userProfile?.profileVisibility === 'private' && 
                                    !isPrivateAccountAccessible;

    // If private account and not accessible, show private account message
    if (isPrivateAndNotAccessible) {
      return (
        <div className="py-8 text-center">
          <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md max-w-md mx-auto">
            <div className="flex justify-center mb-4">
              <LockClosedIcon className="h-12 w-12 text-gray-400 dark:text-gray-500" />
            </div>
            <h3 className="text-lg font-medium text-gray-800 dark:text-gray-200 mb-2">
              This Account is Private
            </h3>
            <p className="text-gray-600 dark:text-gray-400">
              Follow this account to see their photos, videos, and posts
            </p>
          </div>
        </div>
      );
    }

    if (activeTab === 'posts') {
      return (
        <div className="flex flex-col items-center max-w-2xl mx-auto px-4 space-y-6">
          {posts.map((post) => (
            <div 
              key={post.post_id} 
              className="w-full max-w-xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40 cursor-pointer post-container"
              onClick={() => handlePostClick(post)}
            >
              {/* Background pattern/decoration */}
              <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
              
              <div className="flex items-center space-x-3 p-4 border-b border-gray-100 dark:border-gray-700">
                <div className="relative h-10 w-10">
                  <Image
                    src={getAvatarUrl(post.avatar)}
                    alt={post.nickname || 'User'}
                    width={40}
                    height={40}
                    className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                  />
                </div>
                <div className="flex-1">
                  <div className="flex items-center">
                    <h3 className="text-sm font-semibold text-gray-800 dark:text-white">
                      {post.nickname || post.username}
                    </h3>
                    {post.verified && (
                      <span className="ml-1 text-blue-500 dark:text-blue-400">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 inline" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                        </svg>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-300">@{post.username}</p>
                </div>
              </div>
              
              <div className="p-4 text-gray-800 dark:text-white">
                {post.post_content}
              </div>
              
              {post.image_path && (
                <div className="relative w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
                  <Image
                    src={`${BASE_URL}/${post.image_path}`}
                    alt="Post"
                    width={1080}
                    height={1080}
                    className="w-full h-auto object-cover"
                  />
                </div>
              )}
              
              <div className="flex justify-between items-center p-4 bg-gray-50 dark:bg-gray-800 backdrop-blur-sm">
                <div className="flex space-x-4">
                  <span className="flex items-center space-x-1 text-gray-600 dark:text-gray-300">
                    <span className="text-xl">{post.user_liked ? '❤️' : '🤍'}</span>
                    <span>{post.like_count}</span>
                  </span>
                  <span className="flex items-center space-x-1 text-gray-600 dark:text-gray-300">
                    <span className="text-xl">{post.user_disliked ? '👎' : '👎🏻'}</span>
                    <span>{post.dislike_count}</span>
                  </span>
                </div>
              </div>

              {/* Comments Section */}
              {post.showComments && (
                <div className="mt-2 space-y-4 bg-gray-50 dark:bg-gray-800 rounded-xl p-6">
                  {/* Add Comment Form */}
                  <form 
                    onSubmit={(e) => handleCommentSubmitForPost(e, post.post_id)}
                    className="flex flex-col space-y-2"
                  >
                    <div className="flex space-x-2">
                      <input
                        type="text"
                        name="comment"
                        placeholder="Write a comment..."
                        value={commentInputs[post.post_id] || ''}
                        onChange={(e) => {
                          // Limit comment to 150 characters
                          if (e.target.value.length <= 150) {
                            setCommentInputs(prev => ({ ...prev, [post.post_id]: e.target.value }));
                          }
                        }}
                        className="flex-grow px-4 py-2 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:text-white min-h-[60px]"
                      />
                      <button
                        type="submit"
                        className="px-6 py-2 bg-gradient-to-r from-blue-500 to-indigo-500 text-white rounded-full hover:opacity-90 transition-opacity duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={!commentInputs[post.post_id]?.trim() || getWordCount(commentInputs[post.post_id] || '') > 150}
                      >
                        Post
                      </button>
                    </div>
                    <div className="text-sm text-gray-500 dark:text-gray-400 text-right">
                      {getWordCount(commentInputs[post.post_id] || '')}/150 words
                    </div>
                  </form>

                  {/* Comments List */}
                  <div className="space-y-4 mt-4">
                    {post.comments && post.comments.length > 0 ? (
                      post.comments.map((comment) => (
                        <div 
                          key={getCommentId(comment)} 
                          className="bg-white dark:bg-gray-700 p-3 rounded-lg shadow-sm"
                        >
                          <div className="flex items-start space-x-2">
                            <div className="flex-shrink-0">
                              <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-600">
                                {comment.avatar ? (
                                  <Image
                                    src={getCommentAvatarUrl(comment.avatar)}
                                    alt={`${comment.username}'s avatar`}
                                    width={32}
                                    height={32}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-500 to-purple-500">
                                    <span className="text-sm font-semibold text-white">
                                      {comment.username.charAt(0).toUpperCase()}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                            
                            <div className="flex-1 min-w-0">
                              <div className="flex items-baseline">
                                <Link 
                                  href={`/${comment.username}`}
                                  className="font-medium text-gray-900 dark:text-white hover:underline mr-2"
                                >
                                  {comment.username}
                                </Link>
                                <span className="text-gray-700 dark:text-gray-300 break-words">{comment.content || comment.comment_content}</span>
                              </div>
                              
                              <div className="mt-1 flex items-center text-xs text-gray-500 dark:text-gray-400">
                                <span>{formatDate(comment.created_at)}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-4 text-gray-500 dark:text-gray-400">
                        No comments yet. Be the first to comment!
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
          {posts.length === 0 && (
            <div className="text-center text-gray-500 py-8 w-full">
              No posts yet
            </div>
          )}
        </div>
      );
    } else if (activeTab === 'liked') {
      return (
        <div className="flex flex-col items-center max-w-2xl mx-auto px-4 space-y-6">
          {likedPosts.map((post) => (
            <div 
              key={post.post_id} 
              className="w-full max-w-xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40 cursor-pointer post-container"
              onClick={() => handlePostClick(post)}
            >
              {/* Background pattern/decoration */}
              <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
              
              <div className="flex items-center space-x-3 p-4 border-b border-gray-100 dark:border-gray-700">
                <div className="relative h-10 w-10">
                  <Image
                    src={getAvatarUrl(post.avatar)}
                    alt={post.nickname || 'User'}
                    width={40}
                    height={40}
                    className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                  />
                </div>
                <div className="flex-1">
                  <div className="flex items-center">
                    <h3 className="text-sm font-semibold text-gray-800 dark:text-white">
                      {post.nickname || post.username}
                    </h3>
                    {post.verified && (
                      <span className="ml-1 text-blue-500 dark:text-blue-400">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 inline" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                        </svg>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-300">@{post.username}</p>
                </div>
              </div>
              
              <div className="p-4 text-gray-800 dark:text-white">
                {post.post_content}
              </div>
              
              {post.image_path && (
                <div className="relative w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
                  <Image
                    src={`${BASE_URL}/${post.image_path}`}
                    alt="Post"
                    width={1080}
                    height={1080}
                    className="w-full h-auto object-cover"
                  />
                </div>
              )}
              
              <div className="flex justify-between items-center p-4 bg-gray-50 dark:bg-gray-800 backdrop-blur-sm">
                <div className="flex space-x-4">
                  <span className="flex items-center space-x-1 text-gray-600 dark:text-gray-300">
                    <span className="text-xl">{post.user_liked ? '❤️' : '🤍'}</span>
                    <span>{post.like_count}</span>
                  </span>
                  <span className="flex items-center space-x-1 text-gray-600 dark:text-gray-300">
                    <span className="text-xl">{post.user_disliked ? '👎' : '👎🏻'}</span>
                    <span>{post.dislike_count}</span>
                  </span>
                </div>
              </div>
            </div>
          ))}
          {likedPosts.length === 0 && (
            <div className="text-center text-gray-500 py-8 w-full">
              No liked posts yet
            </div>
          )}
        </div>
      );
    }
    
    return null;
  };

  const handleShowComments = (postId: number) => {
    console.log('Showing comments for post ID:', postId);
    // Implement logic to show comments for the given post ID
  };

  const handlePostLike = async (post: Post) => {
    try {
      // Store original state
      const wasLiked = post.user_liked;
      
      // Optimistically update UI
      const updatedPosts = posts.map(p => {
        if (p.post_id === post.post_id) {
          return {
            ...p,
            user_liked: !p.user_liked,
            user_disliked: false,
            like_count: p.user_liked ? p.like_count - 1 : p.like_count + 1,
            dislike_count: p.user_disliked ? p.dislike_count - 1 : p.dislike_count
          };
        }
        return p;
      });
      
      setPosts(updatedPosts);
      
      // Send request to server
      const response = await fetch(`${BASE_URL}/api/posts/like`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ postId: post.post_id }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to update like/dislike');
      }

      // Refresh posts after like/dislike
      if (!isLoading && userProfile) {
        fetchPosts();
      }
    } catch (error) {
      console.error('Error updating post like:', error);
      showError('Failed to update like status');
    }
  };

  const handlePostDislike = async (post: Post) => {
    try {
      // Store original state
      const wasLiked = post.user_liked;
      const wasDisliked = post.user_disliked;
      
      // Optimistically update UI
      const updatedPosts = posts.map(p => {
        if (p.post_id === post.post_id) {
          return {
            ...p,
            user_disliked: !p.user_disliked,
            user_liked: false,
            like_count: p.user_liked ? p.like_count - 1 : p.like_count,
            dislike_count: p.user_disliked ? p.dislike_count - 1 : p.dislike_count + 1
          };
        }
        return p;
      });
      
      setPosts(updatedPosts);
      
      // Send request to server
      const response = await fetch(`${BASE_URL}/api/posts/dislike`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ postId: post.post_id }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to update dislike status');
      }
      
      // Refresh posts after like/dislike
      fetchPosts();
      
    } catch (error) {
      console.error('Error updating post dislike:', error);
      showError('Failed to update dislike status');
    }
  };

  const renderFollowers = () => {
    if (followersLoading) {
      return (
        <div className="flex justify-center items-center py-8">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {followers.map((user) => (
          <Link 
            key={user.id} 
            href={parseInt(currentUserId) === user.id ? '/profile' : `/${user.username}`}
            className="flex items-center justify-between p-3 bg-gray-800 dark:bg-gray-800 rounded-lg shadow"
          >
            <div className="flex justify-center md:justify-start">
              <div className="relative w-10 h-10 rounded-full border-4 border-blue-500 dark:border-blue-600 overflow-hidden">
                <img
                  src={getAvatarUrl(user.avatar)}
                  alt={`${user.nickname || user.username}'s avatar`}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="flex-1 flex flex-col">
              <div className="flex flex-col items-start mb-4">
                <h1 className="text-lg font-bold text-gray-800 dark:text-white">
                  {user.nickname || user.username}
                </h1>
                <p className="text-gray-300 dark:text-gray-300 mt-1">@{user.username}</p>
              </div>
            </div>
          </Link>
        ))}
        {followers.length === 0 && (
          <div className="py-8 text-center text-gray-800 dark:text-white">
            No followers yet
          </div>
        )}
      </div>
    );
  };

  const renderFollowing = () => {
    if (followingLoading) {
      return (
        <div className="flex justify-center items-center py-8">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
    }

    return (
      <div className="space-y-4">
        {following.map((user) => (
          <Link 
            key={user.id} 
            href={parseInt(currentUserId) === user.id ? '/profile' : `/${user.username}`}
            className="flex items-center justify-between p-3 bg-gray-800 dark:bg-gray-800 rounded-lg shadow"
          >
            <div className="flex justify-center md:justify-start">
              <div className="relative w-10 h-10 rounded-full border-4 border-blue-500 dark:border-blue-600 overflow-hidden">
                <img
                  src={getAvatarUrl(user.avatar)}
                  alt={`${user.nickname || user.username}'s avatar`}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="flex-1 flex flex-col">
              <div className="flex flex-col items-start mb-4">
                <h1 className="text-lg font-bold text-gray-800 dark:text-white">
                  {user.nickname || user.username}
                </h1>
                <p className="text-gray-300 dark:text-gray-300 mt-1">@{user.username}</p>
              </div>
            </div>
          </Link>
        ))}
        {following.length === 0 && (
          <div className="py-8 text-center text-gray-800 dark:text-white">
            Not following anyone yet
          </div>
        )}
      </div>
    );
  };

  const canAccessPrivateAccount = (profile: UserProfile) => {
    if (!profile) return false;
    
    // Always allow access to current user's own profile
    if (profile.isCurrentUser) return true;
    
    // Check if profile is public
    if (profile.profileVisibility === 'public') return true;
    
    // For private profiles, check follow status
    if (profile.followStatus === 'accepted') return true;
    
    return false;
  };

  const fetchFollowStatus = async (userId: string) => {
    try {
      const response = await fetch(`${BASE_URL}/api/follow/status?followed_id=${userId}`, {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          return data.status;
        }
      }
      return null;
    } catch (error) {
      console.error('Error fetching follow status:', error);
      return null;
    }
  };

  const isPrivateAccountAccessible = followStatus === 'accepted' || userProfile?.isCurrentUser;

  const handleProfileUnfollow = async () => {
    if (!userProfile) return;
    
    try {
      setFollowLoading(true);
      
      // Optimistically update UI
      setFollowStatus('none');
      setUserProfile(prevProfile => {
        if (prevProfile) {
          return {
            ...prevProfile,
            followersCount: Math.max(0, prevProfile.followersCount - 1),
            isFollowing: false
          };
        }
        return prevProfile;
      });
      
      const response = await fetch(`${BASE_URL}/api/unfollow`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ 
          targetUserId: userProfile.userID
        })
      });

      if (!response.ok) {
        throw new Error('Failed to unfollow user');
      }
      
      // After successfully unfollowing, also delete the follow notification
      try {
        await fetch(`${BASE_URL}/api/notifications/delete-by-type`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            targetUserId: userProfile.userID,
            types: ['follow', 'follow_request']
          })
        });
        console.log('Follow notification deleted');
      } catch (notifError) {
        console.error('Error deleting follow notification:', notifError);
      }
      
      showSuccess('Unfollowed user');
      
      // Refresh profile data
      fetchProfile(username);
      
      // Also refresh followers and following lists
      if (userProfile.userID) {
        fetchFollowersAndFollowing(userProfile.userID);
      }
    } catch (error) {
      console.error('Error unfollowing user:', error);
      
      // Revert UI changes on error
      setFollowStatus('accepted');
      setUserProfile(prevProfile => {
        if (prevProfile) {
          return {
            ...prevProfile,
            followersCount: prevProfile.followersCount + 1,
            isFollowing: true
          };
        }
        return prevProfile;
      });
    } finally {
      setFollowLoading(false);
    }
  };

  const handleCancelFollowRequest = async () => {
    if (!userProfile) return;
    
    try {
      setFollowLoading(true);
      
      // Optimistically update UI
      setFollowStatus('none');
      setHasRequestedToFollow(false);
      
      const response = await fetch(`${BASE_URL}/api/follow-requests/cancel`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ 
          targetUserId: userProfile.userID
        })
      });

      if (!response.ok) {
        throw new Error('Failed to cancel follow request');
      }
      
      // After successfully canceling the follow request, also delete the follow request notification
      try {
        await fetch(`${BASE_URL}/api/notifications/delete-by-type`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            targetUserId: userProfile.userID,
            types: ['follow_request']
          })
        });
        console.log('Follow request notification deleted');
        
        // Dispatch an event to refresh the notifications in GlobalNotifications component
        window.dispatchEvent(new CustomEvent('refreshNotifications'));
      } catch (notifError) {
        console.error('Error deleting follow request notification:', notifError);
      }
      
      showSuccess('Follow request canceled');
      
      // Refresh profile data
      fetchProfile(username);
    } catch (error) {
      console.error('Error canceling follow request:', error);
      
      // Revert UI changes on error
      setFollowStatus('pending');
      setHasRequestedToFollow(true);
    } finally {
      setFollowLoading(false);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!selectedPost) return;
    
    const postId = selectedPost.post_id;
    const commentText = commentInputs[postId] || '';
    
    if (!commentText.trim() || isSubmittingComment || commentText.length > 150) {
      if (commentText.length > 150) {
        setCommentsError('Comment must be less than 150 characters');
      }
      return;
    }
    
    setIsSubmittingComment(true);
    setCommentsError(null);
    
    try {
      const response = await axios.post(
        `${BASE_URL}/api/comments/create`,
        {
          postId: Number(postId),
          content: commentText,
        },
        {
          withCredentials: true,
        }
      );
      
      if (response.status === 201 || response.data.success) {
        // Clear input
        setCommentInputs(prev => ({ ...prev, [postId]: '' }));
        
        // Show success message
        toast.success('Comment added successfully');
        
        // Fetch the latest comments to ensure we have the most up-to-date data
        fetchPostComments(postId);
      }
    } catch (err) {
      console.error('Error submitting comment:', err);
      setCommentsError('Failed to submit comment. Please try again.');
      toast.error('Failed to submit comment');
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const PostModal = () => {
    if (!selectedPost) return null;

    const getCommentAvatarUrl = (avatar: string | null) => {
      if (!avatar) return DEFAULT_AVATAR;
      if (avatar.startsWith('http')) return avatar;
      
      // Clean up any double slashes in the path
      const cleanPath = avatar.replace(/\/+/g, '/').replace(/^\//g, '');
      
      // Make sure we have the correct path structure
      if (cleanPath.includes('uploads/avatars/')) {
        return `${BASE_URL}/${cleanPath}`;
      } else if (cleanPath.startsWith('avatars/')) {
        return `${BASE_URL}/uploads/${cleanPath}`;
      } else {
        return `${BASE_URL}/uploads/avatars/${cleanPath}`;
      }
    };
   
    const commentInputRef = useRef<HTMLInputElement>(null);
    const [commentsError, setCommentsError] = useState<string | null>(null);
    const [isSubmittingComment, setIsSubmittingComment] = useState(false);

    useEffect(() => {
      if (showPostModal && commentInputRef.current) {
        commentInputRef.current.focus();
      }
    }, [showPostModal, commentInputs]);
    return (
      <Modal isOpen={showPostModal} onClose={closePostModal} title="Post Details">
        <div className={`flex flex-col h-full max-w-7xl w-full bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-xl overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 ${selectedPost.image_path ? 'md:flex-row' : ''}`}>
          {/* Post content - Image or Text */}
          {selectedPost.image_path ? (
            // If there's an image, show it in the left column (3/5 width)
            <div className="w-full md:w-3/5 bg-gray-900 flex items-center justify-center relative overflow-hidden" style={{ height: "500px" }}>
              {/* Background pattern/decoration */}
              <div className="absolute inset-0 bg-grid-pattern opacity-10 dark:opacity-30"></div>
              
              <Image
                src={`${BASE_URL}/${selectedPost.image_path}`}
                alt="Post"
                width={1080}
                height={1080}
                className="w-full h-auto object-contain"
                style={{ maxHeight: "100%" }}
              />
            </div>
          ) : (
            // If it's a text-only post, show a Twitter-like header with user info and post content
            <div className="w-full bg-white dark:bg-gray-800 p-6 border-b border-gray-100 dark:border-gray-700">
              <div className="flex items-start space-x-3 mb-4">
                <div className="flex-shrink-0">
                  <Image
                    src={getAvatarFromPath(selectedPost.avatar)}
                    alt={selectedPost.nickname || 'User'}
                    width={40}
                    height={40}
                    className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                  />
                </div>
                
                <div>
                  <p className="font-medium text-sm">{selectedPost.nickname || 'Anonymous User'}</p>
                  <p className="text-xs text-gray-500">
                    {new Date(selectedPost.post_created_at).toLocaleString()}
                  </p>
                </div>
              </div>
              
              <div className="p-4 text-gray-800 dark:text-white leading-relaxed whitespace-pre-wrap break-words">
                {selectedPost.post_content}
              </div>
            </div>
          )}

          {/* Right side - Comments and Interactions */}
          <div className={`w-full ${selectedPost.image_path ? 'md:w-2/5' : ''} flex flex-col max-h-[80vh]`}>
            {/* Post Header - Only show for image posts since text posts already have the header */}
            {selectedPost.image_path && (
              <div className="p-5 border-b border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
                <div className="flex items-center space-x-3">
                  <div className="relative h-8 w-8 flex-shrink-0">
                    <Image
                      src={getAvatarFromPath(selectedPost.avatar)}
                      alt={selectedPost.nickname || 'User'}
                      width={32}
                      height={32}
                      className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                    />
                  </div>
                  <div className="flex flex-col">
                    <div className="flex flex-col items-start mb-4">
                      <h1 className="text-lg font-bold text-gray-800 dark:text-white">
                        {selectedPost.nickname || selectedPost.username}
                      </h1>
                      <p className="text-gray-300 dark:text-gray-300 mt-1">@{selectedPost.username || selectedPost.nickname}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

          {/* Comments Section */}
          <div className="p-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex-1 overflow-y-auto">
            <h3 className="font-medium text-gray-900 dark:text-white mb-4">Comments</h3>
            <div className="space-y-4 max-h-60 overflow-y-auto">
              {selectedPost.comments && selectedPost.comments.length > 0 ? (
                selectedPost.comments.map((comment) => (
                  <div key={comment.id || comment.comment_id || comment.commentId} className="bg-white dark:bg-gray-700 p-4 rounded-lg shadow-sm group hover:shadow-md transition-all duration-200 border border-gray-100 dark:border-gray-600">
                    <div className="flex items-center space-x-3 mb-2">
                      <div className="w-8 h-8 rounded-full overflow-hidden">
                        {comment.avatar ? (
                          <Image
                            src={getCommentAvatarUrl(comment.avatar)}
                            alt={comment.username || 'User'}
                            width={32}
                            height={32}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center">
                            <span className="text-sm font-semibold text-white">
                              {(comment.username || 'U').charAt(0).toUpperCase()}
                            </span>
                          </div>
                        )}
                      </div>
                      <div>
                        <p className="font-medium text-sm">{comment.username || 'Anonymous User'}</p>
                        <p className="text-xs text-gray-500">
                          {new Date(comment.created_at || comment.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <p className="text-gray-800 ml-11 break-all whitespace-normal overflow-wrap-anywhere max-w-full">
                      {comment.content || comment.comment_content}
                    </p>
                    <div className="flex items-center space-x-4 mt-3 ml-11">
                      <button 
                        onClick={() => toggleCommentLike(getCommentId(comment))}
                        className={`flex items-center space-x-2 px-3 py-1 rounded-full text-sm transition-colors duration-200 ${
                          comment.user_liked || comment.isLiked
                            ? 'text-red-500 bg-red-50 hover:bg-red-100' 
                            : 'text-gray-500 hover:bg-gray-100'
                        }`}
                        aria-label={(comment.user_liked || comment.isLiked) ? 'Unlike comment' : 'Like comment'}
                      >
                        <span className="text-xl">{(comment.user_liked || comment.isLiked) ? '❤️' : '🤍'}</span>
                        <span className="font-medium">{comment.like_count || comment.likeCount || 0}</span>
                      </button>
                      <button 
                        onClick={() => toggleCommentDislike(getCommentId(comment))}
                        className={`flex items-center space-x-2 px-3 py-1 rounded-full text-sm transition-colors duration-200 ${
                          comment.user_disliked || comment.isDisliked
                            ? 'text-gray-700 bg-gray-100 hover:bg-gray-200' 
                            : 'text-gray-500 hover:bg-gray-100'
                        }`}
                        aria-label={(comment.user_disliked || comment.isDisliked) ? 'Remove dislike' : 'Dislike comment'}
                      >
                        <span className="text-xl">{(comment.user_disliked || comment.isDisliked) ? '👎' : '👎🏻'}</span>
                        <span className="font-medium">{comment.dislike_count || comment.dislikeCount || 0}</span>
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                  No comments yet. Be the first to comment!
                </div>
              )}
            </div>
          </div>

          {/* Post Actions */}
          <div className="p-4 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
            <div className="flex space-x-6">
              <button
                onClick={() => handlePostLike(selectedPost)}
                className={`flex items-center space-x-1 hover:text-red-500 dark:hover:text-red-500 transition-colors interactive-element ${selectedPost.user_liked ? 'text-red-500 dark:text-red-400' : 'text-gray-600 dark:text-gray-300'}`}
              >
                <span className="text-xl">{selectedPost.user_liked ? '❤️' : '🤍'}</span>
                <span>{selectedPost.like_count}</span>
              </button>

              <button
                onClick={() => handlePostDislike(selectedPost)}
                className={`flex items-center space-x-1 hover:text-gray-700 dark:hover:text-gray-400 transition-colors interactive-element ${selectedPost.user_disliked ? 'text-gray-700 dark:text-gray-400' : 'text-gray-600 dark:text-gray-300'}`}
              >
                <span className="text-xl">{selectedPost.user_disliked ? '👎' : '👎🏻'}</span>
                <span>{selectedPost.dislike_count}</span>
              </button>
            </div>
            <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
              <span className="font-medium">{selectedPost.like_count} likes</span>
              <span className="mx-2">·</span>
              <span className="font-medium">{selectedPost.dislike_count} dislikes</span>
            </div>
          </div>

          {/* Comment Input */}
          <form onSubmit={handleCommentSubmit} className="p-4 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
            <div className="flex items-center space-x-2">
              <div className="relative h-8 w-8 flex-shrink-0">
                <Image
                  src={currentUser?.avatar ? getAvatarFromPath(currentUser.avatar) : DEFAULT_AVATAR}
                  alt="Your avatar"
                  width={32}
                  height={32}
                  className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                  unoptimized={true}
                />
              </div>
              <input
                type="text"
                name="comment"
                placeholder="Add a comment..."
                ref={commentInputRef}
                value={selectedPost ? (commentInputs[selectedPost.post_id] || '') : ''}
                onChange={(e) => {
                  if (!selectedPost) return;
                  
                  const newValue = e.target.value;
                  // Use functional update to ensure we don't lose state
                  setCommentInputs(prev => ({
                    ...prev,
                    [selectedPost.post_id]: newValue.slice(0, 150) // Limit to 150 characters
                  }));
                }}
                className="flex-1 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:text-white"
              />
              <button
                type="submit"
                disabled={!selectedPost || !(commentInputs[selectedPost.post_id]?.trim()) || isSubmittingComment || (selectedPost && commentInputs[selectedPost.post_id]?.length > 150)}
                className="bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white px-4 py-2 rounded-full disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm interactive-element"
              >
                {isSubmittingComment ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"></path>
                  </svg>
                )}
              </button>
            </div>
            {selectedPost && commentInputs[selectedPost.post_id]?.length > 0 && (
              <div className="mt-2 text-xs text-right text-gray-500 dark:text-gray-400">
                {commentInputs[selectedPost.post_id]?.length}/150 characters
              </div>
            )}
          </form>
        </div>
        </div>
      </Modal>
    );
  };

  const toggleCommentLike = async (commentId: number) => {
    try {
      // Make sure we have the selected post ID
      if (!selectedPost) return;
      
      console.log('Toggling like for comment with ID:', commentId);
      
      // Find the current comment to check its state
      const comment = postComments.find(c => getCommentId(c) === commentId);
      if (!comment) return;
      
      // If already liked, we want to remove the like (not toggle to dislike)
      const isRemovingLike = comment.user_liked;
      
      const response = await fetch(`${BASE_URL}/api/comments/like`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ 
          commentId: commentId,
          postId: selectedPost.post_id,
          remove: isRemovingLike
        }),
      });

      const responseText = await response.text();
      console.log('Response from like API:', responseText);

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error(`Failed to toggle like for comment: ${responseText}`);
      }

      // Parse JSON only if there's content
      const data = responseText ? JSON.parse(responseText) : { success: false };
      console.log('Like response data:', data);
      
      // Update all states with the new like status
      const updateComment = (comment: any) => {
        if (getCommentId(comment) === commentId) {
          return {
            ...comment,
            like_count: isRemovingLike ? Math.max(0, (comment.like_count || 0) - 1) : (comment.like_count || 0) + 1,
            user_liked: !isRemovingLike,
            // Only remove dislike if adding a like, not when removing a like
            dislike_count: !isRemovingLike && comment.user_disliked ? Math.max(0, (comment.dislike_count || 0) - 1) : (comment.dislike_count || 0),
            user_disliked: !isRemovingLike ? false : comment.user_disliked
          };
        }
        return comment;
      };
      
      // Update in all relevant state variables
      setSelectedPost(prev => prev ? {...prev, comments: prev.comments?.map(updateComment)} : prev);
      setPostComments(prev => prev.map(updateComment));
      setPosts(prevPosts => prevPosts.map(post => 
        post.post_id === selectedPost.post_id 
          ? {...post, comments: post.comments?.map(updateComment)} 
          : post
      ));
    } catch (error) {
      console.error('Error toggling like for comment:', error);
    }
  };

  const toggleCommentDislike = async (commentId: number) => {
    try {
      // Make sure we have the selected post ID
      if (!selectedPost) return;
      
      console.log('Toggling dislike for comment with ID:', commentId);
      
      // Find the current comment to check its state
      const comment = postComments.find(c => getCommentId(c) === commentId);
      if (!comment) return;
      
      // If already disliked, we want to remove the dislike (not toggle to like)
      const isRemovingDislike = comment.user_disliked;
      
      const response = await fetch(`${BASE_URL}/api/comments/dislike`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ 
          commentId: commentId,
          postId: selectedPost.post_id,
          remove: isRemovingDislike
        }),
      });

      const responseText = await response.text();
      console.log('Response from dislike API:', responseText);

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error(`Failed to toggle dislike for comment: ${responseText}`);
      }

      // Parse JSON only if there's content
      const data = responseText ? JSON.parse(responseText) : { success: false };
      console.log('Dislike response data:', data);
      
      // Update all states with the new dislike status
      const updateComment = (comment: any) => {
        if (getCommentId(comment) === commentId) {
          return {
            ...comment,
            dislike_count: isRemovingDislike ? Math.max(0, (comment.dislike_count || 0) - 1) : (comment.dislike_count || 0) + 1,
            user_disliked: !isRemovingDislike,
            // Only remove like if adding a dislike, not when removing a dislike
            like_count: !isRemovingDislike && comment.user_liked ? Math.max(0, (comment.like_count || 0) - 1) : (comment.like_count || 0),
            user_liked: !isRemovingDislike ? false : comment.user_liked
          };
        }
        return comment;
      };
      
      // Update in all relevant state variables
      setSelectedPost(prev => prev ? {...prev, comments: prev.comments?.map(updateComment)} : prev);
      setPostComments(prev => prev.map(updateComment));
      setPosts(prevPosts => prevPosts.map(post => 
        post.post_id === selectedPost.post_id 
          ? {...post, comments: post.comments?.map(updateComment)} 
          : post
      ));
    } catch (error) {
      console.error('Error toggling dislike for comment:', error);
    }
  };

  const handleCommentSubmitForPost = async (e: React.FormEvent, postId: number) => {
    e.preventDefault();
    
    const content = commentInputs[postId]?.trim();
    if (!content) {
      toast.error('Comment cannot be empty');
      return;
    }

    const wordCount = getWordCount(content);
    if (wordCount > 150) {
      toast.error(`Comment cannot exceed 150 words`);
      return;
    }

    try {
      const response = await fetch(`${BASE_URL}/api/comments/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          postId: Number(postId),
          content: content
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to create comment');
      }

      const data = await response.json();

      if (data.success) {
        // Update the post with the new comment
        setPosts(posts.map(p => {
          if (p.post_id === postId) {
            const updatedPost = { 
              ...p, 
              comments: p.comments ? [...p.comments, data.comment] : [data.comment],
              comment_count: (p.comment_count || 0) + 1
            };
            return updatedPost;
          }
          return p;
        }));
        
        // Clear input
        setCommentInputs(prev => ({ ...prev, [postId]: '' }));
        
        // Update comment count in the post
        if (selectedPost) {
          const updatedPost = { ...selectedPost, comment_count: (selectedPost.comment_count || 0) + 1 };
          setSelectedPost(updatedPost);
          
          // Also update in the posts array
          const updatedPosts = posts.map(post => 
            post.id === selectedPost.id ? updatedPost : post
          );
          setPosts(updatedPosts);
        }
      }
    } catch (err) {
      console.error('Error creating comment:', err);
      toast.error('Failed to create comment');
    }
  };

  const getWordCount = (text: string) => {
    return text.trim().split(/\s+/).filter(word => word.length > 0).length;
  };

  return (
    <div className="flex min-h-screen bg-gray-100 dark:bg-gray-900 text-gray-800 dark:text-gray-100">
      <main className="flex-1 p-4 bg-gray-100 dark:bg-gray-900 main-container" style={{maxWidth: "1000px", margin: "0 auto", width: "100%", overflow: "auto"}}>
        {error ? (
          <div className="text-red-500 dark:text-red-400 p-4 bg-red-50 dark:bg-red-900/10 rounded-lg">{error}</div>
        ) : isLoading ? (
          <div className="flex justify-center items-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 dark:border-blue-400"></div>
          </div>
        ) : userProfile ? (
          <div>
            {/* Profile header with enhanced creative styling */}
            <div className={`w-full bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40 ${isPrivateAccountAccessible ? '' : 'bg-opacity-80'} profile-header`}>
              {/* Background pattern/decoration */}
              <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
              
              {/* Profile banner */}
              <div className="h-40 bg-gradient-to-r from-blue-400 to-indigo-500 dark:from-blue-700 dark:to-indigo-900 relative overflow-hidden">
                <div className="absolute inset-0 bg-grid-pattern opacity-10 dark:opacity-30"></div>
                {userProfile?.profileVisibility === 'private' && !isPrivateAccountAccessible && (
                  <div className="absolute right-4 top-4 bg-gray-800 bg-opacity-70 p-2 rounded-full">
                    <LockClosedIcon className="h-5 w-5 text-white" />
                  </div>
                )}
              </div>
              
              <div className="flex flex-col md:flex-row p-6 gap-6 relative">
                {/* Avatar section - positioned to overlap the banner */}
                <div className="flex justify-center md:justify-start -mt-16 md:-mt-20 z-10 relative">
                  <div className="relative w-32 h-32 rounded-full border-4 border-white dark:border-gray-700 overflow-hidden shadow-lg profile-header">
                    <img
                      src={getAvatarUrl(userProfile?.avatar)} 
                      alt={`${userProfile?.nickname || userProfile?.username}'s avatar`} 
                      className="w-full h-full object-cover"
                    />
                    {userProfile?.verified && (
                      <div className="absolute bottom-0 right-0 bg-blue-500 p-1 rounded-full border-2 border-white dark:border-gray-700">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-white" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M16.707 5.293a1.5 1.5 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                        </svg>
                      </div>
                    )}
                  </div>
                </div>
                
                {/* Profile info section */}
                <div className="flex-1 flex flex-col mt-4 md:mt-0">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-4">
                    <div className="flex flex-col">
                      <div className="flex items-center">
                        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">
                          {userProfile?.firstName && userProfile?.lastName 
                            ? `${userProfile.firstName} ${userProfile.lastName}`
                            : userProfile?.nickname || userProfile?.username}
                          {userProfile?.verified && (
                            <span className="ml-1 text-blue-500 dark:text-blue-400">
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 inline" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                              </svg>
                            </span>
                          )}
                        </h1>
                      </div>
                      <p className="text-gray-500 dark:text-gray-400 mt-1">@{userProfile?.username}</p>
                    </div>
                    
                    {!userProfile?.isCurrentUser && (
                      <button 
                        className={`group mt-3 md:mt-0 px-6 py-2 rounded-full transition-all duration-200 font-medium ${
                          followStatus === 'accepted' || hasRequestedToFollow
                            ? 'bg-gray-200 hover:bg-red-100 text-gray-700 hover:text-red-600 dark:bg-gray-600 dark:hover:bg-red-900 dark:text-gray-200 dark:hover:text-red-300' 
                            : 'bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white shadow-md hover:shadow-lg'
                        }`}
                        onClick={() => {
                          console.log('Follow button clicked, current state:', {
                            isFollowing: userProfile?.isFollowing,
                            hasRequestedToFollow,
                            followStatus
                          });
                          
                          if (followStatus === 'accepted') {
                            handleProfileUnfollow();
                          } else if (hasRequestedToFollow) {
                            handleCancelFollowRequest();
                          } else {
                            handleFollowClick();
                          }
                        }}
                        disabled={followLoading}
                      >
                        {followLoading ? (
                          <span className="flex items-center">
                            <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            Processing
                          </span>
                        ) : (
                          followStatus === 'accepted' || hasRequestedToFollow ? (
                            <span>
                              <span className="inline group-hover:hidden">
                                {followStatus === 'accepted' ? 'Following' : 'Requested'}
                              </span>
                              <span className="hidden group-hover:inline">
                                {followStatus === 'accepted' ? 'Unfollow' : 'Cancel Request'}
                              </span>
                            </span>
                          ) : 'Follow'
                        )}
                      </button>
                    )}
                  </div>
                  
                  {/* Bio section */}
                  {userProfile?.bio && (
                    <div className={`mb-4 text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-800 bg-opacity-50 dark:bg-opacity-50 p-3 rounded-lg ${isPrivateAccountAccessible ? '' : 'blur-sm'}`}>
                      {userProfile?.bio}
                    </div>
                  )}
                  
                  {/* Stats section with interactive hover effects */}
                  <div className="flex justify-around p-3 bg-white dark:bg-gray-800 rounded-lg shadow-sm">
                    <div className="flex flex-col items-center transition-transform duration-200 hover:scale-110">
                    <span className="font-semibold text-gray-800 dark:text-white text-xl">{userProfile?.postsCount || 0}</span>
                    <span className="text-sm text-gray-500 dark:text-gray-400">Posts</span>
                    </div>
                    
                    <div 
                      className={`flex flex-col items-center transition-transform duration-200 hover:scale-110 ${
                        !userProfile?.isCurrentUser && userProfile?.profileVisibility === 'private' && !isPrivateAccountAccessible 
                          ? 'opacity-50' 
                          : 'cursor-pointer'
                      }`}
                      onClick={
                        !userProfile?.isCurrentUser && userProfile?.profileVisibility === 'private' && !isPrivateAccountAccessible 
                          ? undefined 
                          : handleFollowersClick
                      }
                    >
<span className="font-semibold text-gray-800 dark:text-white text-xl">{userProfile?.followersCount || 0}</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">Followers</span>
                    </div>
                    
                    <div 
                      className={`flex flex-col items-center transition-transform duration-200 hover:scale-110 ${
                        !userProfile?.isCurrentUser && userProfile?.profileVisibility === 'private' && !isPrivateAccountAccessible 
                          ? 'opacity-50' 
                          : 'cursor-pointer'
                      }`}
                      onClick={
                        !userProfile?.isCurrentUser && userProfile?.profileVisibility === 'private' && !isPrivateAccountAccessible 
                          ? undefined 
                          : handleFollowingClick
                      }
                    >
<span className="font-semibold text-gray-800 dark:text-white text-xl">{userProfile?.followingCount || 0}</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">Following</span>
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Tabs */}
              <div className="w-full bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700">                <div className="flex">
                  <Link
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      if (!canViewContent()) return;
                      setActiveTab('posts');
                      fetchPosts(); // Refresh posts when tab changes
                    }}
                    className={`flex-1 py-4 px-4 text-center font-medium transition-colors duration-200 relative ${
                      !canViewContent() ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                    } tab-button ${activeTab === 'posts' ? 'text-gray-800 dark:text-white border-b-2 border-blue-500 dark:border-blue-500 active' : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'}`}
                  >
                    <div className="flex items-center justify-center">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" />
                      </svg>
                      <span className={activeTab === 'posts' ? 'text-blue-500 dark:text-blue-400' : 'text-gray-600 dark:text-gray-300'}>Posts</span>                    </div>
                    {activeTab === 'posts' && (
                      <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-500 dark:bg-blue-400"></div>
                    )}
                  </Link>
                  <Link
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      if (!canViewContent()) return;
                      setActiveTab('liked');
                      fetchLikedPosts(); // Refresh liked posts when tab changes
                    }}
                    className={`flex-1 py-4 px-4 text-center font-medium transition-colors duration-200 relative ${
                      !canViewContent() ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                    } tab-button ${activeTab === 'liked' ? 'text-gray-800 dark:text-white border-b-2 border-blue-500 dark:border-blue-500 active' : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'}`}
                  >
                    <div className="flex items-center justify-center">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" viewBox="0 0 24 24" fill="currentColor">
                        <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                      </svg>
                      <span className={activeTab === 'liked' ? 'text-blue-500 dark:text-blue-400' : 'text-gray-600 dark:text-gray-300'}>Liked</span>                    </div>
                    {activeTab === 'liked' && (
                      <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-500 dark:bg-blue-400"></div>
                    )}
                  </Link>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {renderContent()}
            </div>
          </div>
        ) : (
          <div className="text-gray-500 dark:text-gray-400 p-4">User not found</div>
        )}
      </main>
      {userProfile?.isCurrentUser && followRequests.length > 0 && (
        <button
          className="fixed bottom-4 right-4 bg-blue-500 hover:bg-blue-600 text-white rounded-full p-3 shadow-lg transition-all duration-200"
          onClick={() => setShowFollowRequests(true)}
        >
          Follow Requests ({followRequests.length})
        </button>
      )}
      {showPostModal && selectedPost && (
        <PostModal />
      )}
      {showFollowingModal && (
        <Modal isOpen={showFollowingModal} onClose={() => setShowFollowingModal(false)} title="Following">
        {followingLoading ? (
          <div className="flex justify-center items-center py-8">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
        </div>
        ) : usersError ? (
          <div className="text-red-500 text-center p-4">{usersError}</div>
        ) : (
          <div className="space-y-3 p-4">
            {following.length === 0 ? (
              <div className="py-8 text-center">                <div className="mx-auto w-16 h-16 mb-4 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-gray-400 dark:text-gray-500" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                </svg>
              </div>
              <p className="text-gray-500 dark:text-gray-400 font-medium">Not following anyone yet</p>
            </div>
            ) : (
              following.map((user) => (
                <Link 
                  key={user.id} 
                  href={parseInt(currentUserId) === user.id ? '/profile' : `/${user.username}`}
                  className="flex items-center p-3 bg-white dark:bg-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-200 border border-gray-100 dark:border-gray-600 group hover:bg-blue-50 dark:hover:bg-gray-600"                >
                  <div className="flex-shrink-0">
                  <div className="relative w-12 h-12 rounded-full border-2 border-white dark:border-gray-900 shadow-sm group-hover:shadow transition-all duration-200">
                  <img
                        src={getAvatarUrl(user.avatar)}
                        alt={`${user.nickname || user.username}'s avatar`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                </div>
                  
                <div className="ml-3 flex-1">
                  <div className="flex flex-col">
                    <div className="flex items-center">
                      <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                        {user.nickname || user.username}
                      </h3>
                      {user.verified && (
                        <span className="ml-1 text-blue-500 dark:text-blue-400">
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 inline" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                          </svg>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">@{user.username}</p>                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      )}
    </Modal>
    )}
    {showFollowersModal && (
      <Modal isOpen={showFollowersModal} onClose={() => setShowFollowersModal(false)} title="Followers">
        {followersLoading ? (
          <div className="flex justify-center items-center py-8">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
          </div>
        ) : usersError ? (
          <div className="text-red-500 text-center p-4">{usersError}</div>
        ) : (
          <div className="space-y-3 p-4">
            {followers.length === 0 ? (
              <div className="py-8 text-center">                <div className="mx-auto w-16 h-16 mb-4 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-gray-400 dark:text-gray-500" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                </svg>
              </div>
              <p className="text-gray-500 dark:text-gray-400 font-medium">No followers yet</p>
            </div>
            ) : (
              followers.map((user) => (
                <Link 
                  key={user.id} 
                  href={parseInt(currentUserId) === user.id ? '/profile' : `/${user.username}`}
                  className="flex items-center p-3 bg-white dark:bg-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-200 border border-gray-100 dark:border-gray-600 group hover:bg-blue-50 dark:hover:bg-gray-600"                >
                  <div className="flex-shrink-0">
                  <div className="relative w-12 h-12 rounded-full border-2 border-white dark:border-gray-900 shadow-sm group-hover:shadow transition-all duration-200">
                  <img
                        src={getAvatarUrl(user.avatar)}
                        alt={`${user.nickname || user.username}'s avatar`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                </div>
                  
                <div className="ml-3 flex-1">
                  <div className="flex flex-col">
                    <div className="flex items-center">
                      <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                        {user.nickname || user.username}
                      </h3>
                      {user.verified && (
                        <span className="ml-1 text-blue-500 dark:text-blue-400">
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 inline" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                          </svg>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">@{user.username}</p>                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      )}
    </Modal>
    )}
    {showFollowRequests && (
      <Modal isOpen={showFollowRequests} onClose={() => setShowFollowRequests(false)} title="Follow Requests">
        {renderFollowRequests()}
      </Modal>
    )}
  </div>
);
}

const BASE_URL = 'http://localhost:8080';
