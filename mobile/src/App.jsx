import { useEffect, useState } from 'react';
import { View, StatusBar } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DefaultTheme, DarkTheme, NavigationContainer } from '@react-navigation/native';
import BootSplash from 'react-native-bootsplash';
import { ThemeProvider, useTheme } from '@/theme/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { AppSplash } from '@/components/AppSplash';
import { navigationRef, notifyNavigationState } from '@/lib/router';
import { RootNavigator } from '@/navigation/RootNavigator';
import { hotUpdater } from '@/lib/hotUpdater';
import { isBootReady, subscribeBootReady } from '@/lib/bootReady';

function Navigation() {
  const { colors, scheme } = useTheme();
  const { status } = useAuth();
  const [navReady, setNavReady] = useState(false);
  const [gateReady, setGateReady] = useState(isBootReady());
  const [capped, setCapped] = useState(false);
  useEffect(() => subscribeBootReady(setGateReady), []);
  useEffect(() => {
    // Never keep the splash longer than this, whatever is still loading.
    const t = setTimeout(() => setCapped(true), 8000);
    return () => clearTimeout(t);
  }, []);
  const signedIn = status === 'signedIn';
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  // Matching the navigation theme to ours avoids a white flash between screens.
  const navTheme = { ...base, colors: { ...base.colors, background: colors.bg, card: colors.bg } };
  return (
    <>
      <StatusBar
        barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor="transparent"
        translucent
      />
      <NavigationContainer
        ref={navigationRef}
        theme={navTheme}
        onReady={() => {
          notifyNavigationState();
          setNavReady(true);
          // The native splash hands straight over to the full-screen brand
          // splash below, which stays until sign-in has been checked.
          void BootSplash.hide({ fade: false });
        }}
        onStateChange={notifyNavigationState}
      >
        <RootNavigator />
      </NavigationContainer>
      <AppSplash ready={capped || (navReady && status !== 'loading' && (!signedIn || gateReady))} />
    </>
  );
}

function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <View style={{ flex: 1, backgroundColor: '#EDE7E1' }}>
              <View style={{ flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' }}>
                <Navigation />
              </View>
            </View>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

// Release builds check for an over-the-air update on launch (D-083) without
// blocking the first screen. Debug builds load JS from Metro, so they skip it.
export default __DEV__ ? App : hotUpdater.wrap({ updateStrategy: 'appVersion' })(App);
