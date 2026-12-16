'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AccountChip, AuthGate } from '@/components/AuthGate';
import { brand } from '@/config/brand';
import { displayName, signOut, useAuth } from '@/core/auth';
import { Avatar } from '@/components/Avatar';
import { savePrefs, SCHEMES, squareImage, usePrefs, type ModeId, type UiPrefs } from '@/core/prefs';
import { needsLogin } from '@/core/storage';
import { friendlyError, supabase } from '@/core/supabase';

export default function ProfileRoute() {
  return (
    <AuthGate>
      <Profile />
    </AuthGate>
  );
}

const MODES: { id: ModeId; name: string; note: string }[] = [
  { id: 'system', name: 'Match my computer', note: 'Light by day, dark at night if your computer does that.' },
  { id: 'light', name: 'Light', note: 'Bright panels.' },
  { id: 'dark', name: 'Dark', note: 'Easier on the eyes at night.' },
];

function Profile() {
  const { user } = useAuth();
  const prefs = usePrefs();
  const [name, setName] = useState('');
  const [saved, setSaved] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ a: '', b: '' });
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user) setName(displayName(user) === user.email ? '' : displayName(user));
  }, [user]);

  /** Saves to this browser at once; with accounts also to the account, so other computers get it too. */
  async function update(patch: Partial<UiPrefs>, extra?: { full_name?: string }) {
    const next = savePrefs(patch);
    if (!needsLogin) return { ok: true as const };
    const { error } = await supabase().auth.updateUser({
      data: { ...(extra ?? {}), ui_prefs: { scheme: next.scheme, mode: next.mode, avatar: next.avatar } },
    });
    return error ? { ok: false as const, text: friendlyError(error) } : { ok: true as const };
  }

  async function saveProfile() {
    setBusy(true);
    setSaved(null);
    const r = await update({}, needsLogin ? { full_name: name.trim() } : undefined);
    setBusy(false);
    setSaved(r.ok ? { ok: true, text: 'Profile updated.' } : { ok: false, text: r.text });
  }

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    try {
      const avatar = await squareImage(file, 96);
      const r = await update({ avatar });
      setSaved(r.ok ? { ok: true, text: 'Profile picture updated.' } : { ok: false, text: r.text });
    } catch (e) {
      setSaved({ ok: false, text: (e as Error).message });
    }
  }

  async function changePassword() {
    setPwMsg(null);
    if (pw.a.length < 8) return setPwMsg({ ok: false, text: 'Use at least 8 characters.' });
    if (pw.a !== pw.b) return setPwMsg({ ok: false, text: 'The two passwords do not match.' });
    const { error } = await supabase().auth.updateUser({ password: pw.a });
    if (error) return setPwMsg({ ok: false, text: friendlyError(error) });
    setPw({ a: '', b: '' });
    setPwMsg({ ok: true, text: 'Password changed. Use it next time you sign in.' });
  }

  async function signOutEverywhere() {
    await supabase().auth.signOut({ scope: 'global' });
    window.location.href = '/login';
  }

  const shownName = name.trim() || (user ? displayName(user) : 'You');
  const joined = user?.created_at ? new Date(user.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';

  return (
    <div className="dash profile">
      <div className="dash-head">
        <Link href="/" className="brand"><i />{brand.name}</Link>
        <span className="pill">Profile</span>
        <div className="grow" />
        <Link className="btn" href="/">My apps</Link>
        <AccountChip />
      </div>

      <div className="prof-hero">
        <Avatar src={prefs.avatar} name={shownName} size={84} />
        <div>
          <h1>{shownName}</h1>
          <p className="lede">
            {user?.email ?? 'Saved in this browser'}
            {joined && <> · member since {joined}</>}
          </p>
        </div>
      </div>

      {/* ---------- Appearance ---------- */}
      <section className="prof-sec">
        <div className="prof-side">
          <h2>Appearance</h2>
          <p className="note">Changes the look of {brand.name} only. Your apps keep their own colours.</p>
        </div>
        <div className="prof-main">
          <p className="prof-label">Colour scheme</p>
          <div className="schemes" role="radiogroup" aria-label="Colour scheme">
            {SCHEMES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={prefs.scheme === s.id}
                className={`scheme${prefs.scheme === s.id ? ' cur' : ''}`}
                onClick={() => update({ scheme: s.id })}
              >
                <span className="scheme-bar" style={{ background: `linear-gradient(135deg, ${s.colors.join(', ')})` }} />
                <span className="scheme-dots">
                  {s.colors.map((c) => (
                    <i key={c} style={{ background: c }} />
                  ))}
                </span>
                <b>{s.name}</b>
                {prefs.scheme === s.id && <em>✓ In use</em>}
              </button>
            ))}
          </div>

          <p className="prof-label">Light or dark</p>
          <div className="modes" role="radiogroup" aria-label="Light or dark">
            {MODES.map((m) => (
              <button key={m.id} type="button" role="radio" aria-checked={prefs.mode === m.id} className={`mode${prefs.mode === m.id ? ' cur' : ''}`} onClick={() => update({ mode: m.id })}>
                <span className={`mode-thumb ${m.id}`} aria-hidden />
                <b>{m.name}</b>
                <small>{m.note}</small>
              </button>
            ))}
          </div>

          <label className="check prof-check">
            <input type="checkbox" checked={prefs.tips} onChange={(e) => update({ tips: e.target.checked })} />
            Show the Quick start tips in the editor
          </label>
        </div>
      </section>

      {/* ---------- Profile picture ---------- */}
      <section className="prof-sec">
        <div className="prof-side">
          <h2>Profile picture</h2>
          <p className="note">Shown in the top bar. Square photos look best; we crop and shrink it for you.</p>
        </div>
        <div className="prof-main prof-row">
          <Avatar src={prefs.avatar} name={shownName} size={64} />
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => pickPhoto(e.target.files?.[0])} />
          <button className="btn primary" type="button" onClick={() => fileRef.current?.click()}>
            {prefs.avatar ? 'Change picture' : 'Upload picture'}
          </button>
          {prefs.avatar && (
            <button className="btn" type="button" onClick={() => update({ avatar: '' })}>
              Remove
            </button>
          )}
        </div>
      </section>

      {/* ---------- About you ---------- */}
      {needsLogin && (
        <section className="prof-sec">
          <div className="prof-side">
            <h2>About you</h2>
            <p className="note">Your name appears in the top bar and on the admin page.</p>
          </div>
          <div className="prof-main">
            <label className="field">
              <span>Display name</span>
              <input type="text" value={name} placeholder={user?.email ?? ''} onChange={(e) => setName(e.target.value)} maxLength={60} />
            </label>
            <label className="field">
              <span>Email</span>
              <input type="text" value={user?.email ?? ''} readOnly />
              <small>To use a different email, create a new account with it.</small>
            </label>
          </div>
        </section>
      )}

      {/* ---------- Account ---------- */}
      {needsLogin && (
        <section className="prof-sec">
          <div className="prof-side">
            <h2>Account management</h2>
            <p className="note">Change your password, or sign out on every computer and phone.</p>
          </div>
          <div className="prof-main">
            <div className="prof-grid2">
              <label className="field">
                <span>New password</span>
                <input type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} />
              </label>
              <label className="field">
                <span>Repeat new password</span>
                <input type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
              </label>
            </div>
            {pwMsg && <p className={pwMsg.ok ? 'okmsg' : 'error'}>{pwMsg.text}</p>}
            <div className="prof-row">
              <button className="btn" type="button" onClick={changePassword} disabled={!pw.a}>
                Set new password
              </button>
              <button className="btn" type="button" onClick={signOutEverywhere}>
                Sign out everywhere
              </button>
              <button className="btn" type="button" onClick={signOut}>
                Sign out
              </button>
            </div>
          </div>
        </section>
      )}

      {needsLogin ? (
        <div className="prof-save">
          {saved && <span className={saved.ok ? 'okmsg' : 'error'}>{saved.text}</span>}
          <button className="btn primary" type="button" onClick={saveProfile} disabled={busy}>
            {busy ? 'Saving…' : 'Update profile'}
          </button>
        </div>
      ) : (
        saved && <p className={saved.ok ? 'okmsg' : 'error'}>{saved.text}</p>
      )}
    </div>
  );
}
