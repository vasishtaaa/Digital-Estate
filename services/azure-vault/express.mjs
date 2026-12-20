// Azure Container Apps Express provides the managed identity endpoint locally.
// Keep this transport small enough for the registry-free pilot.
async function getJson(url, headers) {
  const response = await fetch(url, {
    headers, redirect: "error", signal: AbortSignal.timeout(8000), cache: "no-store",
  });
  if (!response.ok) throw new Error("Azure service unavailable");
  return response.json();
}

export function expressClient(vault, clientId) {
  const { IDENTITY_ENDPOINT, IDENTITY_HEADER } = process.env;
  if (!IDENTITY_ENDPOINT || !IDENTITY_HEADER) throw new Error("Missing Azure managed identity");
  const identity = new URL(IDENTITY_ENDPOINT);
  identity.searchParams.set("resource", "https://vault.azure.net");
  identity.searchParams.set("client_id", clientId);
  identity.searchParams.set("api-version", "2019-08-01");
  return {
    async getSecret(name) {
      if (name !== "pilot-approval" && name !== "pilot-recipient") throw new Error("Invalid test secret");
      const token = await getJson(identity, { "X-IDENTITY-HEADER": IDENTITY_HEADER });
      if (!token.access_token) throw new Error("No managed identity");
      const url = "https://" + vault + ".vault.azure.net/secrets/" + name;
      const secret = await getJson(url + "?api-version=7.4", { authorization: "Bearer " + token.access_token });
      if (!secret.id.startsWith(url + "/")) throw new Error("Unexpected secret");
      return { value: secret.value, properties: { version: secret.id.slice(url.length + 1) } };
    },
  };
}
