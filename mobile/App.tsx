import React, { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider as PaperProvider } from 'react-native-paper';
import { Provider as ReduxProvider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { NavigationContainer } from '@react-navigation/native';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import NetInfo from '@react-native-community/netinfo';

import { store, persistor } from './src/store';
import { theme } from './src/theme';
import { DatabaseProvider } from './src/database/DatabaseProvider';
import { AuthProvider } from './src/contexts/AuthContext';
import { NetworkProvider } from './src/contexts/NetworkContext';
import { SyncProvider } from './src/contexts/SyncContext';
import { NotificationProvider } from './src/contexts/NotificationContext';
import { LocationProvider } from './src/contexts/LocationContext';

import AppNavigator from './src/navigation/AppNavigator';
import { LoadingScreen } from './src/components/LoadingScreen';
import { OfflineNotice } from './src/components/OfflineNotice';
import { initializeApp } from './src/services/initializeApp';

// Configure notifications
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

// Prevent splash screen from auto-hiding
SplashScreen.preventAutoHideAsync();

export default function App() {
  const [appIsReady, setAppIsReady] = useState(false);
  const [initialRoute, setInitialRoute] = useState<string | null>(null);

  useEffect(() => {
    async function prepare() {
      try {
        // Initialize app
        const { initialRoute: route } = await initializeApp();
        
        // Request permissions
        await Promise.all([
          Location.requestForegroundPermissionsAsync(),
          Notifications.requestPermissionsAsync(),
        ]);

        setInitialRoute(route);
      } catch (error) {
        console.error('App initialization error:', error);
      } finally {
        setAppIsReady(true);
        await SplashScreen.hideAsync();
      }
    }

    prepare();

    // Subscribe to network status changes
    const unsubscribe = NetInfo.addEventListener(state => {
      store.dispatch({ type: 'network/updateStatus', payload: state });
    });

    return unsubscribe;
  }, []);

  if (!appIsReady || !initialRoute) {
    return <LoadingScreen />;
  }

  return (
    <ReduxProvider store={store}>
      <PersistGate loading={<LoadingScreen />} persistor={persistor}>
        <DatabaseProvider>
          <PaperProvider theme={theme}>
            <SafeAreaProvider>
              <NavigationContainer theme={theme}>
                <NetworkProvider>
                  <LocationProvider>
                    <NotificationProvider>
                      <AuthProvider>
                        <SyncProvider>
                          <StatusBar style="auto" />
                          <OfflineNotice />
                          <AppNavigator initialRoute={initialRoute} />
                        </SyncProvider>
                      </AuthProvider>
                    </NotificationProvider>
                  </LocationProvider>
                </NetworkProvider>
              </NavigationContainer>
            </SafeAreaProvider>
          </PaperProvider>
        </DatabaseProvider>
      </PersistGate>
    </ReduxProvider>
  );
}