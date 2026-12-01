import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { supabase } from '../lib/supabase';

type ActivityKind = 'point' | 'contribution' | 'duplicate' | 'confirmation';
type ActivityItem = {
  id: string;
  kind: ActivityKind;
  title: string;
  description: string;
  status: string;
  statusTone: 'green' | 'orange' | 'red' | 'gray';
  createdAt: string;
  pointId: string;
};

type Props = { visible: boolean; onClose: () => void; onOpenPoint: (pointId: string) => void };
type Filter = 'Tutto' | 'I miei BIN' | 'I miei contributi' | 'Conferme';
const FONT = Platform.select({ ios: 'System', android: 'Roboto', default: 'sans-serif' });

function statusForPoint(status: string) {
  if (status === 'confirmed') return { label: 'Presenza verificata', tone: 'green' as const };
  if (status === 'disputed') return { label: 'Presenza contestata', tone: 'red' as const };
  return { label: 'Da verificare', tone: 'orange' as const };
}

function statusForReview(status: string) {
  if (status === 'accepted' || status === 'confirmed') return { label: 'Verificata', tone: 'green' as const };
  if (status === 'rejected') return { label: 'Non accolta', tone: 'red' as const };
  return { label: 'In attesa di verifica', tone: 'orange' as const };
}

export default function MyActivityModal({ visible, onClose, onOpenPoint }: Props) {
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [filter, setFilter] = useState<Filter>('Tutto');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadActivity = useCallback(async () => {
    const client = supabase;
    if (!client) { setError('Servizio BIN non disponibile.'); return; }
    setLoading(true);
    setError('');
    try {
      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!user) { setItems([]); setError('Accedi al tuo account BIN per consultare le tue attività.'); return; }

      const [pointsResult, contributionsResult, duplicatesResult, confirmationsResult] = await Promise.all([
        client.from('points').select('id,title,presence_status,created_at').eq('created_by', user.id).order('created_at', { ascending: false }),
        client.from('point_contributions').select('id,point_id,contribution_type,details,review_status,created_at').eq('user_id', user.id).order('created_at', { ascending: false }),
        client.from('duplicate_reports').select('id,point_id,suspected_duplicate_point_id,explanation,review_status,created_at').eq('reporter_id', user.id).order('created_at', { ascending: false }),
        client.from('point_presence_confirmations').select('id,point_id,created_at').eq('user_id', user.id).order('created_at', { ascending: false }),
      ]);
      const failed = [pointsResult, contributionsResult, duplicatesResult, confirmationsResult].find((result) => result.error);
      if (failed?.error) throw failed.error;

      const pointIds = new Set<string>();
      (pointsResult.data ?? []).forEach((row) => pointIds.add(row.id));
      (contributionsResult.data ?? []).forEach((row) => pointIds.add(row.point_id));
      (duplicatesResult.data ?? []).forEach((row) => { pointIds.add(row.point_id); pointIds.add(row.suspected_duplicate_point_id); });
      (confirmationsResult.data ?? []).forEach((row) => pointIds.add(row.point_id));

      const titles = new Map<string, string>();
      if (pointIds.size) {
        const { data, error: titlesError } = await client.from('points').select('id,title').in('id', Array.from(pointIds));
        if (titlesError) throw titlesError;
        (data ?? []).forEach((row) => titles.set(row.id, row.title || 'Punto BIN'));
      }

      const next: ActivityItem[] = [];
      (pointsResult.data ?? []).forEach((row) => {
        const status = statusForPoint(row.presence_status);
        next.push({ id: row.id, kind: 'point', title: titles.get(row.id) ?? 'Punto BIN', description: 'Punto inserito', status: status.label, statusTone: status.tone, createdAt: row.created_at, pointId: row.id });
      });
      (contributionsResult.data ?? []).forEach((row) => {
        const status = statusForReview(row.review_status);
        const detailData = row.details && typeof row.details === 'object' ? row.details as Record<string, unknown> : {};
        const reportType = detailData.report_type;
        const message = detailData.message;
        const description = [typeof reportType === 'string' ? reportType : 'Segnalazione inviata', typeof message === 'string' && message.trim() ? message.trim() : ''].filter(Boolean).join(' · ');
        next.push({ id: row.id, kind: 'contribution', title: titles.get(row.point_id) ?? 'Punto BIN', description, status: status.label, statusTone: status.tone, createdAt: row.created_at, pointId: row.point_id });
      });
      (duplicatesResult.data ?? []).forEach((row) => {
        const status = statusForReview(row.review_status);
        next.push({ id: row.id, kind: 'duplicate', title: titles.get(row.point_id) ?? 'Punto BIN', description: 'Possibile duplicato segnalato', status: status.label, statusTone: status.tone, createdAt: row.created_at, pointId: row.point_id });
      });
      (confirmationsResult.data ?? []).forEach((row) => {
        next.push({ id: row.id, kind: 'confirmation', title: titles.get(row.point_id) ?? 'Punto BIN', description: 'Hai confermato la presenza del punto', status: 'Conferma registrata', statusTone: 'green', createdAt: row.created_at, pointId: row.point_id });
      });
      next.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setItems(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Non è stato possibile caricare le attività.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (visible) void loadActivity(); }, [visible, loadActivity]);

  const counts = useMemo(() => ({
    total: items.length,
    points: items.filter((item) => item.kind === 'point').length,
    reports: items.filter((item) => item.kind === 'contribution' || item.kind === 'duplicate').length,
    confirmations: items.filter((item) => item.kind === 'confirmation').length,
    verified: items.filter((item) => item.statusTone === 'green' && item.kind !== 'confirmation').length,
    pending: items.filter((item) => item.statusTone === 'orange').length,
  }), [items]);

  const filtered = items.filter((item) => filter === 'Tutto' ||
    (filter === 'I miei BIN' && item.kind === 'point') ||
    (filter === 'I miei contributi' && (item.kind === 'contribution' || item.kind === 'duplicate')) ||
    (filter === 'Conferme' && item.kind === 'confirmation'));

  const iconFor = (kind: ActivityKind) => kind === 'point' ? '+' : kind === 'confirmation' ? '✓' : kind === 'duplicate' ? '⇄' : '⚑';

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Chiudi attività"><Text style={styles.closeIcon}>×</Text></TouchableOpacity>
          <Text style={styles.headerTitle}>La mia attività</Text>
          <TouchableOpacity onPress={() => void loadActivity()} style={styles.refreshButton} accessibilityRole="button" accessibilityLabel="Aggiorna attività"><Text style={styles.refreshText}>↻</Text></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.intro}>Tutti i tuoi contributi su BIN, con lo stato delle verifiche.</Text>
          <View style={styles.stats}>
            <View style={styles.stat}><Text style={styles.statNumber}>{counts.total}</Text><Text style={styles.statLabel}>Attività</Text></View>
            <View style={styles.stat}><Text style={styles.statNumber}>{counts.verified}</Text><Text style={styles.statLabel}>Verificate</Text></View>
            <View style={styles.stat}><Text style={styles.statNumber}>{counts.pending}</Text><Text style={styles.statLabel}>In attesa</Text></View>
          </View>
          <View style={styles.filters}>
            {(['Tutto', 'I miei BIN', 'I miei contributi', 'Conferme'] as Filter[]).map((value) => (
              <TouchableOpacity key={value} onPress={() => setFilter(value)} style={[styles.filter, filter === value && styles.filterActive]}>
                <Text style={[styles.filterText, filter === value && styles.filterTextActive]}>{value}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {loading ? <View style={styles.center}><ActivityIndicator color="#315641" /><Text style={styles.muted}>Caricamento delle tue attività…</Text></View> : null}
          {!!error && <View style={styles.empty}><Text style={styles.error}>{error}</Text></View>}
          {!loading && !error && filtered.length === 0 ? <View style={styles.empty}><Text style={styles.emptyTitle}>Ancora nessuna attività</Text><Text style={styles.muted}>Quando inserirai un punto, invierai una segnalazione o confermerai un servizio, la troverai qui.</Text></View> : null}
          {!loading && filtered.map((item) => (
            <TouchableOpacity key={item.kind + item.id} style={styles.item} onPress={() => onOpenPoint(item.pointId)} activeOpacity={0.75} accessibilityRole="button">
              <View style={styles.itemIcon}><Text style={styles.itemIconText}>{iconFor(item.kind)}</Text></View>
              <View style={styles.itemCopy}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemDescription}>{item.description}</Text>
                <Text style={styles.itemDate}>{new Date(item.createdAt).toLocaleString('it-IT')}</Text>
                <View style={[styles.status, item.statusTone === 'green' ? styles.statusGreen : item.statusTone === 'red' ? styles.statusRed : item.statusTone === 'orange' ? styles.statusOrange : styles.statusGray]}>
                  <Text style={styles.statusText}>{item.status}</Text>
                </View>
              </View>
            </TouchableOpacity>
          ))}
          <Text style={styles.footnote}>Le attività mostrano lo stato registrato nel database. Una segnalazione non comporta automaticamente la modifica o la rimozione del punto.</Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F7F4' },
  header: { minHeight: 62, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E1E8E2' },
  closeButton: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F0F4F0' },
  closeIcon: { color: '#204B3A', fontSize: 29, lineHeight: 32, fontFamily: FONT },
  headerTitle: { color: '#204B3A', fontSize: 19, fontWeight: '800', fontFamily: FONT },
  refreshButton: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F0F4F0' },
  refreshText: { color: '#204B3A', fontSize: 25, fontFamily: FONT },
  content: { padding: 20, paddingBottom: 42 },
  intro: { color: '#64766A', fontSize: 14, lineHeight: 21, marginBottom: 18, fontFamily: FONT },
  stats: { flexDirection: 'row', gap: 9, marginBottom: 20 },
  stat: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 15, paddingVertical: 15, alignItems: 'center' },
  statNumber: { color: '#204B3A', fontSize: 25, fontWeight: '800', fontFamily: FONT },
  statLabel: { color: '#78877D', fontSize: 11, marginTop: 4, fontFamily: FONT },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 15 },
  filter: { borderRadius: 20, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#E9EFE9' },
  filterActive: { backgroundColor: '#204B3A' },
  filterText: { color: '#53665A', fontSize: 12, fontWeight: '600', fontFamily: FONT },
  filterTextActive: { color: '#FFFFFF' },
  center: { alignItems: 'center', padding: 28, gap: 10 },
  empty: { backgroundColor: '#FFFFFF', borderRadius: 17, padding: 20, marginTop: 8 },
  emptyTitle: { color: '#204B3A', fontSize: 16, fontWeight: '800', marginBottom: 7, fontFamily: FONT },
  muted: { color: '#78877D', fontSize: 13, lineHeight: 19, fontFamily: FONT },
  error: { color: '#A33B36', fontSize: 13, lineHeight: 19, fontFamily: FONT },
  item: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, marginBottom: 10, gap: 12 },
  itemIcon: { width: 39, height: 39, borderRadius: 13, backgroundColor: '#EAF1EB', alignItems: 'center', justifyContent: 'center' },
  itemIconText: { color: '#204B3A', fontSize: 21, fontWeight: '800', fontFamily: FONT },
  itemCopy: { flex: 1 },
  itemTitle: { color: '#204B3A', fontSize: 14, fontWeight: '800', fontFamily: FONT },
  itemDescription: { color: '#53665A', fontSize: 12, marginTop: 3, fontFamily: FONT },
  itemDate: { color: '#8A9A90', fontSize: 10, marginTop: 6, fontFamily: FONT },
  status: { alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5, marginTop: 8 },
  statusGreen: { backgroundColor: '#E3F1E6' },
  statusOrange: { backgroundColor: '#FFF1D8' },
  statusRed: { backgroundColor: '#FBE6E4' },
  statusGray: { backgroundColor: '#EDF0ED' },
  statusText: { color: '#315641', fontSize: 10, fontWeight: '700', fontFamily: FONT },
  footnote: { color: '#8A9A90', fontSize: 11, lineHeight: 17, marginTop: 16, fontFamily: FONT },
});
