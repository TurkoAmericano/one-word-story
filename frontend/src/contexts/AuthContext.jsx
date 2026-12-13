import React, { createContext, useContext, useState, useEffect } from 'react';
import { authAPI } from '../services/api';

const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL;

const AuthContext = createContext(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Load user and token from localStorage on mount
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');

    if (storedToken && storedUser) {
      const parsedUser = JSON.parse(storedUser);
      setToken(storedToken);
      setUser(parsedUser);

      // The email may have been verified in another browser since the last visit
      if (!parsedUser.emailVerified) {
        authAPI.getCurrentUser()
          .then((response) => {
            // Ignore the answer if the session has changed in the meantime
            if (localStorage.getItem('token') === storedToken) {
              startSession(storedToken, response.data.user);
            }
          })
          .catch((err) => console.error('Failed to refresh user:', err));
      }
    }
    setLoading(false);
  }, []);

  const startSession = (newToken, newUser) => {
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(newUser));

    setToken(newToken);
    setUser(newUser);
  };

  const login = async (email, password) => {
    const response = await authAPI.login({ email, password });
    startSession(response.data.token, response.data.user);

    return response.data;
  };

  const register = async (email, username, password) => {
    const response = await authAPI.register({ email, username, password });
    startSession(response.data.token, response.data.user);

    return response.data;
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
  };

  const value = {
    user,
    token,
    loading,
    isAuthenticated: !!token,
    isAdmin: !!token && !!ADMIN_EMAIL && user?.email === ADMIN_EMAIL && !!user?.emailVerified,
    login,
    register,
    logout,
    startSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
