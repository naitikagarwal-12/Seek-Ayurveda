import React, { useState, useCallback, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { healthApi } from './api/endpoints';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import AppLayout from './components/layout/AppLayout';
import BootLoader from './components/layout/BootLoader';
import GlobalLoaderOverlay from './components/layout/GlobalLoaderOverlay';

import LandingHome from './pages/LandingHome';
import AuthPage from './pages/AuthPage';
import AuthDoshaProfile from './pages/AuthDoshaProfile';
import ProductSafetyScanner from './pages/ProductSafetyScanner';
import AyushPantry from './pages/AyushPantry';
import VaidyaLocator from './pages/VaidyaLocator';
import InformationHub from './pages/InformationHub';
import AyurSaathiBookmarks from './pages/AyurSaathiBookmarks';
import ContactSupport from './pages/ContactSupport';
import NotFoundPage from './pages/NotFoundPage';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

function AppRoutes() {
  const [showBoot, setShowBoot] = useState(true);

  const handleBootComplete = useCallback(() => {
    setShowBoot(false);
  }, []);

  // Silent wake-up ping for Render free-tier backend on initial load
  useEffect(() => {
    healthApi.check().catch(() => {});
  }, []);

  if (showBoot) {
    return <BootLoader onComplete={handleBootComplete} />;
  }

  return (
    <Routes>
      {/* Dedicated full-bleed split-screen auth routes */}
      <Route path="/auth" element={<AuthPage initialMode="login" />} />
      <Route path="/login" element={<AuthPage initialMode="login" />} />
      <Route path="/signup" element={<AuthPage initialMode="signup" />} />

      {/* Main editorial app shell routes */}
      <Route path="/" element={<AppLayout><LandingHome /></AppLayout>} />
      <Route path="/profile" element={<AppLayout><AuthDoshaProfile /></AppLayout>} />
      <Route path="/dosha-quiz" element={<AppLayout><AuthDoshaProfile defaultTab="quiz" /></AppLayout>} />
      <Route path="/scanner" element={<AppLayout><ProductSafetyScanner /></AppLayout>} />
      <Route path="/pantry" element={<AppLayout><AyushPantry /></AppLayout>} />
      <Route path="/vaidyas" element={<AppLayout><VaidyaLocator /></AppLayout>} />
      <Route path="/info-hub" element={<AppLayout><InformationHub /></AppLayout>} />
      <Route path="/ayursaathi" element={<AppLayout><AyurSaathiBookmarks /></AppLayout>} />
      <Route path="/contact" element={<AppLayout><ContactSupport /></AppLayout>} />

      {/* Full-screen green 404 fallback for any unknown route */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  const content = (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <GlobalLoaderOverlay />
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );

  // Guard GoogleOAuthProvider cleanly when VITE_GOOGLE_CLIENT_ID isn't set yet
  if (!GOOGLE_CLIENT_ID) {
    return content;
  }

  return <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>{content}</GoogleOAuthProvider>;
}
