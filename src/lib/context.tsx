import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { User, Settings } from '../types';
import { api } from './api';
import { db } from './firebase';

interface AppContextType {
  user: User | null;
  settings: Settings | null;
  login: (u: User) => void;
  logout: () => void;
  refreshSettings: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const SETTINGS_CACHE_KEY = 'cbt_cached_settings_v1';

function readCachedSettings(): Settings | null {
  try {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Settings) : null;
  } catch {
    return null;
  }
}

function writeCachedSettings(data: Settings) {
  try {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<Settings | null>(() => readCachedSettings());

  const refreshSettings = useCallback(async () => {
    const res = await api.call('get_settings');
    if (res.success && res.data) {
      setSettings(res.data);
      writeCachedSettings(res.data);
    }
  }, []);

  useEffect(() => {
    refreshSettings();
    const unsub = onSnapshot(
      doc(db, 'settings', 'global'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Settings;
          setSettings(data);
          writeCachedSettings(data);
        }
      },
      (err) => {
        console.warn('Settings snapshot error:', err);
      }
    );
    return () => unsub();
  }, [refreshSettings]);

  const login = (u: User) => setUser(u);
  const logout = () => setUser(null);

  return (
    <AppContext.Provider value={{ user, settings, login, logout, refreshSettings }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
