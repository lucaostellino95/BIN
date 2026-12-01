import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { supabase } from '../lib/supabase';
import Svg, { Path } from 'react-native-svg';

type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  onUnreadCountChange?: (count: number) => void;
  onOpenPoint?: (pointId: string) => void;
};

const FONT = Platform.select({ ios: 'System', android: 'Roboto', default: 'sans-serif' });

export default function NotificationCenterModal({ visible, onClose, onUnreadCountChange, onOpenPoint }: Props) {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadNotifications = useCallback(async () => {
    if (!supabase) { setError('Servizio BIN non disponibile.'); return; }
    setLoading(true);
    setError('');
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) {
        setItems([]);
        onUnreadCountChange?.(0);
        setError('Accedi al tuo account BIN per consultare le notifiche.');
        return;
      }
      const { data, error: queryError } = await supabase
        .from('notifications')
        .select('id,type,title,body,data,read_at,created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(60);
      if (queryError) throw queryError;
      const rows = (data ?? []) as NotificationRow[];
      setItems(rows);
      onUnreadCountChange?.(rows.filter((item) => !item.read_at).length);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Non è stato possibile caricare le notifiche.');
    } finally {
      setLoading(false);
    }
  }, [onUnreadCountChange]);

  useEffect(() => {
    if (visible) void loadNotifications();
  }, [visible, loadNotifications]);

  useEffect(() => {
    if (!visible || !supabase) return;
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (!active || !data.user) return;
      channel = supabase!
        .channel('bin-notifications-' + data.user.id)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: 'user_id=eq.' + data.user.id,
        }, () => { void loadNotifications(); })
        .subscribe();
    });
    return () => {
      active = false;
      if (channel && supabase) void supabase.removeChannel(channel);
    };
  }, [visible, loadNotifications]);

  async function markAsRead(item: NotificationRow) {
    if (!supabase || item.read_at) return;
    const now = new Date().toISOString();
    const { error: updateError } = await supabase.from('notifications').update({ read_at: now }).eq('id', item.id);
    if (updateError) { setError(updateError.message); return; }
    const next = items.map((entry) => entry.id === item.id ? { ...entry, read_at: now } : entry);
    setItems(next);
    onUnreadCountChange?.(next.filter((entry) => !entry.read_at).length);
  }

  function openNotification(item: NotificationRow) {
    if (!item.read_at) void markAsRead(item);
    onClose();
    const pointId = item.data?.point_id;
    if (typeof pointId === 'string') onOpenPoint?.(pointId);
  }

  async function markAllAsRead() {
    if (!supabase) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const now = new Date().toISOString();
    const { error: updateError } = await supabase
      .from('notifications')
      .update({ read_at: now })
      .eq('user_id', user.id)
      .is('read_at', null);
    if (updateError) { setError(updateError.message); return; }
    const next = items.map((entry) => ({ ...entry, read_at: entry.read_at ?? now }));
    setItems(next);
    onUnreadCountChange?.(0);
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.headerButton} accessibilityRole="button" accessibilityLabel="Chiudi notifiche">
            <Text style={styles.closeIcon}>×</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Notifiche</Text>
          <TouchableOpacity onPress={() => void loadNotifications()} style={styles.headerButton} accessibilityRole="button" accessibilityLabel="Aggiorna notifiche">
            <Text style={styles.refreshIcon}>↻</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.toolbar}>
          <Text style={styles.toolbarText}>Gli aggiornamenti sulle tue attività BIN.</Text>
          {items.some((item) => !item.read_at) ? (
            <TouchableOpacity onPress={() => void markAllAsRead()}><Text style={styles.markAll}>Segna tutte come lette</Text></TouchableOpacity>
          ) : null}
        </View>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {loading ? <View style={styles.center}><ActivityIndicator color="#315641" /><Text style={styles.muted}>Caricamento notifiche…</Text></View> : null}
          {!!error ? <View style={styles.empty}><Text style={styles.error}>{error}</Text></View> : null}
          {!loading && !error && items.length === 0 ? (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}><Svg width={42} height={42} viewBox="0 0 24 24"><Path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" fill="none" stroke="#315641" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /><Path d="M10 21h4" fill="none" stroke="#315641" strokeWidth={1.6} strokeLinecap="round" /></Svg></View>
              <Text style={styles.emptyTitle}>Ancora nessuna notifica</Text>
              <Text style={styles.muted}>Qui troverai le conferme delle tue segnalazioni e gli aggiornamenti sui punti che hai inserito.</Text>
            </View>
          ) : null}
          {!loading && items.map((item) => (
            <TouchableOpacity key={item.id} style={[styles.item, !item.read_at && styles.unreadItem]} onPress={() => openNotification(item)} activeOpacity={0.75}>
              <View style={styles.itemIcon}><Text style={styles.itemIconText}>{item.type.includes('duplicate') ? '⇄' : item.type.includes('point') ? '⌖' : '⚑'}</Text></View>
              <View style={styles.itemCopy}>
                <View style={styles.titleRow}>
                  <Text style={styles.itemTitle}>{item.title}</Text>
                  {!item.read_at ? <View style={styles.unreadDot} /> : null}
                </View>
                <Text style={styles.itemBody}>{item.body}</Text>
                <Text style={styles.itemDate}>{new Date(item.created_at).toLocaleString('it-IT')}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F7F4' },
  header: { minHeight: 62, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E1E8E2' },
  headerButton: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#F0F4F0', alignItems: 'center', justifyContent: 'center' },
  closeIcon: { color: '#204B3A', fontSize: 29, lineHeight: 32, fontFamily: FONT },
  refreshIcon: { color: '#204B3A', fontSize: 25, fontFamily: FONT },
  headerTitle: { color: '#204B3A', fontSize: 19, fontWeight: '800', fontFamily: FONT },
  toolbar: { paddingHorizontal: 20, paddingVertical: 15, backgroundColor: '#FFFFFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E1E8E2', gap: 7 },
  toolbarText: { color: '#64766A', fontSize: 13, fontFamily: FONT },
  markAll: { color: '#315641', fontSize: 12, fontWeight: '800', fontFamily: FONT },
  content: { padding: 18, paddingBottom: 40 },
  center: { alignItems: 'center', padding: 30, gap: 10 },
  empty: { backgroundColor: '#FFFFFF', borderRadius: 17, padding: 22, marginTop: 8, alignItems: 'center' },
  emptyIcon: { width: 68, height: 68, borderRadius: 22, backgroundColor: '#EAF1EB', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  emptyTitle: { color: '#204B3A', fontSize: 16, fontWeight: '800', marginBottom: 7, fontFamily: FONT },
  muted: { color: '#78877D', fontSize: 13, lineHeight: 19, textAlign: 'center', fontFamily: FONT },
  error: { color: '#A33B36', fontSize: 13, lineHeight: 19, fontFamily: FONT },
  item: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, marginBottom: 10, gap: 12, borderWidth: 1, borderColor: '#FFFFFF' },
  unreadItem: { borderColor: '#D5E4D8', backgroundColor: '#F9FCF9' },
  itemIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#EAF1EB', alignItems: 'center', justifyContent: 'center' },
  itemIconText: { color: '#204B3A', fontSize: 21, fontWeight: '800', fontFamily: FONT },
  itemCopy: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  itemTitle: { flex: 1, color: '#204B3A', fontSize: 14, fontWeight: '800', fontFamily: FONT },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#2F8051' },
  itemBody: { color: '#53665A', fontSize: 12, lineHeight: 18, marginTop: 4, fontFamily: FONT },
  itemDate: { color: '#8A9A90', fontSize: 10, marginTop: 7, fontFamily: FONT },
});
