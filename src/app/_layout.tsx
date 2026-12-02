import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { DevSettings, useColorScheme } from 'react-native';

import AppTabs from '@/components/app-tabs';

// Expo Go 58.0.5 su iOS può perdere i moduli nativi quando DevSettings.reload()
// avvia un reload interno. In sviluppo usiamo l'API Expo equivalente, che evita
// quel percorso difettoso; nelle build di produzione non cambia nulla.
if (__DEV__) {
  const expoRuntime = (globalThis as typeof globalThis & {
    expo?: { reloadAppAsync?: (reason?: string) => Promise<void> };
  }).expo;

  if (typeof expoRuntime?.reloadAppAsync === 'function') {
    DevSettings.reload = () => {
      void expoRuntime.reloadAppAsync?.('BIN: ricaricamento sicuro in sviluppo');
    };
    console.warn('BIN_DIAG: workaround reload Expo Go attivo');
  }
}

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AppTabs />
    </ThemeProvider>
  );
}
