import { createClient } from 'npm:@supabase/supabase-js@2';

type NotificationRecord = {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
};

type WebhookPayload = {
  type: 'INSERT';
  table: string;
  schema: string;
  record: NotificationRecord;
};

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const secretKeysRaw = Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}';
let secretKeys: Record<string, string> = {};
try {
  secretKeys = JSON.parse(secretKeysRaw);
} catch {
  secretKeys = {};
}
const serviceKey = secretKeys.default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const expoAccessToken = Deno.env.get('EXPO_ACCESS_TOKEN');

if (!supabaseUrl || !serviceKey) {
  throw new Error('Missing Supabase server credentials.');
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  try {
    const payload = await req.json() as WebhookPayload;
    if (payload.schema !== 'public' || payload.table !== 'notifications' || payload.type !== 'INSERT' || !payload.record?.user_id) {
      return Response.json({ skipped: true, reason: 'Unsupported webhook payload' });
    }

    const notification = payload.record;
    const { data: preference, error: preferenceError } = await supabase
      .from('notification_preferences')
      .select('push_enabled')
      .eq('user_id', notification.user_id)
      .maybeSingle();
    if (preferenceError) throw preferenceError;
    if (!preference?.push_enabled) {
      return Response.json({ skipped: true, reason: 'Push notifications disabled' });
    }

    const { data: devices, error: devicesError } = await supabase
      .from('notification_devices')
      .select('id,expo_push_token')
      .eq('user_id', notification.user_id)
      .eq('enabled', true);
    if (devicesError) throw devicesError;
    if (!devices?.length) {
      return Response.json({ skipped: true, reason: 'No enabled devices' });
    }

    const messages = devices.map((device) => ({
      to: device.expo_push_token,
      title: notification.title,
      body: notification.body,
      sound: 'default',
      channelId: 'default',
      priority: 'high',
      data: {
        notification_id: notification.id,
        type: notification.type,
        ...(notification.data ?? {}),
      },
    }));

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (expoAccessToken) headers.Authorization = `Bearer ${expoAccessToken}`;

    const expoResponse = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers,
      body: JSON.stringify(messages),
    });
    const expoResult = await expoResponse.json();
    if (!expoResponse.ok) {
      return Response.json({ error: 'Expo Push Service rejected the request', details: expoResult }, { status: 502 });
    }

    const tickets = Array.isArray(expoResult?.data) ? expoResult.data : [expoResult?.data];
    const invalidTokens = tickets.flatMap((ticket: Record<string, unknown>, index: number) => {
      const details = ticket?.details as Record<string, unknown> | undefined;
      return ticket?.status === 'error' && details?.error === 'DeviceNotRegistered'
        ? [devices[index]?.id]
        : [];
    }).filter(Boolean);

    if (invalidTokens.length) {
      await supabase.from('notification_devices').update({ enabled: false }).in('id', invalidTokens);
    }

    return Response.json({ sent: messages.length, invalidDevicesDisabled: invalidTokens.length });
  } catch (error) {
    console.error('Push notification delivery failed:', error);
    return Response.json({ error: error instanceof Error ? error.message : 'Unexpected push delivery error' }, { status: 500 });
  }
});
