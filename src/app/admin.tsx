import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

type Analysis = {
  recommendation: 'accept' | 'reject' | 'needs_changes' | 'flagged';
  confidence: number;
  severity: 'low' | 'medium' | 'high';
  summary: string;
  reason: string;
  history_assessment: {
    category: 'recurring_problem' | 'already_resolved' | 'possible_contradiction' | 'unverified_previous_reports' | 'no_useful_history';
    explanation: string;
    evidence: string[];
  };
  missing_information: string[];
  flags: string[];
  requiresHumanDecision: true;
};

type QueueItem = {
  id: string;
  created_at: string;
  reporter: string;
  point?: { title?: string | null; description?: string | null } | null;
  suspected_duplicate?: { title?: string | null } | null;
  contribution_type?: string;
  proposed_operational_status?: string | null;
  proposed_title?: string | null;
  proposed_description?: string | null;
  details?: Record<string, unknown>;
  explanation?: string | null;
  ai_analysis?: {
    status: 'processing' | 'completed' | 'failed';
    analysis: Analysis | null;
    error_message?: string | null;
    analyzed_at?: string | null;
  } | null;
};

const GREEN = '#204B3A';
const INK = '#1D2923';
const MUTED = '#718078';
const PAPER = '#F5F6F1';
const WHITE = '#FFFFFF';

export default function BinAdminScreen() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [queue, setQueue] = useState<{ contributions: QueueItem[]; duplicates: QueueItem[]; totals: { pending: number } } | null>(null);
  const [analyses, setAnalyses] = useState<Record<string, Analysis>>({});
  const [analyzing, setAnalyzing] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [notice, setNotice] = useState('');
  const [authMode, setAuthMode] = useState<'password' | 'reset' | 'update' | null>(null);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [moderating, setModerating] = useState<string | null>(null);

  const isModerator = user?.app_metadata?.bin_role === 'admin' || user?.app_metadata?.bin_role === 'moderator';
  const displayName = useMemo(() => user?.email ?? 'Account BIN', [user]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !supabase) {
      setAuthLoading(false);
      return;
    }

    let alive = true;
    const finishAuth = async () => {
      try {
        const url = new URL(window.location.href);
        const code = url.searchParams.get('code');
        const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        const recoveryFromUrl = url.searchParams.get('recovery') === '1'
          || hashParams.get('type') === 'recovery';

        if (recoveryFromUrl && alive) setRecoveryMode(true);

        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
          if (alive && data.session) setSession(data.session);
          window.history.replaceState({}, document.title, '/admin?recovery=1');
        } else if (accessToken && refreshToken) {
          const { data, error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) throw error;
          if (alive && data.session) setSession(data.session);
          window.history.replaceState({}, document.title, '/admin?recovery=1');
        } else {
          const { data, error } = await supabase.auth.getSession();
          if (error) throw error;
          if (alive) setSession(data.session);
        }
      } catch (error) {
        if (alive) setNotice(error instanceof Error ? error.message : 'Accesso non riuscito.');
      } finally {
        if (alive) setAuthLoading(false);
      }
    };
    void finishAuth();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (alive) setSession(nextSession);
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!supabase || !session) {
      setUser(null);
      setQueue(null);
      return;
    }
    let alive = true;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!alive) return;
      if (error) {
        setNotice('Sessione non valida. Accedi di nuovo.');
        setUser(null);
        return;
      }
      setUser(data.user);
    });
    return () => { alive = false; };
  }, [session]);

  useEffect(() => {
    if (isModerator) void refreshQueue();
  }, [isModerator]);

  async function refreshQueue() {
    if (!supabase) return;
    setLoading(true);
    setNotice('');
    try {
      const { data, error } = await supabase.functions.invoke('bin-admin', { body: { action: 'queue' } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setQueue(data);
      const savedAnalyses: Record<string, Analysis> = {};
      for (const item of data?.contributions ?? []) {
        if (item.ai_analysis?.status === 'completed' && item.ai_analysis.analysis) {
          savedAnalyses[`contribution:${item.id}`] = item.ai_analysis.analysis as Analysis;
        }
      }
      for (const item of data?.duplicates ?? []) {
        if (item.ai_analysis?.status === 'completed' && item.ai_analysis.analysis) {
          savedAnalyses[`duplicate_report:${item.id}`] = item.ai_analysis.analysis as Analysis;
        }
      }
      setAnalyses(savedAnalyses);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Non riesco a caricare le segnalazioni.');
    } finally {
      setLoading(false);
    }
  }

  async function signInWithPassword() {
    if (!supabase) return;
    if (!email.trim() || !password) {
      setNotice('Inserisci email e password.');
      return;
    }
    setAuthMode('password');
    setNotice('');
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Accesso non riuscito.');
    } finally {
      setAuthMode(null);
    }
  }

  async function sendPasswordReset() {
    if (!supabase) return;
    if (!email.trim()) {
      setNotice('Inserisci prima il tuo indirizzo email.');
      return;
    }
    setAuthMode('reset');
    setNotice('');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/admin?recovery=1`,
      });
      if (error) throw error;
      setNotice('Email di recupero inviata. Controlla la posta e anche lo spam.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Non riesco a inviare l’email di recupero.');
    } finally {
      setAuthMode(null);
    }
  }

  async function updateRecoveredPassword() {
    if (!supabase) return;
    if (newPassword.length < 8) {
      setNotice('La nuova password deve contenere almeno 8 caratteri.');
      return;
    }
    setAuthMode('update');
    setNotice('');
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setRecoveryMode(false);
      setNewPassword('');
      setPassword('');
      setNotice('Password aggiornata. Ora puoi entrare in BIN Admin.');
      await supabase.auth.signOut();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Non riesco ad aggiornare la password.');
    } finally {
      setAuthMode(null);
    }
  }

  async function updateAuthenticatedPassword() {
    if (!supabase) return;
    if (newPassword.length < 8) {
      setNotice('La nuova password deve contenere almeno 8 caratteri.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice('Le due password non coincidono.');
      return;
    }
    setPasswordSaving(true);
    setNotice('');
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswordForm(false);
      setNotice('Password aggiornata correttamente.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Non riesco ad aggiornare la password.');
    } finally {
      setPasswordSaving(false);
    }
  }

  async function moderate(entityType: 'contribution' | 'duplicate_report', item: QueueItem, decision: 'accepted' | 'rejected') {
    if (!supabase) return;
    const actionKey = `${entityType}:${item.id}`;
    const isAccepting = decision === 'accepted';
    const prompt = entityType === 'contribution'
      ? (isAccepting
        ? (item.details?.report_type === 'È assente'
          ? 'Confermi di approvare questa segnalazione di assenza? La segnalazione verrà registrata, ma il punto NON sarà eliminato né modificato automaticamente.'
          : 'Confermi di approvare questo contributo? Le eventuali modifiche proposte verranno applicate al punto.')
        : 'Confermi di rifiutare questo contributo?')
      : (isAccepting
        ? 'Confermi che la segnalazione di possibile duplicato è fondata? I punti NON verranno uniti o eliminati automaticamente.'
        : 'Confermi di rifiutare questa segnalazione di duplicato?');
    if (!window.confirm(prompt)) return;

    setModerating(actionKey);
    setNotice('');
    try {
      const { data, error } = await supabase.functions.invoke('bin-admin', {
        body: { action: 'moderate', entityType, entityId: item.id, decision },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      await refreshQueue();
      setNotice(isAccepting ? 'Segnalazione approvata correttamente.' : 'Segnalazione rifiutata correttamente.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Non riesco a registrare la decisione.');
    } finally {
      setModerating(null);
    }
  }

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setAnalyses({});
    setQueue(null);
    setNotice('');
  }

  async function analyze(entityType: 'contribution' | 'duplicate_report', item: QueueItem) {
    if (!supabase) return;
    const key = `${entityType}:${item.id}`;
    setAnalyzing(key);
    setNotice('');
    try {
      const { data, error } = await supabase.functions.invoke('bin-admin', {
        body: { action: 'analyze', entityType, entityId: item.id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setAnalyses((current) => ({ ...current, [key]: data.analysis as Analysis }));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'BIN AI non è riuscita ad analizzare la segnalazione.');
    } finally {
      setAnalyzing(null);
    }
  }

  if (Platform.OS !== 'web') {
    return <View style={styles.center}><Text style={styles.title}>BIN Admin</Text><Text style={styles.muted}>La dashboard amministrativa è disponibile solo sul web.</Text></View>;
  }

  if (!supabase) {
    return <View style={styles.center}><Text style={styles.title}>BIN Admin</Text><Text style={styles.muted}>Configurazione Supabase non disponibile.</Text></View>;
  }

  if (authLoading) {
    return <View style={styles.center}><ActivityIndicator color={GREEN} /><Text style={styles.muted}>Verifica accesso…</Text></View>;
  }

  if (recoveryMode) {
    return (
      <View style={styles.loginPage}>
        <View style={styles.loginCard}>
          <Text style={styles.title}>Scegli una nuova password</Text>
          <Text style={styles.muted}>Inserisci una password di almeno 8 caratteri per il tuo account BIN.</Text>
          <View style={styles.passwordInputRow}>
            <TextInput style={[styles.input, styles.passwordInput]} value={newPassword} onChangeText={setNewPassword} placeholder="Nuova password" secureTextEntry={!showNewPassword} autoCapitalize="none" />
            <Pressable style={styles.eyeButton} onPress={() => setShowNewPassword((value) => !value)} accessibilityRole="button" accessibilityLabel={showNewPassword ? 'Nascondi password' : 'Mostra password'}><Text style={styles.eyeText}>{showNewPassword ? '🙈' : '👁️'}</Text></Pressable>
          </View>
          <Pressable style={styles.secondaryButton} onPress={updateRecoveredPassword} disabled={authMode !== null}>
            {authMode === 'update' ? <ActivityIndicator color={GREEN} /> : <Text style={styles.secondaryButtonText}>Salva nuova password</Text>}
          </Pressable>
          {notice ? <Text style={styles.error}>{notice}</Text> : null}
        </View>
      </View>
    );
  }

  if (!session) {
    return (
      <ScrollView contentContainerStyle={styles.loginPage}>
        <View style={styles.brandMark}><Text style={styles.brandMarkText}>B</Text></View>
        <Text style={styles.brand}>BIN <Text style={styles.brandAdmin}>ADMIN</Text></Text>
        <Text style={styles.subtitle}>Area riservata alla gestione della community</Text>
        <View style={styles.loginCard}>
          <Text style={styles.title}>Accedi</Text>
          <Text style={styles.muted}>Usa lo stesso account con cui gestisci BIN.</Text>
          <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="Email" autoCapitalize="none" keyboardType="email-address" />
          <View style={styles.passwordInputRow}>
            <TextInput style={[styles.input, styles.passwordInput]} value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry={!showLoginPassword} autoCapitalize="none" />
            <Pressable style={styles.eyeButton} onPress={() => setShowLoginPassword((value) => !value)} accessibilityRole="button" accessibilityLabel={showLoginPassword ? 'Nascondi password' : 'Mostra password'}><Text style={styles.eyeText}>{showLoginPassword ? '🙈' : '👁️'}</Text></Pressable>
          </View>
          <Pressable onPress={sendPasswordReset} disabled={authMode !== null} style={{ alignSelf: 'flex-end', paddingVertical: 4 }}>
            <Text style={styles.signOut}>{authMode === 'reset' ? 'Invio in corso…' : 'Password dimenticata?'}</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={signInWithPassword} disabled={authMode !== null}>
            {authMode === 'password' ? <ActivityIndicator color={GREEN} /> : <Text style={styles.secondaryButtonText}>Accedi con email</Text>}
          </Pressable>
          {notice ? <Text style={styles.error}>{notice}</Text> : null}
        </View>
        <Text style={styles.footer}>Accesso protetto da Supabase Auth</Text>
      </ScrollView>
    );
  }

  if (!isModerator) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Accesso non autorizzato</Text>
        <Text style={styles.muted}>Questo account non ha i permessi per entrare in BIN Admin.</Text>
        <Text style={styles.account}>{displayName}</Text>
        <Pressable style={styles.secondaryButton} onPress={signOut}><Text style={styles.secondaryButtonText}>Esci</Text></Pressable>
      </View>
    );
  }

  const contributionItems = queue?.contributions ?? [];
  const duplicateItems = queue?.duplicates ?? [];

  return (
    <View style={styles.page}>
      <View style={styles.topBar}>
        <View><Text style={styles.brand}>BIN <Text style={styles.brandAdmin}>ADMIN</Text></Text><Text style={styles.topSubtitle}>Centro di moderazione</Text></View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.accountToolbar}>
          <Text style={styles.account}>Account: {displayName}</Text>
          <View style={styles.accountActions}>
            <Pressable onPress={() => { setShowPasswordForm((value) => !value); setNotice(''); }} style={styles.accountAction}><Text style={styles.signOut}>Cambia password</Text></Pressable>
            <Pressable onPress={signOut} style={styles.accountAction}><Text style={styles.signOut}>Esci</Text></Pressable>
          </View>
        </View>
        {showPasswordForm ? (
          <View style={styles.passwordCard}>
            <Text style={styles.sectionTitle}>Cambia password</Text>
            <Text style={styles.muted}>Scegli una nuova password di almeno 8 caratteri.</Text>
            <View style={styles.passwordInputRow}>
              <TextInput style={[styles.input, styles.passwordInput]} value={newPassword} onChangeText={setNewPassword} placeholder="Nuova password" secureTextEntry={!showNewPassword} autoCapitalize="none" />
              <Pressable style={styles.eyeButton} onPress={() => setShowNewPassword((value) => !value)} accessibilityRole="button" accessibilityLabel={showNewPassword ? 'Nascondi password' : 'Mostra password'}><Text style={styles.eyeText}>{showNewPassword ? '🙈' : '👁️'}</Text></Pressable>
            </View>
            <View style={styles.passwordInputRow}>
              <TextInput style={[styles.input, styles.passwordInput]} value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Conferma nuova password" secureTextEntry={!showConfirmPassword} autoCapitalize="none" />
              <Pressable style={styles.eyeButton} onPress={() => setShowConfirmPassword((value) => !value)} accessibilityRole="button" accessibilityLabel={showConfirmPassword ? 'Nascondi conferma password' : 'Mostra conferma password'}><Text style={styles.eyeText}>{showConfirmPassword ? '🙈' : '👁️'}</Text></Pressable>
            </View>
            <View style={styles.passwordActions}>
              <Pressable style={styles.refreshButton} onPress={() => { setShowPasswordForm(false); setNewPassword(''); setConfirmPassword(''); }}><Text style={styles.refreshText}>Annulla</Text></Pressable>
              <Pressable style={styles.aiButton} onPress={updateAuthenticatedPassword} disabled={passwordSaving}>
                {passwordSaving ? <ActivityIndicator color={WHITE} /> : <Text style={styles.aiButtonText}>Salva password</Text>}
              </Pressable>
            </View>
          </View>
        ) : null}
        <View style={styles.headingRow}>
          <View style={{ flex: 1 }}><Text style={styles.pageTitle}>Panoramica</Text><Text style={styles.muted}>Le segnalazioni della community, con il supporto di BIN AI.</Text></View>
          <Pressable style={styles.refreshButton} onPress={refreshQueue} disabled={loading}><Text style={styles.refreshText}>{loading ? 'Aggiorno…' : 'Aggiorna'}</Text></Pressable>
        </View>
        <View style={styles.statCard}><Text style={styles.statNumber}>{queue?.totals.pending ?? '—'}</Text><Text style={styles.statLabel}>Segnalazioni in attesa</Text></View>
        {notice ? <Text style={styles.error}>{notice}</Text> : null}
        {loading && !queue ? <View style={styles.loadingRow}><ActivityIndicator color={GREEN} /><Text style={styles.muted}>Caricamento segnalazioni…</Text></View> : null}
        <Text style={styles.sectionTitle}>Contributi sui punti <Text style={styles.count}>({contributionItems.length})</Text></Text>
        {contributionItems.length === 0 && !loading ? <Text style={styles.empty}>Nessun contributo in attesa.</Text> : null}
        {contributionItems.map((item) => (
          <ModerationCard key={item.id} item={item} type="contribution" analysis={analyses[`contribution:${item.id}`] ?? item.ai_analysis?.analysis ?? undefined} analyzing={analyzing === `contribution:${item.id}`} moderating={moderating === `contribution:${item.id}`} onAnalyze={() => analyze('contribution', item)} onDecision={(decision) => moderate('contribution', item, decision)} />
        ))}
        <Text style={styles.sectionTitle}>Possibili duplicati <Text style={styles.count}>({duplicateItems.length})</Text></Text>
        {duplicateItems.length === 0 && !loading ? <Text style={styles.empty}>Nessun duplicato da verificare.</Text> : null}
        {duplicateItems.map((item) => (
          <ModerationCard key={item.id} item={item} type="duplicate_report" analysis={analyses[`duplicate_report:${item.id}`] ?? item.ai_analysis?.analysis ?? undefined} analyzing={analyzing === `duplicate_report:${item.id}`} moderating={moderating === `duplicate_report:${item.id}`} onAnalyze={() => analyze('duplicate_report', item)} onDecision={(decision) => moderate('duplicate_report', item, decision)} />
        ))}
        <Text style={styles.disclaimer}>BIN AI fornisce un parere, non prende decisioni automatiche. Ogni segnalazione resta in attesa della valutazione di un moderatore.</Text>
      </ScrollView>
    </View>
  );
}

function ModerationCard({ item, type, analysis, analyzing, moderating, onAnalyze, onDecision }: {
  item: QueueItem;
  type: 'contribution' | 'duplicate_report';
  analysis?: Analysis;
  analyzing: boolean;
  moderating: boolean;
  onAnalyze: () => void;
  onDecision: (decision: 'accepted' | 'rejected') => void;
}) {
  const message = typeof item.details?.message === 'string' ? item.details.message : '';
  const reportType = typeof item.details?.report_type === 'string' ? item.details.report_type : item.contribution_type;
  const recommendation = analysis?.recommendation === 'accept' ? 'Favorevole'
    : analysis?.recommendation === 'reject' ? 'Contraria'
    : analysis?.recommendation === 'flagged' ? 'Attenzione richiesta' : 'Servono dettagli';
  return (
    <View style={styles.reportCard}>
      <View style={styles.cardTop}><Text style={styles.reportKind}>{type === 'contribution' ? 'CONTRIBUTO' : 'DUPLICATO'}</Text><Text style={styles.date}>{new Date(item.created_at).toLocaleDateString('it-IT')}</Text></View>
      <Text style={styles.cardTitle}>{item.point?.title || 'Punto senza titolo'}</Text>
      {type === 'duplicate_report' ? <Text style={styles.cardText}>Possibile duplicato di: {item.suspected_duplicate?.title || 'Punto non disponibile'}</Text> : null}
      <Text style={styles.cardText}>Segnalato da {item.reporter}{reportType ? ` · ${reportType}` : ''}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {item.explanation ? <Text style={styles.message}>{item.explanation}</Text> : null}
      {item.proposed_operational_status ? <Text style={styles.cardText}>Stato proposto: {item.proposed_operational_status}</Text> : null}
      {item.proposed_title ? <Text style={styles.cardText}>Titolo proposto: {item.proposed_title}</Text> : null}
      {item.proposed_description ? <Text style={styles.cardText}>Descrizione proposta: {item.proposed_description}</Text> : null}
      {item.ai_analysis?.status === 'processing' ? <Text style={styles.cardText}>BIN AI sta preparando la valutazione…</Text> : null}
      {item.ai_analysis?.status === 'failed' ? <Text style={styles.error}>Analisi automatica non riuscita: {item.ai_analysis.error_message || 'puoi riprovare manualmente.'}</Text> : null}
      <Pressable style={styles.aiButton} onPress={onAnalyze} disabled={analyzing}>
        {analyzing ? <ActivityIndicator color={WHITE} /> : <Text style={styles.aiButtonText}>{analysis ? 'Rianalizza con BIN AI' : item.ai_analysis?.status === 'failed' ? 'Riprova BIN AI' : 'Analizza con BIN AI'}</Text>}
      </Pressable>
      <View style={styles.decisionActions}>
        <Pressable style={[styles.decisionButton, styles.rejectButton]} onPress={() => onDecision('rejected')} disabled={moderating}>
          <Text style={styles.rejectButtonText}>{moderating ? 'Salvo…' : 'Rifiuta'}</Text>
        </Pressable>
        <Pressable style={[styles.decisionButton, styles.acceptButton]} onPress={() => onDecision('accepted')} disabled={moderating}>
          <Text style={styles.acceptButtonText}>{moderating ? 'Salvo…' : 'Approva'}</Text>
        </Pressable>
      </View>
      {analysis ? (
        <View style={styles.analysisBox}>
          <View style={styles.analysisHeader}><Text style={styles.analysisTitle}>Valutazione BIN AI</Text><Text style={styles.confidence}>{Math.round(analysis.confidence * 100)}% · {analysis.severity === 'high' ? 'Priorità alta' : analysis.severity === 'medium' ? 'Priorità media' : 'Priorità bassa'}</Text></View>
          <Text style={styles.recommendation}>{recommendation}</Text>
          <Text style={styles.cardText}>{analysis.summary}</Text>
          {analysis.reason ? <Text style={styles.cardText}>{analysis.reason}</Text> : null}
          <View style={styles.historyBox}>
            <Text style={styles.historyTitle}>Storico del punto</Text>
            <Text style={styles.historyCategory}>
              {analysis.history_assessment?.category === 'recurring_problem' ? 'Problema ricorrente'
                : analysis.history_assessment?.category === 'already_resolved' ? 'Già risolto'
                : analysis.history_assessment?.category === 'possible_contradiction' ? 'Possibile contraddizione'
                : analysis.history_assessment?.category === 'unverified_previous_reports' ? 'Precedenti non verificati'
                : 'Nessuno storico utile'}
            </Text>
            <Text style={styles.cardText}>{analysis.history_assessment?.explanation || 'Nessuna valutazione dello storico disponibile.'}</Text>
            {analysis.history_assessment?.evidence?.length ? <Text style={styles.cardText}>Elementi considerati: {analysis.history_assessment.evidence.join(' · ')}</Text> : null}
          </View>
          {analysis.missing_information.length ? <Text style={styles.cardText}>Da chiarire: {analysis.missing_information.join(' · ')}</Text> : null}
          {analysis.flags.length ? <Text style={styles.error}>Attenzioni: {analysis.flags.join(' · ')}</Text> : null}
          <Text style={styles.humanReview}>Decisione sempre affidata a un moderatore.</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PAPER },
  loginPage: { flexGrow: 1, backgroundColor: PAPER, alignItems: 'center', justifyContent: 'center', padding: 24 },
  center: { flex: 1, backgroundColor: PAPER, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 },
  brandMark: { width: 54, height: 54, borderRadius: 18, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  brandMarkText: { color: WHITE, fontSize: 28, fontWeight: '800' },
  brand: { color: GREEN, fontSize: 23, fontWeight: '900', letterSpacing: 1.1 },
  brandAdmin: { color: MUTED, fontSize: 13, letterSpacing: 2 },
  subtitle: { color: MUTED, fontSize: 14, marginTop: 7, marginBottom: 24, textAlign: 'center' },
  passwordCard: { backgroundColor: WHITE, borderRadius: 15, borderWidth: 1, borderColor: '#E4E9E2', padding: 18, marginBottom: 20, gap: 10 },
  passwordActions: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'flex-end' },
  loginCard: { width: '100%', maxWidth: 430, backgroundColor: WHITE, borderRadius: 20, padding: 24, gap: 13, borderWidth: 1, borderColor: '#E4E9E2' },
  title: { color: INK, fontSize: 25, fontWeight: '800', textAlign: 'center' },
  muted: { color: MUTED, fontSize: 14, lineHeight: 21 },
  googleButton: { backgroundColor: GREEN, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 10, minHeight: 48, justifyContent: 'center' },
  googleButtonText: { color: WHITE, fontWeight: '700', fontSize: 15 },
  separator: { color: MUTED, textAlign: 'center', fontSize: 12, marginVertical: 2 },
  input: { borderWidth: 1, borderColor: '#DDE4DC', borderRadius: 11, paddingHorizontal: 13, paddingVertical: 12, fontSize: 15, color: INK, backgroundColor: WHITE },
  passwordInputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#DDE4DC', borderRadius: 11, backgroundColor: WHITE },
  passwordInput: { flex: 1, borderWidth: 0, backgroundColor: 'transparent' },
  eyeButton: { minWidth: 46, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  eyeText: { fontSize: 19 },
  secondaryButton: { borderWidth: 1, borderColor: '#C9D6CB', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', minHeight: 46, justifyContent: 'center' },
  secondaryButtonText: { color: GREEN, fontWeight: '700' },
  footer: { color: MUTED, fontSize: 12, marginTop: 20 },
  topBar: { backgroundColor: WHITE, borderBottomWidth: 1, borderBottomColor: '#E6EAE4', paddingHorizontal: 24, paddingVertical: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16 },
  topSubtitle: { color: MUTED, fontSize: 12, marginTop: 3 },
  accountToolbar: { backgroundColor: WHITE, borderWidth: 1, borderColor: '#E4E9E2', borderRadius: 12, padding: 14, marginBottom: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 },
  accountActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 16 },
  accountAction: { paddingVertical: 6, paddingHorizontal: 4 },
  account: { color: MUTED, fontSize: 12 },
  signOut: { color: GREEN, fontWeight: '700', fontSize: 13 },
  content: { width: '100%', maxWidth: 980, alignSelf: 'center', padding: 24, paddingBottom: 60 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginBottom: 18 },
  pageTitle: { color: INK, fontSize: 27, fontWeight: '800', marginBottom: 4 },
  refreshButton: { backgroundColor: WHITE, borderWidth: 1, borderColor: '#DDE4DC', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  refreshText: { color: GREEN, fontWeight: '700' },
  statCard: { backgroundColor: GREEN, borderRadius: 16, padding: 20, marginBottom: 28, width: '100%' },
  statNumber: { color: WHITE, fontSize: 34, fontWeight: '800' },
  statLabel: { color: '#DDE8E0', fontSize: 13, marginTop: 2 },
  sectionTitle: { color: INK, fontSize: 19, fontWeight: '800', marginBottom: 12, marginTop: 8 },
  count: { color: MUTED, fontSize: 15, fontWeight: '500' },
  empty: { color: MUTED, backgroundColor: WHITE, borderRadius: 12, padding: 17, marginBottom: 22, overflow: 'hidden' },
  reportCard: { backgroundColor: WHITE, borderRadius: 15, borderWidth: 1, borderColor: '#E4E9E2', padding: 17, marginBottom: 12, gap: 8 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reportKind: { color: GREEN, fontSize: 10, fontWeight: '900', letterSpacing: 1.1 },
  date: { color: MUTED, fontSize: 11 },
  cardTitle: { color: INK, fontSize: 17, fontWeight: '800' },
  cardText: { color: MUTED, fontSize: 13, lineHeight: 19 },
  message: { color: INK, fontSize: 14, lineHeight: 21, backgroundColor: PAPER, borderRadius: 10, padding: 12, overflow: 'hidden' },
  aiButton: { alignSelf: 'flex-start', backgroundColor: GREEN, borderRadius: 10, paddingVertical: 11, paddingHorizontal: 15, minHeight: 42, justifyContent: 'center' },
  aiButtonText: { color: WHITE, fontWeight: '700', fontSize: 13 },
  decisionActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 9, marginTop: 4 },
  decisionButton: { borderRadius: 10, paddingVertical: 11, paddingHorizontal: 17, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  rejectButton: { backgroundColor: '#F8ECEA', borderWidth: 1, borderColor: '#E8C8C3' },
  rejectButtonText: { color: '#A23A32', fontWeight: '800', fontSize: 13 },
  acceptButton: { backgroundColor: GREEN },
  acceptButtonText: { color: WHITE, fontWeight: '800', fontSize: 13 },
  analysisBox: { backgroundColor: '#F1F5F0', borderRadius: 12, padding: 14, gap: 7, marginTop: 4 },
  historyBox: { backgroundColor: WHITE, borderWidth: 1, borderColor: '#DDE7DD', borderRadius: 10, padding: 11, gap: 5, marginTop: 4 },
  historyTitle: { color: GREEN, fontWeight: '800', fontSize: 12 },
  historyCategory: { color: INK, fontWeight: '800', fontSize: 14 },
  analysisHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  analysisTitle: { color: GREEN, fontWeight: '800', fontSize: 14 },
  confidence: { color: MUTED, fontSize: 11 },
  recommendation: { color: INK, fontSize: 15, fontWeight: '800' },
  humanReview: { color: GREEN, fontSize: 11, fontWeight: '700', marginTop: 3 },
  disclaimer: { color: MUTED, fontSize: 12, lineHeight: 18, marginTop: 24, textAlign: 'center' },
  error: { color: '#A23A32', fontSize: 13, lineHeight: 19, marginTop: 6 },
  loadingRow: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 16 },
});
