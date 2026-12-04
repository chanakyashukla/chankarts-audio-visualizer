#!/usr/bin/env node
// ChankArts licence signing tool - run OFFLINE on the owner's machine.
// The private key created here NEVER goes into the app or the repository.
//
// Usage:
//   node tools/gen-licence.mjs keygen [--out DIR]
//       Generate a new Ed25519 keypair (once). Prints the public key to
//       embed in the app. Keep the private key file safe and offline.
//
//   node tools/gen-licence.mjs sign --key FILE --id CHANK-0001 --machine HEX [--email buyer@x]
//       Sign a Premium licence token for one customer's Activation ID
//       (the app shows it in Go Premium -> I've completed my purchase).
//
//   node tools/gen-licence.mjs verify --key FILE --token TOKEN
//       Self-check a token before emailing it.
//
// No dependencies: uses Node's built-in Ed25519 (node:crypto).

import { generateKeyPairSync, createPrivateKey, createPublicKey, sign as edSign, verify as edVerify } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const TOKEN_PREFIX = "CAVL1.";

const b64url = (buf) => Buffer.from(buf).toString("base64url");
const fromB64url = (s) => Buffer.from(s, "base64url");

function loadKeyPair(path) {
  const privPem = readFileSync(path, "utf8");
  const privateKey = createPrivateKey(privPem);
  const jwk = privateKey.export({ format: "jwk" });
  const publicKey = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: jwk.x }, format: "jwk" });
  return { privateKey, publicKey };
}

function signToken({ privateKey, id, machine, issued, email }) {
  const payload = {
    v: 1,
    id,
    tier: "premium",
    m: machine.toLowerCase(),
    i: issued,
  };
  if (email) payload.e = email;
  const payloadSegment = b64url(Buffer.from(JSON.stringify(payload), "utf8"));
  const signature = edSign(null, Buffer.from(payloadSegment, "utf8"), privateKey);
  return `${TOKEN_PREFIX}${payloadSegment}.${b64url(signature)}`;
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) args[a.slice(2)] = argv[++i];
    else args._.push(a);
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const command = args._[0];

if (command === "keygen") {
  const outDir = args.out ?? ".";
  mkdirSync(outDir, { recursive: true });
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const privPem = privateKey.export({ type: "pkcs8", format: "pem" });
  const pubRaw = Buffer.from(publicKey.export({ format: "jwk" }).x, "base64url").toString("hex");
  const privPath = join(outDir, "chankarts-licence-private-key.pem");
  writeFileSync(privPath, privPem, { mode: 0o600 });
  writeFileSync(join(outDir, "chankarts-licence-public-key.txt"), pubRaw + "\n");
  console.log("PRIVATE KEY (keep offline, never share):", privPath);
  console.log("PUBLIC KEY to embed in the app (hex):");
  console.log(pubRaw);
} else if (command === "sign") {
  if (!args.key || !args.id || !args.machine) {
    console.error("sign requires --key FILE --id CHANK-XXXX --machine <activation-id-hex>");
    process.exit(1);
  }
  const { privateKey } = loadKeyPair(args.key);
  const machine = args.machine.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(machine)) {
    console.error("Activation ID must be 64 hex characters (shown in the app).");
    process.exit(1);
  }
  const token = signToken({
    privateKey,
    id: args.id.trim(),
    machine,
    issued: args.issued ?? new Date().toISOString(),
    email: args.email,
  });
  console.log(token);
} else if (command === "verify") {
  const { publicKey, privateKey } = loadKeyPair(args.key);
  const token = args.token.trim();
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "CAVL1") {
    console.error("Not a CAVL1 token.");
    process.exit(1);
  }
  const ok = edVerify(null, Buffer.from(parts[1], "utf8"), publicKey, fromB64url(parts[2]));
  const payload = JSON.parse(fromB64url(parts[1]).toString("utf8"));
  console.log("signature:", ok ? "VALID" : "INVALID");
  console.log("payload:", JSON.stringify(payload, null, 2));
  void privateKey;
  process.exit(ok ? 0 : 1);
} else {
  console.error("Commands: keygen | sign | verify");
  process.exit(1);
}
