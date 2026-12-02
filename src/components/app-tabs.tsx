import { Slot } from 'expo-router';

// Test temporaneo: escludiamo NativeTabs per verificare se causa lo sfarfallio su iOS.
export default function AppTabs() {
  return <Slot />;
}
