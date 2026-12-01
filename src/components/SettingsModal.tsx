import { useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import BinAiMascot from './BinAiMascot';

type SettingsModalProps = {
  visible: boolean;
  onClose: () => void;
  onAccountPress: () => void;
  onActivityPress: () => void;
  pushEnabled: boolean | null;
  pushReady: boolean;
  pushBusy: boolean;
  onPushToggle: (enabled: boolean) => void;
};
type InfoPage = 'privacy' | 'about' | 'notifications' | null;

const FONT_FAMILY = Platform.select({ ios: 'System', android: 'Roboto', default: 'sans-serif' });

export default function SettingsModal({ visible, onClose, onAccountPress, onActivityPress, pushEnabled, pushReady, pushBusy, onPushToggle }: SettingsModalProps) {
  const [infoPage, setInfoPage] = useState<InfoPage>(null);

  function closeSettings() {
    setInfoPage(null);
    onClose();
  }
  function openAccount() {
    closeSettings();
    onAccountPress();
  }
  function openActivity() {
    closeSettings();
    onActivityPress();
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={infoPage ? () => setInfoPage(null) : closeSettings}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={infoPage ? () => setInfoPage(null) : closeSettings}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel={infoPage ? "Torna alle impostazioni" : "Chiudi impostazioni"}
          >
            <Text style={infoPage ? styles.backIcon : styles.closeIcon}>{infoPage ? '‹' : '×'}</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {infoPage === 'privacy' ? 'Privacy e AI' : infoPage === 'notifications' ? 'Notifiche' : infoPage === 'about' ? 'Informazioni su BIN' : 'Impostazioni'}
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        {infoPage === null ? (
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <Text style={styles.intro}>Gestisci il tuo account e consulta le informazioni su BIN.</Text>
            <Text style={styles.sectionTitle}>ACCOUNT</Text>
            <TouchableOpacity style={styles.row} onPress={openAccount} activeOpacity={0.75} accessibilityRole="button">
              <View style={styles.iconBox}>
                <Svg width={23} height={23} viewBox="0 0 24 24">
                  <Path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5Z" fill="#204B3A" />
                </Svg>
              </View>
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>Account BIN</Text>
                <Text style={styles.rowSubtitle}>Accesso, registrazione e gestione account</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.row} onPress={openActivity} activeOpacity={0.75} accessibilityRole="button">
              <View style={styles.iconBox}><Text style={styles.rowIcon}>↻</Text></View>
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>La mia attività</Text>
                <Text style={styles.rowSubtitle}>Punti inseriti, segnalazioni e verifiche</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </TouchableOpacity>

            <Text style={styles.sectionTitle}>PREFERENZE</Text>
            <TouchableOpacity style={styles.row} onPress={() => setInfoPage('notifications')} activeOpacity={0.75} accessibilityRole="button">
              <View style={styles.iconBox}>
                <Svg width={23} height={23} viewBox="0 0 24 24">
                  <Path d="M12 22a2.1 2.1 0 0 0 2.1-2.1H9.9A2.1 2.1 0 0 0 12 22Zm6-5.1V11a6 6 0 0 0-5-5.91V4a1 1 0 0 0-2 0v1.09A6 6 0 0 0 6 11v5.9l-2 2V20h16v-1.1l-2-2Z" fill="#315641" />
                </Svg>
              </View>
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>Notifiche</Text>
                <Text style={styles.rowSubtitle}>Gestisci gli avvisi e le notifiche push</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </TouchableOpacity>

            <Text style={styles.sectionTitle}>INFORMAZIONI</Text>
            <TouchableOpacity style={styles.row} onPress={() => setInfoPage('privacy')} activeOpacity={0.75} accessibilityRole="button">
              <View style={styles.iconBox}><BinAiMascot width={29} height={35} /></View>
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>Privacy e riconoscimento AI</Text>
                <Text style={styles.rowSubtitle}>Come vengono trattate le foto e i dati</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.row} onPress={() => setInfoPage('about')} activeOpacity={0.75} accessibilityRole="button">
              <View style={styles.iconBox}><Text style={styles.rowIcon}>ⓘ</Text></View>
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>Informazioni su BIN</Text>
                <Text style={styles.rowSubtitle}>Il progetto e il suo funzionamento</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </TouchableOpacity>
            <View style={styles.footer}>
              <Text style={styles.footerLogo}>BIN.</Text>
              <Text style={styles.footerText}>La mappa intorno a te</Text>
            </View>
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={styles.infoContent}>
            {infoPage === 'notifications' ? (
              <>
                <Text style={styles.infoHeading}>Resta aggiornato su BIN</Text>
                <Text style={styles.infoText}>Nel Centro notifiche troverai sempre le conferme delle tue segnalazioni, gli esiti delle verifiche e gli aggiornamenti sui punti che hai inserito.</Text>
                <View style={styles.pushSettingCard}>
                  <View style={styles.pushSettingCopy}>
                    <Text style={styles.pushSettingTitle}>Notifiche push</Text>
                    <Text style={styles.pushSettingSubtitle}>{pushBusy ? 'Aggiornamento in corso…' : !pushReady ? 'In preparazione: le notifiche push saranno attivabili con una build nativa di BIN.' : pushEnabled === null ? 'Accedi a BIN per gestire le notifiche.' : pushEnabled ? 'Attive: riceverai gli avvisi anche quando BIN è chiusa.' : 'Disattivate: continuerai a trovare gli avvisi dentro BIN.'}</Text>
                  </View>
                  <Switch
                    value={pushEnabled === true}
                    onValueChange={onPushToggle}
                    disabled={pushBusy || pushEnabled === null || !pushReady}
                    trackColor={{ false: '#D8E0D9', true: '#8DB69A' }}
                    thumbColor={pushEnabled ? '#204B3A' : '#FFFFFF'}
                    accessibilityLabel="Attiva o disattiva le notifiche push"
                  />
                </View>
                <Text style={styles.infoText}>Puoi modificare questa scelta in qualsiasi momento. Se neghi il permesso al sistema operativo, potrai riattivarlo anche dalle impostazioni del dispositivo.</Text>
                <Text style={styles.infoText}>Le notifiche interne a BIN restano disponibili anche se disattivi le notifiche push.</Text>
              </>
            ) : infoPage === 'privacy' ? (
              <>
                <View style={{ alignItems: 'center', marginBottom: 8 }}>
                  <BinAiMascot width={108} height={130} />
                </View>
                <Text style={styles.infoHeading}>Riconoscimento con intelligenza artificiale</Text>
                <Text style={styles.infoText}>Quando scegli di riconoscere una foto con AI, BIN ti chiede prima un consenso esplicito. Solo dopo la conferma l’immagine viene inviata temporaneamente a Google Gemini per suggerire la categoria e la sottocategoria del punto.</Text>
                <Text style={styles.infoText}>Con il piano gratuito di Gemini, Google può utilizzare i contenuti inviati per migliorare i propri servizi. Puoi sempre scegliere di proseguire manualmente senza inviare la foto.</Text>
                <Text style={styles.infoText}>BIN non pubblica la foto e non la salva nella scheda del punto. L’immagine viene utilizzata per il riconoscimento e non viene archiviata da BIN.</Text>
                <Text style={styles.infoHeading}>Dati e punti</Text>
                <Text style={styles.infoText}>I punti che pubblichi vengono registrati nel database BIN e associati al tuo account. Le informazioni del punto possono essere visibili agli altri utenti secondo le regole di condivisione e verifica del servizio.</Text>
              </>
            ) : (
              <>
                <Text style={styles.aboutLogo}>BIN.</Text>
                <Text style={styles.infoHeading}>La mappa intorno a te</Text>
                <Text style={styles.infoText}>BIN è una mappa collaborativa pensata per trovare servizi, strutture e punti utili intorno a te.</Text>
                <Text style={styles.infoText}>La community contribuisce ad aggiungere punti, verificare la presenza e aggiornare lo stato, per mantenere le informazioni il più possibile vicine alla realtà.</Text>
                <Text style={styles.infoText}>BIN è in fase di sviluppo: alcune funzioni e informazioni potrebbero cambiare durante il completamento dell’applicazione.</Text>
              </>
            )}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F7F4' },
  header: { minHeight: 62, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E1E8E2' },
  closeButton: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F0F4F0' },
  closeIcon: { color: '#204B3A', fontSize: 29, lineHeight: 32, fontFamily: FONT_FAMILY },
  backIcon: { color: '#204B3A', fontSize: 34, lineHeight: 36, fontFamily: FONT_FAMILY },
  headerTitle: { color: '#204B3A', fontSize: 19, fontWeight: '800', fontFamily: FONT_FAMILY },
  headerSpacer: { width: 40 },
  content: { padding: 20, paddingBottom: 40 },
  intro: { color: '#64766A', fontSize: 14, lineHeight: 21, marginBottom: 28, fontFamily: FONT_FAMILY },
  sectionTitle: { color: '#789080', fontSize: 11, fontWeight: '800', letterSpacing: 1, marginBottom: 10, marginTop: 8, fontFamily: FONT_FAMILY },
  row: { minHeight: 76, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 17, paddingHorizontal: 13, paddingVertical: 12, marginBottom: 10, shadowColor: '#173A2A', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 5, elevation: 2 },
  iconBox: { width: 43, height: 43, borderRadius: 14, backgroundColor: '#EAF1EB', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  rowIcon: { color: '#204B3A', fontSize: 22, fontWeight: '700', fontFamily: FONT_FAMILY },
  rowCopy: { flex: 1 },
  rowTitle: { color: '#204B3A', fontSize: 15, fontWeight: '700', fontFamily: FONT_FAMILY },
  rowSubtitle: { color: '#78877D', fontSize: 11, lineHeight: 16, marginTop: 4, fontFamily: FONT_FAMILY },
  chevron: { color: '#8B9A90', fontSize: 27, marginLeft: 8, fontFamily: FONT_FAMILY },
  footer: { alignItems: 'center', marginTop: 48 },
  footerLogo: { color: '#204B3A', fontSize: 28, fontWeight: '900', fontFamily: FONT_FAMILY },
  footerText: { color: '#8A9A90', fontSize: 12, marginTop: 2, fontFamily: FONT_FAMILY },
  infoContent: { padding: 22, paddingBottom: 44 },
  pushSettingCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 17, padding: 16, marginTop: 8, marginBottom: 18, gap: 12 },
  pushSettingCopy: { flex: 1 },
  pushSettingTitle: { color: '#204B3A', fontSize: 15, fontWeight: '800', fontFamily: FONT_FAMILY },
  pushSettingSubtitle: { color: '#78877D', fontSize: 11, lineHeight: 16, marginTop: 5, fontFamily: FONT_FAMILY },
  infoHeading: { color: '#204B3A', fontSize: 17, fontWeight: '800', lineHeight: 23, marginBottom: 12, marginTop: 8, fontFamily: FONT_FAMILY },
  infoText: { color: '#53665A', fontSize: 14, lineHeight: 22, marginBottom: 17, fontFamily: FONT_FAMILY },
  aboutLogo: { color: '#204B3A', fontSize: 38, fontWeight: '900', marginBottom: 18, fontFamily: FONT_FAMILY },
});
