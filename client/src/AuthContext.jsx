import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // The browser holds the login cookie. Ask the server who we are once when the app starts.
  useEffect(() => {
    try {
      localStorage.removeItem('fj_token'); // older versions kept the token here
    } catch {
      /* storage not available: nothing to clean */
    }
    api.get('/users/me').then(setUser).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const authenticate = async (path, body) => {
    const data = await api.post(path, body);
    if (data.user) setUser(data.user);
    return data;
  };

  const value = {
    user,
    loading,
    setUser,
    login: (email, password) => authenticate('/auth/login', { email, password }),
    verify2FA: (challengeToken, code) => authenticate('/auth/login/2fa', { challengeToken, code }),
    register: (username, email, password) => authenticate('/auth/register', { username, email, password }),
    logout: async () => {
      try {
        await api.post('/auth/logout'); // the server clears the cookie
      } catch {
        /* even if the call fails, forget the user on this screen */
      }
      api.clearCache();
      setUser(null);
    }
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
