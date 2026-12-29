import type { DefaultSession, NextAuthConfig } from "next-auth";

declare module "next-auth" {
	interface Session extends DefaultSession {
		user: {
			id: string;
			systemRole: "SUPER_ADMIN" | "USER";
			organizationId: string;
		} & DefaultSession["user"];
	}

	interface User {
		systemRole?: "SUPER_ADMIN" | "USER";
	}
}

/**
 * Edge-compatible NextAuth configuration (no database driver, bcrypt, or Node-only imports).
 * Used by src/middleware.ts in Vercel Edge Runtime.
 */
const authConfig: NextAuthConfig = {
	session: { strategy: "jwt" },
	secret: process.env.AUTH_SECRET || "devcrm-secret-key-change-in-production",
	pages: {
		signIn: "/login",
	},
	providers: [],
	callbacks: {
		jwt({ token, user }) {
			if (user) {
				token.id = user.id;
				token.systemRole = user.systemRole ?? "USER";
			}
			return token;
		},
		session({ session, token }) {
			if (session.user && token.id) {
				session.user.id = token.id as string;
				session.user.systemRole =
					(token.systemRole as "SUPER_ADMIN" | "USER") ?? "USER";
			}
			return session;
		},
	},
};

export default authConfig;
