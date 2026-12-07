import { IdentityProviderDID, Web3StatementBuilder } from "@concordium/web-sdk";
import { VerificationRequestV1 } from "@concordium/web-sdk/wasm";
import { describe, expect, it } from "vitest";

import { isAdult, readWalletPresentation, revealIdentity } from "./index";

// Both sign-in requests are built by the SDK, which refuses two statements on one attribute. A
// range proof on dob next to the dob reveal broke every Concordium ID sign-in (2026-12-07).

describe("the sign-in request", () => {
  it("builds for the ID App (anchored request)", () => {
    const issuers = [new IdentityProviderDID("Testnet", 0), new IdentityProviderDID("Testnet", 1)];
    expect(() => VerificationRequestV1.claimsBuilder().addIdentityClaims(issuers, (b) => revealIdentity(b)).getClaims()).not.toThrow();
  });

  it("builds for Concordium Wallet for Web (Web3 ID request), one statement per attribute", () => {
    const statements = new Web3StatementBuilder().addForIdentityCredentials([0, 1], (b) => revealIdentity(b)).getStatements();
    const tags = (statements[0] as { statement: { attributeTag: string }[] }).statement.map((s) => s.attributeTag);
    expect(new Set(tags).size).toBe(tags.length);
    expect(tags).toContain("dob");
  });
});

describe("18 or older, read from the revealed birth date", () => {
  const now = new Date("2026-12-07T00:00:00Z");
  it("counts the birthday itself", () => {
    expect(isAdult("20081207", now)).toBe(true);
    expect(isAdult("20081208", now)).toBe(false);
  });
  it("refuses a missing or malformed date", () => {
    expect(isAdult(undefined, now)).toBe(false);
    expect(isAdult("2008-12", now)).toBe(false);
  });

  it("signs a worker in from a request with no range proof, and refuses a minor", () => {
    const asked = new Web3StatementBuilder().addForIdentityCredentials([0, 1], (b) => revealIdentity(b)).getStatements();
    const proof = (dob: string) =>
      ({
        verifiableCredential: [
          {
            type: ["VerifiableCredential", "ConcordiumVerifiableCredential"],
            issuer: "did:ccd:testnet:idp:0",
            credentialSubject: {
              id: "did:ccd:testnet:cred:abc",
              statement: (asked[0] as { statement: object[] }).statement,
              proof: {
                type: "ConcordiumZKProofV3",
                created: "",
                proofValue: ["PH", "P1234567", "PH", "Juan", "Dela Cruz", dob].map((attribute) => ({ type: "RevealAttribute", attribute, proof: "" })),
              },
            },
          },
        ],
      }) as unknown as Parameters<typeof readWalletPresentation>[0];
    const worker = readWalletPresentation(proof("19950407"), asked, "p".repeat(32));
    expect(worker.provenAttributes).toEqual({ age_over_18: "true", residency: "PH" });
    expect(() => readWalletPresentation(proof("20150101"), asked, "p".repeat(32))).toThrow(/18 or older/);
  });
});
