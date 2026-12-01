import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import * as ImagePicker from 'expo-image-picker';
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
  contextPoint?: BinAiPoint | null;
  position: Coordinates;
  onOpenPoint: (point: BinAiPoint) => void;
  onAddPoint: () => void;
  onReturnToReport?: () => void;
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

export default function BinAiAssistantModal({ visible, onClose, points, contextPoint, position, onOpenPoint, onAddPoint, onReturnToReport, onResultsChange }: Props) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const [messages, setMessages] = useState<Message[]>([{
    id: 'welcome',
    role: 'assistant',
    text: 'Ciao! Sono BIN AI\\nPosso aiutarti a trovare i servizi presenti sulla mappa oppure accompagnarti nell’inserimento di un nuovo punto. Da dove iniziamo?',
  }]);

  useEffect(() => {
    if (!visible) return;
    setInput('');
    setMessages([{
      id: contextPoint ? `context-${contextPoint.id}` : 'welcome',
      role: 'assistant',
      text: contextPoint
        ? `Stai contribuendo al BIN “${contextPoint.title}” (${categoryLabel(contextPoint)}). Posso aiutarti a descrivere il problema oppure analizzare una foto. Raccontami cosa hai notato.`
        : 'Ciao! Sono BIN AI\\nPosso aiutarti a trovare i servizi presenti sulla mappa oppure accompagnarti nell’inserimento di un nuovo punto. Da dove iniziamo?',
    }]);
  }, [visible, contextPoint?.id]);

  async function analyzeReportPhoto(source: 'camera' | 'library') {
    if (busy || photoBusy) return;
    try {
      const permission = source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permesso non disponibile', 'Puoi autorizzare l’accesso dalle impostazioni oppure descrivere il problema a BIN AI.');
        return;
      }
      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.65, base64: true, exif: false })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.65, base64: true, exif: false });
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset?.base64) {
        Alert.alert('Foto non disponibile', 'Non siamo riusciti a preparare la foto. Puoi riprovare o descrivere il problema.');
        return;
      }
      Alert.alert(
        'Consenso all’invio della foto',
        'La foto verrà inviata temporaneamente a Google Gemini tramite BIN per riconoscere l’oggetto. Non verrà pubblicata né salvata nella scheda del punto. Puoi continuare anche senza inviarla.',
        [
          { text: 'Annulla', style: 'cancel' },
          { text: 'Acconsento', onPress: () => { void classifyReportPhoto(asset.base64!, asset.mimeType ?? 'image/jpeg'); } },
        ],
      );
    } catch (error) {
      console.warn('BIN AI photo picker failed', error);
      Alert.alert('Foto non disponibile', 'Non è stato possibile aprire la fotocamera o la galleria.');
    }
  }

  async function classifyReportPhoto(imageBase64: string, mimeType: string) {
    if (!supabase || photoBusy) {
      Alert.alert('Servizio non disponibile', 'Il riconoscimento fotografico non è al momento disponibile.');
      return;
    }
    setPhotoBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('bin-photo-classifier', {
        body: { imageBase64, mimeType },
      });
      if (error) throw error;
      if (typeof data?.categoryId !== 'string' || typeof data?.subcategoryId !== 'string') {
        Alert.alert('Non ho riconosciuto il punto', 'Puoi provare con un’altra foto oppure descrivere direttamente il problema.');
        return;
      }
      const recognized = [
        `Ho analizzato una foto per la segnalazione del BIN “${contextPoint?.title ?? 'segnalazione'}”.`,
        `Categoria suggerita: ${data.categoryId} / ${data.subcategoryId}.`,
        typeof data.title === 'string' ? `Oggetto riconosciuto: ${data.title}.` : '',
        typeof data.description === 'string' ? `Dettagli visibili: ${data.description}.` : '',
        'Aiutami ora a descrivere il problema relativo al punto. Non dare per certo un guasto se non è chiaramente visibile: fammi una domanda se serve.',
      ].filter(Boolean).join(' ').slice(0, 480);
      setMessages((current) => [...current, {
        id: `photo-${Date.now()}`,
        role: 'assistant',
        text: 'Ho analizzato la foto. Possiamo completare insieme la segnalazione.',
      }]);
      void sendMessage(recognized, true);
    } catch (error) {
      console.warn('BIN AI report photo classification failed', error);
      Alert.alert('Analisi non riuscita', 'Non sono riuscito ad analizzare la foto. Puoi riprovare o descrivere il problema.');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function sendMessage(rawText: string, fromPhoto = false) {
    const question = rawText.trim();
    if (!question || busy || (photoBusy && !fromPhoto)) return;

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
              {contextPoint && onReturnToReport ? (
                <TouchableOpacity
                  onPress={() => { Keyboard.dismiss(); onReturnToReport(); }}
                  accessibilityLabel="Torna al modulo Contribuisci"
                  activeOpacity={0.75}
                  style={{ minHeight: 36, paddingHorizontal: 9, borderRadius: 12, backgroundColor: '#EAF2EB', alignItems: 'center', justifyContent: 'center', marginRight: 6 }}
                >
                  <Text style={{ color: '#315641', fontSize: 10, fontWeight: '800' }}>‹ Contribuisci</Text>
                </TouchableOpacity>
              ) : null}
              {!contextPoint ? (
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
  
              ) : null}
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
            {!contextPoint && messages.length === 1 ? (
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

          <View style={{ paddingHorizontal: 13, paddingTop: 9, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E8EEE8' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <TouchableOpacity onPress={() => analyzeReportPhoto('camera')} disabled={photoBusy || busy} style={{ backgroundColor: '#EAF2EB', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 8, opacity: photoBusy || busy ? 0.55 : 1 }}>
                <Text style={{ color: '#315641', fontSize: 12, fontWeight: '700' }}>⌖ Scatta foto</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => analyzeReportPhoto('library')} disabled={photoBusy || busy} style={{ backgroundColor: '#EAF2EB', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 8, opacity: photoBusy || busy ? 0.55 : 1 }}>
                <Text style={{ color: '#315641', fontSize: 12, fontWeight: '700' }}>▧ Scegli foto</Text>
              </TouchableOpacity>
              {photoBusy ? <ActivityIndicator size="small" color="#315641" /> : null}
            </View>
          </View>
          <View style={{ paddingHorizontal: 13, paddingTop: 4, paddingBottom: Platform.OS === 'ios' ? 22 : 13, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <TextInput value={input} onChangeText={setInput} onSubmitEditing={() => sendMessage(input)} returnKeyType="send" placeholder="Scrivi a BIN AI…" placeholderTextColor="#9AA99D" multiline maxLength={300} style={{ flex: 1, maxHeight: 94, minHeight: 44, borderRadius: 15, backgroundColor: '#F3F6F2', paddingHorizontal: 13, paddingTop: 12, paddingBottom: 10, color: '#315641', fontSize: 13 }} />
            <TouchableOpacity onPress={() => sendMessage(input)} disabled={!input.trim() || busy || photoBusy} activeOpacity={0.8} style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: input.trim() && !busy && !photoBusy ? '#204B3A' : '#AAB9AD', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800' }}>↑</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
