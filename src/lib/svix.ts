import { Svix } from "svix";
import { env } from "~/env";

let _svix: Svix | null = null;

export function getSvixClient(): Svix {
	if (!_svix) {
		const token = env.SVIX_TOKEN || process.env.SVIX_TOKEN || "";
		if (!token) {
			throw new Error("SVIX_TOKEN is not configured.");
		}
		_svix = new Svix(token);
	}
	return _svix;
}

// Lazy proxy so importing `svix` never throws at build time when SVIX_TOKEN is unset.
export const svix: Svix = new Proxy({} as Svix, {
	get(_target, prop) {
		const client = getSvixClient();
		const value = Reflect.get(client, prop, client);
		return typeof value === "function" ? value.bind(client) : value;
	},
});
