import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AccessToken } from 'npm:livekit-server-sdk@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return Response.json({ error: 'Authentication required' }, { status: 401, headers: corsHeaders });
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const apiKey = Deno.env.get('LIVEKIT_API_KEY');
    const apiSecret = Deno.env.get('LIVEKIT_API_SECRET');
    const livekitUrl = Deno.env.get('LIVEKIT_URL');
    if (!apiKey || !apiSecret || !livekitUrl) throw new Error('LiveKit server configuration is incomplete');

    const supabase = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return Response.json({ error: 'Invalid session' }, { status: 401, headers: corsHeaders });

    const { callId } = await req.json();
    if (typeof callId !== 'string') return Response.json({ error: 'callId is required' }, { status: 400, headers: corsHeaders });
    const { data: call, error } = await supabase.from('call_sessions')
      .select('id,match_id,caller_id,receiver_id,call_type,status,room_name')
      .eq('id', callId).maybeSingle();
    if (error || !call || ![call.caller_id, call.receiver_id].includes(user.id) || call.status !== 'accepted') {
      return Response.json({ error: 'Call is unavailable or not accepted' }, { status: 403, headers: corsHeaders });
    }

    const token = new AccessToken(apiKey, apiSecret, { identity: user.id, ttl: '15m' });
    token.addGrant({ roomJoin: true, room: call.room_name, canPublish: true, canSubscribe: true, canPublishData: true });
    const jwt = await token.toJwt();
    return Response.json({ token: jwt, serverUrl: livekitUrl, callType: call.call_type }, { headers: corsHeaders });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to create call token';
    return Response.json({ error: message }, { status: 500, headers: corsHeaders });
  }
});
