import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  decryptField,
  encryptField,
  FieldEncryptionError,
  generateFieldKey,
  isEncryptedToken,
  keyIdOf,
  loadKeyring,
  needsReencryption,
  parseKey,
} from "./field-encryption";

// A fixed key that exists only in tests.
const TEST_KEY = Buffer.alloc(32, 7).toString("base64");
const OTHER_KEY = Buffer.alloc(32, 9).toString("base64");
const ring = loadKeyring({ FIELD_ENCRYPTION_KEY: TEST_KEY });
const AAD = "employee_sensitive:abc:panNumber";

describe("generateFieldKey / parseKey", () => {
  it("generates a 32-byte base64 key that parses", () => {
    const key = generateFieldKey();
    assert.equal(Buffer.from(key, "base64").length, 32);
    assert.equal(parseKey(key).key.length, 32);
    assert.notEqual(generateFieldKey(), key);
  });

  it("rejects wrong lengths, typos and empty values with a helpful message", () => {
    for (const bad of ["", "short", Buffer.alloc(16).toString("base64"), Buffer.alloc(33).toString("base64"), `${TEST_KEY.slice(0, 40)}!!!!`]) {
      assert.throws(() => parseKey(bad), (e: Error) => e instanceof FieldEncryptionError && /32-byte key/.test(e.message) && /secret:field/.test(e.message));
    }
  });

  it("accepts base64url and surrounding whitespace", () => {
    const url = Buffer.alloc(32, 255).toString("base64url");
    assert.equal(parseKey(`  ${url}\n`).id, parseKey(Buffer.alloc(32, 255).toString("base64")).id);
  });
});

describe("loadKeyring", () => {
  it("fails with a clear message when the key is missing", () => {
    for (const env of [{}, { FIELD_ENCRYPTION_KEY: "" }, { FIELD_ENCRYPTION_KEY: "   " }]) {
      assert.throws(() => loadKeyring(env), /FIELD_ENCRYPTION_KEY is not set/);
    }
  });

  it("includes previous keys for rotation and ignores duplicates", () => {
    const keyring = loadKeyring({ FIELD_ENCRYPTION_KEY: TEST_KEY, FIELD_ENCRYPTION_KEY_PREVIOUS: `${OTHER_KEY}, ${TEST_KEY},` });
    assert.equal(keyring.byId.size, 2);
    assert.equal(keyring.current.id, keyIdOf(Buffer.from(TEST_KEY, "base64")));
  });

  it("rejects an invalid previous key by name", () => {
    assert.throws(() => loadKeyring({ FIELD_ENCRYPTION_KEY: TEST_KEY, FIELD_ENCRYPTION_KEY_PREVIOUS: "nope" }), /FIELD_ENCRYPTION_KEY_PREVIOUS/);
  });
});

describe("encryptField / decryptField", () => {
  it("round-trips ASCII, unicode and empty-ish values", () => {
    for (const value of ["ABCDE1234F", "HDFC0001234", "1234", "Zürich Bank ₹", "x"]) {
      const token = encryptField(value, ring, AAD);
      assert.equal(decryptField(token, ring, AAD), value);
    }
  });

  it("uses the versioned format and never contains the plaintext", () => {
    const token = encryptField("ABCDE1234F", ring, AAD);
    assert.ok(isEncryptedToken(token));
    assert.match(token, /^enc:v1:[0-9a-f]{8}:[\w-]+:[\w-]+:[\w-]+$/);
    assert.ok(!token.includes("ABCDE1234F"));
    assert.equal(token.split(":")[2], ring.current.id);
  });

  it("produces a different token every time (random nonce)", () => {
    assert.notEqual(encryptField("same", ring, AAD), encryptField("same", ring, AAD));
  });

  it("detects tampering with the ciphertext, tag, nonce or key id", () => {
    const token = encryptField("ABCDE1234F", ring, AAD);
    const parts = token.split(":");
    const flip = (value: string) => (value[0] === "A" ? "B" : "A") + value.slice(1);
    for (const index of [3, 4, 5]) {
      const copy = [...parts];
      copy[index] = flip(copy[index]);
      assert.throws(() => decryptField(copy.join(":"), ring, AAD), /could not be verified/, `part ${index}`);
    }
    assert.throws(() => decryptField(token.slice(0, -4), ring, AAD), FieldEncryptionError);
    assert.throws(() => decryptField(`${token}AAAA`, ring, AAD), FieldEncryptionError);
  });

  it("refuses a token moved to another record or field (context binding)", () => {
    const token = encryptField("ABCDE1234F", ring, AAD);
    assert.throws(() => decryptField(token, ring, "employee_sensitive:other:panNumber"), /could not be verified/);
    assert.throws(() => decryptField(token, ring, "employee_sensitive:abc:uanNumber"), /could not be verified/);
  });

  it("refuses malformed, unversioned and plaintext values", () => {
    for (const bad of ["", "plain value", "enc:v1:abc", "enc:v9:00000000:a:b:c", "x:v1:00000000:a:b:c"]) {
      assert.throws(() => decryptField(bad, ring, AAD), FieldEncryptionError);
    }
    assert.equal(isEncryptedToken("ABCDE1234F"), false);
  });

  it("fails with the wrong key and says which key is missing", () => {
    const token = encryptField("ABCDE1234F", ring, AAD);
    const other = loadKeyring({ FIELD_ENCRYPTION_KEY: OTHER_KEY });
    assert.throws(() => decryptField(token, other, AAD), /not configured/);
  });

  it("supports key rotation: old tokens open with the previous key, new writes use the new key", () => {
    const oldToken = encryptField("1234567890", ring, AAD);
    const rotated = loadKeyring({ FIELD_ENCRYPTION_KEY: OTHER_KEY, FIELD_ENCRYPTION_KEY_PREVIOUS: TEST_KEY });
    assert.equal(decryptField(oldToken, rotated, AAD), "1234567890");
    assert.equal(needsReencryption(oldToken, rotated), true);

    const fresh = encryptField("1234567890", rotated, AAD);
    assert.equal(needsReencryption(fresh, rotated), false);
    assert.equal(decryptField(fresh, rotated, AAD), "1234567890");
    // Without the previous key the old token no longer opens, the new one still does.
    const onlyNew = loadKeyring({ FIELD_ENCRYPTION_KEY: OTHER_KEY });
    assert.throws(() => decryptField(oldToken, onlyNew, AAD), /not configured/);
    assert.equal(decryptField(fresh, onlyNew, AAD), "1234567890");
  });

  it("does not leak the plaintext or key in error messages", () => {
    const token = encryptField("SECRETVALUE99", ring, AAD);
    try {
      decryptField(token.slice(0, -3) + "AAA", ring, AAD);
      assert.fail("should throw");
    } catch (error) {
      const message = (error as Error).message;
      assert.ok(!message.includes("SECRETVALUE99"));
      assert.ok(!message.includes(TEST_KEY));
    }
  });
});
