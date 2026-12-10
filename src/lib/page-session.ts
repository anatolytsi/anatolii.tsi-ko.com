import type { Session } from 'next-auth';

import type { Role } from '@/lib/roles';

/** The part of the session the client reads (Navbar); next-auth's `User` also carries a server-only `id`. */
export type PageSession = { user: { name: string | null; email?: string; role?: Role }; expires: string };

/**
 * The session a page passes to `SessionProvider` as a prop, so that it does not fetch /api/auth/session itself:
 * `null` for an anonymous visitor (next-auth v4 skips the fetch for null, not for undefined). Built field by field
 * because page props must be JSON: next-auth leaves `user.image: undefined`. A response with a non-null session must
 * be `private, no-store`.
 */
export const pageSession = (session: Session | null): PageSession | null => {
  if (!session?.user) return null;
  const { name, email, role } = session.user;
  return {
    user: { name: name ?? null, ...(email ? { email } : {}), ...(role ? { role } : {}) },
    expires: session.expires,
  };
};
