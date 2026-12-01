import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { supabase } from './supabase';

export type PushPreference = {
  push_enabled: boolean;
  push_prompted_at: string | null;
};

export function isPushRuntimeReady(): boolean {
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  return Boolean(projectId) && Constants.executionEnvironment !== 'storeClient';
}

export async function getPushPreference(userId: string): Promise<PushPreference | null> {
  if (!supabase) throw new Error('Servizio BIN non disponibile.');
  const { data, error } = await supabase
    .from('notification_preferences')
    .select('push_enabled,push_prompted_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function savePushPromptChoice(userId: string, enabled: boolean) {
  if (!supabase) throw new Error('Servizio BIN non disponibile.');
  const { error } = await supabase.from('notification_preferences').upsert({
    user_id: userId,
    push_enabled: enabled,
    push_prompted_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' });
  if (error) throw error;
}

export async function enablePushNotifications(userId: string): Promise<void> {
  if (!supabase) throw new Error('Servizio BIN non disponibile.');
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') throw new Error('Le notifiche push sono disponibili nell’app BIN per iOS e Android.');
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) throw new Error('BIN deve essere collegata a Expo EAS prima di attivare le notifiche push.');
  if (Constants.executionEnvironment === 'storeClient') throw new Error('Expo Go non supporta le notifiche push remote. Per provarle useremo una development build di BIN.');
  if (!Device.isDevice) throw new Error('Per attivare le notifiche push serve un dispositivo fisico.');

  const current = await Notifications.getPermissionsAsync();
  let status = current.status;
  if (status !== 'granted') {
    const requested = await Notifications.requestPermissionsAsync();
    status = requested.status;
  }
  if (status !== 'granted') {
    await savePushPromptChoice(userId, false);
    throw new Error('Permesso notifiche non concesso. Puoi abilitarlo dalle impostazioni del dispositivo e poi riprovare qui.');
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Notifiche BIN',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#204B3A',
    });
  }

  const token = await Notifications.getExpoPushTokenAsync({ projectId });
  const now = new Date().toISOString();
  const { error: deviceError } = await supabase.from('notification_devices').upsert({
    user_id: userId,
    expo_push_token: token.data,
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    enabled: true,
    last_seen_at: now,
  }, { onConflict: 'expo_push_token' });
  if (deviceError) throw deviceError;

  const { error: preferenceError } = await supabase.from('notification_preferences').upsert({
    user_id: userId,
    push_enabled: true,
    push_prompted_at: now,
    updated_at: now,
  }, { onConflict: 'user_id' });
  if (preferenceError) throw preferenceError;
}

export async function disablePushNotifications(userId: string): Promise<void> {
  if (!supabase) throw new Error('Servizio BIN non disponibile.');
  const now = new Date().toISOString();
  const { error: preferenceError } = await supabase.from('notification_preferences').upsert({
    user_id: userId,
    push_enabled: false,
    push_prompted_at: now,
    updated_at: now,
  }, { onConflict: 'user_id' });
  if (preferenceError) throw preferenceError;

  const { error: deviceError } = await supabase
    .from('notification_devices')
    .update({ enabled: false })
    .eq('user_id', userId);
  if (deviceError) throw deviceError;
}
