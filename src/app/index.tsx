import { View, Text, StyleSheet } from 'react-native';

export default function HomeScreenDiagnostic() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>BIN — test diagnostico</Text>
      <Text style={styles.subtitle}>Schermata temporanea senza mappa, GPS o componenti BIN.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F7F8F5',
    padding: 24,
  },
  title: {
    color: '#24543B',
    fontSize: 28,
    fontWeight: '700',
  },
  subtitle: {
    color: '#33443A',
    fontSize: 15,
    textAlign: 'center',
    marginTop: 12,
  },
});
