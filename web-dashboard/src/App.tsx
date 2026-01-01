import React, { useEffect, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Provider } from 'react-redux';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { SnackbarProvider } from 'notistack';
import { HelmetProvider } from 'react-helmet-async';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { store } from './store';
import { theme } from './theme';
import { AuthProvider } from './contexts/AuthContext';
import { SocketProvider } from './contexts/SocketContext';
import { LoadingScreen } from './components/LoadingScreen';
import { Layout } from './components/Layout';

// Lazy load pages for better performance
const Login = React.lazy(() => import('./pages/Login'));
const Dashboard = React.lazy(() => import('./pages/Dashboard'));
const HEWManagement = React.lazy(() => import('./pages/HEWManagement'));
const Households = React.lazy(() => import('./pages/Households'));
const Patients = React.lazy(() => import('./pages/Patients'));
const Visits = React.lazy(() => import('./pages/Visits'));
const Tasks = React.lazy(() => import('./pages/Tasks'));
const Forms = React.lazy(() => import('./pages/Forms'));
const FormBuilder = React.lazy(() => import('./pages/FormBuilder'));
const Analytics = React.lazy(() => import('./pages/Analytics'));
const Reports = React.lazy(() => import('./pages/Reports'));
const Settings = React.lazy(() => import('./pages/Settings'));
const MapView = React.lazy(() => import('./pages/MapView'));
const Performance = React.lazy(() => import('./pages/Performance'));
const Integration = React.lazy(() => import('./pages/Integration'));
const Alerts = React.lazy(() => import('./pages/Alerts'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      cacheTime: 10 * 60 * 1000, // 10 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function App() {
  useEffect(() => {
    // Initialize app
    const initApp = async () => {
      // Load translations
      // Initialize analytics
      // Check for updates
    };
    initApp();
  }, []);

  return (
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <Provider store={store}>
          <ThemeProvider theme={theme}>
            <LocalizationProvider dateAdapter={AdapterDateFns}>
              <SnackbarProvider
                maxSnack={3}
                anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
                autoHideDuration={5000}
              >
                <CssBaseline />
                <SocketProvider>
                  <AuthProvider>
                    <Router>
                      <Suspense fallback={<LoadingScreen />}>
                        <Routes>
                          {/* Public routes */}
                          <Route path="/login" element={<Login />} />
                          
                          {/* Protected routes */}
                          <Route path="/" element={<Layout />}>
                            <Route index element={<Navigate to="/dashboard" replace />} />
                            <Route path="dashboard" element={<Dashboard />} />
                            <Route path="hews" element={<HEWManagement />} />
                            <Route path="households" element={<Households />} />
                            <Route path="patients" element={<Patients />} />
                            <Route path="visits" element={<Visits />} />
                            <Route path="tasks" element={<Tasks />} />
                            <Route path="forms">
                              <Route index element={<Forms />} />
                              <Route path="builder" element={<FormBuilder />} />
                              <Route path="builder/:formId" element={<FormBuilder />} />
                              <Route path="builder/template/:templateId" element={<FormBuilder />} />
                            </Route>
                            <Route path="analytics" element={<Analytics />} />
                            <Route path="reports" element={<Reports />} />
                            <Route path="map" element={<MapView />} />
                            <Route path="performance" element={<Performance />} />
                            <Route path="integration" element={<Integration />} />
                            <Route path="alerts" element={<Alerts />} />
                            <Route path="settings" element={<Settings />} />
                          </Route>
                          
                          {/* 404 route */}
                          <Route path="*" element={<Navigate to="/dashboard" replace />} />
                        </Routes>
                      </Suspense>
                    </Router>
                  </AuthProvider>
                </SocketProvider>
              </SnackbarProvider>
            </LocalizationProvider>
          </ThemeProvider>
        </Provider>
      </QueryClientProvider>
    </HelmetProvider>
  );
}

export default App;