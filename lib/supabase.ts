import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

type WriteError = { code?: string; statusCode?: string | number; status?: number };

let pendingGuestSession: Promise<void> | undefined;

async function startGuestSession() {
  const { error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
}

// Public writes work with the project's anon policies. If a policy requires
// an authenticated role, retry that rejected write once with a guest session.
export async function writeAsGuest<T extends { error: WriteError | null }>(
  write: () => PromiseLike<T>,
): Promise<T> {
  const { data: before } = await supabase.auth.getSession();
  const result = await write();
  const error = result.error;
  const status = Number(error?.statusCode ?? error?.status);
  if (before.session || (error?.code !== "42501" && status !== 401 && status !== 403)) return result;

  const { data, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!data.session) {
    pendingGuestSession ??= startGuestSession().finally(() => {
      pendingGuestSession = undefined;
    });
    await pendingGuestSession;
  }
  return await write();
}
