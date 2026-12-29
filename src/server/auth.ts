import { DrizzleAdapter } from "@auth/drizzle-adapter";
import bcrypt from "bcryptjs";
import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GitHubProvider from "next-auth/providers/github";
import GoogleProvider from "next-auth/providers/google";
import { env } from "~/env";
import authConfig from "~/server/auth.config";
import { db } from "~/server/db";
import {
	accounts,
	sessions,
	users,
	verificationTokens,
} from "~/server/db/schema";

export const { handlers, auth, signIn, signOut } = NextAuth({
	...authConfig,
	adapter: DrizzleAdapter(db, {
		usersTable: users,
		accountsTable: accounts,
		sessionsTable: sessions,
		verificationTokensTable: verificationTokens,
	}),
	secret: env.AUTH_SECRET,
	providers: [
		...(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
			? [
					GitHubProvider({
						clientId: process.env.GITHUB_CLIENT_ID,
						clientSecret: process.env.GITHUB_CLIENT_SECRET,
					}),
				]
			: []),
		...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
			? [
					GoogleProvider({
						clientId: process.env.GOOGLE_CLIENT_ID,
						clientSecret: process.env.GOOGLE_CLIENT_SECRET,
					}),
				]
			: []),
		CredentialsProvider({
			name: "Credentials",
			credentials: {
				identifier: { label: "Email or Phone", type: "text" },
				password: { label: "Password", type: "password" },
			},
			async authorize(credentials) {
				if (!credentials?.identifier || !credentials?.password) return null;

				const identifier = String(credentials.identifier).trim();
				const normalizedEmail = identifier.toLowerCase();
				const password = String(credentials.password);

				const existingUser = await db.query.users.findFirst({
					where: (u, { eq, or }) =>
						or(eq(u.email, normalizedEmail), eq(u.phone, identifier)),
				});

				if (!existingUser || !existingUser.passwordHash) return null;
				if (existingUser.isActive === false) return null;

				const isValid = await bcrypt.compare(
					password,
					existingUser.passwordHash,
				);
				if (!isValid) return null;

				return {
					id: existingUser.id,
					name: existingUser.name,
					email: existingUser.email,
					image: existingUser.image,
					systemRole: existingUser.systemRole,
				};
			},
		}),
	],
});
