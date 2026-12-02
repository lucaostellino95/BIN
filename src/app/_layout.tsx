import { StyleSheet, Text, View } from 'react-native';

// Schermata diagnostica temporanea: esclude Router layout, tema,
// splash screen e override del reload per isolare il runtime Expo Go.
export default function RootLayout() {
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>BIN</Text>
      <Text style={styles.subtitle}>Test runtime Expo Go</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F5F6F1',
  },
  title: {
    color: '#204B3A',
    fontSize: 32,
    fontWeight: '800',
  },
  subtitle: {
    marginTop: 8,
    color: '#718078',
    fontSize: 14,
  },
});
