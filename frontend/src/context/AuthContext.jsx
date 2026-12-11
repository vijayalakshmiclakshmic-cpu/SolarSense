import { createContext, useContext, useEffect, useState } from 'react';
import { api, tokenStore } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(!!tokenStore.get());

  useEffect(() => {
    if (tokenStore.get()) {
      api.me().then(setUser).catch(() => tokenStore.clear()).finally(() => setChecking(false));
    }
    const onLogout = () => setUser(null);
    window.addEventListener('solarsense:logout', onLogout);
    return () => window.removeEventListener('solarsense:logout', onLogout);
  }, []);

  // mode: 'login' | 'register'. Throws an Error with a readable message if it fails.
  const signIn = async (mode, form) => {
    const res = mode === 'register' ? await api.register(form) : await api.login(form);
    tokenStore.set(res.token);
    setUser(res.user);
  };
  const signOut = () => { tokenStore.clear(); setUser(null); };

  return <AuthContext.Provider value={{ user, checking, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
