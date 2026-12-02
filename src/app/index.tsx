import { useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Alert,
  Animated,
  Linking,
  Modal,
  KeyboardAvoidingView,
  TextInput,
  Platform,
  PanResponder,
  StyleSheet,
  View,
  Text as NativeText,
  type TextProps,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ActivityIndicator,
  useWindowDimensions,
  ScrollView,
} from 'react-native';
import MapView, { Marker, UrlTile } from 'react-native-maps';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import AuthModal from '../components/AuthModal';
import SettingsModal from '../components/SettingsModal';
import MyActivityModal from '../components/MyActivityModal';
import NotificationCenterModal from '../components/NotificationCenterModal';
import BinAiMascot from '../components/BinAiMascot';
import BinAiAssistantModal from '../components/BinAiAssistantModal';
import { disablePushNotifications, enablePushNotifications, getPushPreference, isPushRuntimeReady, savePushPromptChoice } from '../lib/notifications';


Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Tipografia BIN: caratteri di sistema nativi, familiari e leggibili su entrambe le piattaforme.
const BIN_FONT_FAMILY = Platform.select({
  ios: 'System',
  android: 'Roboto',
  default: 'sans-serif',
});

function Text({ style, ...props }: TextProps) {
  return (
    <NativeText
      {...props}
      style={[{ fontFamily: BIN_FONT_FAMILY }, style]}
    />
  );
}

const CATEGORIES = [
  {
    id: 'acqua',
    label: 'Acqua',
    icon: '💧',
    subcategories: [
      { id: 'fontanelle', label: 'Fontanelle' },
      { id: 'chioschi-acqua', label: "Chioschi dell'acqua" },
    ],
  },
  {
    id: 'servizi',
    label: 'Servizi',
    icon: '🗑️',
    subcategories: [
      { id: 'cestini', label: 'Cestini' },
      { id: 'bagni-pubblici', label: 'Bagni pubblici' },
      { id: 'docce-pubbliche', label: 'Docce pubbliche' },
      { id: 'parcheggi-gratuiti', label: 'Parcheggi gratuiti' },
      { id: 'parcheggi-pagamento', label: 'Parcheggi a pagamento' },
      { id: 'dae', label: 'DAE' },
      { id: 'primo-soccorso', label: 'Primo soccorso' },
      { id: 'dispositivi-emergenza', label: 'Dispositivi di emergenza' },
    ],
  },
  {
    id: 'accessibilita',
    label: 'Accessibilità',
    icon: '♿',
    subcategories: [
      { id: 'rampe', label: 'Rampe' },
      { id: 'ascensori', label: 'Ascensori' },
      { id: 'percorsi-accessibili', label: 'Percorsi accessibili' },
      { id: 'parcheggi-riservati', label: 'Parcheggi riservati' },
    ],
  },
  {
    id: 'comfort',
    label: 'Comfort',
    icon: '🌳',
    subcategories: [
      { id: 'panchine', label: 'Panchine' },
      { id: 'tavoli', label: 'Tavoli' },
      { id: 'picnic', label: 'Aree picnic' },
      { id: 'giochi', label: 'Aree giochi' },
    ],
  },
  {
    id: 'animali',
    label: 'Animali',
    icon: '🐾',
    subcategories: [
      { id: 'aree-cani', label: 'Aree cani' },
      { id: 'fontanelle-animali', label: 'Fontanelle per animali' },
      { id: 'distributori-sacchetti', label: 'Distributori sacchetti' },
    ],
  },
  {
    id: 'attivita',
    label: 'Attività',
    icon: '⚽',
    subcategories: [
      { id: 'sport', label: 'Sport' },
    ],
  },
];

const ALL_SUBCATEGORY_IDS = CATEGORIES.flatMap((category) =>
  category.subcategories.map((subcategory) => subcategory.id)
);

const DISTANCES = ['250 m', '500 m', '1 km', '2 km', '5 km', 'Tutti'];

type DemoPoint = {
  id: string;
  categoryId?: string;
  title: string;
  subcategoryId: string;
  icon: string;
  description: string;
  latitudeOffset: number;
  longitudeOffset: number;
};

const DEMO_POINTS: DemoPoint[] = [
  // Punti di test volutamente distribuiti tra circa 5 e 35 km dalla posizione GPS.
  { id: 'demo-1', title: 'Fontanella di prova', subcategoryId: 'fontanelle', icon: '◆', description: 'Punto dimostrativo: fontanella pubblica.', latitudeOffset: 0.045, longitudeOffset: 0.018 },
  { id: 'demo-2', title: 'Cestino di prova', subcategoryId: 'cestini', icon: '▤', description: 'Punto dimostrativo: cestino pubblico.', latitudeOffset: -0.068, longitudeOffset: 0.028 },
  { id: 'demo-3', title: 'Panchina di prova', subcategoryId: 'panchine', icon: '▰', description: 'Punto dimostrativo: panchina.', latitudeOffset: 0.082, longitudeOffset: -0.052 },
  { id: 'demo-4', title: 'Bagno pubblico di prova', subcategoryId: 'bagni-pubblici', icon: 'WC', description: 'Punto dimostrativo: bagno pubblico.', latitudeOffset: -0.092, longitudeOffset: -0.065 },
  { id: 'demo-5', title: 'Area cani di prova', subcategoryId: 'aree-cani', icon: '♧', description: 'Punto dimostrativo: area dedicata ai cani.', latitudeOffset: 0.158, longitudeOffset: 0.092 },
  { id: 'demo-6', title: 'Parcheggio gratuito di prova', subcategoryId: 'parcheggi-gratuiti', icon: 'P', description: 'Punto dimostrativo: parcheggio gratuito.', latitudeOffset: -0.215, longitudeOffset: 0.128 },
  { id: 'demo-10', title: 'Parcheggio a pagamento di prova', subcategoryId: 'parcheggi-pagamento', icon: 'P', description: 'Punto dimostrativo: parcheggio a pagamento.', latitudeOffset: -0.278, longitudeOffset: -0.176 },
  { id: 'demo-8', title: 'DAE di prova', subcategoryId: 'dae', icon: 'AED', description: 'Punto dimostrativo: defibrillatore.', latitudeOffset: -0.034, longitudeOffset: -0.158 },
  { id: 'demo-9', title: 'Rampa accessibile di prova', subcategoryId: 'rampe', icon: '♿', description: 'Punto dimostrativo: rampa per l’accessibilità.', latitudeOffset: 0.112, longitudeOffset: 0.226 },
];

const PIN_COLORS: Record<string, string> = {
  fontanelle: '#249BD1',
  'chioschi-acqua': '#249BD1',
  cestini: '#777F88',
  'bagni-pubblici': '#1769AA',
  'docce-pubbliche': '#1769AA',
  rampe: '#815DB5',
  ascensori: '#815DB5',
  'percorsi-accessibili': '#815DB5',
  'parcheggi-riservati': '#815DB5',
  panchine: '#32865A',
  tavoli: '#32865A',
  'aree-cani': '#D47791',
  'fontanelle-animali': '#D47791',
  'distributori-sacchetti': '#D47791',
  'parcheggi-gratuiti': '#536D9D',
  'parcheggi-pagamento': '#536D9D',
  giochi: '#32865A',
  picnic: '#32865A',
  sport: '#32865A',
  dae: '#009640',
  'primo-soccorso': '#D45C4D',
  'dispositivi-emergenza': '#D45C4D',
};

const PIN_DARK_COLORS: Record<string, string> = {
  fontanelle: '#1675A8',
  'chioschi-acqua': '#1675A8',
  cestini: '#555D65',
  'bagni-pubblici': '#104C80',
  'docce-pubbliche': '#104C80',
  rampe: '#62428F',
  ascensori: '#62428F',
  'percorsi-accessibili': '#62428F',
  'parcheggi-riservati': '#62428F',
  panchine: '#205C3B',
  tavoli: '#205C3B',
  'aree-cani': '#A94E69',
  'fontanelle-animali': '#A94E69',
  'distributori-sacchetti': '#A94E69',
  'parcheggi-gratuiti': '#3A5078',
  'parcheggi-pagamento': '#3A5078',
  giochi: '#205C3B',
  picnic: '#205C3B',
  sport: '#205C3B',
  dae: '#007A36',
  'primo-soccorso': '#A83E33',
  'dispositivi-emergenza': '#A83E33',
};

const PIN_ICON_PATHS: Record<string, string> = {
  fontanelle: 'M12 2 C10 6 5 11 5 15 A7 7 0 0 0 19 15 C19 11 14 6 12 2 Z M8.5 16.5 C9 18 10 19 12 19',
  'chioschi-acqua': 'M4 8 H20 M7 8 V18 H17 V8 M9 5 H15 M12 18 V21 M9 12 H15',
  cestini: 'M5 7 H19 M9 7 V4 H15 V7 M7 7 L8 21 H16 L17 7 M10 10 V18 M14 10 V18',
  'bagni-pubblici': '',
  'docce-pubbliche': 'M4 5 H20 M7 5 V8 M12 5 V8 M17 5 V8 M7 12 C7 14 5 15 5 17 M12 12 C12 14 10 15 10 17 M17 12 C17 14 15 15 15 17',
  rampe: 'M9 2 A2 2 0 1 0 9 6 A2 2 0 0 0 9 2 M9 7 L13 9 L17 9 L19 13 M13 9 L11 14 L15 17 M15 17 A5 5 0 1 0 23 17 M9 8 L6 13 L11 13',
  ascensori: 'M4 3 H20 V21 H4 Z M12 7 V17 M9 10 L12 7 L15 10 M9 14 L12 17 L15 14',
  'percorsi-accessibili': 'M3 17 L8 11 L12 15 L17 8 L21 12 M3 21 H21 M7 5 A2 2 0 1 0 7 9 A2 2 0 0 0 7 5',
  'parcheggi-riservati': 'M7 21 V3 H13 A6 6 0 0 1 13 15 H7 M7 9 H13 A2 2 0 0 0 13 5 H7',
  panchine: 'M4 12 H20 V17 H4 Z M6 17 V21 M18 17 V21 M5 8 H19 V12 H5 Z',
  tavoli: 'M3 10 H21 V13 H3 Z M6 13 V21 M18 13 V21 M12 13 V21',
  'aree-cani': 'M5 8 A2 2 0 1 0 5 4 A2 2 0 0 0 5 8 M12 6 A2 2 0 1 0 12 2 A2 2 0 0 0 12 6 M19 8 A2 2 0 1 0 19 4 A2 2 0 0 0 19 8 M12 12 C8 8 4 12 6 17 C8 22 10 19 12 19 C14 19 16 22 18 17 C20 12 16 8 12 12 Z',
  'fontanelle-animali': 'M12 2 C10 6 5 11 5 15 A7 7 0 0 0 19 15 C19 11 14 6 12 2 Z M4 21 H20 M7 18 L5 21 M17 18 L19 21',
  'distributori-sacchetti': 'M7 8 V6 A5 5 0 0 1 17 6 V8 M5 8 H19 L18 21 H6 Z M9 12 V17 M15 12 V17',
  'parcheggi-gratuiti': 'M7 21 V3 H14 A6 6 0 0 1 14 15 H7',
  'parcheggi-pagamento': 'M7 21 V3 H14 A6 6 0 0 1 14 15 H7',
  parchi: 'M12 3 L5 13 H9 L5 19 H19 L15 13 H19 Z M12 19 V22',
  giochi: 'M4 14 L12 5 L20 14 M6 13 V21 H18 V13 M9 16 H15 V21',
  picnic: 'M3 10 H21 M5 10 L7 21 M19 10 L17 21 M8 10 L12 3 L16 10 M9 15 H15',
  sport: 'M12 3 A9 9 0 1 0 12 21 A9 9 0 1 0 12 3 M3 12 H21 M12 3 C8 7 8 17 12 21 M12 3 C16 7 16 17 12 21',
  'primo-soccorso': 'M12 3 A9 9 0 1 0 12 21 A9 9 0 1 0 12 3 M12 7 V17 M7 12 H17',
  'dispositivi-emergenza': 'M5 4 H19 V20 H5 Z M9 8 H15 M12 8 V16 M9 12 H15',
};

function MapPin({ subcategoryId }: { subcategoryId: string }) {
  const color = PIN_COLORS[subcategoryId] ?? '#32865A';
  const darkColor = PIN_DARK_COLORS[subcategoryId] ?? '#205C3B';
  const iconPath = PIN_ICON_PATHS[subcategoryId] ?? PIN_ICON_PATHS.parchi;

  return (
    <View style={styles.mapPin}>
      <Svg width={48} height={58} viewBox="0 0 48 58">
        <Defs>
          <LinearGradient id="binPinGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={color} />
            <Stop offset="100%" stopColor={darkColor} />
          </LinearGradient>
        </Defs>
        <Path
          d="M24 2 C12.4 2 3 11.2 3 22.8 C3 36.1 24 55.5 24 55.5 C24 55.5 45 36.1 45 22.8 C45 11.2 35.6 2 24 2 Z"
          fill="url(#binPinGradient)"
          stroke="#FFFFFF"
          strokeWidth={1.7}
        />
        <G transform="translate(12 12)">
          {subcategoryId === 'bagni-pubblici' ? (
            <SvgText x="12" y="16.5" fill="#FFFFFF" fontSize="10.5" fontWeight="bold" textAnchor="middle" letterSpacing={0.2}>WC</SvgText>
          ) : (subcategoryId === 'parcheggi-gratuiti' || subcategoryId === 'parcheggi-pagamento') ? (
            <Path d={iconPath} fill="none" stroke="#FFFFFF" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />
          ) : subcategoryId === 'dae' ? (
            <G>
              {/* DAE / ISO 7010 E010-inspired green sign. Cross placed upper-left as requested. */}
              <Path
                d="M12 20 C9 17.7 5 14.3 4 10.7 C3 7.3 5.4 5 8.1 5 C9.8 5 11 5.8 12 7.1 C13 5.8 14.2 5 15.9 5 C18.6 5 21 7.3 20 10.7 C19 14.3 15 17.7 12 20 Z"
                fill="#FFFFFF"
              />
              <Path
                d="M13.2 7.6 L9 13 H11.9 L10.8 17.3 L15.6 11.5 H12.8 L14.5 7.6 Z"
                fill="#009640"
              />
              <Path
                d="M3.3 0.2 H5.2 V1.8 H6.8 V3.7 H5.2 V5.3 H3.3 V3.7 H1.7 V1.8 H3.3 Z"
                fill="#FFFFFF"
              />
            </G>
          ) : subcategoryId === 'rampe' ? (
            <G transform="translate(1.4 -0.2) scale(0.94)">
              {/* Pittogramma accessibilità: braccio accorciato e figura riequilibrata nel pin. */}
              <Circle cx={7.2} cy={3.1} r={2.1} fill="#FFFFFF" />
              <Path
                d="M7.1 6.1 L8.3 12.4 Q8.5 13.5 9.7 13.5 H14.6 L17.2 19.7 Q17.6 20.7 18.7 20.7 H21"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Path
                d="M7.6 7.3 L15.8 7.1"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={2.4}
                strokeLinecap="round"
              />
              <Path
                d="M6.6 9.3 A7.2 7.2 0 1 0 15.3 16.8"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={2.5}
                strokeLinecap="round"
              />
            </G>
          ) : (
            <Path
              d={iconPath}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={subcategoryId === 'rampe' ? 2.2 : 1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </G>
      </Svg>
    </View>
  );
}

function CategoryFilterIcon({ categoryId }: { categoryId: string }) {
  const paths: Record<string, string> = {
    acqua: 'M12 2 C10 6 5 11 5 15 A7 7 0 0 0 19 15 C19 11 14 6 12 2 Z',
    servizi: 'M5 7 H19 M9 7 V4 H15 V7 M7 7 L8 21 H16 L17 7 M10 11 V17 M14 11 V17',
    accessibilita: 'M9 3 A2 2 0 1 0 9 7 A2 2 0 0 0 9 3 M9 8 L13 10 H18 L20 14 M13 10 L11 15 L15 18 H19 M8 10 L5 15 M15 18 A5 5 0 1 0 23 18',
    animali: 'M6 9 A2 2 0 1 0 6 5 A2 2 0 0 0 6 9 M12 7 A2 2 0 1 0 12 3 A2 2 0 0 0 12 7 M18 9 A2 2 0 1 0 18 5 A2 2 0 0 0 18 9 M12 12 C8 9 4 12 6 17 C8 22 10 19 12 19 C14 19 16 22 18 17 C20 12 16 9 12 12 Z',
    mobilita: PIN_ICON_PATHS['parcheggi-gratuiti'],
    verde: 'M12 3 L5 13 H9 L5 19 H19 L15 13 H19 Z M12 19 V22',
    emergenza: 'M12 3 L20 6 V12 C20 17 16 20 12 22 C8 20 4 17 4 12 V6 Z M12 8 V16 M8 12 H16',
  };
  const isWater = categoryId === 'acqua';
  const isAccessibility = categoryId === 'accessibilita';

  return (
    <View
      style={[
        styles.categoryIcon,
        styles.categoryIconTile,
        { backgroundColor: ({
          acqua: '#249BD1',
          servizi: '#777F88',
          accessibilita: '#815DB5',
          animali: '#D47791',
          mobilita: '#536D9D',
          verde: '#32865A',
          emergenza: '#D45C4D',
        } as Record<string, string>)[categoryId] ?? '#32865A' },
      ]}
    >
      <Svg width={20} height={20} viewBox="0 0 24 24">
        {categoryId === 'mobilita' ? (
          <G>
            {/* Auto frontale stilizzata, piena e leggibile anche in piccolo. */}
            <Path
              d="M5 10 L7 5.8 Q7.7 4.5 9.2 4.5 H14.8 Q16.3 4.5 17 5.8 L19 10 L21 12.2 V18.5 H17.8 V16.8 H6.2 V18.5 H3 V12.2 Z"
              fill="#FFFFFF"
            />
            <Path
              d="M8.2 6.5 H15.8 L17.2 9.7 H6.8 Z"
              fill="#536D9D"
            />
            <Path d="M5.2 12.3 H7.3 V14.1 H5.2 Z M16.7 12.3 H18.8 V14.1 H16.7 Z" fill="#536D9D" />
            <Path d="M9 13 H15 V14.2 H9 Z" fill="#536D9D" />
          </G>
        ) : isAccessibility ? (
          <G transform="translate(1.4 -0.2) scale(0.94)">
            {/* Stesso pittogramma della sedia a rotelle usato nel pin Accessibilità. */}
            <Circle cx={7.2} cy={3.1} r={2.1} fill="#FFFFFF" />
            <Path
              d="M7.1 6.1 L8.3 12.4 Q8.5 13.5 9.7 13.5 H14.6 L17.2 19.7 Q17.6 20.7 18.7 20.7 H21"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M7.6 7.3 L15.8 7.1"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Path
              d="M6.6 9.3 A7.2 7.2 0 1 0 15.3 16.8"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
          </G>
        ) : (
          <Path
            d={paths[categoryId] ?? paths.acqua}
            fill={isWater ? '#FFFFFF' : 'none'}
            stroke={isWater ? 'none' : '#FFFFFF'}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </Svg>
    </View>
  );
}

function distanceBetweenMeters(latitude1: number, longitude1: number, latitude2: number, longitude2: number) {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadius = 6371000;
  const latitudeDelta = toRadians(latitude2 - latitude1);
  const longitudeDelta = toRadians(longitude2 - longitude1);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(latitude1)) * Math.cos(toRadians(latitude2)) *
    Math.sin(longitudeDelta / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistanceLabel(meters: number) {
  return meters < 1000
    ? `${Math.round(meters)} m`
    : `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

function distanceLimitMeters(distance: string) {
  if (distance === 'Tutti') return Number.POSITIVE_INFINITY;
  const value = Number.parseFloat(distance);
  return distance.includes('km') ? value * 1000 : value;
}

export default function HomeScreen() {
  const { moderatorPoint } = useLocalSearchParams<{ moderatorPoint?: string }>();
  const router = useRouter();
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [myActivityModalOpen, setMyActivityModalOpen] = useState(false);
  const [notificationCenterOpen, setNotificationCenterOpen] = useState(false);
  const [binAiOpen, setBinAiOpen] = useState(false);
  const [binAiHighlightedPointIds, setBinAiHighlightedPointIds] = useState<string[] | null>(null);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [pushEnabled, setPushEnabled] = useState<boolean | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const pushPromptShownRef = useRef(false);
  const [position, setPosition] = useState<Location.LocationObjectCoords | null>(null);
  const positionRef = useRef<Location.LocationObjectCoords | null>(position);
  positionRef.current = position;
  const [mapRef, setMapRef] = useState<MapView | null>(null);
  const [compassHeading, setCompassHeading] = useState(0);
  const [compassResetting, setCompassResetting] = useState(false);
  const compassArrowRotation = useRef(new Animated.Value(0)).current;
  const compassDisplayHeadingRef = useRef(0);
  const compassResetAnimationRef = useRef(false);
  const compassResetReadPendingRef = useRef(false);
  const compassResetStableFramesRef = useRef(0);
  const compassSyncFrameRef = useRef<number | null>(null);
  const lastCompassReadAtRef = useRef(0);
  const compassReadPendingRef = useRef(false);
  const compassReadQueuedRef = useRef(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [selectedSubcategories, setSelectedSubcategories] = useState<string[]>([]);
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [selectedDistance, setSelectedDistance] = useState('Tutti');
  const [appliedSubcategories, setAppliedSubcategories] = useState<string[] | null>(null);
  const [appliedDistance, setAppliedDistance] = useState('Tutti');
  const [selectedPoint, setSelectedPoint] = useState<(DemoPoint & { latitude: number; longitude: number }) | null>(null);
  const [binAiContextPoint, setBinAiContextPoint] = useState<(DemoPoint & { latitude: number; longitude: number }) | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportSuccessMessage, setReportSuccessMessage] = useState<string | null>(null);
  const [addPointStep, setAddPointStep] = useState<'closed' | 'location' | 'map' | 'method' | 'manual' | 'cameraInfo' | 'cameraResult'>('closed');
  const [customPoints, setCustomPoints] = useState<Array<DemoPoint & { latitude: number; longitude: number }>>([]);
  const [savedPointsLoaded, setSavedPointsLoaded] = useState(false);
  const [moderatorAccess, setModeratorAccess] = useState<'checking' | 'allowed' | 'denied' | null>(null);
  const [moderatorPointHandled, setModeratorPointHandled] = useState<string | null>(null);
  const [savingPoint, setSavingPoint] = useState(false);
  const [newPointCategory, setNewPointCategory] = useState<string | null>(null);
  const [newPointSubcategory, setNewPointSubcategory] = useState<string | null>(null);
  const [newPointName, setNewPointName] = useState('');
  const [newPointDescription, setNewPointDescription] = useState('');
  const [newPointPhotoUri, setNewPointPhotoUri] = useState<string | null>(null);
  const [newPointPhotoBase64, setNewPointPhotoBase64] = useState<string | null>(null);
  const [newPointPhotoMimeType, setNewPointPhotoMimeType] = useState('image/jpeg');
  const [aiClassificationLoading, setAiClassificationLoading] = useState(false);
  const [skipCameraPrivacyInfo, setSkipCameraPrivacyInfo] = useState(false);
  const [newPointPosition, setNewPointPosition] = useState<{ latitude: number; longitude: number; accuracy: number | null } | null>(null);
  const [addPointMapRegion, setAddPointMapRegion] = useState({
    latitude: 45.0703,
    longitude: 7.6869,
    latitudeDelta: 0.008,
    longitudeDelta: 0.008,
  });
  const [gettingAddPointLocation, setGettingAddPointLocation] = useState(false);
  const [manualPinActive, setManualPinActive] = useState(false);
  const [addPointLocationMode, setAddPointLocationMode] = useState<'gps' | 'manual'>('gps');
  const addPointMapRef = useRef<MapView | null>(null);
  const [selectedReportType, setSelectedReportType] = useState('Non funziona');
  const [selectedDuplicatePointId, setSelectedDuplicatePointId] = useState<string | null>(null);
  const [selectingDuplicateOnMap, setSelectingDuplicateOnMap] = useState(false);
  const [reportDetails, setReportDetails] = useState('');
  const [pointReports, setPointReports] = useState<Array<{ pointId: string; type: string; details: string; createdAt: number; lastConfirmedAt?: number; relatedPointId?: string }>>([]);
  const [updatesModalOpen, setUpdatesModalOpen] = useState(false);
  const markerPressRef = useRef(false);
  const [pointSheetExpanded, setPointSheetExpanded] = useState(false);
  const { width, height } = useWindowDimensions();
  const isCompactIphone = Platform.OS === 'ios' && width < 600;

  const sheetMaxTravel = height * 0.43;
  const sheetMaxTravelRef = useRef(sheetMaxTravel);
  const sheetTranslateY = useRef(new Animated.Value(sheetMaxTravel)).current;
  const sheetExpandedRef = useRef(pointSheetExpanded);
  const sheetStartYRef = useRef(sheetMaxTravel);

  sheetMaxTravelRef.current = sheetMaxTravel;
  sheetExpandedRef.current = pointSheetExpanded;

  useEffect(() => {
    const target = pointSheetExpanded ? 0 : sheetMaxTravel;
    Animated.spring(sheetTranslateY, {
      toValue: target,
      stiffness: 260,
      damping: 30,
      mass: 0.8,
      useNativeDriver: true,
    }).start();
  }, [height, pointSheetExpanded, sheetMaxTravel, sheetTranslateY]);

  const sheetPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_event, gestureState) =>
        Math.abs(gestureState.dy) > 2,
      onPanResponderGrant: () => {
        sheetStartYRef.current = sheetExpandedRef.current ? 0 : sheetMaxTravelRef.current;
        sheetTranslateY.stopAnimation();
      },
      onPanResponderMove: (_event, gestureState) => {
        const nextPosition = Math.max(
          0,
          Math.min(sheetMaxTravelRef.current, sheetStartYRef.current + gestureState.dy)
        );
        sheetTranslateY.setValue(nextPosition);
      },
      onPanResponderRelease: (_event, gestureState) => {
        const currentPosition = Math.max(
          0,
          Math.min(sheetMaxTravelRef.current, sheetStartYRef.current + gestureState.dy)
        );
        const shouldExpand = gestureState.vy < -0.45 ||
          (Math.abs(gestureState.vy) <= 0.45 && currentPosition < sheetMaxTravelRef.current / 2);        setPointSheetExpanded(shouldExpand);
      },
      onPanResponderTerminate: () => {
        setPointSheetExpanded(sheetExpandedRef.current);
      },
      onPanResponderTerminationRequest: () => false,
    })
  ).current;

  useEffect(() => {
    let active = true;
    let subscription: Location.LocationSubscription | null = null;

    async function startTracking() {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();

        if (!active) return;
        if (status !== 'granted') {
          setPermissionDenied(true);
          return;
        }

        // Usa subito un'eventuale posizione recente già disponibile su iOS.
        try {
          const lastKnown = await Location.getLastKnownPositionAsync({
            maxAge: 5 * 60 * 1000,
            requiredAccuracy: 5000,
          });
          if (active && lastKnown) {
            setPosition(lastKnown.coords);
            setPermissionDenied(false);
          }
        } catch (error) {
          console.warn('BIN: posizione memorizzata non disponibile', error);
        }

        // La precisione bilanciata può funzionare anche quando il GPS ad alta
        // precisione non riesce a ottenere un fix (ad esempio al chiuso).
        try {
          const current = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          if (active) {
            setPosition(current.coords);
            setPermissionDenied(false);
          }
        } catch (error) {
          console.warn('BIN: posizione aggiornata non disponibile', error);
          if (active && !positionRef.current) setPermissionDenied(true);
        }

        if (!active) return;
        try {
          subscription = await Location.watchPositionAsync(
            {
              accuracy: Location.Accuracy.Balanced,
              distanceInterval: 5,
              timeInterval: 3000,
            },
            (location) => {
              if (active) {
                setPosition(location.coords);
                setPermissionDenied(false);
              }
            }
          );
        } catch (error) {
          console.warn('BIN: monitoraggio posizione non disponibile', error);
        }
      } catch (error) {
        console.warn('BIN: inizializzazione localizzazione non riuscita', error);
        if (active) setPermissionDenied(true);
      }
    }

    void startTracking();

    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) return;

    let active = true;
    const redirectStaffAccount = async () => {
      const { data, error } = await client.auth.getSession();
      if (!active || error || moderatorPoint) return;
      const role = data.session?.user?.app_metadata?.bin_role;
      if (role === 'admin' || role === 'moderator') {
        router.replace('/admin');
      }
    };
    void redirectStaffAccount();

    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      if (!active || moderatorPoint) return;
      const role = session?.user?.app_metadata?.bin_role;
      if (role === 'admin' || role === 'moderator') {
        setTimeout(() => {
          if (active) router.replace('/admin');
        }, 0);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [moderatorPoint, router]);

  useEffect(() => {
    const client = supabase;
    if (!client) return;

    let isMounted = true;

    async function loadSavedPoints() {
      const [pointsResult, subcategoriesResult] = await Promise.all([
        client!
          .from('points')
          .select('id,category_id,subcategory_id,title,description,location,location_accuracy_m,presence_status,operational_status,record_status,created_by,created_at')
          .neq('record_status', 'archived')
          .geojson(),
        client!.from('subcategories').select('id,slug'),
      ]);

      if (pointsResult.error) throw pointsResult.error;
      if (subcategoriesResult.error) throw subcategoriesResult.error;

      const subcategorySlugs = new Map(
        (subcategoriesResult.data ?? []).map((item) => [item.id, item.slug])
      );

      const featureCollection = pointsResult.data as unknown as {
        features?: Array<{
          geometry?: { coordinates?: number[] } | null;
          properties?: Record<string, unknown> | null;
        }>;
      } | null;

      const loadedPoints = (featureCollection?.features ?? []).flatMap((feature) => {
        const properties = feature.properties;
        const coordinates = feature.geometry?.coordinates;
        if (!properties || !coordinates || coordinates.length < 2) return [];

        const categoryId = String(properties.category_id ?? '');
        const subcategoryUuid = String(properties.subcategory_id ?? '');
        const subcategoryId = subcategorySlugs.get(subcategoryUuid);
        const category = CATEGORIES.find((item) => item.id === categoryId);
        const subcategory = category?.subcategories.find((item) => item.id === subcategoryId);

        if (!category || !subcategory) return [];

        return [{
          id: String(properties.id),
          categoryId: category.id,
          title: String(properties.title ?? subcategory.label),
          subcategoryId: subcategory.id,
          icon: category.icon,
          description: String(properties.description ?? ''),
          latitudeOffset: 0,
          longitudeOffset: 0,
          latitude: Number(coordinates[1]),
          longitude: Number(coordinates[0]),
        }];
      });

      if (isMounted) {
        setCustomPoints(loadedPoints);
        setSavedPointsLoaded(true);
      }
    }

    void loadSavedPoints().catch((error) => {
      console.warn('BIN: impossibile caricare i punti salvati', error);
      if (isMounted) setSavedPointsLoaded(true);
    });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener(() => {
      setNotificationCenterOpen(true);
    });
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) setNotificationCenterOpen(true);
    }).catch(() => undefined);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let mounted = true;
    let notificationChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;

    async function checkPushPreference(userId: string) {
      if (!mounted || pushPromptShownRef.current) return;
      pushPromptShownRef.current = true;
      try {
        const preference = await getPushPreference(userId);
        if (!mounted) return;
        setPushEnabled(preference?.push_enabled ?? false);
        const { count, error: countError } = await client
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .is('read_at', null);
        if (!countError && mounted) setUnreadNotificationCount(count ?? 0);
        if (notificationChannel) void client.removeChannel(notificationChannel);
        notificationChannel = client
          .channel('bin-notification-badge-' + userId)
          .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: 'user_id=eq.' + userId,
          }, async () => {
            const { count: unreadCount, error: unreadError } = await client
              .from('notifications')
              .select('id', { count: 'exact', head: true })
              .eq('user_id', userId)
              .is('read_at', null);
            if (!unreadError && mounted) setUnreadNotificationCount(unreadCount ?? 0);
          })
          .subscribe();

        if (!isPushRuntimeReady() || preference?.push_prompted_at || preference?.push_enabled) return;
        Alert.alert(
          'Vuoi attivare le notifiche BIN?',
          'Ti avviseremo quando una tua segnalazione viene registrata o verificata e quando la community aggiorna i punti che hai inserito. Puoi cambiare scelta in qualsiasi momento da Impostazioni.',
          [
            {
              text: 'Non ora',
              style: 'cancel',
              onPress: () => {
                void savePushPromptChoice(userId, false).catch((error) => console.warn('BIN: preferenza notifiche non salvata', error));
                setPushEnabled(false);
              },
            },
            {
              text: 'Attiva notifiche',
              onPress: () => {
                void (async () => {
                  setPushBusy(true);
                  try {
                    await enablePushNotifications(userId);
                    if (mounted) setPushEnabled(true);
                  } catch (error) {
                    await savePushPromptChoice(userId, false).catch(() => undefined);
                    if (mounted) {
                      setPushEnabled(false);
                      Alert.alert('Notifiche non attivate', error instanceof Error ? error.message : 'Non è stato possibile attivare le notifiche.');
                    }
                  } finally {
                    if (mounted) setPushBusy(false);
                  }
                })();
              },
            },
          ],
          { cancelable: true },
        );
      } catch (error) {
        console.warn('BIN: impossibile leggere le preferenze notifiche', error);
      }
    }

    void client.auth.getUser().then(({ data, error }) => {
      if (!error && data.user) void checkPushPreference(data.user.id);
    });

    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setTimeout(() => { if (mounted) void checkPushPreference(session.user.id); }, 0);
      } else {
        if (notificationChannel) {
          void client.removeChannel(notificationChannel);
          notificationChannel = null;
        }
        pushPromptShownRef.current = false;
        setPushEnabled(null);
        setUnreadNotificationCount(0);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
      if (notificationChannel) void client.removeChannel(notificationChannel);
    };
  }, []);

  async function handlePushToggle(enabled: boolean) {
    const client = supabase;
    if (!client) return;
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) {
      Alert.alert('Accedi a BIN', 'Per gestire le notifiche devi prima accedere al tuo account BIN.');
      return;
    }
    setPushBusy(true);
    try {
      if (enabled) {
        await enablePushNotifications(user.id);
        setPushEnabled(true);
        Alert.alert('Notifiche attivate', 'Riceverai gli aggiornamenti di BIN anche quando l’app è chiusa.');
      } else {
        await disablePushNotifications(user.id);
        setPushEnabled(false);
      }
    } catch (error) {
      Alert.alert('Impossibile aggiornare le notifiche', error instanceof Error ? error.message : 'Riprova tra poco.');
    } finally {
      setPushBusy(false);
    }
  }

  function centerOnMe() {
    if (!position || !mapRef) return;

    mapRef.animateToRegion({
      latitude: position.latitude,
      longitude: position.longitude,
      latitudeDelta: 0.008,
      longitudeDelta: 0.008,
    }, 500);
  }

  function finishCompassNorthReset() {
    compassResetAnimationRef.current = false;
    compassResetStableFramesRef.current = 0;
    compassDisplayHeadingRef.current = 0;
    setCompassResetting(false);
    compassArrowRotation.setValue(0);
    setCompassHeading(0);
  }

  function trackCompassNorthReset() {
    if (!mapRef || !compassResetAnimationRef.current || compassResetReadPendingRef.current) return;

    compassResetReadPendingRef.current = true;
    mapRef.getCamera()
      .then((camera) => {
        if (!compassResetAnimationRef.current) return;

        const heading = ((camera.heading ?? 0) % 360 + 360) % 360;
        const currentDisplayHeading = compassDisplayHeadingRef.current;
        const shortestDelta = ((heading - currentDisplayHeading + 540) % 360) - 180;
        // A gentle follow keeps the arrow from getting ahead of the visible map rotation.
        const displayedHeading =
          ((currentDisplayHeading + shortestDelta * 0.22) % 360 + 360) % 360;

        compassDisplayHeadingRef.current = displayedHeading;
        compassArrowRotation.setValue(-displayedHeading);
        setCompassHeading(displayedHeading);

        const mapIsNorth = Math.min(heading, 360 - heading) <= 0.5;
        const arrowIsNorth = Math.min(displayedHeading, 360 - displayedHeading) <= 0.8;
        if (mapIsNorth && arrowIsNorth) {
          compassResetStableFramesRef.current += 1;
        } else {
          compassResetStableFramesRef.current = 0;
        }

        if (compassResetStableFramesRef.current >= 2) {
          finishCompassNorthReset();
        }
      })
      .catch(() => {
        // Keep the compass visible if the native camera cannot be read.
      })
      .finally(() => {
        compassResetReadPendingRef.current = false;
        if (compassResetAnimationRef.current) {
          compassSyncFrameRef.current = requestAnimationFrame(trackCompassNorthReset);
        }
      });
  }

  function orientMapNorth() {
    if (!mapRef) return;

    compassResetAnimationRef.current = true;
    compassResetStableFramesRef.current = 0;
    setCompassResetting(true);
    compassArrowRotation.stopAnimation();

    if (compassSyncFrameRef.current !== null) {
      cancelAnimationFrame(compassSyncFrameRef.current);
      compassSyncFrameRef.current = null;
    }

    mapRef.animateCamera({ heading: 0 }, { duration: 500 });
    compassSyncFrameRef.current = requestAnimationFrame(trackCompassNorthReset);
  }

  function syncCompassWithMap(force = false) {
    if (!mapRef || compassResetAnimationRef.current) return;

    if (compassReadPendingRef.current) {
      if (force) compassReadQueuedRef.current = true;
      return;
    }

    const now = Date.now();
    if (!force && now - lastCompassReadAtRef.current < 50) return;

    lastCompassReadAtRef.current = now;
    compassReadPendingRef.current = true;

    mapRef.getCamera()
      .then((camera) => {
        const heading = ((camera.heading ?? 0) % 360 + 360) % 360;
        compassDisplayHeadingRef.current = heading;
        compassArrowRotation.setValue(-heading);
        setCompassHeading((current) =>
          Math.abs(current - heading) < 0.5 ? current : heading
        );
      })
      .catch(() => {
        // Keep the last known compass direction if the native camera is unavailable.
      })
      .finally(() => {
        compassReadPendingRef.current = false;
        if (compassReadQueuedRef.current) {
          compassReadQueuedRef.current = false;
          syncCompassWithMap(true);
        }
      });
  }


  useEffect(() => {
    const targetPointId = typeof moderatorPoint === 'string' ? moderatorPoint : null;
    if (!targetPointId || !supabase) {
      setModeratorAccess(null);
      setModeratorPointHandled(null);
      return;
    }

    let active = true;
    setModeratorAccess('checking');
    setModeratorPointHandled(null);

    void supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      const role = data.user?.app_metadata?.bin_role;
      if (error || (role !== 'admin' && role !== 'moderator')) {
        setModeratorAccess('denied');
        Alert.alert('Accesso riservato', 'Questa funzione è disponibile solo agli account BIN autorizzati come moderatori.');
        return;
      }
      setModeratorAccess('allowed');
    });

    return () => { active = false; };
  }, [moderatorPoint]);

  useEffect(() => {
    const targetPointId = typeof moderatorPoint === 'string' ? moderatorPoint : null;
    if (!targetPointId || moderatorAccess !== 'allowed' || !savedPointsLoaded || moderatorPointHandled === targetPointId) return;

    const target = customPoints.find((point) => point.id === targetPointId);
    if (!target) {
      setModeratorPointHandled(targetPointId);
      Alert.alert('Punto non disponibile', 'Non riesco a trovare questo punto nella mappa BIN. Potrebbe essere stato archiviato o non essere accessibile.');
      return;
    }

    setAppliedSubcategories(null);
    setAppliedDistance('Tutti');
    setSelectedSubcategories([]);
    setSelectedDistance('Tutti');
    setModeratorPointHandled(targetPointId);
    openPointCard(target);
  }, [moderatorPoint, moderatorAccess, savedPointsLoaded, moderatorPointHandled, customPoints]);

  function openPointCard(point: DemoPoint & { latitude: number; longitude: number }) {
    setSelectedPoint(point);
    setFiltersOpen(false);
    setFiltersExpanded(false);
    mapRef?.animateToRegion({
      latitude: point.latitude,
      longitude: point.longitude,
      latitudeDelta: 0.006,
      longitudeDelta: 0.006,
    }, 650);
  }

  function handleMapTap() {
    if (selectingDuplicateOnMap) return;
    if (markerPressRef.current) {
      markerPressRef.current = false;
      return;
    }
    if (filtersOpen) {
      setAppliedSubcategories(selectedSubcategories);
      setAppliedDistance(selectedDistance);
      setFiltersOpen(false);
      setFiltersExpanded(false);
    }
    if (selectedPoint) {
      setSelectedPoint(null);
      setPointSheetExpanded(false);
    }
  }

  function showComingSoon(feature: string) {
    Alert.alert(feature, 'Questa funzione la realizziamo nel prossimo passaggio.');
  }

  function openAddPointFlow() {
    setSelectedPoint(null);
    setNewPointPhotoUri(null);
    setNewPointPosition(null);
    setManualPinActive(false);
    setAddPointStep('location');
  }

  async function chooseCurrentLocationForNewPoint() {
    setGettingAddPointLocation(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Posizione non disponibile',
          'Per usare la tua posizione attuale, autorizza BIN ad accedere alla posizione. Puoi comunque scegliere il punto direttamente sulla mappa.'
        );
        return;
      }

      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const nextRegion = {
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
        latitudeDelta: 0.008,
        longitudeDelta: 0.008,
      };

      setNewPointPosition({
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
        accuracy: current.coords.accuracy,
      });
      setAddPointMapRegion(nextRegion);
      setManualPinActive(false);
      setAddPointLocationMode('gps');
      setAddPointStep('map');
    } catch {
      Alert.alert(
        'Posizione non disponibile',
        'Non siamo riusciti a ottenere la posizione GPS. Puoi scegliere il punto direttamente sulla mappa.'
      );
    } finally {
      setGettingAddPointLocation(false);
    }
  }

  function chooseMapLocationForNewPoint() {
    const startingPoint = position ?? {
      latitude: 45.0703,
      longitude: 7.6869,
    };
    setNewPointPosition(null);
    setManualPinActive(true);
    setAddPointLocationMode('manual');
    setAddPointMapRegion({
      latitude: startingPoint.latitude,
      longitude: startingPoint.longitude,
      latitudeDelta: 0.008,
      longitudeDelta: 0.008,
    });
    setAddPointStep('map');
  }

  function recenterAddPointMapOnMe() {
    if (!position) {
      void chooseCurrentLocationForNewPoint();
      return;
    }
    const nextRegion = {
      latitude: position.latitude,
      longitude: position.longitude,
      latitudeDelta: 0.008,
      longitudeDelta: 0.008,
    };
    setNewPointPosition({
      latitude: position.latitude,
      longitude: position.longitude,
      accuracy: position.accuracy,
    });
    setManualPinActive(false);
    setAddPointMapRegion(nextRegion);
    addPointMapRef.current?.animateToRegion(nextRegion, 500);
  }

  async function openPointCamera() {
    try {
      const skipInfo = await AsyncStorage.getItem('bin_camera_privacy_info_skip_v1');
      if (skipInfo === 'true') {
        await launchPointCamera();
        return;
      }
    } catch {
      // Se la preferenza non è leggibile, mostriamo l'informativa per sicurezza.
    }
    setSkipCameraPrivacyInfo(false);
    setAddPointStep('cameraInfo');
  }

  async function launchPointCamera() {
    setNewPointPhotoUri(null);
    setNewPointPhotoBase64(null);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Accesso alla fotocamera non disponibile',
          'Per scattare la foto, consenti a BIN di usare la fotocamera. Puoi comunque inserire il punto manualmente.',
          [
            { text: 'Inserisci manualmente', onPress: openManualPointEntry },
            ...(permission.canAskAgain ? [{ text: 'Riprova', onPress: () => { void launchPointCamera(); } }] : [{ text: 'Apri impostazioni', onPress: () => { void Linking.openSettings(); } }]),
          ]
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.65,
        exif: false,
        base64: true,
      });

      if (result.canceled) return;
      const photoUri = result.assets?.[0]?.uri;
      if (!photoUri) {
        Alert.alert('Foto non disponibile', 'Non siamo riusciti ad acquisire la foto. Puoi riprovare o inserire il punto manualmente.');
        return;
      }

      setNewPointPhotoUri(photoUri);
      setNewPointPhotoBase64(result.assets?.[0]?.base64 ?? null);
      setNewPointPhotoMimeType(result.assets?.[0]?.mimeType ?? 'image/jpeg');
      setAddPointStep('cameraResult');
    } catch {
      Alert.alert('Fotocamera non disponibile', 'Non è stato possibile aprire la fotocamera. Puoi comunque inserire il punto manualmente.');
    }
  }

  async function continueFromCameraInfo() {
    if (skipCameraPrivacyInfo) {
      try {
        await AsyncStorage.setItem('bin_camera_privacy_info_skip_v1', 'true');
      } catch {
        // Se non è possibile salvare la preferenza, l'informativa verrà mostrata di nuovo.
      }
    }
    await launchPointCamera();
  }

  function requestAiPhotoClassification() {
    if (!newPointPhotoBase64) {
      Alert.alert(
        'Riconoscimento non disponibile',
        'Non è stato possibile preparare la foto per l’analisi. Puoi continuare manualmente senza inviarla.'
      );
      return;
    }
    if (!supabase) {
      Alert.alert(
        'Servizio non disponibile',
        'La connessione al servizio BIN non è configurata. Puoi continuare manualmente.'
      );
      return;
    }

    Alert.alert(
      'Consenso all’invio della foto',
      'Se scegli Continua, la foto verrà inviata temporaneamente a Google Gemini per suggerire categoria, sottocategoria, nome e descrizione del punto. Stiamo usando il piano gratuito: Google può utilizzare i contenuti inviati per migliorare i propri servizi. BIN non salverà la foto nella scheda del punto né la pubblicherà. Puoi rifiutare e inserire tutto manualmente.',
      [
        { text: 'No, continua manualmente', style: 'cancel' },
        {
          text: 'Acconsento e continua',
          onPress: () => { void classifyNewPointPhoto(); },
        },
      ],
      { cancelable: true }
    );
  }

  async function classifyNewPointPhoto() {
    if (!newPointPhotoBase64 || !supabase || aiClassificationLoading) return;
    setAiClassificationLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('bin-photo-classifier', {
        body: {
          imageBase64: newPointPhotoBase64,
          mimeType: newPointPhotoMimeType,
        },
      });

      if (error) {
        throw error;
      }

      if (
        typeof data?.categoryId === 'string' &&
        typeof data?.subcategoryId === 'string'
      ) {
        const category = CATEGORIES.find((item) => item.id === data.categoryId);
        const subcategory = category?.subcategories.find((item) => item.id === data.subcategoryId);
        if (!category || !subcategory) {
          throw new Error('Suggerimento non riconosciuto');
        }
        setNewPointCategory(category.id);
        setNewPointSubcategory(subcategory.id);
        const suggestedTitle = typeof data?.title === 'string' ? data.title.trim().slice(0, 70) : '';
        const suggestedDescription = typeof data?.description === 'string' ? data.description.trim().slice(0, 300) : '';
        if (suggestedTitle) setNewPointName(suggestedTitle);
        if (suggestedDescription) setNewPointDescription(suggestedDescription);
        setNewPointPhotoBase64(null);
        setNewPointPhotoUri(null);
        setAddPointStep('manual');
        Alert.alert(
          data?.uncertain === true ? 'Suggerimento AI da verificare' : 'Bozza AI pronta',
          data?.uncertain === true
            ? `BIN pensa che possa essere: ${category.label} → ${subcategory.label}. È un suggerimento da verificare: controlla categoria, nome e descrizione e correggili se necessario prima di aggiungere il punto.`
            : `BIN suggerisce: ${category.label} → ${subcategory.label}. Ha preparato anche una proposta di nome e descrizione: controlla i campi e modifica tutto ciò che vuoi prima di aggiungere il punto.`
        );
      } else {
        setNewPointPhotoBase64(null);
        setNewPointPhotoUri(null);
        setAddPointStep('manual');
        Alert.alert(
          'Non sono sicuro del riconoscimento',
          'Non abbiamo un suggerimento abbastanza affidabile. Scegli tu categoria e sottocategoria: puoi continuare senza problemi.'
        );
      }
    } catch {
      setNewPointPhotoBase64(null);
      setNewPointPhotoUri(null);
      setAddPointStep('manual');
      Alert.alert(
        'Riconoscimento temporaneamente non disponibile',
        'Il servizio AI non ha potuto analizzare la foto. Nessun problema: puoi scegliere categoria e sottocategoria manualmente.'
      );
    } finally {
      setAiClassificationLoading(false);
    }
  }

  function openManualPointEntry() {
    setNewPointPhotoUri(null);
    setNewPointPhotoBase64(null);
    setNewPointCategory(null);
    setNewPointSubcategory(null);
    setNewPointName('');
    setNewPointDescription('');
    setAddPointStep('manual');
  }

  async function publishManualPoint() {
    if (!newPointPosition || !newPointCategory || !newPointSubcategory) {
      Alert.alert('Informazioni mancanti', 'Seleziona una categoria e una sottocategoria prima di continuare.');
      return;
    }
    if (!supabase) {
      Alert.alert('Servizio non disponibile', 'Non è possibile collegarsi al database BIN. Riprova tra poco.');
      return;
    }
    if (savingPoint) return;

    const category = CATEGORIES.find((item) => item.id === newPointCategory);
    const subcategory = category?.subcategories.find((item) => item.id === newPointSubcategory);
    if (!category || !subcategory) return;

    setSavingPoint(true);
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;

      if (!userData.user) {
        Alert.alert(
          'Accedi per pubblicare',
          'Per salvare un nuovo punto nella mappa condivisa devi accedere al tuo account BIN.',
          [
            { text: 'Annulla', style: 'cancel' },
            { text: 'Accedi', onPress: () => setAccountModalOpen(true) },
          ]
        );
        return;
      }

      const { data: subcategoryRecord, error: subcategoryError } = await supabase
        .from('subcategories')
        .select('id')
        .eq('category_id', category.id)
        .eq('slug', subcategory.id)
        .single();

      if (subcategoryError) throw subcategoryError;

      const title = newPointName.trim() || subcategory.label;
      const description = newPointDescription.trim() || `${subcategory.label}. Informazioni non ancora verificate.`;

      const { data: savedPoint, error: insertError } = await supabase
        .from('points')
        .insert({
          category_id: category.id,
          subcategory_id: subcategoryRecord.id,
          title,
          description,
          location: `POINT(${newPointPosition.longitude} ${newPointPosition.latitude})`,
          location_accuracy_m: newPointPosition.accuracy,
          presence_status: 'pending_confirmation',
          operational_status: 'unknown',
          record_status: 'active',
          presence_confirmations_count: 0,
          created_by: userData.user.id,
        })
        .select('id')
        .single();

      if (insertError) throw insertError;

      const createdPoint = {
        id: savedPoint.id,
        categoryId: category.id,
        title,
        subcategoryId: subcategory.id,
        icon: category.icon,
        description,
        latitudeOffset: 0,
        longitudeOffset: 0,
        latitude: newPointPosition.latitude,
        longitude: newPointPosition.longitude,
      };

      setCustomPoints((current) => [...current, createdPoint]);
      setAppliedSubcategories(null);
      setAppliedDistance('Tutti');
      openPointCard(createdPoint);
      setAddPointStep('closed');
      Alert.alert('Punto salvato!', 'Il punto è stato registrato nel database BIN e rimane sulla mappa anche dopo aver chiuso l’app. Il suo stato iniziale è “Da verificare”.');
    } catch (error) {
      Alert.alert(
        'Salvataggio non riuscito',
        error instanceof Error ? error.message : 'Non è stato possibile salvare il punto. Riprova.'
      );
    } finally {
      setSavingPoint(false);
    }
  }

  function confirmNewPointLocation() {
    const distanceFromGps = newPointPosition
      ? distanceBetweenMeters(
          newPointPosition.latitude,
          newPointPosition.longitude,
          addPointMapRegion.latitude,
          addPointMapRegion.longitude
        )
      : null;

    setNewPointPosition({
      latitude: addPointMapRegion.latitude,
      longitude: addPointMapRegion.longitude,
      accuracy: distanceFromGps !== null && distanceFromGps <= 5
        ? newPointPosition?.accuracy ?? null
        : null,
    });
    setAddPointStep('method');
  }

  async function openNavigationApp(app: 'apple' | 'google' | 'waze', destination: string) {
    const nativeUrl = app === 'apple'
      ? `maps://?daddr=${destination}&dirflg=d`
      : app === 'google'
        ? `comgooglemaps://?daddr=${destination}&directionsmode=driving`
        : `waze://?ll=${destination}&navigate=yes`;
    const fallbackUrl = app === 'apple'
      ? `https://maps.apple.com/?daddr=${destination}`
      : app === 'google'
        ? `https://www.google.com/maps/dir/?api=1&destination=${destination}`
        : `https://waze.com/ul?ll=${destination}&navigate=yes`;

    try {
      await Linking.openURL(nativeUrl);
    } catch {
      try {
        await Linking.openURL(fallbackUrl);
      } catch {
        Alert.alert('Navigazione non disponibile', 'Non è stato possibile aprire un’app di navigazione su questo dispositivo.');
      }
    }
  }

  function openPointDirections() {
    if (!selectedPoint) return;

    const destination = `${selectedPoint.latitude},${selectedPoint.longitude}`;
    const options = Platform.OS === 'ios'
      ? [
          { text: 'Mappe', onPress: () => { void openNavigationApp('apple', destination); } },
          { text: 'Google Maps', onPress: () => { void openNavigationApp('google', destination); } },
          { text: 'Waze', onPress: () => { void openNavigationApp('waze', destination); } },
          { text: 'Annulla', style: 'cancel' as const },
        ]
      : [
          { text: 'Google Maps', onPress: () => { void openNavigationApp('google', destination); } },
          { text: 'Waze', onPress: () => { void openNavigationApp('waze', destination); } },
          { text: 'Annulla', style: 'cancel' as const },
        ];

    Alert.alert('Come vuoi arrivare?', 'Scegli l’app di navigazione.', options);
  }

  async function submitPointReport() {
    if (!selectedPoint) return;
    const client = supabase;
    if (!client) {
      Alert.alert('Servizio non disponibile', 'Non è possibile collegarsi al database BIN. Riprova tra poco.');
      return;
    }
    const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    if (!isUuid(selectedPoint.id)) {
      Alert.alert(
        'Punto dimostrativo',
        'Le segnalazioni sono disponibili sui punti reali pubblicati su BIN. Questo elemento è ancora dimostrativo.',
        [{ text: 'OK', onPress: () => setReportModalOpen(false) }],
      );
      return;
    }
    if (selectedReportType === 'È un duplicato?' && !selectedDuplicatePointId) {
      Alert.alert('Seleziona il punto', 'Indica quale altro BIN ritieni duplicato.');
      return;
    }
    if (selectedReportType === 'È un duplicato?' && (!isUuid(selectedDuplicatePointId ?? '') || selectedDuplicatePointId === selectedPoint.id)) {
      Alert.alert('Punto non valido', 'Seleziona un altro punto reale della mappa.');
      return;
    }

    try {
      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!user) {
        Alert.alert('Accedi per contribuire', 'Per inviare una segnalazione devi accedere al tuo account BIN.', [
          { text: 'Annulla', style: 'cancel' },
          { text: 'Accedi', onPress: () => setAccountModalOpen(true) },
        ]);
        return;
      }

      const details = reportDetails.trim();
      if (selectedReportType === 'È un duplicato?') {
        const { data: insertedReport, error } = await client
          .from('duplicate_reports')
          .insert({
            point_id: selectedPoint.id,
            suspected_duplicate_point_id: selectedDuplicatePointId,
            reporter_id: user.id,
            explanation: details || null,
          })
          .select('id')
          .single();
        if (error) throw error;
        if (!insertedReport?.id) throw new Error('Il database non ha confermato il salvataggio della segnalazione.');
      } else {
        const contributionType = selectedReportType === 'Informazioni errate'
          ? 'information_correction'
          : selectedReportType === 'Non funziona' || selectedReportType === 'È danneggiato'
            ? 'status_update'
            : 'other';
        const proposedStatus = selectedReportType === 'Non funziona'
          ? 'unavailable'
          : selectedReportType === 'È danneggiato'
            ? 'limited'
            : null;
        const { data: insertedContribution, error } = await client
          .from('point_contributions')
          .insert({
            point_id: selectedPoint.id,
            user_id: user.id,
            contribution_type: contributionType,
            proposed_operational_status: proposedStatus,
            details: { report_type: selectedReportType, message: details },
          })
          .select('id')
          .single();
        if (error) throw error;
        if (!insertedContribution?.id) throw new Error('Il database non ha confermato il salvataggio del contributo.');
      }

      const relatedPoint = customPoints.find((point) => point.id === selectedDuplicatePointId);
      const displayDetails = [
        details,
        selectedReportType === 'È un duplicato?' && relatedPoint ? `Indicato come duplicato di: ${relatedPoint.title}` : '',
      ].filter(Boolean).join(' · ');
      setPointReports((current) => [
        { pointId: selectedPoint.id, type: selectedReportType, details: displayDetails, createdAt: Date.now(), ...(selectedReportType === 'È un duplicato?' && selectedDuplicatePointId ? { relatedPointId: selectedDuplicatePointId } : {}) },
        ...current,
      ]);
      setSelectedReportType('Non funziona');
      setSelectedDuplicatePointId(null);
      setReportDetails('');
      setReportSuccessMessage(
        selectedReportType === 'È un duplicato?'
          ? 'Grazie! La segnalazione è stata salvata e sarà sottoposta a verifica. Nessuno dei due punti viene eliminato automaticamente.'
          : 'Grazie! La segnalazione è stata salvata nel tuo account e aggiunta alla coda di verifica. Il punto non viene modificato automaticamente.',
      );
    } catch (error) {
      Alert.alert('Invio non riuscito', error instanceof Error ? error.message : 'Non è stato possibile salvare la segnalazione. Riprova.');
    }
  }

  function toggleCategory(categoryId: string) {
    const category = CATEGORIES.find((item) => item.id === categoryId);
    if (!category) return;

    const categoryIds = category.subcategories.map((item) => item.id);
    const allSelected = categoryIds.every((id) => selectedSubcategories.includes(id));

    setSelectedSubcategories((current) =>
      allSelected
        ? current.filter((id) => !categoryIds.includes(id))
        : Array.from(new Set([...current, ...categoryIds]))
    );
  }

  function toggleSubcategory(subcategoryId: string) {
    setSelectedSubcategories((current) =>
      current.includes(subcategoryId)
        ? current.filter((id) => id !== subcategoryId)
        : [...current, subcategoryId]
    );
  }

  function selectAllCategories() {
    setSelectedSubcategories(ALL_SUBCATEGORY_IDS);
  }

  function clearCategories() {
    setSelectedSubcategories([]);
  }

  function resetFilters() {
    setSelectedSubcategories([]);
    setSelectedDistance('Tutti');
    setExpandedCategory(null);
  }

  function applyFilters() {
    setAppliedSubcategories(selectedSubcategories);
    setAppliedDistance(selectedDistance);
    setFiltersOpen(false);
    setFiltersExpanded(false);
  }

  const demoPoints = position    ? [
        ...DEMO_POINTS.map((point) => ({
          ...point,
          latitude: position.latitude + point.latitudeOffset,
          longitude: position.longitude + point.longitudeOffset,
        })),
        ...customPoints,
      ]
    : customPoints;

  const visibleDemoPoints = position
    ? demoPoints.filter((point) =>
        (!appliedSubcategories || appliedSubcategories.length === 0 ||
          appliedSubcategories.includes(point.subcategoryId)) &&
        distanceBetweenMeters(position.latitude, position.longitude, point.latitude, point.longitude) <=
          distanceLimitMeters(appliedDistance)
      )
    : [];

  const mapPoints = selectingDuplicateOnMap
    ? demoPoints
    : binAiHighlightedPointIds !== null
      ? demoPoints.filter((point) => binAiHighlightedPointIds.includes(point.id))
      : visibleDemoPoints;

  const filterPanelHeight = filtersExpanded
    ? Math.min(height * 0.72, 620)
    : Math.min(height * 0.46, 390);

  return (
    <View style={styles.container}>
      {position ? (
        <MapView
          ref={setMapRef}
          style={styles.map}
          mapType={Platform.OS === 'android' ? 'none' : 'standard'}
          initialRegion={{
            latitude: position.latitude,
            longitude: position.longitude,
            latitudeDelta: 0.008,
            longitudeDelta: 0.008,
          }}
          showsUserLocation={true}
          maxZoomLevel={18}
          showsMyLocationButton={false}
          showsCompass={false}
          onPress={handleMapTap}
          onRegionChange={() => syncCompassWithMap()}
          onRegionChangeComplete={() => syncCompassWithMap(true)}
        >
          <UrlTile
            urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maximumZ={19}
            tileSize={256}
            shouldReplaceMapContent={Platform.OS === 'ios'}
          />
          {mapPoints.map((point) => (
            <Marker
              key={point.subcategoryId === 'dae' ? `${point.id}-aed-sign-v2` : point.id}
              coordinate={{ latitude: point.latitude, longitude: point.longitude }}
              anchor={{ x: 0.5, y: 1 }}
              onPress={() => {
                markerPressRef.current = true;
                if (selectingDuplicateOnMap) {
                  if (point.id === selectedPoint?.id) {
                    Alert.alert('Seleziona un altro BIN', 'Il punto che stai segnalando non può essere indicato come proprio duplicato.');
                  } else {
                    setSelectedDuplicatePointId(point.id);
                    setSelectingDuplicateOnMap(false);
                    setReportModalOpen(true);
                  }
                } else {
                  openPointCard(point);
                }
                setTimeout(() => {
                  markerPressRef.current = false;
                }, 250);
              }}
              tracksViewChanges
            >
              <MapPin subcategoryId={point.subcategoryId} />
            </Marker>
          ))}
        </MapView>
      ) : (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color="#204B3A" />
          <Text style={styles.loadingText}>
            {permissionDenied
              ? 'Autorizza BIN ad accedere alla posizione'
              : 'Sto cercando la tua posizione GPS...'}
          </Text>
        </View>
      )}

      {position && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 8, bottom: 8, zIndex: 5, backgroundColor: 'rgba(255,255,255,0.88)', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 5 }}>
          <Text style={{ color: '#3F5145', fontSize: 9 }}>© OpenStreetMap contributors</Text>
        </View>
      )}

      {selectingDuplicateOnMap && (
        <View style={{ position: 'absolute', top: 92, left: 20, right: 20, zIndex: 30, backgroundColor: '#204B3A', borderRadius: 16, padding: 14, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, elevation: 8 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700', textAlign: 'center' }}>Seleziona sulla mappa il BIN duplicato</Text>
          <Text style={{ color: '#E4EEE8', fontSize: 12, textAlign: 'center', marginTop: 4 }}>Tocca un altro pin per collegarlo alla segnalazione.</Text>
          <TouchableOpacity onPress={() => { setSelectingDuplicateOnMap(false); setReportModalOpen(true); }} style={{ alignSelf: 'center', marginTop: 9, paddingVertical: 5, paddingHorizontal: 12 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>Annulla selezione</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.header}>
        <Text style={styles.logo}>BIN.</Text>
        <Text style={styles.subtitle}>La mappa intorno a te</Text>
      </View>

      <TouchableOpacity
        style={{ position: 'absolute', top: 112, right: 18, zIndex: 20, width: 54, height: 58, borderRadius: 18, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.13, shadowRadius: 5, borderWidth: 1, borderColor: '#E5ECE5' }}
        onPress={() => setBinAiOpen(true)}
        activeOpacity={0.8}
        accessibilityLabel="Apri BIN AI"
      >
        <BinAiMascot width={42} height={52} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.settingsButton}
        onPress={() => setSettingsModalOpen(true)}
        activeOpacity={0.75}
        accessibilityLabel="Impostazioni"
      >
        <Svg width={25} height={25} viewBox="0 0 24 24">
          <G transform="translate(0 0)">
            <Path
              d="M9.6 2.2h4.8l.55 3.05c.72.2 1.38.5 1.98.87l2.83-1.1 2.4 4.16-2.3 1.94c.1.6.1 1.22 0 1.82l2.3 1.94-2.4 4.16-2.83-1.1c-.6.37-1.26.67-1.98.87l-.55 3.05H9.6l-.55-3.05a8.1 8.1 0 0 1-1.98-.87l-2.83 1.1-2.4-4.16 2.3-1.94a7.2 7.2 0 0 1 0-1.82l-2.3-1.94 2.4-4.16 2.83 1.1c.6-.37 1.26-.67 1.98-.87L9.6 2.2Z"
              fill="#315641"
            />
            <Circle cx={12} cy={12} r={3.15} fill="#FFFFFF" />
          </G>
        </Svg>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.settingsButton, { right: 134 }]}
        onPress={() => setNotificationCenterOpen(true)}
        activeOpacity={0.75}
        accessibilityLabel="Notifiche"
      >
        <Svg width={25} height={25} viewBox="0 0 24 24">
          <Path d="M12 22a2.1 2.1 0 0 0 2.1-2.1H9.9A2.1 2.1 0 0 0 12 22Zm6-5.1V11a6 6 0 0 0-5-5.91V4a1 1 0 0 0-2 0v1.09A6 6 0 0 0 6 11v5.9l-2 2V20h16v-1.1l-2-2Z" fill="#315641" />
        </Svg>
        {unreadNotificationCount > 0 ? (
          <View style={styles.notificationBadge}>
            <Text style={styles.notificationBadgeText}>{unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}</Text>
          </View>
        ) : null}
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.settingsButton, { right: 76 }]}
        onPress={() => setAccountModalOpen(true)}
        activeOpacity={0.75}
        accessibilityLabel="Account BIN"
      >
        <Svg width={25} height={25} viewBox="0 0 24 24">
          <Path
            d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5Z"
            fill="#204B3A"
          />
        </Svg>
      </TouchableOpacity>

      <SettingsModal
        visible={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        onAccountPress={() => setAccountModalOpen(true)}
        onActivityPress={() => setMyActivityModalOpen(true)}
        pushEnabled={pushEnabled}
        pushReady={isPushRuntimeReady()}
        pushBusy={pushBusy}
        onPushToggle={handlePushToggle}
      />
      <BinAiAssistantModal
        visible={binAiOpen}
        contextPoint={binAiContextPoint}
        onReturnToReport={() => { setBinAiOpen(false); setReportModalOpen(true); }}
        onClose={() => { setBinAiHighlightedPointIds(null); setBinAiContextPoint(null); setBinAiOpen(false); }}
        onResultsChange={(pointIds, matchingPoints = []) => {
          setBinAiHighlightedPointIds(pointIds);
          if (pointIds === null) return;
          const pointsToMerge = matchingPoints.flatMap((point) => {
            const category = CATEGORIES.find((item) => item.id === point.categoryId);
            const subcategory = category?.subcategories.find((item) => item.id === point.subcategoryId);
            if (!category || !subcategory) return [];
            return [{
              id: point.id,
              categoryId: category.id,
              title: point.title,
              subcategoryId: point.subcategoryId,
              icon: category.icon,
              description: point.description,
              latitudeOffset: 0,
              longitudeOffset: 0,
              latitude: point.latitude,
              longitude: point.longitude,
            }];
          });
          if (pointsToMerge.length) {
            setCustomPoints((current) => {
              const merged = new Map(current.map((point) => [point.id, point]));
              pointsToMerge.forEach((point) => merged.set(point.id, point));
              return [...merged.values()];
            });
          }
          if (matchingPoints.length === 1) {
            mapRef?.animateToRegion({ latitude: matchingPoints[0].latitude, longitude: matchingPoints[0].longitude, latitudeDelta: 0.012, longitudeDelta: 0.012 }, 650);
          } else if (matchingPoints.length > 1) {
            mapRef?.fitToCoordinates(matchingPoints.map((point) => ({ latitude: point.latitude, longitude: point.longitude })), { edgePadding: { top: 150, right: 70, bottom: 190, left: 70 }, animated: true });
          }
        }}
        points={demoPoints}
        position={position ? { latitude: position.latitude, longitude: position.longitude } : null}
        onOpenPoint={(point) => {
          const selected = demoPoints.find((item) => item.id === point.id);
          if (selected) openPointCard(selected);
        }}
        onAddPoint={() => { setBinAiHighlightedPointIds(null); setBinAiOpen(false); openAddPointFlow(); }}
      />
      <NotificationCenterModal
        visible={notificationCenterOpen}
        onClose={() => setNotificationCenterOpen(false)}
        onUnreadCountChange={setUnreadNotificationCount}
        onOpenPoint={(pointId) => {
          const point = customPoints.find((item) => item.id === pointId);
          if (!point) {
            Alert.alert('Punto non disponibile', 'Questo punto non è al momento presente nella mappa caricata.');
            return;
          }
          openPointCard(point);
          setPointSheetExpanded(false);
        }}
      />
      <MyActivityModal
        visible={myActivityModalOpen}
        onClose={() => setMyActivityModalOpen(false)}
        onOpenPoint={(pointId) => {
          const point = customPoints.find((item) => item.id === pointId);
          if (!point) {
            Alert.alert('Punto non disponibile', 'Questo punto non è al momento presente nella mappa caricata.');
            return;
          }
          setMyActivityModalOpen(false);
          openPointCard(point);
          setPointSheetExpanded(false);
        }}
      />

      <AuthModal
        visible={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
      />

      {position && !selectedPoint && !filtersOpen && (compassResetting || Math.min(compassHeading, 360 - compassHeading) > 2) && (
        <TouchableOpacity
          style={[
            styles.northButton,
            isCompactIphone && styles.northButtonIphone,
          ]}
          onPress={orientMapNorth}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Riorienta la mappa verso nord"
        >
          <Animated.View
            style={{
              transform: [{
                rotate: compassArrowRotation.interpolate({
                  inputRange: [-360, 0],
                  outputRange: ['-360deg', '0deg'],
                  extrapolate: 'clamp',
                }),
              }],
            }}
          >
            <Svg width={28} height={28} viewBox="0 0 24 24">
              <Path
                d="M12 1.5 L16.4 15 L12 22.5 L7.6 15 Z"
                fill="#FFFFFF"
                stroke="#65766A"
                strokeWidth={0.75}
                strokeLinejoin="round"
              />
              <Path d="M12 1.5 L16.4 15 L12 12.7 L7.6 15 Z" fill="#D94343" />
              <Path d="M7.6 15 L12 12.7 L16.4 15 L12 22.5 Z" fill="#FFFFFF" />
            </Svg>
          </Animated.View>
        </TouchableOpacity>
      )}

      {filtersOpen && (
        <View
          style={[
            styles.filterPanel,
            {
              height: filterPanelHeight,
              bottom: isCompactIphone ? 180 : 96,
            },
          ]}
        >
          <TouchableOpacity
            style={styles.expandButton}
            onPress={() => setFiltersExpanded((expanded) => !expanded)}
            activeOpacity={0.7}
            accessibilityLabel={filtersExpanded ? 'Riduci pannello' : 'Espandi pannello'}
            accessibilityRole="button"
          >
            <Text
              style={[
                styles.expandButtonText,
                filtersExpanded && styles.expandButtonTextDown,
              ]}
            >
              ⌃
            </Text>
          </TouchableOpacity>
          <View style={styles.panelHeader}>
            <View>
              <Text style={styles.panelTitle}>Filtra la mappa</Text>
              <Text style={styles.panelSubtitle}>Scegli cosa vuoi vedere intorno a te</Text>
            </View>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => {
                setFiltersOpen(false);
                setFiltersExpanded(false);
              }}
              activeOpacity={0.7}
              accessibilityLabel="Chiudi filtri"
            >
              <Text style={styles.closeButtonText}>×</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.filterScroll}
            contentContainerStyle={styles.filterScrollContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Categorie</Text>
              <View style={styles.quickActions}>
                <TouchableOpacity onPress={selectAllCategories} activeOpacity={0.7}>
                  <Text style={styles.quickActionText}>Tutte</Text>
                </TouchableOpacity>
                <Text style={styles.quickActionSeparator}>·</Text>
                <TouchableOpacity onPress={clearCategories} activeOpacity={0.7}>
                  <Text style={styles.quickActionText}>Nessuna</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.categoryList}>
              {CATEGORIES.map((category) => {
                const selectedCount = category.subcategories.filter((item) =>
                  selectedSubcategories.includes(item.id)
                ).length;
                const allSelected = selectedCount === category.subcategories.length;
                const partiallySelected = selectedCount > 0 && !allSelected;
                const expanded = expandedCategory === category.id;

                return (
                  <View key={category.id} style={styles.categoryAccordion}>
                    <View style={styles.categoryHeaderRow}>
                      <TouchableOpacity
                        style={styles.categoryHeaderButton}
                        onPress={() => toggleCategory(category.id)}
                        activeOpacity={0.75}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: allSelected }}
                      >
                        <CategoryFilterIcon categoryId={category.id} />
                        <Text
                          style={[
                            styles.categoryLabel,
                            (allSelected || partiallySelected) && styles.categoryLabelSelected,
                          ]}
                        >
                          {category.label}
                        </Text>
                        <Text style={styles.categoryCount}>
                          {selectedCount}/{category.subcategories.length}
                        </Text>
                        <View
                          style={[
                            styles.selectionMark,
                            allSelected && styles.selectionMarkSelected,
                            partiallySelected && styles.selectionMarkPartial,
                          ]}
                        >
                          {allSelected && <Text style={styles.selectionCheck}>✓</Text>}
                          {partiallySelected && <View style={styles.selectionPartialLine} />}
                        </View>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.categoryExpandButton}
                        onPress={() =>
                          setExpandedCategory(expanded ? null : category.id)
                        }
                        activeOpacity={0.7}
                        accessibilityLabel={expanded ? 'Nascondi sottocategorie' : 'Mostra sottocategorie'}
                        accessibilityState={{ expanded }}
                      >
                        <Text
                          style={[
                            styles.categoryExpandText,
                            expanded && styles.categoryExpandTextUp,
                          ]}
                        >
                          ⌄
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {expanded && (
                      <View style={styles.subcategoryList}>
                        {category.subcategories.map((subcategory) => {
                          const selected = selectedSubcategories.includes(subcategory.id);
                          return (
                            <TouchableOpacity
                              key={subcategory.id}
                              style={[
                                styles.subcategoryOption,
                                selected && styles.subcategoryOptionSelected,
                              ]}
                              onPress={() => toggleSubcategory(subcategory.id)}
                              activeOpacity={0.75}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: selected }}
                            >
                              <Text
                                style={[
                                  styles.subcategoryLabel,
                                  selected && styles.subcategoryLabelSelected,
                                ]}
                              >
                                {subcategory.label}
                              </Text>
                              <View
                                style={[
                                  styles.subcategoryMark,
                                  selected && styles.subcategoryMarkSelected,
                                ]}
                              >
                                {selected && <Text style={styles.subcategoryCheck}>✓</Text>}
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>

            <View style={styles.distanceHeading}>
              <Text style={styles.sectionTitle}>Distanza</Text>
              <Text style={styles.distanceValue}>{selectedDistance}</Text>
            </View>
            <View style={styles.distanceOptions}>
              {DISTANCES.map((distance) => {
                const selected = selectedDistance === distance;
                return (
                  <TouchableOpacity
                    key={distance}
                    style={[
                      styles.distanceOption,
                      selected && styles.distanceOptionSelected,
                    ]}
                    onPress={() => setSelectedDistance(distance)}
                    activeOpacity={0.75}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.distanceLabel,
                        selected && styles.distanceLabelSelected,
                      ]}
                    >
                      {distance}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.panelFooter}>
            <Text style={styles.selectionSummary}>
              {CATEGORIES.filter((category) =>
                category.subcategories.some((item) => selectedSubcategories.includes(item.id))
              ).length} categorie · {selectedSubcategories.length} sottocategorie selezionate
            </Text>
            <View style={styles.filterFooterButtons}>
              <TouchableOpacity
                style={styles.resetButton}
                onPress={resetFilters}
                activeOpacity={0.75}
                accessibilityRole="button"
              >
                <Text style={styles.resetButtonText}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.applyButton, styles.applyButtonFlex]}
                onPress={applyFilters}
                activeOpacity={0.85}
                accessibilityRole="button"
              >
                <Text style={styles.applyButtonText}>Applica filtri</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.tapHint}>Puoi anche toccare la mappa per applicarli</Text>
          </View>

        </View>
      )}

      {selectedPoint && (
        <Animated.View
          collapsable={false}
          style={[
            styles.pointSheet,
            {
              height: height * 0.78,
              opacity: 1,
              transform: [{ translateY: sheetTranslateY }],
            },
          ]}
        >
          <View
            style={styles.sheetHandleArea}
            {...sheetPanResponder.panHandlers}
            accessible
            accessibilityRole="button"
            accessibilityLabel={pointSheetExpanded ? 'Trascina verso il basso per ridurre la scheda' : 'Trascina verso l’alto per espandere la scheda'}
            accessibilityState={{ expanded: pointSheetExpanded }}
          >
            <View style={styles.sheetHandle} />
          </View>

          <ScrollView
            style={styles.pointSheetScroll}
            contentContainerStyle={styles.pointSheetContent}
            showsVerticalScrollIndicator={false}
            removeClippedSubviews={false}
          >
            <View style={styles.pointSheetHeader}>
              <View style={styles.pointSheetTitleGroup}>
                <View style={styles.pointCardCopy}>
                  <Text style={styles.pointCardTitle}>{selectedPoint.title}</Text>
                  <Text style={styles.pointCardCategory}>
                    {CATEGORIES.flatMap((category) => category.subcategories)
                      .find((subcategory) => subcategory.id === selectedPoint.subcategoryId)?.label}
                  </Text>
                  {position && (
                    <View style={{ alignSelf: 'flex-start', marginTop: 7, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: '#EAF2EB' }}>
                      <Text style={{ color: '#315641', fontSize: 12, fontWeight: '700' }}>
                        A {formatDistanceLabel(distanceBetweenMeters(position.latitude, position.longitude, selectedPoint.latitude, selectedPoint.longitude))} da te
                      </Text>
                    </View>
                  )}
                </View>
              </View>
              <TouchableOpacity activeOpacity={1}
                style={styles.pointCardClose}
                onPress={() => {
                  setSelectedPoint(null);
                  setPointSheetExpanded(false);
                }}
                accessibilityLabel="Chiudi scheda punto"
              >
                <Text style={styles.pointCardCloseText}>×</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.pointQuickActions}>
              <TouchableWithoutFeedback onPress={openPointDirections}>
                <View collapsable={false} style={styles.pointQuickAction}>
                <Text style={styles.pointQuickActionIcon}>➤</Text>
                <Text style={styles.pointQuickActionLabel}>Indicazioni</Text>
              </View>
              </TouchableWithoutFeedback>
              <TouchableOpacity
                style={styles.pointQuickAction}
                onPress={() => {
                  setSelectedDuplicatePointId(null);
                  setReportModalOpen(true);
                }}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Contribuisci al punto"
              >
                <Text style={styles.pointQuickActionIcon}>⚑</Text>
                <Text style={styles.pointQuickActionLabel}>Contribuisci</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.pointInfoSection}>
              <Text style={styles.pointSectionTitle}>Informazioni</Text>
              <Text style={styles.pointCardDescription}>{selectedPoint.description}</Text>
              <View style={styles.pointDataNotice}>
                <View style={styles.demoDot} />
                <Text style={styles.demoNotice}>Punto dimostrativo · posizione e informazioni non reali</Text>
              </View>
              {pointReports.filter((report) => report.pointId === selectedPoint.id || report.relatedPointId === selectedPoint.id).length > 0 && (
                <View style={styles.reportHistory}>
                  <Text style={styles.reportHistoryTitle}>Ultime segnalazioni</Text>
                  {pointReports
                    .filter((report) => report.pointId === selectedPoint.id || report.relatedPointId === selectedPoint.id)
                    .sort((a, b) => b.createdAt - a.createdAt)
                    .slice(0, 3)
                    .map((report, index) => {
                      const ageInDays = (Date.now() - report.createdAt) / (1000 * 60 * 60 * 24);
                      const freshnessLabel = ageInDays >= 40
                        ? 'Segnalazione non recente'
                        : ageInDays >= 20
                          ? 'Da riconfermare'
                          : 'Segnalazione recente';
                      return (
                        <View key={`${report.createdAt}-preview-${index}`} style={styles.reportHistoryItem}>
                          <Text style={styles.reportHistoryType}>{report.type}</Text>
                          <Text style={styles.reportFreshness}>{freshnessLabel}</Text>
                          {report.details ? <Text style={styles.reportHistoryDetails}>{report.details}</Text> : null}
                          <Text style={styles.reportHistoryDate}>{new Date(report.createdAt).toLocaleString('it-IT')}</Text>
                        </View>
                      );
                    })}
                </View>
              )}
            </View>

            <View style={styles.pointFeatureGrid}>
              <TouchableWithoutFeedback onPress={() => setUpdatesModalOpen(true)}>
                <View collapsable={false} style={styles.pointFeatureItem}>
                <Text style={styles.pointFeatureIcon}>↻</Text>
                <View style={styles.pointFeatureCopy}>
                  <Text style={styles.pointFeatureTitle}>Aggiornamenti</Text>
                  <Text style={styles.pointFeatureSubtitle}>Verifiche e cronologia del punto</Text>
                </View>
                <Text style={styles.pointFeatureChevron}>›</Text>
                </View>
              </TouchableWithoutFeedback>
              <TouchableWithoutFeedback onPress={() => showComingSoon('Altre informazioni')}>
                <View collapsable={false} style={styles.pointFeatureItem}>
                <Text style={styles.pointFeatureIcon}>ⓘ</Text>
                <View style={styles.pointFeatureCopy}>
                  <Text style={styles.pointFeatureTitle}>Altre informazioni</Text>
                  <Text style={styles.pointFeatureSubtitle}>Dettagli e caratteristiche</Text>
                </View>
                <Text style={styles.pointFeatureChevron}>›</Text>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </ScrollView>
        </Animated.View>
      )}

      <Modal
        visible={updatesModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setUpdatesModalOpen(false)}
      >
        <View style={styles.reportModalBackdrop}>
          <View style={styles.reportModalCard}>
            <Text style={styles.reportModalTitle}>Aggiornamenti</Text>
            <Text style={styles.reportModalSubtitle}>{selectedPoint?.title}</Text>
            <ScrollView style={styles.reportModalScroll} contentContainerStyle={styles.reportModalScrollContent}>
              <Text style={styles.reportPrivacyNote}>
                Cronologia delle attività registrate per questo punto. Le segnalazioni degli utenti non significano automaticamente che sia stato effettuato un intervento.
              </Text>
              {pointReports.filter((report) => report.pointId === selectedPoint?.id || report.relatedPointId === selectedPoint?.id).length === 0 ? (
                <Text style={[styles.pointCardDescription, { marginTop: 16 }]}>
                  Non ci sono ancora aggiornamenti per questo punto.
                </Text>
              ) : (
                <View style={styles.reportHistory}>
                  <Text style={styles.reportHistoryTitle}>Segnalazioni della community</Text>
                  {pointReports
                    .filter((report) => report.pointId === selectedPoint?.id || report.relatedPointId === selectedPoint?.id)
                    .sort((a, b) => b.createdAt - a.createdAt)
                    .map((report, index) => {
                      const ageInDays = (Date.now() - report.createdAt) / (1000 * 60 * 60 * 24);
                      const freshnessLabel = ageInDays >= 40
                        ? 'Segnalazione non recente'
                        : ageInDays >= 20
                          ? 'Da riconfermare'
                          : 'Segnalazione recente';
                      return (
                        <View key={`${report.createdAt}-${index}`} style={styles.reportHistoryItem}>
                          <Text style={styles.reportHistoryType}>{report.type}</Text>
                          <Text style={styles.reportFreshness}>{freshnessLabel}</Text>
                          {report.details ? <Text style={styles.reportHistoryDetails}>{report.details}</Text> : null}
                          <Text style={styles.reportHistoryDate}>{new Date(report.createdAt).toLocaleString('it-IT')}</Text>
                        </View>
                      );
                    })}
                </View>
              )}
            </ScrollView>
            <View style={styles.reportModalActions}>
              <TouchableOpacity style={styles.reportCancelButton} onPress={() => setUpdatesModalOpen(false)}>
                <Text style={styles.reportCancelText}>Chiudi</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={reportModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setReportSuccessMessage(null);
          setReportModalOpen(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.reportKeyboardAvoiding}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
        >
          <View style={styles.reportModalBackdrop}>
            <View style={styles.reportModalCard}>
{reportSuccessMessage ? (
                <>
                  <Text style={styles.reportModalTitle}>Segnalazione registrata</Text>
                  <Text style={[styles.reportModalSubtitle, { lineHeight: 20 }]}>{reportSuccessMessage}</Text>
                  <View style={styles.reportModalActions}>
                    <TouchableOpacity
                      style={[styles.reportSubmitButton, { flex: 1 }]}
                      onPress={() => {
                        setReportSuccessMessage(null);
                        setReportModalOpen(false);
                      }}
                    >
                      <Text style={styles.reportSubmitText}>OK</Text>
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <>
                <Text style={styles.reportModalTitle}>Contribuisci</Text>
                <Text style={styles.reportModalSubtitle}>{selectedPoint?.title}</Text>
                <TouchableOpacity
                  onPress={() => {
                    if (!selectedPoint) return;
                    setBinAiContextPoint(selectedPoint);
                    setReportModalOpen(false);
                    setBinAiOpen(true);
                  }}
                  activeOpacity={0.8}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, marginBottom: 10, borderRadius: 15, backgroundColor: '#EDF4EE', borderWidth: 1, borderColor: '#DCE8DD' }}
                  accessibilityRole="button"
                  accessibilityLabel="Chiedi aiuto a BIN AI per questa segnalazione"
                >
                  <BinAiMascot width={38} height={46} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#204B3A', fontSize: 12, fontWeight: '800' }}>Vuoi una mano? Chiedi a BIN AI</Text>
                    <Text style={{ color: '#64806B', fontSize: 10, lineHeight: 15, marginTop: 3 }}>Descrivi il problema oppure scatta o scegli una foto.</Text>
                  </View>
                  <Text style={{ color: '#315641', fontSize: 20, fontWeight: '700' }}>›</Text>
                </TouchableOpacity>
                <ScrollView
                  style={styles.reportModalScroll}
                  contentContainerStyle={styles.reportModalScrollContent}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator
                >
                  <Text style={styles.reportFieldLabel}>Che cosa hai notato?</Text>
                  {['Non funziona', 'È danneggiato', 'È assente', 'Informazioni errate', 'È un duplicato?', 'Altro'].map((type) => (
                    <TouchableOpacity
                      key={type}
                      style={[styles.reportTypeOption, selectedReportType === type && styles.reportTypeOptionSelected]}
                      onPress={() => setSelectedReportType(type)}
                      activeOpacity={0.75}
                    >
                      <View style={[styles.reportRadio, selectedReportType === type && styles.reportRadioSelected]}>
                        {selectedReportType === type ? <View style={styles.reportRadioDot} /> : null}
                      </View>
                      <Text style={[styles.reportTypeText, selectedReportType === type && styles.reportTypeTextSelected]}>{type}</Text>
                    </TouchableOpacity>
                  ))}
                  {selectedReportType === 'È un duplicato?' && (
                    <View>
                      <Text style={styles.reportFieldLabel}>Quale altro BIN è un duplicato?</Text>
                      <TouchableOpacity
                        style={[styles.reportTypeOption, { justifyContent: 'center', marginBottom: 10 }]}
                        onPress={() => { setReportModalOpen(false); setSelectingDuplicateOnMap(true); }}
                        activeOpacity={0.75}
                      >
                        <Text style={[styles.reportTypeText, { color: '#204B3A', fontWeight: '700' }]}>⌖  Scegli direttamente sulla mappa</Text>
                      </TouchableOpacity>
                      {customPoints.filter((point) => point.id !== selectedPoint?.id).map((point) => {
                        const isSelected = selectedDuplicatePointId === point.id;
                        const distance = selectedPoint
                          ? Math.round(distanceBetweenMeters(selectedPoint.latitude, selectedPoint.longitude, point.latitude, point.longitude))
                          : null;
                        return (
                          <TouchableOpacity
                            key={point.id}
                            style={[styles.reportTypeOption, isSelected && styles.reportTypeOptionSelected]}
                            onPress={() => setSelectedDuplicatePointId(point.id)}
                            activeOpacity={0.75}
                          >
                            <View style={[styles.reportRadio, isSelected && styles.reportRadioSelected]}>
                              {isSelected ? <View style={styles.reportRadioDot} /> : null}
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.reportTypeText, isSelected && styles.reportTypeTextSelected]}>{point.title}</Text>
                              <Text style={styles.reportPrivacyNote}>{point.subcategoryId} · {distance !== null ? `${distance} m` : ''}</Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                  <Text style={styles.reportFieldLabel}>Aggiungi dettagli (facoltativo)</Text>
                  <TextInput
                    value={reportDetails}
                    onChangeText={setReportDetails}
                    placeholder="Descrivi brevemente quello che hai trovato…"
                    placeholderTextColor="#9AA69D"
                    multiline
                    maxLength={300}
                    textAlignVertical="top"
                    style={styles.reportDetailsInput}
                  />
                  <Text style={styles.reportPrivacyNote}>La segnalazione si aggiunge alla cronologia: il punto non viene eliminato automaticamente.</Text>
                </ScrollView>
                <View style={styles.reportModalActions}>
                  <TouchableOpacity style={styles.reportCancelButton} onPress={() => setReportModalOpen(false)}>
                    <Text style={styles.reportCancelText}>Annulla</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.reportSubmitButton} onPress={submitPointReport}>
                    <Text style={styles.reportSubmitText}>Invia segnalazione</Text>
                  </TouchableOpacity>
                </View>
                </>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={addPointStep !== 'closed'}
        transparent={false}
        animationType="slide"
        onRequestClose={() => setAddPointStep('closed')}
      >
        <View style={{ flex: 1, backgroundColor: '#F5F7F4' }}>
          {addPointStep === 'location' ? (
            <View style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? 58 : 28, paddingHorizontal: 22, paddingBottom: 28 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 30 }}>
                <Text style={{ color: '#204B3A', fontSize: 21, fontWeight: '800' }}>Aggiungi un punto</Text>
                <TouchableOpacity
                  onPress={() => setAddPointStep('closed')}
                  style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: '#E9EFE9', alignItems: 'center', justifyContent: 'center' }}
                  accessibilityLabel="Chiudi"
                >
                  <Text style={{ color: '#315641', fontSize: 24, lineHeight: 27 }}>×</Text>
                </TouchableOpacity>
              </View>

              <Text style={{ color: '#204B3A', fontSize: 24, fontWeight: '800', marginBottom: 8 }}>
                Dove si trova il punto?
              </Text>
              <Text style={{ color: '#789080', fontSize: 13, lineHeight: 19, marginBottom: 24 }}>
                Puoi usare la posizione del telefono oppure indicare il punto direttamente sulla mappa.
              </Text>

              <TouchableOpacity
                onPress={() => { void chooseCurrentLocationForNewPoint(); }}
                disabled={gettingAddPointLocation}
                activeOpacity={0.8}
                style={{ minHeight: 86, borderRadius: 18, borderWidth: 1, borderColor: '#DCE7DD', backgroundColor: '#FFFFFF', padding: 17, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12, opacity: gettingAddPointLocation ? 0.65 : 1 }}
              >
                <View style={{ width: 48, height: 48, borderRadius: 15, backgroundColor: '#EAF2EB', alignItems: 'center', justifyContent: 'center' }}>
                  {gettingAddPointLocation
                    ? <ActivityIndicator color="#315641" />
                    : <Text style={{ fontSize: 25 }}>⌖</Text>}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#204B3A', fontSize: 15, fontWeight: '800' }}>Utilizza la mia posizione attuale</Text>
                  <Text style={{ color: '#789080', fontSize: 11, lineHeight: 16, marginTop: 4 }}>Acquisisci la posizione GPS e correggila prima di confermare.</Text>
                </View>
                <Text style={{ color: '#789080', fontSize: 22 }}>›</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={chooseMapLocationForNewPoint}
                activeOpacity={0.8}
                style={{ minHeight: 86, borderRadius: 18, borderWidth: 1, borderColor: '#DCE7DD', backgroundColor: '#FFFFFF', padding: 17, flexDirection: 'row', alignItems: 'center', gap: 14 }}
              >
                <View style={{ width: 48, height: 48, borderRadius: 15, backgroundColor: '#EAF2EB', alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 25 }}>⌖</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#204B3A', fontSize: 15, fontWeight: '800' }}>Scegli il punto sulla mappa</Text>
                  <Text style={{ color: '#789080', fontSize: 11, lineHeight: 16, marginTop: 4 }}>Sposta la mappa sotto il mirino per indicare il punto esatto.</Text>
                </View>
                <Text style={{ color: '#789080', fontSize: 22 }}>›</Text>
              </TouchableOpacity>
            </View>
          ) : addPointStep === 'map' ? (
            <View style={{ flex: 1 }}>
              <MapView
                ref={addPointMapRef}
                style={StyleSheet.absoluteFill}
                mapType={Platform.OS === 'android' ? 'none' : 'standard'}
                initialRegion={addPointMapRegion}
                onRegionChangeComplete={setAddPointMapRegion}
                showsUserLocation={Boolean(position)}
                 maxZoomLevel={18}
                showsMyLocationButton={false}
                showsCompass={false}
              >
                <UrlTile
                  urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                  maximumZ={19}
                  tileSize={256}
                  shouldReplaceMapContent={Platform.OS === 'ios'}
                />
              </MapView>

              {(addPointLocationMode === 'manual' || manualPinActive) && (
                <>
                  <View pointerEvents="none" style={{ position: 'absolute', top: Platform.OS === 'ios' ? 58 : 28, left: 18, right: 18, alignItems: 'center' }}>
                    <View style={{ backgroundColor: '#FFFFFF', borderRadius: 15, paddingHorizontal: 17, paddingVertical: 12, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 7, elevation: 5 }}>
                      <Text style={{ color: '#204B3A', fontSize: 14, fontWeight: '800' }}>Sposta la mappa sotto il mirino</Text>
                    </View>
                  </View>
                  <View pointerEvents="none" style={{ position: 'absolute', top: '50%', left: '50%', marginLeft: -22, marginTop: -42, alignItems: 'center' }}>
                    <Text style={{ color: '#204B3A', fontSize: 48, fontWeight: '400', textShadowColor: '#FFFFFF', textShadowRadius: 5 }}>⌖</Text>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#204B3A', borderWidth: 1, borderColor: '#FFFFFF', marginTop: -7 }} />
                  </View>
                </>
              )}

              <View style={{ position: 'absolute', right: 16, bottom: Platform.OS === 'ios' ? 205 : 185, gap: 10 }}>
                <TouchableOpacity
                  onPress={recenterAddPointMapOnMe}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel="Torna alla mia posizione"
                  style={[styles.actionButton, { backgroundColor: '#FFFFFF', elevation: 6, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.16, shadowRadius: 5 }]}
                >
                  <Text style={styles.gpsArrow}>➤</Text>
                </TouchableOpacity>
                {addPointLocationMode === 'gps' && (
                <TouchableOpacity
                  onPress={() => setManualPinActive((active) => !active)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={manualPinActive ? 'Disattiva mirino manuale' : 'Centra manualmente la posizione'}
                  accessibilityState={{ selected: manualPinActive }}
                  style={[styles.actionButton, { backgroundColor: manualPinActive ? '#E5EEE6' : '#FFFFFF', elevation: 6, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.16, shadowRadius: 5 }]}
                >
                  <Text style={{ color: '#315641', fontSize: 27, lineHeight: 31 }}>⌖</Text>
                </TouchableOpacity>
                )}
              </View>

              <View style={{ position: 'absolute', left: 14, right: 14, bottom: Platform.OS === 'ios' ? 34 : 18, backgroundColor: '#FFFFFF', borderRadius: 22, padding: 17, shadowColor: '#173B2A', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.16, shadowRadius: 10, elevation: 9 }}>
                <Text style={{ color: '#204B3A', fontSize: 15, fontWeight: '800' }}>Posizione del punto</Text>
                <Text style={{ color: '#789080', fontSize: 11, marginTop: 5 }}>
                  {addPointMapRegion.latitude.toFixed(5)}, {addPointMapRegion.longitude.toFixed(5)}
                </Text>
                {newPointPosition?.accuracy !== null && newPointPosition?.accuracy !== undefined ? (
                  <Text style={{ color: '#64806B', fontSize: 10, marginTop: 5 }}>
                    Precisione GPS iniziale: circa {Math.round(newPointPosition.accuracy)} m. Puoi correggere la posizione spostando la mappa.
                  </Text>
                ) : (
                  <Text style={{ color: '#789080', fontSize: 10, marginTop: 5 }}>
                    Posizione scelta manualmente sulla mappa.
                  </Text>
                )}
                <View style={{ flexDirection: 'row', gap: 9, marginTop: 14 }}>
                  <TouchableOpacity
                    onPress={() => setAddPointStep('location')}
                    style={{ flex: 1, height: 46, borderRadius: 13, backgroundColor: '#F1F5F1', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ color: '#315641', fontSize: 12, fontWeight: '700' }}>Indietro</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={confirmNewPointLocation}
                    style={{ flex: 1.5, height: 46, borderRadius: 13, backgroundColor: '#204B3A', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>Conferma posizione</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ) : addPointStep === 'cameraInfo' ? (
            <View style={{ flex: 1, justifyContent: 'center', paddingTop: Platform.OS === 'ios' ? 58 : 28, paddingHorizontal: 22, paddingBottom: 28 }}>
              <Text style={{ color: '#204B3A', fontSize: 21, fontWeight: '800', marginBottom: 22 }}>Prima di scattare</Text>
              <View style={{ alignItems: 'center', marginBottom: 20 }}>
                <BinAiMascot width={112} height={134} />
                <Text style={{ color: '#64806B', fontSize: 11, fontWeight: '800', letterSpacing: 0.8, marginTop: -2 }}>BIN AI</Text>
              </View>
              <Text style={{ color: '#204B3A', fontSize: 19, fontWeight: '800', textAlign: 'center', marginBottom: 10 }}>Una foto per aiutare BIN</Text>
              <Text style={{ color: '#647568', fontSize: 13, lineHeight: 20, textAlign: 'center', marginBottom: 18 }}>
                La fotografia servirà ad aiutare BIN a riconoscere il punto e a suggerire categoria e sottocategoria.
              </Text>
              <View style={{ backgroundColor: '#F1F5F1', borderRadius: 15, padding: 15, marginBottom: 12 }}>
                <Text style={{ color: '#315641', fontSize: 12, lineHeight: 19 }}>
                  La foto non verrà pubblicata né aggiunta alla scheda del punto. Potrai controllare e modificare ogni suggerimento prima di confermare la segnalazione.
                </Text>
              </View>
              <View style={{ backgroundColor: '#FFF7E8', borderColor: '#E8D6AE', borderWidth: 1, borderRadius: 15, padding: 15, marginBottom: 22 }}>
                <Text style={{ color: '#795B27', fontSize: 12, fontWeight: '800', marginBottom: 5 }}>
                  Informazione sulla privacy
                </Text>
                <Text style={{ color: '#795B27', fontSize: 12, lineHeight: 19 }}>
                  La foto resta sul dispositivo finché non scegli «Riconosci con AI». Prima di ogni invio BIN chiede un consenso esplicito: la foto viene trasmessa temporaneamente a Google Gemini per suggerire categoria e sottocategoria. Con il piano gratuito Google può utilizzare i contenuti inviati per migliorare i propri servizi. Se non acconsenti, puoi inserire il punto manualmente senza inviare la foto.
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setSkipCameraPrivacyInfo((current) => !current)}
                activeOpacity={0.75}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: skipCameraPrivacyInfo }}
                style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginBottom: 18, paddingVertical: 5, paddingRight: 8 }}
              >
                <View style={{ width: 21, height: 21, borderRadius: 6, borderWidth: 1.5, borderColor: skipCameraPrivacyInfo ? '#204B3A' : '#9AA99D', backgroundColor: skipCameraPrivacyInfo ? '#204B3A' : '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
                  {skipCameraPrivacyInfo ? <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900', lineHeight: 17 }}>✓</Text> : null}
                </View>
                <Text style={{ color: '#486052', fontSize: 12, fontWeight: '600' }}>Non mostrare più questo messaggio</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { void continueFromCameraInfo(); }} activeOpacity={0.8} style={{ height: 48, borderRadius: 14, backgroundColor: '#204B3A', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>Ho capito, continua</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setAddPointStep('method')} style={{ alignSelf: 'center', padding: 14, marginTop: 8 }}>
                <Text style={{ color: '#64806B', fontSize: 12, fontWeight: '700' }}>Indietro</Text>
              </TouchableOpacity>
            </View>
          ) : addPointStep === 'cameraResult' ? (
            <View style={{ flex: 1, justifyContent: 'center', paddingTop: Platform.OS === 'ios' ? 58 : 28, paddingHorizontal: 22, paddingBottom: 28 }}>
              <View style={{ alignItems: 'center', marginBottom: 8 }}>
                <BinAiMascot width={112} height={134} />
                <Text style={{ color: '#64806B', fontSize: 11, fontWeight: '800', letterSpacing: 0.8, marginTop: -2 }}>BIN AI</Text>
              </View>
              <Text style={{ color: '#204B3A', fontSize: 22, fontWeight: '800', textAlign: 'center', marginBottom: 12 }}>Foto acquisita</Text>
              <Text style={{ color: '#647568', fontSize: 13, lineHeight: 20, textAlign: 'center', marginBottom: 20 }}>
                {newPointPhotoUri ? 'La foto è pronta. Puoi chiedere a BIN di suggerire categoria, sottocategoria, nome e descrizione oppure proseguire senza inviarla a Google.' : 'Non è stata acquisita una foto. Puoi comunque completare l’inserimento manualmente.'}
              </Text>
              <View style={{ backgroundColor: '#F1F5F1', borderRadius: 15, padding: 15, marginBottom: 22 }}>
                <Text style={{ color: '#315641', fontSize: 12, lineHeight: 19 }}>
                  La foto non verrà salvata nella scheda del punto né pubblicata. Verrà inviata a Google soltanto se premi il pulsante di riconoscimento e confermi il consenso nella schermata successiva.
                </Text>
              </View>
              <TouchableOpacity onPress={requestAiPhotoClassification} disabled={!newPointPhotoUri || aiClassificationLoading} activeOpacity={0.8} style={{ height: 48, borderRadius: 14, backgroundColor: '#204B3A', alignItems: 'center', justifyContent: 'center', opacity: aiClassificationLoading ? 0.7 : 1, marginBottom: 8 }}>
                {aiClassificationLoading ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}><ActivityIndicator color="#FFFFFF" /><Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>BIN sta analizzando…</Text></View> : <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>Riconosci con AI</Text>}
              </TouchableOpacity>
              <TouchableOpacity onPress={openManualPointEntry} activeOpacity={0.8} style={{ height: 48, borderRadius: 14, backgroundColor: '#E8EFE9', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#204B3A', fontSize: 13, fontWeight: '800' }}>Continua manualmente</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { setNewPointPhotoUri(null); setNewPointPhotoBase64(null); setAddPointStep('method'); }} style={{ alignSelf: 'center', padding: 14, marginTop: 8 }}>
                <Text style={{ color: '#64806B', fontSize: 12, fontWeight: '700' }}>Annulla e torna indietro</Text>
              </TouchableOpacity>
            </View>
          ) : addPointStep === 'manual' ? (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: Platform.OS === 'ios' ? 58 : 28, paddingHorizontal: 22, paddingBottom: 30 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 25 }}>
                  <Text style={{ color: '#204B3A', fontSize: 21, fontWeight: '800' }}>Aggiungi un punto</Text>
                  <TouchableOpacity onPress={() => setAddPointStep('closed')} style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: '#E9EFE9', alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Chiudi">
                    <Text style={{ color: '#315641', fontSize: 24, lineHeight: 27 }}>×</Text>
                  </TouchableOpacity>
                </View>
                <Text style={{ color: '#204B3A', fontSize: 23, fontWeight: '800', marginBottom: 6 }}>Descrivi il punto</Text>
                <Text style={{ color: '#789080', fontSize: 12, lineHeight: 18, marginBottom: 18 }}>Scegli prima la categoria e poi il tipo di punto.</Text>
                <Text style={styles.reportFieldLabel}>Categoria</Text>
                <View style={{ gap: 8, marginBottom: 14 }}>
                  {CATEGORIES.map((category) => (
                    <TouchableOpacity key={category.id} onPress={() => { setNewPointCategory(category.id); setNewPointSubcategory(null); }} activeOpacity={0.75} style={{ minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: newPointCategory === category.id ? '#9AB5A0' : '#E5EBE5', backgroundColor: newPointCategory === category.id ? '#EDF4EE' : '#FFFFFF', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Text style={{ fontSize: 19 }}>{category.icon}</Text>
                      <Text style={{ flex: 1, color: '#315641', fontSize: 13, fontWeight: '700' }}>{category.label}</Text>
                      {newPointCategory === category.id && <Text style={{ color: '#315641', fontWeight: '800' }}>✓</Text>}
                    </TouchableOpacity>
                  ))}
                </View>
                {newPointCategory && (
                  <>
                    <Text style={styles.reportFieldLabel}>Sottocategoria</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                      {CATEGORIES.find((category) => category.id === newPointCategory)?.subcategories.map((subcategory) => (
                        <TouchableOpacity key={subcategory.id} onPress={() => setNewPointSubcategory(subcategory.id)} activeOpacity={0.75} style={{ minHeight: 36, borderRadius: 18, paddingHorizontal: 12, justifyContent: 'center', borderWidth: 1, borderColor: newPointSubcategory === subcategory.id ? '#9AB5A0' : '#E5EBE5', backgroundColor: newPointSubcategory === subcategory.id ? '#EDF4EE' : '#FFFFFF' }}>
                          <Text style={{ color: newPointSubcategory === subcategory.id ? '#204B3A' : '#68796D', fontSize: 12, fontWeight: newPointSubcategory === subcategory.id ? '700' : '500' }}>{subcategory.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}
                <Text style={styles.reportFieldLabel}>Nome del punto (facoltativo)</Text>
                <TextInput value={newPointName} onChangeText={setNewPointName} placeholder="Es. Fontanella del parco" placeholderTextColor="#9AA69D" maxLength={70} style={{ minHeight: 44, borderWidth: 1, borderColor: '#E5EBE5', borderRadius: 12, paddingHorizontal: 12, color: '#315641', fontSize: 13, backgroundColor: '#FFFFFF' }} />
                <Text style={styles.reportFieldLabel}>Descrizione (facoltativa)</Text>
                <TextInput value={newPointDescription} onChangeText={setNewPointDescription} placeholder="Aggiungi informazioni utili…" placeholderTextColor="#9AA69D" multiline maxLength={300} textAlignVertical="top" style={{ minHeight: 82, borderWidth: 1, borderColor: '#E5EBE5', borderRadius: 12, padding: 12, color: '#315641', fontSize: 13, backgroundColor: '#FFFFFF' }} />
                <Text style={{ color: '#8A9B8E', fontSize: 10, lineHeight: 15, marginTop: 10 }}>Il punto verrà mostrato come “Da verificare”. Il nome e la descrizione sono facoltativi.</Text>
                <View style={{ flexDirection: 'row', gap: 9, marginTop: 18 }}>
                  <TouchableOpacity onPress={() => setAddPointStep('method')} style={{ flex: 1, height: 46, borderRadius: 13, backgroundColor: '#F1F5F1', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: '#315641', fontSize: 12, fontWeight: '700' }}>Indietro</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => { void publishManualPoint(); }} disabled={savingPoint} style={{ flex: 1.5, height: 46, borderRadius: 13, backgroundColor: '#204B3A', alignItems: 'center', justifyContent: 'center', opacity: savingPoint ? 0.65 : 1 }}>
                    {savingPoint ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>Conferma e aggiungi</Text>}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </KeyboardAvoidingView>
          ) : (
            <View style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? 58 : 28, paddingHorizontal: 22, paddingBottom: 28 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 30 }}>
                <Text style={{ color: '#204B3A', fontSize: 21, fontWeight: '800' }}>Aggiungi un punto</Text>
                <TouchableOpacity onPress={() => setAddPointStep('closed')} style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: '#E9EFE9', alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Chiudi">
                  <Text style={{ color: '#315641', fontSize: 24, lineHeight: 27 }}>×</Text>
                </TouchableOpacity>
              </View>
              <Text style={{ color: '#204B3A', fontSize: 24, fontWeight: '800', marginBottom: 8 }}>Come vuoi inserire il punto?</Text>
              <Text style={{ color: '#789080', fontSize: 13, lineHeight: 19, marginBottom: 24 }}>La posizione è stata acquisita. Ora scegli come descrivere ciò che hai trovato.</Text>
              <TouchableOpacity
                onPress={() => { void openPointCamera(); }}
                activeOpacity={0.8}
                style={{ minHeight: 92, borderRadius: 18, borderWidth: 1, borderColor: '#DCE7DD', backgroundColor: '#FFFFFF', padding: 17, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12 }}
              >
                <View style={{ width: 54, height: 60, alignItems: 'center', justifyContent: 'center' }}>
                  <BinAiMascot width={46} height={56} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#204B3A', fontSize: 15, fontWeight: '800' }}>Usa la fotocamera</Text>
                  <Text style={{ color: '#789080', fontSize: 11, lineHeight: 16, marginTop: 4 }}>Lascia che BIN riconosca il punto e proponga categoria e sottocategoria.</Text>
                </View>
                <Text style={{ color: '#789080', fontSize: 22 }}>›</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={openManualPointEntry}
                activeOpacity={0.8}
                style={{ minHeight: 92, borderRadius: 18, borderWidth: 1, borderColor: '#DCE7DD', backgroundColor: '#FFFFFF', padding: 17, flexDirection: 'row', alignItems: 'center', gap: 14 }}
              >
                <View style={{ width: 48, height: 48, borderRadius: 15, backgroundColor: '#EAF2EB', alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 25 }}>✎</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#204B3A', fontSize: 15, fontWeight: '800' }}>Inserisci manualmente</Text>
                  <Text style={{ color: '#789080', fontSize: 11, lineHeight: 16, marginTop: 4 }}>Scegli tu categoria, sottocategoria e informazioni.</Text>
                </View>
                <Text style={{ color: '#789080', fontSize: 22 }}>›</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setAddPointStep('map')} style={{ alignSelf: 'center', padding: 14, marginTop: 14 }}>
                <Text style={{ color: '#64806B', fontSize: 12, fontWeight: '700' }}>Torna alla posizione</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>

      {!selectedPoint && (
        <View
          style={[
            styles.bottomActions,
            isCompactIphone && styles.bottomActionsIphone,
          ]}
        >
          <TouchableOpacity
            style={[styles.actionButton, filtersOpen && styles.actionButtonActive]}
            onPress={() => {
              setFiltersOpen((open) => !open);
            }}
            activeOpacity={0.75}
            accessibilityLabel="Filtri"
            accessibilityState={{ expanded: filtersOpen }}
          >
            <Text style={styles.actionIcon}>☷</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.addButton}
            onPress={openAddPointFlow}
            activeOpacity={0.75}
            accessibilityLabel="Aggiungi una segnalazione"
          >
            <Text style={styles.addIcon}>＋</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionButton}
            onPress={centerOnMe}
            activeOpacity={0.75}
            accessibilityLabel="Centra la mappa sulla mia posizione"
          >
            <Text style={styles.gpsArrow}>➤</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  reportKeyboardAvoiding: {
    flex: 1,
  },
  reportModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 31, 21, 0.48)',
    justifyContent: 'center',    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  reportModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    maxHeight: '96%',
    width: '100%',
  },
  reportModalScroll: {
    flexShrink: 1,
  },
  reportModalScrollContent: {
    paddingBottom: 8,
  },
  reportModalTitle: {
    color: '#204B3A',
    fontSize: 19,
    fontWeight: '800',
  },
  reportModalSubtitle: {
    color: '#789080',
    fontSize: 12,
    marginTop: 4,
    marginBottom: 16,
  },
  reportFieldLabel: {
    color: '#315641',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 8,
    marginBottom: 8,
  },
  reportTypeOption: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E8EEE8',
    marginBottom: 6,
  },
  reportTypeOptionSelected: {
    backgroundColor: '#EDF4EE',
    borderColor: '#9AB5A0',
  },
  reportRadio: {
    width: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#A8B6AA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportRadioSelected: {
    borderColor: '#315641',
  },
  reportRadioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#315641',
  },
  reportTypeText: {
    color: '#647568',
    fontSize: 12,
  },
  reportTypeTextSelected: {
    color: '#204B3A',
    fontWeight: '700',
  },
  reportDetailsInput: {
    minHeight: 72,
    maxHeight: 110,
    borderWidth: 1,
    borderColor: '#E5EBE5',
    borderRadius: 12,
    padding: 10,
    color: '#315641',
    fontSize: 12,
    backgroundColor: '#FAFCFA',
  },
  reportPrivacyNote: {
    color: '#8A9B8E',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 10,
  },
  reportModalActions: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 16,
  },
  reportCancelButton: {
    flex: 1,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#F1F5F1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportCancelText: {
    color: '#315641',
    fontSize: 12,
    fontWeight: '700',
  },
  reportSubmitButton: {
    flex: 1.5,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#204B3A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportSubmitText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  reportHistory: {
    marginTop: 12,
    padding: 11,
    borderRadius: 12,
    backgroundColor: '#F7F9F7',
  },
  reportHistoryTitle: {
    color: '#315641',
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 7,
  },
  reportHistoryItem: {
    borderTopWidth: 1,
    borderTopColor: '#E8EEE8',
    paddingTop: 7,
    marginTop: 5,
  },
  reportFreshness: {
    color: '#789080',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  reportHistoryToggle: {
    alignItems: 'center',
    paddingTop: 10,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E8EEE8',
  },
  reportHistoryToggleText: {
    color: '#315641',
    fontSize: 11,
    fontWeight: '800',
  },
  reportHistoryType: {
    color: '#315641',
    fontSize: 11,
    fontWeight: '700',
  },
  reportHistoryDetails: {
    color: '#647568',
    fontSize: 11,
    marginTop: 3,
  },
  reportHistoryDate: {
    color: '#9AA69D',
    fontSize: 9,
    marginTop: 3,
  },
  container: {
    flex: 1,
    backgroundColor: '#F5F7F4',
  },
  map: {
    ...StyleSheet.absoluteFill,
  },

  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#315641',
    fontSize: 14,
  },
  header: {
    position: 'absolute',
    top: 55,
    left: 18,
    backgroundColor: 'white',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 11,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
  },
  logo: {
    fontSize: 25,
    fontWeight: '900',
    color: '#204B3A',
  },
  subtitle: {
    color: '#64806B',
    fontSize: 12,
    marginTop: 2,
  },
  settingsButton: {
    position: 'absolute',
    top: 55,
    right: 18,
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'white',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
  },
  northButton: {
    position: 'absolute',
    right: 18,
    bottom: 92,
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(232, 238, 232, 0.85)',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
  },
  northButtonIphone: {
    bottom: 176,
  },
  settingsIcon: {
    fontSize: 25,
    color: '#315641',
  },
  notificationBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#C94D43',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  notificationBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  mapPin: {
    width: 48,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 7,
    shadowColor: '#10251A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 4,
  },
  pointSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingBottom: 18,
    elevation: 18,
    shadowColor: '#173B2A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#E8EEE8',
  },
  sheetHandleArea: {
    // A larger touch target makes the sheet easier to grab without changing the visible handle.
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetHandle: {
    width: 42,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(49, 86, 65, 0.28)',
  },
  pointSheetScroll: {
    flex: 1,
  },
  pointSheetContent: {
    paddingBottom: 14,
  },
  pointSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 13,
  },
  pointSheetTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pointCardClose: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: '#F1F5F1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointCardCloseText: {
    color: '#315641',
    fontSize: 22,
    lineHeight: 25,
  },
  pointCardCopy: {
    flex: 1,
  },
  pointCardTitle: {
    color: '#204B3A',
    fontSize: 16,
    fontWeight: '800',
    flexShrink: 1,
  },
  pointCardCategory: {
    color: '#64806B',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 3,
  },
  pointQuickActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 5,
    marginBottom: 12,
  },
  pointQuickAction: {
    opacity: 1,
    minWidth: 82,
    alignItems: 'center',
    gap: 5,
  },
  pointQuickActionIcon: {
    opacity: 1,
    width: 40,
    height: 40,
    borderRadius: 14,
    overflow: 'hidden',
    textAlign: 'center',
    textAlignVertical: 'center',
    backgroundColor: '#EDF3EE',
    color: '#315641',
    fontSize: 20,
    fontWeight: '700',
    paddingTop: 8,
  },
  pointQuickActionLabel: {
    opacity: 1,
    color: '#315641',
    fontSize: 10,
    fontWeight: '700',
  },
  pointInfoSection: {
    paddingTop: 12,
    paddingBottom: 13,
    borderTopWidth: 1,
    borderTopColor: '#EDF1ED',
  },
  pointSectionTitle: {
    color: '#204B3A',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 6,
  },
  pointCardDescription: {
    color: '#526357',
    fontSize: 12,
    lineHeight: 18,
  },
  pointDataNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 9,
    gap: 6,
  },
  demoDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#A8B9AA',
  },
  demoNotice: {
    color: '#9AA69D',
    fontSize: 10,
  },
  pointFeatureGrid: {
    borderTopWidth: 1,
    borderTopColor: '#EDF1ED',
  },
  pointFeatureItem: {
    opacity: 1,
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F0F3F0',
    gap: 12,
    paddingVertical: 8,
  },
  pointFeatureIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#F1F5F1',
    color: '#315641',
    textAlign: 'center',
    textAlignVertical: 'center',
    fontSize: 20,
    paddingTop: 7,
  },
  pointFeatureCopy: {
    flex: 1,
    gap: 3,
  },
  pointFeatureTitle: {
    color: '#315641',
    fontSize: 12,
    fontWeight: '800',
  },
  pointFeatureSubtitle: {
    color: '#8A9B8E',
    fontSize: 10,
  },
  pointFeatureChevron: {
    color: '#91A195',
    fontSize: 23,
    paddingHorizontal: 4,
  },
  filterPanel: {
    position: 'absolute',
    left: 12,
    right: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 14,
    elevation: 14,
    shadowColor: '#173B2A',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    borderWidth: 1,
    borderColor: '#E8EEE8',
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  panelTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#204B3A',
    letterSpacing: -0.3,
  },
  panelSubtitle: {
    fontSize: 12,
    color: '#789080',
    marginTop: 4,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#F1F5F1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    fontSize: 25,
    lineHeight: 28,
    color: '#315641',
  },
  filterScroll: {    flex: 1,
  },
  filterScrollContent: {
    paddingBottom: 10,
  },
  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#315641',
  },
  quickActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  quickActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#47745A',
  },
  quickActionSeparator: {
    color: '#A8B6AA',
  },
  categoryList: {
    gap: 7,
  },
  categoryAccordion: {
    borderWidth: 1,
    borderColor: '#E5EBE5',
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  categoryHeaderRow: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryHeaderButton: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 10,
    paddingRight: 7,
    gap: 8,
  },
  categoryExpandButton: {
    width: 40,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryExpandText: {
    color: '#789080',
    fontSize: 19,
    fontWeight: '700',
    lineHeight: 22,
    textAlign: 'center',
    includeFontPadding: false,
    transform: [{ translateY: -1 }],
  },
  categoryExpandTextUp: {
    transform: [{ rotate: '180deg' }, { translateY: -1 }],
  },
  categoryCount: {
    color: '#8A9B8E',
    fontSize: 11,
    fontWeight: '600',
    marginRight: 2,
  },
  subcategoryList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 9,
    paddingTop: 2,
    paddingBottom: 10,
    gap: 7,
  },
  subcategoryOption: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5EBE5',
    backgroundColor: '#F8FAF8',
    gap: 7,
  },
  subcategoryOptionSelected: {
    borderColor: '#A8BEAC',
    backgroundColor: '#EDF4EE',
  },
  subcategoryLabel: {
    color: '#68796D',
    fontSize: 11,
    fontWeight: '600',
  },
  subcategoryLabelSelected: {
    color: '#204B3A',
  },
  subcategoryMark: {
    width: 14,
    height: 14,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#C8D3C9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subcategoryMarkSelected: {
    backgroundColor: '#315641',
    borderColor: '#315641',
  },
  subcategoryCheck: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    lineHeight: 11,
  },
  selectionMarkPartial: {
    backgroundColor: '#DDE9DF',
    borderColor: '#9AB5A0',
  },
  selectionPartialLine: {
    width: 8,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#315641',
  },
  categoryIcon: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryIconTile: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: '#32865A',
  },
  categoryLabel: {
    flex: 1,
    fontSize: 12,
    color: '#647568',
    fontWeight: '600',
  },
  categoryLabelSelected: {
    color: '#204B3A',
  },
  selectionMark: {
    width: 17,
    height: 17,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#C8D3C9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectionMarkSelected: {
    backgroundColor: '#315641',
    borderColor: '#315641',
  },
  selectionCheck: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 14,
  },
  distanceHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  distanceValue: {
    color: '#64806B',
    fontSize: 12,
    fontWeight: '700',
  },
  distanceOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  distanceOption: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F3F6F3',
    borderWidth: 1,
    borderColor: '#E8EEE8',
  },
  distanceOptionSelected: {
    backgroundColor: '#204B3A',
    borderColor: '#204B3A',
  },
  distanceLabel: {
    fontSize: 12,
    color: '#617466',
    fontWeight: '600',
  },
  distanceLabelSelected: {
    color: '#FFFFFF',
  },
  panelFooter: {
    borderTopWidth: 1,
    borderTopColor: '#EDF1ED',
    paddingTop: 11,
    marginTop: 7,
    gap: 5,
  },
  filterFooterButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 4,
  },
  resetButton: {
    height: 43,
    minWidth: 82,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: '#F1F5F1',
    borderWidth: 1,
    borderColor: '#E5EBE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetButtonText: {
    color: '#315641',
    fontSize: 13,
    fontWeight: '700',
  },
  applyButtonFlex: {
    flex: 1,
  },
  selectionSummary: {
    color: '#64806B',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  tapHint: {
    color: '#9AA69D',
    fontSize: 10,
    textAlign: 'center',
  },
  applyButton: {
    height: 43,
    borderRadius: 14,
    backgroundColor: '#204B3A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  expandButton: {
    alignSelf: 'center',
    width: 42,
    height: 30,
    marginBottom: 2,
    borderRadius: 15,
    backgroundColor: '#F1F5F1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandButtonText: {
    color: '#315641',
    fontSize: 21,
    fontWeight: '700',
    lineHeight: 24,
    textAlign: 'center',
    includeFontPadding: false,
    transform: [{ translateY: 1 }],
  },
  expandButtonTextDown: {
    transform: [{ rotate: '180deg' }, { translateY: 1 }],
  },
  bottomActions: {
    position: 'absolute',
    bottom: 28,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 8,
    borderRadius: 22,
    backgroundColor: 'white',
    elevation: 7,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 7,
  },
  bottomActionsIphone: {
    // Expo Go displays its own bottom navigation on iPhone during testing.
    // Lift BIN's controls above it; standalone builds keep the regular position.
    bottom: 112,
  },
  actionButton: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#F5F7F4',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionButtonActive: {
    backgroundColor: '#E5EEE6',
  },
  actionIcon: {
    fontSize: 27,
    color: '#315641',
    lineHeight: 31,
  },
  addButton: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: '#204B3A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addIcon: {
    fontSize: 35,
    fontWeight: '300',
    color: 'white',
    lineHeight: 39,
  },
  gpsArrow: {
    color: '#4285F4',
    fontSize: 27,
    transform: [{ rotate: '-45deg' }],
  },
});