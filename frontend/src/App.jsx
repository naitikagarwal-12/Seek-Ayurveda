import React, { useState, useCallback, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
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

      {/* Main editorial app shell */}
      <Route
        path="/*"
        element={
          <AppLayout>
            <Routes>
              <Route path="/" element={<LandingHome />} />
              <Route path="/profile" element={<AuthDoshaProfile />} />
              <Route path="/dosha-quiz" element={<AuthDoshaProfile defaultTab="quiz" />} />
              <Route path="/scanner" element={<ProductSafetyScanner />} />
              <Route path="/pantry" element={<AyushPantry />} />
              <Route path="/vaidyas" element={<VaidyaLocator />} />
              <Route path="/info-hub" element={<InformationHub />} />
              <Route path="/ayursaathi" element={<AyurSaathiBookmarks />} />
              <Route path="/contact" element={<ContactSupport />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppLayout>
        }
      />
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
