'use client';
import { useEffect } from 'react';
import { applyPrefs, readPrefs, savePrefs, type UiPrefs } from '@/core/prefs';
import { needsLogin } from '@/core/storage';
import { supabase } from '@/core/supabase';

/**
 * Applies the person's builder colours on every page, and brings in the
 * settings saved on their account (so a new computer gets the same look).
 */
export function PrefsBoot() {
  useEffect(() => {
    applyPrefs(readPrefs());
    if (!needsLogin) return;
    const sb = supabase();
    const pull = (meta: unknown) => {
      const ui = (meta as { ui_prefs?: Partial<UiPrefs> } | undefined)?.ui_prefs;
      if (!ui) return;
      const cur = readPrefs();
      if (ui.scheme !== cur.scheme || ui.mode !== cur.mode || (ui.avatar ?? '') !== cur.avatar) savePrefs({ scheme: ui.scheme, mode: ui.mode, avatar: ui.avatar ?? '' });
    };
    sb.auth.getSession().then(({ data }) => pull(data.session?.user.user_metadata));
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN') pull(session?.user.user_metadata);
    });
    return () => sub.subscription.unsubscribe();
  }, []);
  return null;
}
