import { createClient } from '@supabase/supabase-js';

// Credentials come from the environment (e.g. `node --env-file=.env.local scripts/get-clubs.js`).
// Never hardcode keys here — this file is committed to the repo.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in the environment.');
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function run() {
  const { data } = await supabase.from('clubs').select('name');
  console.log("ALL CLUBS:", data);
  const { data: merlin } = await supabase.from('players').select('first_name, last_name, clubs(name)').ilike('last_name', '%Merlin%');
  console.log("MERLIN:", merlin);
}

run();
