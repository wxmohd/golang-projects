'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import styles from '../profile.module.css';
import { useParams } from 'next/navigation';

interface UserProfile {
  userID: string;
  username: string;
  firstName: string;
  lastName: string;
  bio: string;
  avatar: string;
  followersCount: number;
  followingCount: number;
  profileVisibility: string;
  isCurrentUser: boolean;
}

export default function UserProfilePage() {
  const params = useParams();
  const userId = params.userId as string;
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await fetch(`http://localhost:8080/api/user/profile?id=${userId}`, {
          credentials: 'include',
        });

        if (!response.ok) {
          throw new Error('Failed to fetch profile');
        }

        const data = await response.json();
        if (data.success) {
          setProfile(data.profile);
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

    if (userId) {
      fetchProfile();
    }
  }, [userId]);

  if (isLoading) {
    return <div className={styles.loading}>Loading...</div>;
  }

  if (error) {
    return <div className={styles.error}>{error}</div>;
  }

  if (!profile) {
    return <div className={styles.error}>User not found</div>;
  }

  return (
    <div className={styles.container}>
      <main className={styles.main}>
        <div className={styles.profileHeader}>
          <div className={styles.avatarSection}>
            <Image
              src={profile.avatar && profile.avatar !== '/profile/avatar.png'
                ? `http://localhost:8080${profile.avatar.startsWith('/') ? profile.avatar : '/' + profile.avatar}`
                : 'http://localhost:8080/uploads/avatars/avatar.png'
              }
              alt="Profile Picture"
              width={150}
              height={150}
              className={styles.profilePicture}
              priority
              onError={(e) => {
                console.log('Avatar load error, falling back to default');
                // @ts-ignore
                e.target.src = 'http://localhost:8080/uploads/avatars/avatar.png';
              }}
            />
          </div>

          <div className={styles.profileInfo}>
            <div className={styles.nameSection}>
              <h1 className={styles.username}>{profile.username}</h1>
            </div>

            <div className={styles.stats}>
              <div className={styles.stat}>
                <span className={styles.count}>{profile.followersCount || 0}</span>
                <span className={styles.label}>followers</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.count}>{profile.followingCount || 0}</span>
                <span className={styles.label}>following</span>
              </div>
            </div>

            <div className={styles.bioSection}>
              <div className={styles.fullName}>
                {profile.firstName} {profile.lastName}
              </div>
              {profile.bio && <p className={styles.bio}>{profile.bio}</p>}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
