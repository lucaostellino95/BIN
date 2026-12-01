import React, { useMemo, useRef, useState } from 'react';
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
  onResultsChange: (pointIds: string[] | null) => void;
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

function normalize(value: string) {
  return value.toLocaleLowerCase('it-IT').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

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
    text: 'Ciao! Sono BIN AI 🤖\nPosso aiutarti a trovare i servizi presenti sulla mappa oppure accompagnarti nell’inserimento di un nuovo punto. Da dove iniziamo?',
  }]);

  const nearbyCount = useMemo(() => points.filter((point) => distanceMeters(position, point) <= 2000).length, [points, position]);

  function sendMessage(rawText: string) {
    const question = rawText.trim();
    if (!question || busy) return;
    const normalized = normalize(question);
    setInput('');
    setMessages((current) => [...current, { id: `user-${Date.now()}`, role: 'user', text: question }]);

    if (/(segnala|segnalare|aggiungi|aggiungere|inserisci|inserire|nuovo punto)/.test(normalized)) {
      setMessages((current) => [...current, {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        text: 'Certo! Ti accompagno nel flusso di BIN per aggiungere un nuovo punto. Potrai scegliere la posizione e usare la fotocamera con il riconoscimento AI oppure inserire tutto manualmente.',
      }]);
      setBusy(true);
      setTimeout(() => {
        setBusy(false);
        onAddPoint();
      }, 250);
      return;
    }

    const matchedCategory = [...CATEGORIES].sort((a, b) => {
      const aSpecific = a.label === 'Parcheggi' ? 0 : 1;
      const bSpecific = b.label === 'Parcheggi' ? 0 : 1;
      return bSpecific - aSpecific;
    }).find((category) =>
      category.words.some((word) => normalized.includes(normalize(word))) ||
      category.ids.some((id) => normalized.includes(normalize(id.replace(/-/g, ' '))))
    );

    const isExplore = /(cosa c.e|cosa trovo|intorno|nei dintorni|qui vicino|zona|servizi vicino|esplora)/.test(normalized);
    const searchWords = normalized.split(/\s+/).filter((word) => word.length > 2 && !['dove', 'trovo', 'trovare', 'vicino', 'vicini', 'vicina', 'vicine', 'intorno', 'nella', 'nelle', 'della', 'delle', 'dello', 'degli', 'alla', 'alle', 'per', 'una', 'uno', 'che', 'sono', 'puoi', 'mostra', 'cerca'].includes(word));

    let matches = points.filter((point) => {
      if (matchedCategory) return matchedCategory.ids.includes(point.subcategoryId);
      const searchable = normalize(`${point.title} ${point.description} ${point.subcategoryId}`);
      return searchWords.length > 0 && searchWords.some((word) => searchable.includes(word));
    });

    const radiusMatch = normalized.match(/(?:entro|nel raggio di|raggio di|nel raggio|fino a|a circa|a)\\s*(\\d+(?:[.,]\\d+)?)\\s*(km|chilometri|chilometro|m|metri|metro)\\b/);
    const requestedRadiusMeters = radiusMatch
      ? Number(radiusMatch[1].replace(',', '.')) * (/^(m|metri|metro)$/.test(radiusMatch[2]) ? 1 : 1000)
      : null;
    const extendedRange = Boolean(matchedCategory && matchedCategory.ids.some((id) => id === 'aree-cani' || id.startsWith('parcheggi-')));
    const defaultRadius = extendedRange ? 50000 : isExplore ? 2000 : 5000;
    const searchRadius = requestedRadiusMeters !== null && requestedRadiusMeters > 0
      ? requestedRadiusMeters
      : defaultRadius;
    const searchRadiusLabel = searchRadius >= 1000
      ? `${Number((searchRadius / 1000).toFixed(1)).toLocaleString('it-IT')} km`
      : `${Math.round(searchRadius)} m`;

    if (position) {
      matches = matches
        .map((point) => ({ point, distance: distanceMeters(position, point) }))
        .filter((item) => item.distance <= searchRadius)
        .sort((a, b) => a.distance - b.distance)
        .map((item) => item.point);
    }

    matches = matches.slice(0, 6);
    let response = '';
    if (isExplore && !matchedCategory) {
      response = position
        ? `Nella mappa BIN ho trovato ${nearbyCount} punti entro 2 km dalla tua posizione. Ecco alcuni dei più vicini:`
        : 'Posso esplorare i punti già caricati, ma per ordinarli intorno a te mi serve la posizione del telefono.';
      matches = points
        .map((point) => ({ point, distance: distanceMeters(position, point) }))
        .filter((item) => !position || item.distance <= 2000)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 6)
        .map((item) => item.point);
    } else if (matchedCategory) {
      response = matches.length
        ? `Ho cercato ${matchedCategory.label.toLocaleLowerCase('it-IT')} tra i punti presenti in BIN${position ? ` entro ${searchRadiusLabel} da te` : ''}. Ecco cosa risulta:`
        : `Al momento non trovo ${matchedCategory.label.toLocaleLowerCase('it-IT')} tra i punti caricati${position ? ` entro ${searchRadiusLabel} dalla tua posizione` : ''}. Puoi provare un’altra categoria oppure aiutare la community ad aggiungerne uno.`;
    } else {
      response = matches.length
        ? 'Ho trovato questi punti che potrebbero corrispondere alla tua richiesta:'
        : 'Non ho individuato con certezza il servizio che cerchi. Prova a scrivere, per esempio, “fontanella”, “bagno pubblico”, “parcheggio” oppure “area cani”.';
    }

    onResultsChange(matches.map((point) => point.id));

    setMessages((current) => [...current, {
      id: `assistant-${Date.now()}-reply`,
      role: 'assistant',
      text: response,
      results: matches,
    }]);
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
                    text: 'Ciao! Sono BIN AI 🤖\\nPosso aiutarti a trovare i servizi presenti sulla mappa oppure accompagnarti nell’inserimento di un nuovo punto. Da dove iniziamo?',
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
