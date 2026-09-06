/**
 * RevenueCat Webhook Handler
 *
 * Syncs subscription events from RevenueCat to Supabase profiles table
 * Triggers: INITIAL_PURCHASE, RENEWAL, CANCELLATION, EXPIRATION
 *
 * D2 (21 Aug 2026): this had no check that a request actually came from
 * RevenueCat — anyone could POST a fake INITIAL_PURCHASE event and grant
 * any account free premium. RevenueCat signs outbound webhooks with a
 * shared secret you set once in the RevenueCat dashboard (Project
 * Settings → Integrations → Webhooks → "Authorization header value") and
 * it then sends back verbatim as the Authorization header on every
 * request — not HMAC-signed, just a bearer secret, so the check here is a
 * constant-time string compare against REVENUECAT_WEBHOOK_SECRET (set via
 * `supabase secrets set`). No effect today since nothing reads
 * subscription_tier as a gate yet (deferred item, closed while already
 * touching this file per the punch list's own note that it's near-zero
 * marginal cost).
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders as buildCorsHeaders } from '../_shared/cors.ts'

// Constant-time compare so response timing can't leak how much of the
// secret a guess got right.
function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder()
  const aBytes = enc.encode(a)
  const bBytes = enc.encode(b)
  if (aBytes.length !== bBytes.length) return false
  let diff = 0
  for (let i = 0; i < aBytes.length; i++) diff |= aBytes[i] ^ bBytes[i]
  return diff === 0
}

interface RevenueCatEvent {
  type: string
  app_user_id: string
  product_id: string
  expiration_at_ms?: number
  purchased_at_ms?: number
  store: string
  currency: string
  price: number
}

serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req)
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const expectedSecret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET')
  if (!expectedSecret) {
    console.error('REVENUECAT_WEBHOOK_SECRET is not configured — rejecting all webhook events')
    return new Response(JSON.stringify({ error: 'webhook not configured' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
  const authHeader = req.headers.get('Authorization') ?? ''
  const providedSecret = authHeader.replace(/^Bearer\s+/i, '')
  if (!timingSafeEqual(providedSecret, expectedSecret)) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    // Create Supabase admin client
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', // Admin key for bypassing RLS
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    )

    // Parse RevenueCat webhook event
    const event: RevenueCatEvent = await req.json()

    console.log('RevenueCat Event:', event.type, event.app_user_id)

    // Handle different event types
    switch (event.type) {
      case 'INITIAL_PURCHASE':
      case 'RENEWAL':
      case 'UNCANCELLATION': {
        // User purchased or renewed subscription
        const expiresAt = event.expiration_at_ms
          ? new Date(event.expiration_at_ms).toISOString()
          : null

        const { error } = await supabaseAdmin
          .from('profiles')
          .update({
            subscription_tier: 'premium',
            subscription_status: 'active',
            subscription_expires_at: expiresAt,
            revenuecat_customer_id: event.app_user_id,
            updated_at: new Date().toISOString()
          })
          .eq('revenuecat_customer_id', event.app_user_id)

        if (error) {
          console.error('Error updating profile:', error)
          throw error
        }

        console.log('✅ User upgraded to premium:', event.app_user_id)
        break
      }

      case 'CANCELLATION': {
        // User canceled subscription (still active until expiration)
        const { error } = await supabaseAdmin
          .from('profiles')
          .update({
            subscription_status: 'canceled',
            updated_at: new Date().toISOString()
          })
          .eq('revenuecat_customer_id', event.app_user_id)

        if (error) {
          console.error('Error updating profile:', error)
          throw error
        }

        console.log('⚠️ Subscription canceled:', event.app_user_id)
        break
      }

      case 'EXPIRATION': {
        // Subscription expired, downgrade to free
        const { error } = await supabaseAdmin
          .from('profiles')
          .update({
            subscription_tier: 'free',
            subscription_status: 'expired',
            updated_at: new Date().toISOString()
          })
          .eq('revenuecat_customer_id', event.app_user_id)

        if (error) {
          console.error('Error updating profile:', error)
          throw error
        }

        console.log('❌ Subscription expired:', event.app_user_id)
        break
      }

      case 'BILLING_ISSUE': {
        // Payment failed, mark as issue
        const { error } = await supabaseAdmin
          .from('profiles')
          .update({
            subscription_status: 'expired', // Treat billing issues as expiration
            updated_at: new Date().toISOString()
          })
          .eq('revenuecat_customer_id', event.app_user_id)

        if (error) {
          console.error('Error updating profile:', error)
          throw error
        }

        console.log('💳 Billing issue:', event.app_user_id)
        break
      }

      default:
        console.log('ℹ️ Unhandled event type:', event.type)
    }

    // Return success response
    return new Response(
      JSON.stringify({ received: true, event_type: event.type }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200
      }
    )

  } catch (error) {
    console.error('❌ Error processing webhook:', error)

    return new Response(
      JSON.stringify({ error: error.message }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500
      }
    )
  }
})
