import NextAuth, { CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';

export const STAFF_ROLES = ['admin', 'editor', 'staff'];

class InvalidLogin extends CredentialsSignin {
  code = 'invalid_credentials';
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: 'jwt', maxAge: 60 * 60 * 12 },
  trustHost: true,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        const email = String(credentials?.email || '').trim().toLowerCase();
        const password = String(credentials?.password || '');
        if (!email || !password) throw new InvalidLogin();

        if (process.env.USE_MOCK_DB === 'true') {
          if (email === 'admin@gameout.local' && password === 'gameout123') {
            return { id: '1', email: 'admin@gameout.local', role: 'admin' };
          }
          throw new InvalidLogin();
        }

        const db = getDb();
        const [user] = await db
          .select()
          .from(schema.users)
          .where(eq(schema.users.email, email))
          .limit(1);

        if (!user || !STAFF_ROLES.includes(user.role)) throw new InvalidLogin();
        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) throw new InvalidLogin();

        return { id: String(user.id), email: user.email, role: user.role };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) token.role = user.role;
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub;
        session.user.role = token.role;
      }
      return session;
    },
  },
});

/** คืนข้อมูลทีมงานจาก session หรือ null ถ้าไม่ได้ล็อกอิน/ไม่มีสิทธิ์ */
export async function getStaff() {
  const session = await auth();
  const role = session?.user?.role;
  if (!session?.user || !STAFF_ROLES.includes(role)) return null;
  return { id: session.user.id, email: session.user.email, role };
}
