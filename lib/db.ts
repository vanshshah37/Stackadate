import { createClient } from '@supabase/supabase-js'
export const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_KEY!)

// every browser gets a silent account, saved in localStorage
let ready: Promise<void> | null = null
export const ensureUser = () => ready ??= (async () => {
  const { data } = await db.auth.getSession()
  if (data.session) return
  const { error } = await db.auth.signInAnonymously()
  if (error) { ready = null; throw error }
})()
