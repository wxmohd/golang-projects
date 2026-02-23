'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { LockClosedIcon, LockOpenIcon } from '@heroicons/react/24/solid';
import { SunIcon, MoonIcon } from '@heroicons/react/24/outline';
import styles from './edit.module.css';

interface UserProfile {
  userID: string;
  username: string;
  firstName: string;
  lastName: string;
  bio: string;
  gender: string;
  avatar?: string;
  profileVisibility: 'public' | 'private';
}

const DEFAULT_AVATAR = "http://localhost:8080/uploads/avatars/avatar.png";

const getAvatarUrl = (avatarPath: string | null | undefined) => {
  if (!avatarPath) return DEFAULT_AVATAR;
  
  // If it's already a full URL, return it as is
  if (avatarPath.startsWith('http://') || avatarPath.startsWith('https://')) {
    return avatarPath;
  }
  
  // Remove any leading slash
  const cleanPath = avatarPath.startsWith('/') ? avatarPath.slice(1) : avatarPath;
  
  // If the path already includes 'uploads/avatars', don't add it again
  if (cleanPath.includes('uploads/avatars')) {
    return `http://localhost:8080/${cleanPath}`;
  }
  
  // Otherwise, add the full path
  return `http://localhost:8080/uploads/avatars/${cleanPath}`;
};

export default function EditProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string>('');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    username: '',
    bio: '',
    gender: '',
    profileVisibility: 'public' as 'public' | 'private',
  });

  const [isUpdating, setIsUpdating] = useState(false);

  const updateVisibility = async (newVisibility: 'public' | 'private') => {
    if (!profile || isUpdating) return;
    
    // Just update the local state, don't make API call yet
    setFormData(prev => ({
      ...prev,
      profileVisibility: newVisibility
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    setIsUpdating(true);
    setError('');

    try {
      // Make the API call with all form data including visibility
      const response = await fetch('http://localhost:8080/api/user/update-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({
          userId: parseInt(profile.userID),
          firstName: formData.firstName,
          lastName: formData.lastName,
          nickName: formData.username,
          aboutMe: formData.bio,
          gender: formData.gender,
          avatar: selectedImage || profile.avatar,
          profileVisibility: formData.profileVisibility // This will include the current visibility state
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          // Update local state with all the form data including visibility
          setProfile(prev => ({
            ...prev!,
            firstName: formData.firstName,
            lastName: formData.lastName,
            username: formData.username,
            bio: formData.bio,
            gender: formData.gender,
            profileVisibility: formData.profileVisibility
          }));
          router.push('/profile');
        } else {
          setError(data.error || 'Failed to update profile');
          // Revert form data to previous state if update failed
          if (profile) {
            setFormData({
              firstName: profile.firstName,
              lastName: profile.lastName,
              username: profile.username,
              bio: profile.bio,
              gender: profile.gender,
              profileVisibility: profile.profileVisibility,
            });
          }
        }
      } else {
        setError('Failed to update profile');
        // Revert form data to previous state if update failed
        if (profile) {
          setFormData({
            firstName: profile.firstName,
            lastName: profile.lastName,
            username: profile.username,
            bio: profile.bio,
            gender: profile.gender,
            profileVisibility: profile.profileVisibility,
          });
        }
      }
    } catch (error) {
      setError('An error occurred while updating the profile');
      console.error('Error updating profile:', error);
      // Revert form data to previous state if update failed
      if (profile) {
        setFormData({
          firstName: profile.firstName,
          lastName: profile.lastName,
          username: profile.username,
          bio: profile.bio,
          gender: profile.gender,
          profileVisibility: profile.profileVisibility,
        });
      }
    } finally {
      setIsUpdating(false);
    }
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;

    try {
      // Create a temporary URL for preview
      const previewUrl = URL.createObjectURL(file);
      setSelectedImage(previewUrl);
      
      // Read the file as base64
      const reader = new FileReader();
      reader.onloadend = async () => {
        // Get base64 data
        const base64Data = reader.result?.toString().split(',')[1];
        
        if (!base64Data) {
          console.error('Failed to read image file');
          return;
        }
        
        // Send the profile update with the base64 image data
        const updateResponse = await fetch('http://localhost:8080/api/user/update-profile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({
            userId: parseInt(profile.userID || '0'),
            firstName: formData.firstName,
            lastName: formData.lastName,
            nickName: formData.username,
            aboutMe: formData.bio,
            gender: formData.gender,
            avatar: base64Data, // Send the base64 image data
            profileVisibility: formData.profileVisibility,
            isBase64Avatar: true // Add a flag to indicate this is base64 data
          }),
        });
        
        if (updateResponse.ok) {
          const data = await updateResponse.json();
          if (data.success) {
            // If the update was successful, update the avatar URL
            if (data.avatarUrl) {
              const newAvatarUrl = getAvatarUrl(data.avatarUrl);
              setAvatarUrl(newAvatarUrl);
            }
          } else {
            console.error('Failed to update profile with new avatar:', data.error || 'Unknown error');
          }
        } else {
          console.error('Profile update request failed with status:', updateResponse.status);
          const errorText = await updateResponse.text();
          console.error('Error details:', errorText);
        }
      };
      
      reader.readAsDataURL(file);
    } catch (error) {
      console.error('Error handling image change:', error);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // Theme toggle function
  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    if (newTheme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.style.setProperty('--color-bg-dark', '#1a1a1a');
      document.documentElement.style.setProperty('--color-text-light', '#ffffff');
      document.documentElement.style.setProperty('--color-primary', '#3b82f6');
      document.documentElement.style.setProperty('--color-border', '#333333');
      document.documentElement.style.setProperty('--color-bg-secondary', '#121212');
      document.documentElement.style.setProperty('--color-text-primary', '#ffffff');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.setProperty('--color-bg-dark', '#ffffff');
      document.documentElement.style.setProperty('--color-text-light', '#262626');
      document.documentElement.style.setProperty('--color-primary', '#0095f6');
      document.documentElement.style.setProperty('--color-border', '#dbdbdb');
      document.documentElement.style.setProperty('--color-bg-secondary', '#fafafa');
      document.documentElement.style.setProperty('--color-text-primary', '#262626');
    }
    localStorage.setItem('theme', newTheme);
  };

  // Initialize theme from localStorage
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') as 'light' | 'dark' | null;
    if (savedTheme) {
      setTheme(savedTheme);
      if (savedTheme === 'dark') {
        document.documentElement.classList.add('dark');
        document.documentElement.style.setProperty('--color-bg-dark', '#1a1a1a');
        document.documentElement.style.setProperty('--color-text-light', '#ffffff');
        document.documentElement.style.setProperty('--color-primary', '#3b82f6');
        document.documentElement.style.setProperty('--color-border', '#333333');
        document.documentElement.style.setProperty('--color-bg-secondary', '#121212');
        document.documentElement.style.setProperty('--color-text-primary', '#ffffff');
      } else {
        document.documentElement.classList.remove('dark');
        document.documentElement.style.setProperty('--color-bg-dark', '#ffffff');
        document.documentElement.style.setProperty('--color-text-light', '#262626');
        document.documentElement.style.setProperty('--color-primary', '#0095f6');
        document.documentElement.style.setProperty('--color-border', '#dbdbdb');
        document.documentElement.style.setProperty('--color-bg-secondary', '#fafafa');
        document.documentElement.style.setProperty('--color-text-primary', '#262626');
      }
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setTheme('dark');
      document.documentElement.classList.add('dark');
      document.documentElement.style.setProperty('--color-bg-dark', '#1a1a1a');
      document.documentElement.style.setProperty('--color-text-light', '#ffffff');
      document.documentElement.style.setProperty('--color-primary', '#3b82f6');
      document.documentElement.style.setProperty('--color-border', '#333333');
      document.documentElement.style.setProperty('--color-bg-secondary', '#121212');
      document.documentElement.style.setProperty('--color-text-primary', '#ffffff');
    } else {
      document.documentElement.style.setProperty('--color-bg-dark', '#ffffff');
      document.documentElement.style.setProperty('--color-text-light', '#262626');
      document.documentElement.style.setProperty('--color-primary', '#0095f6');
      document.documentElement.style.setProperty('--color-border', '#dbdbdb');
      document.documentElement.style.setProperty('--color-bg-secondary', '#fafafa');
      document.documentElement.style.setProperty('--color-text-primary', '#262626');
    }
  }, []);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const sessionResponse = await fetch('http://localhost:8080/api/session', {
          credentials: 'include',
        });

        if (!sessionResponse.ok) {
          router.push('/login');
          return;
        }

        const sessionData = await sessionResponse.json();
        if (!sessionData.success || !sessionData.loggedIn) {
          router.push('/login');
          return;
        }

        const userId = sessionData.user?.id;
        if (!userId) {
          router.push('/login');
          return;
        }

        const response = await fetch(`http://localhost:8080/api/user/profile?id=${userId}`, {
          credentials: 'include',
        });

        if (!response.ok) {
          throw new Error('Failed to fetch profile');
        }

        const data = await response.json();
        if (data.success) {
          const profileData = data.profile;
          setProfile(profileData);
          setFormData({
            firstName: profileData.firstName || '',
            lastName: profileData.lastName || '',
            username: profileData.username || '',
            bio: profileData.bio || '',
            gender: profileData.gender || '',
            profileVisibility: profileData.profileVisibility || 'public',
          });
          
          // Set the avatar URL using getAvatarUrl
          setAvatarUrl(getAvatarUrl(profileData.avatar));
        }
      } catch (err) {
        setError('Failed to load profile');
      } finally {
        setIsLoading(false);
      }
    };

    fetchProfile();
  }, [router]);

  useEffect(() => {
    if (profile) {
      setFormData({
        firstName: profile.firstName,
        lastName: profile.lastName,
        username: profile.username,
        bio: profile.bio,
        gender: profile.gender,
        profileVisibility: profile.profileVisibility,
      });
    }
  }, [profile]);

  if (isLoading) {
    return <div className={styles.loading}>Loading...</div>;
  }

  if (error) {
    return <div className={styles.error}>{error}</div>;
  }

  return (
    <div className={styles.container}>
      <header style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        padding: '0 20px',
        backgroundColor: theme === 'dark' ? '#1a1a1a' : '#ffffff',
        color: theme === 'dark' ? '#ffffff' : '#262626',
        height: '60px',
        width: '100%',
        borderBottom: `1px solid ${theme === 'dark' ? '#333333' : '#dbdbdb'}`,
        position: 'sticky',
        top: 0,
        zIndex: 10,
        transition: 'background-color 0.3s ease, color 0.3s ease, border-color 0.3s ease'
      }}>
        <button 
          style={{
            padding: '8px 12px',
            background: 'transparent',
            color: theme === 'dark' ? '#3b82f6' : '#0095f6',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontWeight: 500,
            transition: 'color 0.3s ease'
          }}
          onClick={() => router.back()}
        >
          Cancel
        </button>
        
        <h1 style={{
          fontSize: '1.2rem',
          fontWeight: 600,
          color: theme === 'dark' ? '#ffffff' : '#262626',
          transition: 'color 0.3s ease'
        }}>
          Edit profile
        </h1>
        
        <div style={{ display: 'flex', marginRight: '80px' }}>
          <button 
            style={{
              padding: '8px 12px',
              background: 'transparent',
              color: theme === 'dark' ? '#3b82f6' : '#0095f6',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: 500,
              opacity: isUpdating ? 0.5 : 1,
              transition: 'color 0.3s ease'
            }}
            onClick={handleSubmit}
            disabled={isUpdating}
          >
            Done
          </button>
        </div>
      </header>

      {/* Theme toggle button */}
      <button 
        onClick={toggleTheme}
        className="fixed top-4 right-4 bg-white dark:bg-gray-800 rounded-full p-3 shadow-lg hover:bg-gray-100 dark:hover:bg-gray-700 z-50 transition-all duration-200"
        aria-label="Toggle theme"
      >
        {theme === 'dark' ? (
          <SunIcon className="h-6 w-6 text-yellow-500" />
        ) : (
          <MoonIcon className="h-6 w-6 text-gray-600" />
        )}
      </button>

      <main className={styles.main}>
        <div className={styles.avatarSection}>
          <Image
            src={selectedImage || getAvatarUrl(profile?.avatar)}
            alt="Profile Picture"
            width={80}
            height={80}
            className={styles.avatar}
            priority
            onError={(e) => {
              console.log('Avatar load error, falling back to default');
              // @ts-ignore
              e.target.src = DEFAULT_AVATAR;
            }}
          />
          <button 
            className={styles.changePhotoButton}
            onClick={() => fileInputRef.current?.click()}
          >
            Change profile photo
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageChange}
            style={{ display: 'none' }}
          />
        </div>

        <div className={styles.formSection}>
          <div className={styles.formGroup}>
            <label>First Name</label>
            <input
              type="text"
              name="firstName"
              value={formData.firstName}
              onChange={handleInputChange}
              placeholder="First Name"
              className={styles.input}
            />
          </div>

          <div className={styles.formGroup}>
            <label>Last Name</label>
            <input
              type="text"
              name="lastName"
              value={formData.lastName}
              onChange={handleInputChange}
              placeholder="Last Name"
              className={styles.input}
            />
          </div>

          <div className={styles.formGroup}>
            <label>Username</label>
            <input
              type="text"
              name="username"
              value={formData.username}
              onChange={handleInputChange}
              placeholder="Username"
              className={styles.input}
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>Gender</label>
            <div className={styles.input}>
              {formData.gender || 'Not specified'}
            </div>
          </div>

          <div className={styles.formGroup}>
            <label>Bio</label>
            <textarea
              name="bio"
              value={formData.bio}
              onChange={handleInputChange}
              placeholder="Write something about yourself..."
              className={styles.textarea}
              rows={3}
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>Profile Visibility</label>
            <div className={styles.visibilityToggle}>
              <button 
                className={`${styles.visibilityButton} ${formData.profileVisibility === 'private' ? styles.private : styles.public}`}
                onClick={() => {
                  const newVisibility = formData.profileVisibility === 'private' ? 'public' : 'private';
                  updateVisibility(newVisibility);
                }}
                disabled={isUpdating}
                aria-label={`Toggle profile visibility - currently ${formData.profileVisibility}`}
              >
                {formData.profileVisibility === 'private' ? 
                  <LockClosedIcon className={styles.visibilityIcon} /> :
                  <LockOpenIcon className={styles.visibilityIcon} />
                }
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
