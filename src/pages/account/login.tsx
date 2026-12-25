import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { type FormEvent, useState } from 'react';
import { signIn, signOut, useSession } from 'next-auth/react';

import cv from '@/components/cv/Cv.module.scss';
import { safeCallbackUrl } from '@/lib/safe-callback';
import ui from '@/components/common/ui.module.scss';
import s from './login.module.scss';

const WRONG = 'Wrong username or password.';

/**
 * The admin's sign-in page (`pages.signIn` and `pages.error` in src/lib/auth-options.ts). A throttled login is answered
 * like a wrong password by the server, so this page cannot tell the two apart and shows the same message.
 */
export default function Login() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // NextAuth sends errors here as ?error=...; the code itself is not shown.
  const shownError = error ?? (router.query.error ? 'Sign-in failed. Try again.' : null);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const result = await signIn('credentials', {
        redirect: false,
        username: String(form.get('username') ?? ''),
        password: String(form.get('password') ?? ''),
      });
      if (result?.ok && !result.error) {
        // A full load, so every page renders its admin state on the server.
        window.location.assign(safeCallbackUrl(router.query.callbackUrl, window.location.origin));
        return;
      }
      setError(WRONG);
    } catch {
      setError('The server did not answer. Try again.');
    }
    setBusy(false);
  };

  return (
    <>
      <Head>
        <title>Sign in</title>
        <meta name="robots" content="noindex" />
      </Head>
      <div className={`${cv.sheet} ${s.sheet}`}>
        <h1 className={s.h1}>{session ? 'Signed in' : 'Sign in'}</h1>
        {session ? (
          <>
            <p className={s.sub}>As {session.user?.name ?? 'the admin'}.</p>
            <p className={`${cv.lnk} ${s.after}`}>
              <Link href="/">Home</Link>
              <Link href="/resume">CV</Link>
              <button type="button" className={s.linkBtn} onClick={() => { signOut(); }}>Log out</button>
            </p>
          </>
        ) : (
          <>
            <p className={s.sub}>Admin only.</p>
            {shownError && <p className={s.err} role="alert">{shownError}</p>}
            <form onSubmit={onSubmit} noValidate>
              <div className={s.fl}>
                <label htmlFor="login-user">Username</label>
                <input id="login-user" name="username" autoComplete="username" required
                  aria-invalid={shownError === WRONG || undefined} />
              </div>
              <div className={s.fl}>
                <label htmlFor="login-pass">Password</label>
                <input id="login-pass" name="password" type="password" autoComplete="current-password" required
                  aria-invalid={shownError === WRONG || undefined} />
              </div>
              <button className={`${ui.btn} ${s.submit}`} type="submit" disabled={busy || status === 'loading'}>
                {busy ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          </>
        )}
      </div>
    </>
  );
}
