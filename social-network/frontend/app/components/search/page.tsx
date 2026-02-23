'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import styles from './search.module.css';

interface UserResult {
  userId: string;
  nickName: string;
  firstName: string;
  lastName: string;
  avatar: string;
}

export default function SearchPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [noResults, setNoResults] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string>('');

  useEffect(() => {
    // Get current user ID from local storage
    if (typeof window !== 'undefined') {
      const userData = localStorage.getItem('user');
      if (userData) {
        try {
          const user = JSON.parse(userData);
          console.log('Setting current user ID:', user.userId);
          setCurrentUserId(user.userId);
        } catch (error) {
          console.error('Error parsing user data:', error);
        }
      } else {
        console.log('No user data found in localStorage');
      }
    }
  }, []);

  useEffect(() => {
    const searchUsers = async () => {
      if (!searchQuery) {
        setSearchResults([]);
        setNoResults(false);
        return;
      }

      setIsLoading(true);
      try {
        console.log('Searching for:', searchQuery);
        console.log('Current user ID when searching:', currentUserId);
        const response = await fetch(`http://localhost:8080/api/users/search?query=${searchQuery}`, {
          credentials: 'include',
        });

        if (!response.ok) {
          throw new Error('Failed to search users');
        }

        const data = await response.json();
        console.log('Search response:', data);
        if (data.success) {
          console.log('Users found:', data.users);
          console.log('Current user ID before filtering:', currentUserId);
          // Filter out the current user from search results
          const filteredUsers = (data.users || []).filter((user: UserResult) => {
            console.log('Comparing user:', user.userId, 'with current:', currentUserId);
            return user.userId !== currentUserId;
          });
          console.log('Filtered users:', filteredUsers);
          setSearchResults(filteredUsers);
          setNoResults(filteredUsers.length === 0);
        } else {
          console.error('Search request was not successful:', data);
          setSearchResults([]);
          setNoResults(true);
        }
      } catch (error) {
        console.error('Error searching users:', error);
        setSearchResults([]);
        setNoResults(true);
      } finally {
        setIsLoading(false);
      }
    };

    const timeoutId = setTimeout(searchUsers, 300);
    return () => clearTimeout(timeoutId);
  }, [searchQuery]);

  return (
    <div className={styles.container}>
      <aside className={styles.sidebar}>
        <div className={styles.sidebarTitle}>Social Network</div>
        <nav className={styles.nav}>
          <Link href="/homepage" className={styles.navItem}><span className={styles.icon}>🏠</span> Home</Link>
          <Link href="/search" className={styles.navItem}><span className={styles.icon}>🔍</span> Search</Link>
          <Link href="/chat" className={styles.navItem}><span className={styles.icon}>💬</span> Messages</Link>
          <Link href="/notifications" className={styles.navItem}><span className={styles.icon}>❤️</span> Notifications</Link>
          <Link href="/create" className={styles.navItem}><span className={styles.icon}>➕</span> Create</Link>
          <Link href="/profile" className={styles.navItem}><span className={styles.icon}>👤</span> Profile</Link>
          <Link href="/logout" className={styles.navItem}><span className={styles.icon}>🚪</span> Logout</Link>
        </nav>
      </aside>

      <main className={styles.main}>
        <div className={styles.searchContainer}>
          <h1 className={styles.title}>Search</h1>
          <div className={styles.searchInputWrapper}>
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                className={styles.clearButton}
                onClick={() => setSearchQuery('')}
              >
                ✕
              </button>
            )}
          </div>

          <div className={styles.resultsContainer}>
            {isLoading ? (
              <div className={styles.message}>Searching...</div>
            ) : noResults ? (
              <div className={styles.message}>
                <span className={styles.icon}>🔍</span>
                No users found matching "{searchQuery}"
              </div>
            ) : (
              <div className={styles.results}>
                {searchResults.map((user) => (
                  <Link
                    href={`/${user.nickName}`}
                    key={user.userId}
                    className={styles.userResult}
                  >
                    <Image
                      src={user.avatar && user.avatar !== '/profile/avatar.png'
                        ? `http://localhost:8080${user.avatar.startsWith('/') ? user.avatar : '/' + user.avatar}`
                        : 'http://localhost:8080/uploads/avatars/avatar.png'
                      }
                      alt={`${user.nickName}'s avatar`}
                      width={44}
                      height={44}
                      className={styles.avatar}
                      loading="lazy"
                      onError={(e) => {
                        console.log('Avatar load error, falling back to default');
                        // @ts-ignore
                        e.target.src = 'http://localhost:8080/uploads/avatars/avatar.png';
                      }}
                    />
                    <div className={styles.userInfo}>
                      <div className={styles.username}>{user.nickName}</div>
                      <div className={styles.name}>
                        {user.firstName} {user.lastName}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
