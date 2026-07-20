/**
 * Send Push Notification
 *
 * Sends push notifications to users via Expo Push API
 * Called from database triggers or manually from trainer dashboard
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const EXPO_PUSH_API = 'https://exp.host/--/api/v2/push/send'

interface NotificationRequest {
  userId: string
  title: string
  body: string
  data?: Record<string, any>
}

interface ExpoMessage {
  to: string
  sound: string
  title: string
  body: string
  data?: Record<string, any>
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Create Supabase admin client
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    )

    // Parse request body
    const { userId, title, body, data }: NotificationRequest = await req.json()

    console.log('📨 Sending notification to user:', userId)

    // Fetch user's push tokens
    const { data: tokens, error: tokensError } = await supabaseAdmin
      .from('push_tokens')
      .select('expo_push_token, device_type')
      .eq('user_id', userId)

    if (tokensError) {
      throw tokensError
    }

    if (!tokens || tokens.length === 0) {
      console.log('⚠️ No push tokens found for user:', userId)
      return new Response(
        JSON.stringify({ error: 'No push tokens found' }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 404
        }
      )
    }

    // Build Expo push messages
    const messages: ExpoMessage[] = tokens.map(token => ({
      to: token.expo_push_token,
      sound: 'default',
      title,
      body,
      data: data || {}
    }))

    console.log(`📤 Sending ${messages.length} notification(s)`)

    // Send via Expo Push API
    const response = await fetch(EXPO_PUSH_API, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(messages)
    })

    const result = await response.json()

    console.log('✅ Expo API response:', result)

    // Check for errors in response
    if (result.data) {
      for (const receipt of result.data) {
        if (receipt.status === 'error') {
          console.error('❌ Push notification error:', receipt.message)
        }
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        sent: messages.length,
        result
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200
      }
    )

  } catch (error) {
    console.error('❌ Error sending notification:', error)

    return new Response(
      JSON.stringify({ error: error.message }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500
      }
    )
  }
})
