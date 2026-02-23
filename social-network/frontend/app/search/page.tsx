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
  const [error, setError] = useState('');

  useEffect(() => {
    // Get current user ID from local storage
    if (typeof window !== 'undefined') {
      const userData = localStorage.getItem('user');
      if (userData) {
        try {
          const user = JSON.parse(userData);
          console.log('Setting current user ID:', user.userId);
        } catch (error) {
          console.error('Error parsing user data:', error);
        }
      } else {
        console.log('No user data found in localStorage');
      }
    }
  }, []);

  useEffect(() => {
    const searchUsers = async (searchQuery: string) => {
      if (!searchQuery.trim()) {
        setSearchResults([]);
        setNoResults(false);
        return;
      }

      setIsLoading(true);
      setError('');
      setNoResults(false);

      try {
        const response = await fetch(
          `http://localhost:8080/api/users/search?query=${encodeURIComponent(searchQuery.trim())}`,
          {
            credentials: 'include',
          }
        );

        if (!response.ok) {
          if (response.status === 401) {
            router.push('/login');
            return;
          }
          const errorData = await response.text();
          console.error('Search request failed:', response.status, errorData);
          throw new Error(`Failed to search users: ${response.status}`);
        }

        const text = await response.text();
        
        // Check if the response is empty
        if (!text.trim()) {
          setSearchResults([]);
          setNoResults(true);
          return;
        }

        // Try to parse the response
        let data;
        try {
          data = JSON.parse(text);
        } catch (parseError) {
          console.error('Failed to parse response:', parseError, 'Raw response:', text);
          throw new Error('Invalid response format');
        }

        if (!data || typeof data !== 'object') {
          throw new Error('Invalid response format');
        }

        if (data.success) {
          const users = Array.isArray(data.users) ? data.users : [];
          setSearchResults(users);
          setNoResults(users.length === 0);
        } else {
          console.error('Search request was not successful:', data);
          setSearchResults([]);
          setNoResults(true);
          if (data.error) {
            setError(data.error);
          }
        }
      } catch (error) {
        console.error('Search error:', error);
        setError(error instanceof Error ? error.message : 'Failed to search users');
        setSearchResults([]);
        setNoResults(true);
      } finally {
        setIsLoading(false);
      }
    };

    const timeoutId = setTimeout(() => searchUsers(searchQuery), 300);
    return () => clearTimeout(timeoutId);
  }, [searchQuery]);

  return (
    <div className={"p-4 max-w-4xl mx-auto"}>
      <main>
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
