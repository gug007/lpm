import { expect, it } from "vitest";
import { prefixName } from "./peer/markers";
import { envSecret, keychainLabel, keychainReference } from "./envSecret";

it("tells a reference from a value", () => {
  expect(envSecret("op://Dev/Stripe/secret key")).toEqual({
    store: "onePassword",
    place: "Dev › Stripe › secret key",
  });
  expect(envSecret(" op://Dev/Login/one-time password?attribute=otp ")?.place).toBe("Dev › Login › one-time password");
  expect(envSecret("keychain://saas-app/KEY")).toEqual({ store: "keychain", place: "saas-app › KEY" });
  for (const plain of ["", "3000", "https://op.example", "see op://x/y/z"]) expect(envSecret(plain)).toBeNull();
});

it("names a keychain secret after the project, wherever it runs", () => {
  expect(keychainReference("shop", " STRIPE_KEY ")).toBe("keychain://shop/STRIPE_KEY");
  expect(keychainReference(prefixName("a1b2c3d4", "shop"), "KEY")).toBe("keychain://shop/KEY");
  expect(keychainReference("", "KEY")).toBe("keychain://KEY");
});

it("says whose keychain it is", () => {
  expect(keychainLabel("macos", "shop")).toBe("Keychain on this Mac");
  expect(keychainLabel("windows", prefixName("a1b2c3d4", "shop"))).toBe("Credential Manager on the project’s PC");
});
