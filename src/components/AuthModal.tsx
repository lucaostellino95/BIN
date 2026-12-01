import { useEffect, useState } from 'react';
import * as Linking from 'expo-linking';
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
  const [mode, setMode] = useState<'signin' | 'signup' | 'recover' | 'update-password'>('signin');
  const [loading, setLoading] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [profileName, setProfileName] = useState('');
  const [editingProfileName, setEditingProfileName] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [accountCreatedAt, setAccountCreatedAt] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [accountAction, setAccountAction] = useState<'none' | 'email' | 'password'>('none');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [recoveryVisible, setRecoveryVisible] = useState(false);

  async function loadProfile(userId: string) {
    const client = supabase;
    if (!client) return;
    const { data, error } = await client
      .from('profiles')
      .select('display_name')
      .eq('id', userId)
      .maybeSingle();
    if (!error) setProfileName(data?.display_name ?? '');
  }

  async function loadProfileForCurrentUser() {
    const client = supabase;
    if (!client) return;
    const { data: { user } } = await client.auth.getUser();
    if (user) await loadProfile(user.id);
  }

  useEffect(() => {
    const client = supabase;
    if (!client) return;

    let mounted = true;
    const handledUrls = new Set<string>();

    async function handleRecoveryUrl(url: string | null) {
      if (!url || handledUrls.has(url)) return;

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(url);
      } catch {
        return;
      }

      const hashParams = new URLSearchParams(parsedUrl.hash.replace(/^#/, ''));
      const isRecoveryLink =
        parsedUrl.searchParams.get('flow') === 'password-recovery' ||
        parsedUrl.searchParams.get('type') === 'recovery' ||
        hashParams.get('type') === 'recovery';

      if (!isRecoveryLink) return;
      handledUrls.add(url);

      if (!mounted) return;
      setRecoveryVisible(true);
      setMode('update-password');
      setPassword('');
      setNotice('Verifica del link di recupero in corso...');

      try {
        const linkError =
          parsedUrl.searchParams.get('error_description') ??
          parsedUrl.searchParams.get('error') ??
          hashParams.get('error_description') ??
          hashParams.get('error');
        if (linkError) throw new Error(linkError);

        const code = parsedUrl.searchParams.get('code');
        if (code) {
          const { error } = await client!.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else {
          const accessToken =
            hashParams.get('access_token') ?? parsedUrl.searchParams.get('access_token');
          const refreshToken =
            hashParams.get('refresh_token') ?? parsedUrl.searchParams.get('refresh_token');

          if (!accessToken || !refreshToken) {
            throw new Error('Il link di recupero non è valido o è scaduto. Richiedine uno nuovo.');
          }

          const { error } = await client!.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) throw error;
        }

        if (mounted) {
          setNotice('Link verificato. Inserisci una nuova password di almeno 8 caratteri.');
        }
      } catch (error) {
        if (mounted) {
          setNotice(error instanceof Error ? error.message : 'Non è stato possibile verificare il link. Richiedine uno nuovo.');
        }
      }
    }

    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      setUserEmail(session?.user.email ?? null);
      setAccountCreatedAt(session?.user.created_at ?? null);
      setEmailVerified(!!session?.user.email_confirmed_at);
      if (session?.user.id) void loadProfile(session.user.id);
      else setProfileName('');

      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryVisible(true);
        setMode('update-password');
        setPassword('');
        setNotice('Link verificato. Inserisci una nuova password di almeno 8 caratteri.');
      }
    });

    const linkingSubscription = Linking.addEventListener('url', ({ url }) => {
      void handleRecoveryUrl(url);
    });

    void client.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setUserEmail(data.session?.user.email ?? null);
      setAccountCreatedAt(data.session?.user.created_at ?? null);
      setEmailVerified(!!data.session?.user.email_confirmed_at);
      if (data.session?.user.id) void loadProfile(data.session.user.id);
      else setProfileName('');
    });

    void Linking.getInitialURL()
      .then(handleRecoveryUrl)
      .catch(() => undefined);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      linkingSubscription.remove();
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
    if (!error) {
      setProfileName('');
      setEditingProfileName(false);
      setAccountCreatedAt(null);
      setEmailVerified(false);
    }
  }

  async function saveProfileName() {
    const client = supabase;
    if (!client) {
      setNotice('Configurazione Supabase non disponibile.');
      return;
    }
    const cleanName = profileName.trim();
    if (cleanName.length < 2 || cleanName.length > 30) {
      setNotice('Il nome visualizzato deve contenere da 2 a 30 caratteri.');
      return;
    }
    setSavingProfile(true);
    setNotice('');
    try {
      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error('Devi accedere per modificare il profilo.');
      const { error } = await client.from('profiles').upsert({
        id: user.id,
        display_name: cleanName,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      setProfileName(cleanName);
      setEditingProfileName(false);
      setNotice('Nome visualizzato aggiornato.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Non è stato possibile aggiornare il profilo.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function requestEmailChange() {
    const client = supabase;
    if (!client) {
      setNotice('Configurazione Supabase non disponibile.');
      return;
    }
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setNotice('Inserisci un indirizzo email valido.');
      return;
    }
    if (cleanEmail === userEmail?.toLowerCase()) {
      setNotice('Questo è già l’indirizzo email del tuo account.');
      return;
    }

    setLoading(true);
    setNotice('');
    try {
      const { error } = await client.auth.updateUser({ email: cleanEmail });
      if (error) throw error;
      setAccountAction('none');
      setNewEmail('');
      setNotice(`Richiesta inviata! Ti abbiamo mandato un’email a ${cleanEmail} per confermare il nuovo indirizzo. Per sicurezza, potrebbe essere richiesta una conferma anche all’indirizzo attuale. Fino al completamento della verifica continuerai a usare l’email attuale.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Non è stato possibile avviare il cambio email. Riprova.');
    } finally {
      setLoading(false);
    }
  }

  async function changeAccountPassword() {
    const client = supabase;
    if (!client) {
      setNotice('Configurazione Supabase non disponibile.');
      return;
    }
    if (newPassword.length < 8) {
      setNotice('La nuova password deve contenere almeno 8 caratteri.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setNotice('Le due password non coincidono.');
      return;
    }

    setLoading(true);
    setNotice('');
    try {
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword('');
      setConfirmNewPassword('');
      setAccountAction('none');
      setNotice('Password modificata correttamente. Da ora usa la nuova password per accedere a BIN.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Non è stato possibile modificare la password. Riprova.');
    } finally {
      setLoading(false);
    }
  }

  async function sendPasswordRecovery() {
    if (!supabase) {
      setNotice('Configurazione Supabase non disponibile. Controlla il file .env.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setNotice('Inserisci un indirizzo email valido.');
      return;
    }

    setLoading(true);
    setNotice('');
    try {
      const redirectTo = Linking.createURL('/', {
        queryParams: { flow: 'password-recovery' },
      });
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
      if (error) throw error;

      setNotice(
        'Se l’indirizzo è associato a un account BIN, riceverai un’email con il link per reimpostare la password. Controlla anche la cartella spam.',
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Non è stato possibile inviare il link. Riprova.');
    } finally {
      setLoading(false);
    }
  }

  async function updateRecoveredPassword() {
    if (!supabase) {
      setNotice('Configurazione Supabase non disponibile. Controlla il file .env.');
      return;
    }
    if (password.length < 8) {
      setNotice('La nuova password deve contenere almeno 8 caratteri.');
      return;
    }

    setLoading(true);
    setNotice('');
    try {
      const { data, error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      setUserEmail(data.user?.email ?? userEmail);
      setPassword('');
      setMode('signin');
      setNotice('Password aggiornata con successo. Sei connesso a BIN.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Non è stato possibile aggiornare la password. Riprova.');
    } finally {
      setLoading(false);
    }
  }

  function closeModal() {
    setRecoveryVisible(false);
    setMode('signin');
    setPassword('');
    setPasswordVisible(false);
    setNotice('');
    onClose();
  }

  return (
    <Modal visible={visible || recoveryVisible} transparent={false} animationType="slide" presentationStyle="fullScreen" onRequestClose={closeModal}>
      <View style={styles.overlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardArea}
        >
          <View style={styles.panel}>
            <View style={styles.topRow}>
              <View>
                <Text style={styles.title}>
                  {mode === 'recover'
                    ? 'Recupera la password'
                    : mode === 'update-password'
                      ? 'Imposta una nuova password'
                      : 'Il tuo account BIN'}
                </Text>
                <Text style={styles.subtitle}>
                  {mode === 'recover'
                    ? 'Ti aiutiamo a rientrare in BIN'
                    : mode === 'update-password'
                      ? 'Scegli una nuova password per il tuo account'
                      : 'Partecipa alla mappa collaborativa'}
                </Text>
              </View>
              <TouchableOpacity onPress={closeModal} style={styles.closeButton} accessibilityLabel="Chiudi account">
                <Text style={styles.closeText}>×</Text>
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {userEmail && mode !== 'update-password' ? (
                <View style={styles.loggedInBox}>
                  <Text style={styles.loggedInTitle}>Il tuo account BIN</Text>
                  <View style={styles.accountInfoCard}>
                    <Text style={styles.accountInfoLabel}>EMAIL</Text>
                    <Text style={styles.loggedInEmail}>{userEmail}</Text>
                    <Text style={[styles.accountStatus, { color: emailVerified ? '#2F7650' : '#B7791F' }]}>
                      {emailVerified ? '✓ Email verificata' : 'Email non ancora verificata'}
                    </Text>
                    {accountCreatedAt ? (
                      <Text style={styles.accountCreated}>Iscritto dal {new Date(accountCreatedAt).toLocaleDateString('it-IT')}</Text>
                    ) : null}
                  </View>

                  <Text style={styles.accountSectionTitle}>NOME VISUALIZZATO</Text>
                  {editingProfileName ? (
                    <>
                      <TextInput
                        value={profileName}
                        onChangeText={setProfileName}
                        placeholder="Come vuoi apparire su BIN"
                        placeholderTextColor="#91A398"
                        autoCapitalize="words"
                        maxLength={30}
                        style={styles.input}
                      />
                      <View style={styles.profileActions}>
                        <TouchableOpacity style={styles.secondaryButton} onPress={() => { setEditingProfileName(false); void loadProfileForCurrentUser(); }} disabled={savingProfile}>
                          <Text style={styles.secondaryButtonText}>Annulla</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.saveProfileButton} onPress={saveProfileName} disabled={savingProfile}>
                          {savingProfile ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>Salva nome</Text>}
                        </TouchableOpacity>
                      </View>
                    </>
                  ) : (
                    <View style={styles.profileNameRow}>
                      <Text style={styles.profileNameValue}>{profileName || 'Non impostato'}</Text>
                      <TouchableOpacity onPress={() => { setNotice(''); setEditingProfileName(true); }} style={styles.editNameButton}>
                        <Text style={styles.editNameText}>Modifica</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  <Text style={styles.helper}>Questo nome potrà essere mostrato agli altri utenti insieme ai tuoi contributi su BIN.</Text>

                  <Text style={styles.accountSectionTitle}>SICUREZZA E ACCESSO</Text>
                  <View style={styles.accountActionList}>
                    <TouchableOpacity
                      style={styles.accountActionRow}
                      onPress={() => { setAccountAction(accountAction === 'email' ? 'none' : 'email'); setNotice(''); }}
                      disabled={loading}
                    >
                      <View style={styles.accountActionCopy}>
                        <Text style={styles.accountActionTitle}>Modifica indirizzo email</Text>
                        <Text style={styles.accountActionSubtitle}>Conferma il nuovo indirizzo tramite email</Text>
                      </View>
                      <Text style={styles.chevron}>›</Text>
                    </TouchableOpacity>
                    {accountAction === 'email' && (
                      <View style={styles.accountForm}>
                        <Text style={styles.label}>Nuovo indirizzo email</Text>
                        <TextInput
                          value={newEmail}
                          onChangeText={setNewEmail}
                          placeholder="nuova@email.com"
                          placeholderTextColor="#91A398"
                          keyboardType="email-address"
                          autoCapitalize="none"
                          autoCorrect={false}
                          autoComplete="email"
                          style={styles.input}
                        />
                        <Text style={styles.helper}>Ti invieremo un link per confermare la modifica. Potrebbe essere necessaria anche una conferma al vecchio indirizzo.</Text>
                        <TouchableOpacity style={styles.primaryButton} onPress={requestEmailChange} disabled={loading}>
                          {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>Invia richiesta</Text>}
                        </TouchableOpacity>
                      </View>
                    )}
                    <TouchableOpacity
                      style={styles.accountActionRow}
                      onPress={() => { setAccountAction(accountAction === 'password' ? 'none' : 'password'); setNotice(''); }}
                      disabled={loading}
                    >
                      <View style={styles.accountActionCopy}>
                        <Text style={styles.accountActionTitle}>Cambia password</Text>
                        <Text style={styles.accountActionSubtitle}>Scegli una nuova password per BIN</Text>
                      </View>
                      <Text style={styles.chevron}>›</Text>
                    </TouchableOpacity>
                    {accountAction === 'password' && (
                      <View style={styles.accountForm}>
                        <Text style={styles.label}>Nuova password</Text>
                        <TextInput
                          value={newPassword}
                          onChangeText={setNewPassword}
                          placeholder="Almeno 8 caratteri"
                          placeholderTextColor="#91A398"
                          secureTextEntry
                          autoCapitalize="none"
                          autoCorrect={false}
                          autoComplete="new-password"
                          style={styles.input}
                        />
                        <Text style={[styles.label, { marginTop: 12 }]}>Conferma nuova password</Text>
                        <TextInput
                          value={confirmNewPassword}
                          onChangeText={setConfirmNewPassword}
                          placeholder="Ripeti la nuova password"
                          placeholderTextColor="#91A398"
                          secureTextEntry
                          autoCapitalize="none"
                          autoCorrect={false}
                          autoComplete="new-password"
                          style={styles.input}
                        />
                        <TouchableOpacity style={styles.primaryButton} onPress={changeAccountPassword} disabled={loading}>
                          {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>Salva nuova password</Text>}
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>

                  <TouchableOpacity style={styles.primaryButton} onPress={signOut} disabled={loading}>
                    {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>Esci dall’account</Text>}
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  {(mode === 'signin' || mode === 'signup') && (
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
                  )}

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

                  {mode !== 'update-password' && (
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
                  )}

                  {mode !== 'recover' && (
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>{mode === 'update-password' ? 'Nuova password' : 'Password'}</Text>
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
                  )}

                  {mode === 'signin' && (
                    <TouchableOpacity
                      style={styles.linkButton}
                      onPress={() => { setMode('recover'); setNotice(''); }}
                      accessibilityRole="button"
                    >
                      <Text style={styles.linkText}>Password dimenticata?</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.primaryButton, loading && styles.disabledButton]}
                    onPress={
                      mode === 'recover'
                        ? sendPasswordRecovery
                        : mode === 'update-password'
                          ? updateRecoveredPassword
                          : submitAuth
                    }
                    disabled={loading}
                  >
                    {loading
                      ? <ActivityIndicator color="#FFFFFF" />
                      : <Text style={styles.primaryButtonText}>
                          {mode === 'signin'
                            ? 'Accedi a BIN'
                            : mode === 'signup'
                              ? 'Crea il mio account'
                              : mode === 'recover'
                                ? 'Invia link di recupero'
                                : 'Aggiorna password'}
                        </Text>}
                  </TouchableOpacity>

                  {(mode === 'recover' || mode === 'update-password') && (
                    <TouchableOpacity
                      style={styles.linkButton}
                      onPress={() => { setMode('signin'); setPassword(''); setNotice(''); }}
                      accessibilityRole="button"
                    >
                      <Text style={styles.linkText}>Torna all’accesso</Text>
                    </TouchableOpacity>
                  )}

                  <Text style={styles.helper}>
                    {mode === 'signup'
                      ? 'Ti invieremo un’email per confermare il tuo indirizzo. La verifica resta attiva per proteggere la community.'
                      : mode === 'signin'
                        ? 'La mappa resta consultabile anche senza effettuare l’accesso.'
                        : mode === 'recover'
                          ? 'Inserisci l’indirizzo email associato al tuo account BIN.'
                          : 'Dopo aver verificato il link ricevuto via email, potrai impostare una nuova password.'}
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
  linkButton: { alignSelf: 'flex-end', paddingVertical: 7, marginTop: -4, marginBottom: 8 },
  linkText: { color: '#47745A', fontSize: 12, fontWeight: '700' },
  primaryButton: { backgroundColor: '#204B3A', borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 7 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  disabledButton: { opacity: 0.65 },
  helper: { color: '#789080', fontSize: 11, lineHeight: 16, marginTop: 13 },
  notice: { color: '#315641', backgroundColor: '#F0F5F1', borderRadius: 12, padding: 12, marginTop: 16, fontSize: 12, lineHeight: 18 },
  loggedInBox: { paddingVertical: 8 },
  loggedInTitle: { color: '#204B3A', fontSize: 20, fontWeight: '800', marginBottom: 16 },
  loggedInEmail: { color: '#315641', fontSize: 14, marginTop: 7 },
  accountInfoCard: { backgroundColor: '#F3F7F3', borderRadius: 15, padding: 14, marginBottom: 22 },
  accountInfoLabel: { color: '#789080', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  accountStatus: { fontSize: 11, fontWeight: '700', marginTop: 7 },
  accountCreated: { color: '#829087', fontSize: 11, marginTop: 8 },
  accountSectionTitle: { color: '#789080', fontSize: 11, fontWeight: '800', letterSpacing: 1, marginBottom: 8 },
  profileNameRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: '#DCE7DE', borderRadius: 13, paddingHorizontal: 13, backgroundColor: '#FBFDFC' },
  profileNameValue: { color: '#204B3A', fontSize: 14, fontWeight: '600' },
  editNameButton: { paddingHorizontal: 9, paddingVertical: 8 },
  editNameText: { color: '#47745A', fontSize: 12, fontWeight: '800' },
  profileActions: { flexDirection: 'row', gap: 9, marginTop: 10 },
  secondaryButton: { flex: 1, borderWidth: 1, borderColor: '#DCE7DE', borderRadius: 13, paddingVertical: 13, alignItems: 'center' },
  secondaryButtonText: { color: '#47745A', fontSize: 13, fontWeight: '700' },
  saveProfileButton: { flex: 1, backgroundColor: '#204B3A', borderRadius: 13, paddingVertical: 13, alignItems: 'center' },
  accountActionList: { backgroundColor: '#F3F7F3', borderRadius: 15, paddingHorizontal: 13, marginBottom: 16 },
  accountActionRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DCE7DE' },
  accountActionCopy: { flex: 1, paddingVertical: 10 },
  accountActionTitle: { color: '#315641', fontSize: 13, fontWeight: '800' },
  accountActionSubtitle: { color: '#829087', fontSize: 10, marginTop: 4 },
  chevron: { color: '#789080', fontSize: 24, lineHeight: 26, marginLeft: 10 },
  accountForm: { paddingVertical: 13, paddingBottom: 16 },
});
