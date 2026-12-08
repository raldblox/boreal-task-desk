import { describe, expect, it } from "vitest";

import { createPayPalAccounts, LOGIN_SCOPES, missingScopes, paypalPseudonym, profileFrom } from "./accounts";
import type { PayPalClient } from "./client";

const calls: { method: string; path: string; body?: unknown }[] = [];
const client: PayPalClient = {
  async request(method, path, options) {
    calls.push({ method, path, body: options?.body });
    if (path === "/v3/vault/setup-tokens") {
      return { id: "SETUP-1", status: "PAYER_ACTION_REQUIRED", links: [{ rel: "approve", href: "https://paypal.test/approve/SETUP-1" }] } as never;
    }
    return { id: "VAULT-1", payment_source: { paypal: { email_address: "owner@example.com" } } } as never;
  },
};

let appScope = "openid https://uri.paypal.com/payments/payouts";
const fakeFetch: typeof fetch = async (input, init) => {
  const url = String(input);
  if (url.endsWith("/v1/oauth2/token") && String(init?.body).includes("client_credentials")) {
    return Response.json({ access_token: "app-token", scope: appScope });
  }
  if (url.endsWith("/v1/oauth2/token")) return Response.json({ access_token: "user-token" });
  if (url.includes("/v1/identity/oauth2/userinfo")) {
    return Response.json({ payer_id: "PAYER1", verified_account: "true", emails: [{ value: "old@example.com" }, { value: "maria@example.com", primary: true }] });
  }
  return new Response("not found", { status: 404 });
};

const accounts = createPayPalAccounts({
  client,
  clientId: "client-id",
  clientSecret: "client-secret",
  baseUrl: "https://api.paypal.test",
  webUrl: "https://www.paypal.test",
  fetch: fakeFetch,
});

describe("connecting PayPal accounts", () => {
  it("offers saving accounts only when PayPal granted the app the Vault scope", async () => {
    expect(await accounts.canSaveAccounts()).toBe(false);
    appScope += " https://uri.paypal.com/services/vault/payment-tokens/readwrite";
    const fresh = createPayPalAccounts({ client, clientId: "c", clientSecret: "s", baseUrl: "https://api.paypal.test", webUrl: "https://www.paypal.test", fetch: fakeFetch });
    expect(await fresh.canSaveAccounts()).toBe(true);
    expect(fresh.loginEnabled).toBe(false);
  });

  it("saves an owner's account without a purchase", async () => {
    const started = await accounts.startSaving({ returnUrl: "https://boreal.test/paypal/saved", cancelUrl: "https://boreal.test/me" });
    expect(started).toEqual({ setupTokenId: "SETUP-1", approveUrl: "https://paypal.test/approve/SETUP-1" });
    expect(calls[0]!.body).toMatchObject({
      payment_source: { paypal: { usage_type: "MERCHANT", experience_context: { return_url: "https://boreal.test/paypal/saved" } } },
    });

    expect(await accounts.finishSaving("SETUP-1")).toEqual({ vaultId: "VAULT-1", email: "owner@example.com" });
    expect(calls[1]).toMatchObject({
      path: "/v3/vault/payment-tokens",
      body: { payment_source: { token: { id: "SETUP-1", type: "SETUP_TOKEN" } } },
    });
  });

  it("logs a worker in with PayPal and reads their primary email", async () => {
    const url = new URL(accounts.loginUrl({ redirectUri: "https://boreal.test/paypal/login/done", state: "abc" }));
    expect(url.origin + url.pathname).toBe("https://www.paypal.test/connect/");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "client-id",
      response_type: "code",
      scope: "openid email https://uri.paypal.com/services/paypalattributes",
      redirect_uri: "https://boreal.test/paypal/login/done",
      state: "abc",
    });
    expect(await accounts.loggedIn({ code: "code-1" })).toEqual({ email: "maria@example.com", payerId: "PAYER1", verified: true });
  });

  it("says why PayPal refused the account's details, and which login options the app lacks", async () => {
    const refusing: typeof fetch = async (input) => {
      if (String(input).endsWith("/v1/oauth2/token")) return Response.json({ access_token: "user-token", scope: "openid" });
      return Response.json(
        { error: "insufficient_scope", error_description: "Access token does not have required scope" },
        { status: 400, headers: { "paypal-debug-id": "dbg-1" } },
      );
    };
    const login = createPayPalAccounts({ client, clientId: "c", clientSecret: "s", baseUrl: "https://api.paypal.test", webUrl: "https://www.paypal.test", fetch: refusing });
    const error = await login.loggedIn({ code: "code-1" }).catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 400, errorName: "insufficient_scope", debugId: "dbg-1" });
    expect(String((error as Error).message)).toMatch(/Access token does not have required scope/);
    expect(String((error as Error).message)).toMatch(/don't grant email, https:\/\/uri.paypal.com\/services\/paypalattributes/);
    expect(String((error as Error).message)).not.toContain("user-token");
  });

  it("reports PayPal's reason when it refuses the login code", async () => {
    const refusing: typeof fetch = async () => Response.json({ error: "invalid_grant", error_description: "Authorization code expired" }, { status: 400 });
    const login = createPayPalAccounts({ client, clientId: "c", clientSecret: "s", baseUrl: "https://api.paypal.test", webUrl: "https://www.paypal.test", fetch: refusing });
    await expect(login.loggedIn({ code: "old" })).rejects.toThrow(/didn't accept the login: PayPal invalid_grant: Authorization code expired/);
  });

  it("asks for and reads name, address and phone only when the site turns the profile on, never the birth date", async () => {
    const answer = {
      payer_id: "PAYER1",
      verified_account: true,
      emails: [{ value: "maria@example.com", primary: true }],
      name: "  Maria\n Santos ",
      given_name: "Maria",
      family_name: "Santos",
      birthdate: "1990-01-01",
      phone_number: "+351 912 345 678",
      address: { street_address: "Rua 1", locality: "Lisbon", region: "", postal_code: "1000-001", country: "pt" },
      age_range: "25-34",
      account_type: "PERSONAL",
    };
    const sharing: typeof fetch = async (input) =>
      String(input).endsWith("/v1/oauth2/token") ? Response.json({ access_token: "user-token" }) : Response.json(answer);
    const options = { client, clientId: "c", clientSecret: "s", baseUrl: "https://api.paypal.test", webUrl: "https://www.paypal.test", fetch: sharing };

    const plain = createPayPalAccounts(options);
    expect(new URL(plain.loginUrl({ redirectUri: "https://boreal.test/d", state: "s" })).searchParams.get("scope")).toBe(LOGIN_SCOPES);
    expect((await plain.loggedIn({ code: "c" })).profile).toBeUndefined();

    const withProfile = createPayPalAccounts({ ...options, loginProfile: true });
    expect(new URL(withProfile.loginUrl({ redirectUri: "https://boreal.test/d", state: "s" })).searchParams.get("scope")).toBe(
      `${LOGIN_SCOPES} profile address phone`,
    );
    const login = await withProfile.loggedIn({ code: "c" });
    expect(login.profile).toEqual({
      name: "Maria Santos",
      givenName: "Maria",
      familyName: "Santos",
      phone: "+351 912 345 678",
      address: { street: "Rua 1", city: "Lisbon", postalCode: "1000-001", country: "PT" },
      ageRange: "25-34",
      accountType: "PERSONAL",
    });
    expect(JSON.stringify(login)).not.toContain("1990");
  });

  it("keeps no profile when PayPal shares none of it", () => {
    expect(profileFrom({ payer_id: "P", address: { country: "Portugal" } })).toBeUndefined();
  });

  it("lists only the login scopes PayPal left off", () => {
    expect(missingScopes(undefined)).toEqual([]);
    expect(missingScopes("openid email https://uri.paypal.com/services/paypalattributes")).toEqual([]);
    expect(missingScopes("openid profile")).toEqual(["email", "https://uri.paypal.com/services/paypalattributes"]);
  });

  it("keeps only a keyed hash of the payer id", () => {
    const secret = "s".repeat(32);
    const ref = paypalPseudonym("PAYER1", secret);
    expect(ref).toMatch(/^pp:[0-9a-f]{64}$/);
    expect(ref).not.toContain("PAYER1");
    expect(paypalPseudonym("PAYER1", secret)).toBe(ref);
    expect(paypalPseudonym("PAYER2", secret)).not.toBe(ref);
    expect(paypalPseudonym("PAYER1", "t".repeat(32))).not.toBe(ref);
  });
});
