import { Slot } from 'expo-router';

// Layout temporaneo di diagnosi: esclude tema, splash screen e logica di reload.
export default function RootLayout() {
  return <Slot />;
}
