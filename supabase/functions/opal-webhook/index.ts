import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // 1. Verify the secret token from Opal
    const authHeader = req.headers.get('Authorization')
    const OPAL_SECRET = Deno.env.get('OPAL_WEBHOOK_SECRET')

    if (!OPAL_SECRET || authHeader !== `Bearer ${OPAL_SECRET}`) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 2. Parse the incoming payload from Opal
    const { title, excerpt, content, category } = await req.json()

    if (!title || !excerpt || !content) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields: title, excerpt, content' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 3. Initialize Supabase client with Service Role key to bypass RLS
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // 4. Insert the new post into the database
    const { data, error } = await supabase
      .from('journey_posts')
      .insert([
        {
          title,
          excerpt,
          content,
          category: category || 'Journey',
          published_at: new Date().toISOString(),
        }
      ])
      .select()
      .single()

    if (error) throw error

    // 5. Return success response
    return new Response(
      JSON.stringify({ success: true, post: data }),
      { status: 201, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Error processing Opal webhook:', error)
    return new Response(
      JSON.stringify({ error: 'Internal Server Error', details: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
