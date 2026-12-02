import { StyleSheet, Text, View } from 'react-native';

// Schermata diagnostica temporanea: isola completamente le route BIN
// per verificare se lo sfarfallio nasce dal contenuto della schermata Home.
export default function AppTabs() {
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>BIN</Text>
      <Text style={styles.subtitle}>Test stabilità schermata</Text>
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
