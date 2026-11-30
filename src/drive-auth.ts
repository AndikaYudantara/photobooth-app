import { safeStorage, shell } from "electron";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";

type Credentials = {
	clientId: string;
	clientSecret: string;
	refreshToken: string;
	subject: string;
	email: string;
};

const scope = "openid email https://www.googleapis.com/auth/drive.file";
const tokenUrl = "https://oauth2.googleapis.com/token";

async function tokenRequest(params: URLSearchParams) {
	const response = await fetch(tokenUrl, {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: params,
		signal: AbortSignal.timeout(30000),
	});
	const result: unknown = await response.json();
	if (!response.ok)
		throw new Error(`Google authorization failed (${response.status}). Sign in again.`);
	if (!result || typeof result !== "object")
		throw new Error("Google returned an invalid token response.");
	return result;
}

export class DriveAuth {
	private credentials?: Credentials;
	private accessToken = "";
	private expiresAt = 0;
	private refresh?: Promise<string>;

	constructor(private readonly file: string) {}

	get connected() {
		return !!this.credentials;
	}

	get email() {
		return this.credentials?.email || "";
	}

	async load() {
		let data: Buffer;
		try {
			data = await fs.readFile(this.file);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
			throw error;
		}
		if (!safeStorage.isEncryptionAvailable())
			throw new Error("Windows credential encryption is unavailable.");
		const parsed: unknown = JSON.parse(safeStorage.decryptString(data));
		if (
			!parsed ||
			typeof parsed !== "object" ||
			!("clientId" in parsed) ||
			typeof parsed.clientId !== "string" ||
			!("clientSecret" in parsed) ||
			typeof parsed.clientSecret !== "string" ||
			!("refreshToken" in parsed) ||
			typeof parsed.refreshToken !== "string" ||
			!("subject" in parsed) ||
			typeof parsed.subject !== "string" ||
			!("email" in parsed) ||
			typeof parsed.email !== "string"
		)
			throw new Error("Saved Google credentials are invalid.");
		this.credentials = {
			clientId: parsed.clientId,
			clientSecret: parsed.clientSecret,
			refreshToken: parsed.refreshToken,
			subject: parsed.subject,
			email: parsed.email,
		};
	}

	async connect(clientFile: string) {
		if (!safeStorage.isEncryptionAvailable())
			throw new Error("Windows credential encryption is unavailable.");
		const json: unknown = JSON.parse(await fs.readFile(clientFile, "utf8"));
		if (!json || typeof json !== "object" || !("installed" in json))
			throw new Error("Select a Google OAuth Desktop app JSON file.");
		const installed = json.installed;
		if (
			!installed ||
			typeof installed !== "object" ||
			!("client_id" in installed) ||
			typeof installed.client_id !== "string" ||
			!("client_secret" in installed) ||
			typeof installed.client_secret !== "string"
		)
			throw new Error("The OAuth Desktop app JSON is missing its client ID or secret.");
		if (this.credentials && this.credentials.clientId !== installed.client_id)
			throw new Error("Use the original OAuth client to reconnect this Drive account.");

		const verifier = randomBytes(32).toString("base64url");
		const challenge = createHash("sha256").update(verifier).digest("base64url");
		const state = randomBytes(32).toString("base64url");
		const server = createServer();
		await new Promise<void>((resolve, reject) => {
			server.once("error", reject);
			server.listen(0, "127.0.0.1", () => resolve());
		});
		const address = server.address();
		if (!address || typeof address === "string") {
			server.close();
			throw new Error("Could not start the Google sign-in callback.");
		}
		const redirect = `http://127.0.0.1:${address.port}/callback`;
		const params = new URLSearchParams({
			client_id: installed.client_id,
			redirect_uri: redirect,
			response_type: "code",
			scope,
			access_type: "offline",
			prompt: "consent",
			state,
			code_challenge: challenge,
			code_challenge_method: "S256",
		});
		try {
			const callback = new Promise<string>((resolve, reject) => {
				const timeout = setTimeout(
					() => reject(new Error("Google sign-in timed out.")),
					120000,
				);
				server.on("request", (request, response) => {
					const url = new URL(request.url || "/", redirect);
					if (url.pathname !== "/callback" || url.searchParams.get("state") !== state) {
						response.writeHead(400).end("Invalid sign-in request.");
						return;
					}
					clearTimeout(timeout);
					const code = url.searchParams.get("code");
					if (!code) {
						response.writeHead(400).end("Sign-in was not completed. Return to the app.");
						reject(new Error("Google sign-in was cancelled or denied."));
						return;
					}
					response.writeHead(200, { "Content-Type": "text/plain" });
					response.end("Sign-in received. You can return to the app.");
					resolve(code);
				});
				server.once("close", () => clearTimeout(timeout));
			});
			await shell.openExternal(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
			const code = await callback;
			const result = await tokenRequest(
				new URLSearchParams({
					client_id: installed.client_id,
					client_secret: installed.client_secret,
					code,
					code_verifier: verifier,
					redirect_uri: redirect,
					grant_type: "authorization_code",
				}),
			);
			if (!("refresh_token" in result) || typeof result.refresh_token !== "string")
				throw new Error("Google did not provide a refresh token. Try signing in again.");
			if (!("access_token" in result) || typeof result.access_token !== "string")
				throw new Error("Google did not provide an access token.");
			const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
				headers: { Authorization: `Bearer ${result.access_token}` },
				signal: AbortSignal.timeout(30000),
			});
			if (!profileResponse.ok) throw new Error("Could not verify the Google account.");
			const profile: unknown = await profileResponse.json();
			if (!profile || typeof profile !== "object" || !("sub" in profile) || typeof profile.sub !== "string" || !("email" in profile) || typeof profile.email !== "string")
				throw new Error("Google did not return the account identity.");
			if (this.credentials && this.credentials.subject !== profile.sub)
				throw new Error("Sign in with the same Google account to preserve existing photo links and cleanup.");
			const credentials = {
				clientId: installed.client_id,
				clientSecret: installed.client_secret,
				refreshToken: result.refresh_token,
				subject: profile.sub,
				email: profile.email,
			};
			await fs.mkdir(path.dirname(this.file), { recursive: true });
			const temp = `${this.file}.tmp`;
			await fs.writeFile(temp, safeStorage.encryptString(JSON.stringify(credentials)));
			await fs.rename(temp, this.file);
			this.credentials = credentials;
			this.accessToken = "";
			this.expiresAt = 0;
		} finally {
			server.close();
		}
	}

	async token(): Promise<string> {
		if (!this.credentials) throw new Error("Connect Google Drive first.");
		if (this.accessToken && Date.now() < this.expiresAt - 60000)
			return this.accessToken;
		if (!this.refresh) {
			const credentials = this.credentials;
			this.refresh = (async () => {
				const result = await tokenRequest(
					new URLSearchParams({
						client_id: credentials.clientId,
						client_secret: credentials.clientSecret,
						refresh_token: credentials.refreshToken,
						grant_type: "refresh_token",
					}),
				);
				if (
					!("access_token" in result) ||
					typeof result.access_token !== "string" ||
					!("expires_in" in result) ||
					typeof result.expires_in !== "number"
				)
					throw new Error("Google returned an invalid access token.");
				this.accessToken = result.access_token;
				this.expiresAt = Date.now() + result.expires_in * 1000;
				return this.accessToken;
			})().finally(() => {
				this.refresh = undefined;
			});
		}
		return this.refresh;
	}
}
