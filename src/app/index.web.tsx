import { Redirect } from 'expo-router';

// La versione web non carica la mappa nativa: su web si apre direttamente BIN Admin.
// Su iOS e Android resta attiva src/app/index.tsx con react-native-maps.
export default function WebHome() {
  return <Redirect href="/admin" />;
}
