import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import BinAiMascot from './BinAiMascot';
import { supabase } from '../lib/supabase';

export type BinAiPoint = {
  id: string;
  categoryId?: string;
  title: string;
  subcategoryId: string;
  description: string;
  latitude: number;
  longitude: number;
};

type Coordinates = { latitude: number; longitude: number } | null;

type Message = {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  results?: BinAiPoint[];
};

type Props = {
  visible: boolean;
  onClose: () => void;
  points: BinAiPoint[];
  position: Coordinates;
  onOpenPoint: (point: BinAiPoint) => void;
  onAddPoint: () => void;
  onResultsChange: (pointIds: string[] | null, matchingPoints?: BinAiPoint[]) => void;
};

const CATEGORIES = [
  { label: 'Fontanelle', ids: ['fontanelle', 'chioschi-acqua'], words: ['fontanella', 'fontanelle', 'acqua', 'bere', 'chiosco'] },
  { label: 'Bagni pubblici', ids: ['bagni-pubblici'], words: ['bagno', 'bagni', 'wc', 'toilette', 'servizi igienici'] },
  { label: 'Cestini', ids: ['cestini'], words: ['cestino', 'cestini', 'rifiuti', 'spazzatura'] },
  { label: 'Parcheggi gratuiti', ids: ['parcheggi-gratuiti'], words: ['parcheggio gratuito', 'parcheggi gratuiti', 'parcheggio gratis', 'parcheggi gratis', 'gratis', 'gratuito', 'gratuiti', 'senza pagamento'] },
  { label: 'Parcheggi a pagamento', ids: ['parcheggi-pagamento'], words: ['parcheggio a pagamento', 'parcheggi a pagamento', 'a pagamento', 'pagamento', 'strisce blu', 'parcheggio blu'] },
  { label: 'Parcheggi riservati', ids: ['parcheggi-riservati'], words: ['parcheggio riservato', 'parcheggi riservati', 'posto disabili', 'parcheggio disabili'] },
  { label: 'Parcheggi', ids: ['parcheggi-gratuiti', 'parcheggi-pagamento', 'parcheggi-riservati'], words: ['parcheggio', 'parcheggi', 'parcheggiare', 'auto'] },
  { label: 'Aree cani', ids: ['aree-cani'], words: ['cane', 'cani', 'area cani', 'sgambamento'] },
  { label: 'Fontanelle per animali', ids: ['fontanelle-animali'], words: ['acqua cane', 'fontanella cane', 'fontanelle animali'] },
  { label: 'Panchine', ids: ['panchine'], words: ['panchina', 'panchine', 'sedersi', 'seduta'] },
  { label: 'Aree picnic', ids: ['picnic', 'tavoli'], words: ['picnic', 'tavolo', 'tavoli', 'pranzo all’aperto'] },
  { label: 'Aree giochi', ids: ['giochi'], words: ['giochi', 'gioco', 'parco giochi', 'bambini'] },
  { label: 'Accessibilità', ids: ['rampe', 'ascensori', 'percorsi-accessibili', 'parcheggi-riservati'], words: ['accessibile', 'accessibilità', 'disabili', 'sedia a rotelle', 'rampa', 'ascensore'] },
  { label: 'DAE', ids: ['dae'], words: ['dae', 'defibrillatore', 'defibrillatori'] },
  { label: 'Primo soccorso', ids: ['primo-soccorso', 'dispositivi-emergenza'], words: ['primo soccorso', 'emergenza', 'soccorso'] },
  { label: 'Sport', ids: ['sport'], words: ['sport', 'campo sportivo', 'attività sportiva'] },
];

function distanceMeters(a: Coordinates, b: BinAiPoint) {
  if (!a) return Number.POSITIVE_INFINITY;
  const radians = (value: number) => value * Math.PI / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const lat1 = radians(a.latitude);
  const lat2 = radians(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function distanceLabel(meters: number) {
  if (!Number.isFinite(meters)) return '';
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

function categoryLabel(point: BinAiPoint) {
  return CATEGORIES.find((category) => category.ids.includes(point.subcategoryId))?.label
    ?? point.subcategoryId.replace(/-/g, ' ');
}

export default function BinAiAssistantModal({ visible, onClose, points, position, onOpenPoint, onAddPoint, onResultsChange }: Props) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const [messages, setMessages] = useState<Message[]>([{
    id: 'welcome',
    role: 'assistant',
    text: 'Ciao! Sono BIN AI\nPosso aiutarti a trovare i servizi presenti sulla mappa oppure accompagnarti nell’inserimento di un nuovo punto. Da dove iniziamo?',
  }]);

  async function sendMessage(rawText: string) {
    const question = rawText.trim();
    if (!question || busy) return;

    setInput('');
    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: question,
    };
    const history = [...messages, userMessage]
      .slice(-9)
      .map((item) => ({ role: item.role, text: item.text }));

    setMessages((current) => [...current, userMessage]);
    setBusy(true);

    try {
      if (!supabase) throw new Error('Supabase non configurato');

      const { data, error } = await supabase.functions.invoke('bin-ai-assistant', {
        body: {
          message: question,
          history,
          position,
          mapPoints: points.map((point) => ({
            id: point.id,
            categoryId: point.categoryId,
            title: point.title,
            subcategoryId: point.subcategoryId,
            description: point.description,
            latitude: point.latitude,
            longitude: point.longitude,
          })),
        },
      });

      if (error) throw error;

      const reply = typeof data?.reply === 'string' && data.reply.trim()
        ? data.reply.trim()
        : 'Sono qui! Dimmi cosa ti serve.';
      const intent = data?.intent === 'add_point' || data?.intent === 'search'
        ? data.intent
        : 'chat';

      if (intent === 'add_point') {
        onResultsChange(null);
        setMessages((current) => [...current, {
          id: `assistant-${Date.now()}-reply`,
          role: 'assistant',
          text: reply,
        }]);
        setTimeout(() => onAddPoint(), 350);
        return;
      }

      const matchingIds = Array.isArray(data?.matchingPointIds)
        ? data.matchingPointIds.filter((id: unknown): id is string => typeof id === 'string')
        : [];
      const matchesFromDatabase = Array.isArray(data?.matchingPoints) ? data.matchingPoints : [];
      let matches: BinAiPoint[] = intent === 'search'
        ? matchesFromDatabase.flatMap((point: any) => {
            if (typeof point?.id !== 'string' || typeof point?.title !== 'string' ||
                typeof point?.subcategoryId !== 'string' ||
                typeof point?.latitude !== 'number' || typeof point?.longitude !== 'number') return [];
            return [{
              id: point.id,
              categoryId: typeof point.categoryId === 'string' ? point.categoryId : undefined,
              title: point.title,
              subcategoryId: point.subcategoryId,
              description: typeof point.description === 'string' ? point.description : '',
              latitude: point.latitude,
              longitude: point.longitude,
            }];
          })
        : [];

      const radiusMeters = typeof data?.radiusMeters === 'number' &&
        Number.isFinite(data.radiusMeters) && data.radiusMeters > 0
        ? Math.min(data.radiusMeters, 100000)
        : null;

      if (position && radiusMeters !== null) {
        matches = matches.filter((point) => distanceMeters(position, point) <= radiusMeters);
      }

      matches = matches
        .sort((a, b) => distanceMeters(position, a) - distanceMeters(position, b))
        .slice(0, 50);

      const finalReply = intent === 'search' && matchingIds.length > 0 && matches.length === 0 && position && radiusMeters !== null
        ? `Ho individuato alcuni punti pertinenti, ma nessuno rientra nel raggio di ${radiusMeters >= 1000 ? `${(radiusMeters / 1000).toLocaleString('it-IT')} km` : `${Math.round(radiusMeters)} m`} dalla tua posizione. Vuoi provare ad ampliare la distanza?`
        : reply;

      onResultsChange(intent === 'search' ? matches.map((point) => point.id) : null, matches);
      setMessages((current) => [...current, {
        id: `assistant-${Date.now()}-reply`,
        role: 'assistant',
        text: finalReply,
        results: matches,
      }]);
    } catch (error) {
      console.warn('BIN AI: richiesta non riuscita', error);
      onResultsChange(null);
      setMessages((current) => [...current, {
        id: `assistant-${Date.now()}-error`,
        role: 'assistant',
        text: 'In questo momento non riesco a collegarmi a BIN AI. Controlla la connessione e riprova tra poco. 🤖',
      }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: 'rgba(10, 28, 18, 0.42)', justifyContent: 'flex-end' }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={{ height: '92%', backgroundColor: '#F7F9F6', borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: 'hidden' }}>
          <View style={{ paddingTop: Platform.OS === 'ios' ? 18 : 12, paddingHorizontal: 18, paddingBottom: 13, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E8EEE8' }}>
            <View style={{ alignSelf: 'center', width: 38, height: 4, borderRadius: 3, backgroundColor: '#D8E1D9', marginBottom: 12 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <BinAiMascot width={54} height={66} />
              <View style={{ flex: 1, marginLeft: 9 }}>
                <Text style={{ color: '#204B3A', fontSize: 19, fontWeight: '900' }}>BIN AI</Text>
                <Text style={{ color: '#789080', fontSize: 11, marginTop: 3 }}>Il tuo assistente sulla mappa</Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  Keyboard.dismiss();
                  setInput('');
                  onResultsChange(null);
                  setMessages([{
                    id: 'welcome',
                    role: 'assistant',
                    text: 'Ciao! Sono BIN AI\\nPosso aiutarti a trovare i servizi presenti sulla mappa oppure accompagnarti nell’inserimento di un nuovo punto. Da dove iniziamo?',
                  }]);
                }}
                accessibilityLabel="Nuova ricerca"
                activeOpacity={0.75}
                style={{ minHeight: 36, paddingHorizontal: 10, borderRadius: 12, backgroundColor: '#EAF2EB', alignItems: 'center', justifyContent: 'center', marginRight: 7 }}
              >
                <Text style={{ color: '#315641', fontSize: 10, fontWeight: '800' }}>＋ Nuova ricerca</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { Keyboard.dismiss(); onClose(); }} accessibilityLabel="Chiudi BIN AI" style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: '#EFF4EF', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#315641', fontSize: 25, lineHeight: 28 }}>×</Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            ref={scrollViewRef}
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 16, paddingBottom: 20, flexGrow: 1 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
          >
            {messages.map((message) => (
              <View key={message.id} style={{ alignSelf: message.role === 'user' ? 'flex-end' : 'stretch', maxWidth: message.role === 'user' ? '88%' : '100%', marginBottom: 12 }}>
                <View style={{ backgroundColor: message.role === 'user' ? '#204B3A' : '#FFFFFF', borderRadius: 17, borderTopRightRadius: message.role === 'user' ? 5 : 17, borderTopLeftRadius: message.role === 'assistant' ? 5 : 17, paddingHorizontal: 14, paddingVertical: 12, borderWidth: message.role === 'assistant' ? 1 : 0, borderColor: '#E7EEE7' }}>
                  <Text style={{ color: message.role === 'user' ? '#FFFFFF' : '#385443', fontSize: 13, lineHeight: 20 }}>{message.text}</Text>
                </View>
                {message.results?.map((point) => {
                  const distance = distanceMeters(position, point);
                  return (
                    <TouchableOpacity key={point.id} onPress={() => { onClose(); onOpenPoint(point); }} activeOpacity={0.75} style={{ marginTop: 7, borderRadius: 14, padding: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DCE7DD', flexDirection: 'row', alignItems: 'center' }}>
                      <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: '#EAF2EB', alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
                        <Text style={{ color: '#315641', fontSize: 17, fontWeight: '800' }}>⌖</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#204B3A', fontSize: 12, fontWeight: '800' }}>{point.title}</Text>
                        <Text style={{ color: '#789080', fontSize: 10, marginTop: 3 }}>{categoryLabel(point)}{Number.isFinite(distance) ? ` · ${distanceLabel(distance)}` : ''}</Text>
                      </View>
                      <Text style={{ color: '#789080', fontSize: 21 }}>›</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
            {busy ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 }}><ActivityIndicator size="small" color="#315641" /><Text style={{ color: '#789080', fontSize: 11 }}>BIN ti sta accompagnando…</Text></View> : null}
            {messages.length === 1 ? (
              <View style={{ marginTop: 5 }}>
                <Text style={{ color: '#789080', fontSize: 11, fontWeight: '800', marginBottom: 9 }}>PROVA A CHIEDERMI</Text>
                {['Trova una fontanella', 'Dove sono i bagni pubblici?', 'Cosa c’è qui intorno?', 'Aiutami a segnalare un punto'].map((suggestion) => (
                  <TouchableOpacity key={suggestion} onPress={() => sendMessage(suggestion)} activeOpacity={0.75} style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2EAE2', borderRadius: 13, paddingHorizontal: 13, paddingVertical: 11, marginBottom: 8 }}>
                    <Text style={{ color: '#315641', fontSize: 12, fontWeight: '700' }}>{suggestion}  ›</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </ScrollView>

          <View style={{ paddingHorizontal: 13, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 22 : 13, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E8EEE8', flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <TextInput value={input} onChangeText={setInput} onSubmitEditing={() => sendMessage(input)} returnKeyType="send" placeholder="Scrivi a BIN AI…" placeholderTextColor="#9AA99D" multiline maxLength={300} style={{ flex: 1, maxHeight: 94, minHeight: 44, borderRadius: 15, backgroundColor: '#F3F6F2', paddingHorizontal: 13, paddingTop: 12, paddingBottom: 10, color: '#315641', fontSize: 13 }} />
            <TouchableOpacity onPress={() => sendMessage(input)} disabled={!input.trim() || busy} activeOpacity={0.8} style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: input.trim() && !busy ? '#204B3A' : '#AAB9AD', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800' }}>↑</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
