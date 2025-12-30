import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    
    // Create admin client with service role
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    })

    // Verify the requesting user is a super admin or manager
    const authHeader = req.headers.get('Authorization')!
    const token = authHeader.replace('Bearer ', '')
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token)
    
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Get request body
    const { email, password, fullName, role, universityId, assignedUniversityIds } = await req.json()

    // Check if user is super admin or manager
    const { data: roleCheck } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .single()

    if (!roleCheck || (roleCheck.role !== 'super_admin' && roleCheck.role !== 'manager')) {
      return new Response(
        JSON.stringify({ error: 'Forbidden: Only super admins and managers can create users' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Managers cannot create super_admins or other managers
    if (roleCheck.role === 'manager' && (role === 'super_admin' || role === 'manager')) {
      return new Response(
        JSON.stringify({ error: 'Forbidden: Managers cannot create super admin or manager accounts' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Validate input
    if (!email || !password || !fullName || !role) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (role === 'university_admin' && !universityId) {
      return new Response(
        JSON.stringify({ error: 'University ID required for university admins' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (role === 'inspector' && (!assignedUniversityIds || assignedUniversityIds.length === 0)) {
      return new Response(
        JSON.stringify({ error: 'At least one university must be assigned to the inspector' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Create the user using admin client
    const { data: userData, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // Auto-confirm email
      user_metadata: {
        full_name: fullName,
      },
    })

    if (createError || !userData.user) {
      console.error('Error creating user:', createError)
      return new Response(
        JSON.stringify({ error: createError?.message || 'Failed to create user' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Insert user role (service role bypasses RLS)
    const { error: roleError } = await supabaseAdmin
      .from('user_roles')
      .insert({
        user_id: userData.user.id,
        role: role,
        university_id: role === 'university_admin' ? universityId : null,
      })

    if (roleError) {
      console.error('Error assigning role:', roleError)
      // Rollback: delete the user
      await supabaseAdmin.auth.admin.deleteUser(userData.user.id)
      return new Response(
        JSON.stringify({ error: 'Failed to assign role' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // If inspector, create university assignments
    if (role === 'inspector' && assignedUniversityIds && assignedUniversityIds.length > 0) {
      const assignments = assignedUniversityIds.map((uniId: string) => ({
        inspector_id: userData.user.id,
        university_id: uniId,
        assigned_by: user.id,
      }))

      const { error: assignError } = await supabaseAdmin
        .from('inspector_assignments')
        .insert(assignments)

      if (assignError) {
        console.error('Error creating inspector assignments:', assignError)
        // Rollback: delete the user role and user
        await supabaseAdmin.from('user_roles').delete().eq('user_id', userData.user.id)
        await supabaseAdmin.auth.admin.deleteUser(userData.user.id)
        return new Response(
          JSON.stringify({ error: 'Failed to assign universities to inspector' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        user: {
          id: userData.user.id,
          email: userData.user.email,
        }
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Unexpected error:', error)
    const errorMessage = error instanceof Error ? error.message : 'Internal server error'
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})