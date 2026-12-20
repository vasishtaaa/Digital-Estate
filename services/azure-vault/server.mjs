import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createRemoteJWKSet } from "jose";
import { expressClient } from "./express.mjs";
import { azureStore } from "./store.mjs";
import { readPin } from "../../scripts/vault-release-validation.mjs";
import { createProbe, issuer } from "./service.mjs";

const { AZURE_VAULT_NAME, AZURE_CLIENT_ID, TEST_ACTIVE_ID } = process.env;
if (!/^[a-z][a-z0-9-]{1,22}[a-z0-9]$/i.test(AZURE_VAULT_NAME ?? "") || !AZURE_CLIENT_ID || !TEST_ACTIVE_ID) {
  throw new Error("A pilot vault name, managed identity client ID and test key ID are required.");
}
const dir = process.env.PILOT_DIR || "/etc/digitalestate";
const pin = readPin(dir + "/proposal.json");
const envelope = readFileSync(dir + "/VAULT_SEALED_RING", "utf8").trim();
const client = expressClient(AZURE_VAULT_NAME, AZURE_CLIENT_ID);

const probe = createProbe({
  jwks: createRemoteJWKSet(new URL(issuer + "/.well-known/jwks")),
  ...azureStore(client),
  pin, envelope, activeId: TEST_ACTIVE_ID,
});

// Container Apps terminates TLS. Keep local execution on loopback.
createServer({ maxHeaderSize: 16384 }, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST" || req.url !== "/v1/probe") return res.writeHead(404).end();
  const token = req.headers.authorization?.match(/^Bearer ([\w.-]+)$/)?.[1];
  res.writeHead(token ? await probe(token) : 401).end();
}).listen(8787, process.env.PILOT_DIR || process.env.CONTAINER_APP_NAME ? "0.0.0.0" : "127.0.0.1", () => console.log("Pilot listening on port 8787"));
