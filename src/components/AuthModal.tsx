import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { supabase } from '../lib/supabase';

type AuthModalProps = {
  visible: boolean;
  onClose: () => void;
};

export default function AuthModal({ visible, onClose }: AuthModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [loading, setLoading] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!supabase) return;

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setUserEmail(data.session?.user.email ?? null);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user.email ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function submitAuth() {
    if (!supabase) {
      setNotice('Configurazione Supabase non disponibile. Controlla il file .env.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setNotice('Inserisci un indirizzo email valido.');
      return;
    }
    if (password.length < 8) {
      setNotice('La password deve contenere almeno 8 caratteri.');
      return;
    }

    setLoading(true);
    setNotice('');
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (error) throw error;

        if (data.session && data.user && displayName.trim()) {
          const { error: profileError } = await supabase.from('profiles').upsert({
            id: data.user.id,
            display_name: displayName.trim(),
          });
          if (profileError) throw profileError;
        }

        setNotice(
          data.session
            ? 'Account creato! Sei entrato in BIN.'
            : 'Registrazione avviata! Controlla la tua email e conferma l’indirizzo. Poi torna qui per accedere.',
        );
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;

        if (data.user && displayName.trim()) {
          const { error: profileError } = await supabase.from('profiles').upsert({
            id: data.user.id,
            display_name: displayName.trim(),
          });
          if (profileError) throw profileError;
        }
        setNotice('Accesso effettuato. Bentornato su BIN!');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Si è verificato un errore. Riprova.');
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    if (!supabase) return;
    setLoading(true);
    const { error } = await supabase.auth.signOut();
    setLoading(false);
    setNotice(error ? error.message : 'Hai effettuato la disconnessione.');
  }

  function showProviderSetup(provider: string) {
    setNotice(`L’accesso con ${provider} sarà attivato dopo aver completato la configurazione sicura del provider.`);
  }

  return (
    <Modal visible={visible} transparent={false} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardArea}
        >
          <View style={styles.panel}>
            <View style={styles.topRow}>
              <View>
                <Text style={styles.title}>Il tuo account BIN</Text>
                <Text style={styles.subtitle}>Partecipa alla mappa collaborativa</Text>
              </View>
              <TouchableOpacity onPress={onClose} style={styles.closeButton} accessibilityLabel="Chiudi account">
                <Text style={styles.closeText}>×</Text>
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {userEmail ? (
                <View style={styles.loggedInBox}>
                  <Text style={styles.loggedInTitle}>Sei connesso!</Text>
                  <Text style={styles.loggedInEmail}>{userEmail}</Text>
                  <Text style={styles.helper}>Ora puoi usare il tuo account per le funzioni collaborative di BIN.</Text>
                  <TouchableOpacity style={styles.primaryButton} onPress={signOut} disabled={loading}>
                    {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>Esci dall’account</Text>}
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <View style={styles.modeRow}>
                    <TouchableOpacity
                      style={[styles.modeButton, mode === 'signin' && styles.modeButtonActive]}
                      onPress={() => { setMode('signin'); setNotice(''); }}
                    >
                      <Text style={[styles.modeText, mode === 'signin' && styles.modeTextActive]}>Accedi</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modeButton, mode === 'signup' && styles.modeButtonActive]}
                      onPress={() => { setMode('signup'); setNotice(''); }}
                    >
                      <Text style={[styles.modeText, mode === 'signup' && styles.modeTextActive]}>Crea account</Text>
                    </TouchableOpacity>
                  </View>

                  {mode === 'signup' && (
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Nome visualizzato (facoltativo)</Text>
                      <TextInput
                        value={displayName}
                        onChangeText={setDisplayName}
                        placeholder="Come vuoi apparire su BIN"
                        placeholderTextColor="#91A398"
                        autoCapitalize="words"
                        style={styles.input}
                      />
                    </View>
                  )}

                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Email</Text>
                    <TextInput
                      value={email}
                      onChangeText={setEmail}
                      placeholder="nome@email.com"
                      placeholderTextColor="#91A398"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="email"
                      textContentType="emailAddress"
                      importantForAutofill="yes"
                      returnKeyType="next"
                      style={styles.input}
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Password</Text>
                    <View style={styles.passwordInputRow}>
                      <TextInput
                        value={password}
                        onChangeText={setPassword}
                        placeholder="Almeno 8 caratteri"
                        placeholderTextColor="#91A398"
                        secureTextEntry={!passwordVisible}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                        textContentType={mode === 'signin' ? 'password' : 'newPassword'}
                        importantForAutofill="yes"
                        style={styles.passwordInput}
                      />
                      <TouchableOpacity
                        onPress={() => setPasswordVisible((visible) => !visible)}
                        style={styles.passwordVisibilityButton}
                        accessibilityRole="button"
                        accessibilityLabel={passwordVisible ? 'Nascondi password' : 'Mostra password'}
                      >
                        <Svg width={23} height={23} viewBox="0 0 24 24" fill="none">
                          <Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" stroke="#5F6F65" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
                          <Circle cx="12" cy="12" r="3" stroke="#5F6F65" strokeWidth={1.8} />
                          {!passwordVisible && <Path d="M4 20 20 4" stroke="#5F6F65" strokeWidth={2} strokeLinecap="round" />}
                        </Svg>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <TouchableOpacity style={[styles.primaryButton, loading && styles.disabledButton]} onPress={submitAuth} disabled={loading}>
                    {loading
                      ? <ActivityIndicator color="#FFFFFF" />
                      : <Text style={styles.primaryButtonText}>{mode === 'signin' ? 'Accedi a BIN' : 'Crea il mio account'}</Text>}
                  </TouchableOpacity>

                  <View style={styles.socialSection}>
                    <View style={styles.socialDivider}><View style={styles.socialLine} /><Text style={styles.socialDividerText}>oppure continua con</Text><View style={styles.socialLine} /></View>
                    <TouchableOpacity style={styles.socialButton} onPress={() => showProviderSetup('Google')} accessibilityRole="button">
                      <View style={styles.googleMark}><Text style={styles.googleG}>G</Text><View style={styles.googleColorDots}><View style={[styles.googleDot, { backgroundColor: '#EA4335' }]} /><View style={[styles.googleDot, { backgroundColor: '#FBBC05' }]} /><View style={[styles.googleDot, { backgroundColor: '#34A853' }]} /></View></View>
                      <Text style={styles.socialGoogleText}>Continua con Google</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.socialButton, styles.appleButton]} onPress={() => showProviderSetup('Apple')} accessibilityRole="button">
                      <Text style={styles.appleMark}>●</Text><Text style={styles.socialAppleText}>Continua con Apple</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.socialButton} onPress={() => showProviderSetup('Microsoft')} accessibilityRole="button">
                      <View style={styles.microsoftMark}><View style={[styles.microsoftSquare, { backgroundColor: '#F25022' }]} /><View style={[styles.microsoftSquare, { backgroundColor: '#7FBA00' }]} /><View style={[styles.microsoftSquare, { backgroundColor: '#00A4EF' }]} /><View style={[styles.microsoftSquare, { backgroundColor: '#FFB900' }]} /></View>
                      <Text style={styles.socialMicrosoftText}>Continua con Microsoft</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.helper}>
                    {mode === 'signup'
                      ? 'Ti invieremo un’email per confermare il tuo indirizzo. La verifica resta attiva per proteggere la community.'
                      : 'La mappa resta consultabile anche senza effettuare l’accesso.'}
                  </Text>
                </>
              )}

              {!!notice && <Text style={styles.notice}>{notice}</Text>}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  keyboardArea: { flex: 1, width: '100%' },
  panel: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 22,
    paddingTop: Platform.OS === 'ios' ? 58 : 28,
    paddingBottom: 30,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 22 },
  title: { color: '#204B3A', fontSize: 20, fontWeight: '800' },
  subtitle: { color: '#789080', fontSize: 12, marginTop: 4 },
  closeButton: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#F0F5F1', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#315641', fontSize: 25, lineHeight: 28 },
  modeRow: { flexDirection: 'row', backgroundColor: '#F0F5F1', borderRadius: 14, padding: 4, marginBottom: 20 },
  modeButton: { flex: 1, paddingVertical: 11, borderRadius: 11, alignItems: 'center' },
  modeButtonActive: { backgroundColor: '#204B3A' },
  modeText: { color: '#64806B', fontSize: 13, fontWeight: '700' },
  modeTextActive: { color: '#FFFFFF' },
  fieldGroup: { marginBottom: 15 },
  label: { color: '#315641', fontSize: 12, fontWeight: '700', marginBottom: 7 },
  input: { borderWidth: 1, borderColor: '#DCE7DE', borderRadius: 13, paddingHorizontal: 14, paddingVertical: 13, color: '#204B3A', fontSize: 14, backgroundColor: '#FBFDFC' },
  passwordInputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#DCE7DE', borderRadius: 13, backgroundColor: '#FBFDFC', paddingRight: 12 },
  passwordInput: { flex: 1, paddingHorizontal: 14, paddingVertical: 13, color: '#204B3A', fontSize: 14 },
  passwordVisibilityButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  socialSection: { marginTop: 19 },
  socialDivider: { flexDirection: 'row', alignItems: 'center', marginBottom: 13, gap: 10 },
  socialLine: { flex: 1, height: 1, backgroundColor: '#E5ECE7' },
  socialDividerText: { color: '#91A398', fontSize: 11, fontWeight: '600' },
  socialButton: { height: 48, borderRadius: 13, borderWidth: 1, borderColor: '#DCE4DE', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 9, position: 'relative' },
  socialGoogleText: { color: '#3C4043', fontSize: 13, fontWeight: '700' },
  googleMark: { position: 'absolute', left: 16, flexDirection: 'row', alignItems: 'center' },
  googleG: { color: '#4285F4', fontSize: 21, fontWeight: '800' },
  googleColorDots: { marginLeft: 2, gap: 2 },
  googleDot: { width: 4, height: 4, borderRadius: 2 },
  appleButton: { backgroundColor: '#000000', borderColor: '#000000' },
  appleMark: { position: 'absolute', left: 18, color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  socialAppleText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  microsoftMark: { position: 'absolute', left: 17, width: 18, height: 18, flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  microsoftSquare: { width: 8, height: 8 },
  socialMicrosoftText: { color: '#3C4043', fontSize: 13, fontWeight: '700' },
  primaryButton: { backgroundColor: '#204B3A', borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 7 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  disabledButton: { opacity: 0.65 },
  helper: { color: '#789080', fontSize: 11, lineHeight: 16, marginTop: 13 },
  notice: { color: '#315641', backgroundColor: '#F0F5F1', borderRadius: 12, padding: 12, marginTop: 16, fontSize: 12, lineHeight: 18 },
  loggedInBox: { paddingVertical: 8 },
  loggedInTitle: { color: '#204B3A', fontSize: 18, fontWeight: '800' },
  loggedInEmail: { color: '#315641', fontSize: 14, marginTop: 8 },
});
