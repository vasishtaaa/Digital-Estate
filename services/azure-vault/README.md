# Azure for Students vault pilot

Vercel hosts DigitalEstate. This separate Container App checks the signed identity of a single Vercel **preview** before opening a disposable test envelope in memory. It returns a status code only. [Key Vault](https://learn.microsoft.com/en-us/azure/key-vault/general/rbac-guide) stores the test recipient and the current approval. Node performs ML-KEM-768 locally. Neither the production site nor its existing vault reader calls this pilot.

## Local validation

From the repository root with Node 24.20+ run:

```sh
npm ci --prefix services/azure-vault --ignore-scripts
npm test --prefix services/azure-vault
az bicep build --file services/azure-vault/foundation.bicep --stdout > /dev/null
az bicep build --file services/azure-vault/container.bicep --stdout > /dev/null
```

Tests generate ephemeral keys and identities. They need no Azure resources. Keep this service outside the website deployment.

## Isolated student setup

Use only educational test data. Verify the selected subscription, remaining student credit, spending limit and allowed regions first. [Azure for Students](https://azure.microsoft.com/en-us/free/students) has a limited credit period. [Container Apps](https://azure.microsoft.com/en-us/pricing/details/container-apps/) consumption grants and Key Vault charges are separate. No registry or logging workspace is provisioned here.

1. Use a fresh resource group and deploy `foundation.bicep`. It creates a dedicated Standard vault, seven-day soft delete with purge protection, and a managed identity with the Key Vault Secrets User role scoped to this vault. Do not reuse an existing vault. The identity can read historical versions. Never add production secrets.
2. Compile the pilot templates and bundle the Node service from the repository root. Use a protected workspace. The following commands assume Azure CLI is installed in the Python environment specified by `AZ_PYTHON` and the repository and pilot dependencies are installed.

```sh
az bicep build --file services/azure-vault/pilot-secret.bicep --outfile .next/pilot-secret.json
az bicep build --file services/azure-vault/container.bicep --outfile .next/azure-container.json
npx --no-install rolldown services/azure-vault/server.mjs --platform node --format esm --minify --no-codeSplitting --file .next/azure-probe.mjs
```

3. For a **fresh** rehearsal, run `node services/azure-vault/pilot.mjs init` once. It generates a disposable ML-KEM recipient and random test ring. The private key goes to the dedicated pilot vault through a secure parameter over stdin. Only the sealed envelope, test proposal, digest and recipient version stay in `.next/pilot-test-state.json`. Preserve that file separately before a clean build. Do not repeat initialization on an existing pilot. A new recipient version invalidates the current approval.
4. Run `node services/azure-vault/pilot.mjs deploy`. The deployed Express environment uses the digest-pinned Node image, a Brotli-compressed code bundle in an app secret and a SHA-256 check before launch. This check detects inconsistent packaging. It does not establish independent trust in a deployment administrator who can change both code and digest. The service uses the [managed identity REST endpoint](https://learn.microsoft.com/en-us/azure/container-apps/managed-identity) and reads the latest approval and recipient. The app allows HTTPS and scales from zero to one replica. The Dockerfile is an alternative for a future custom image.
5. Use the files in `preview/` as an isolated Next.js deployment on the DigitalEstate Vercel project. Check the exact Azure hostname in `destination.mjs` before deploying. Keep preview protection enabled and never promote this probe to production. After confirming the deployment is a preview of this project, run `node services/azure-vault/pilot.mjs approve <deployment-id>` as the pilot operator. That updates only the test approval. The verification endpoint uses a [Vercel team-scoped OIDC](https://vercel.com/docs/oidc/reference) token on the server. It never returns a key or token.

## Hosted verification

The Azure app is `de-vault-probe` in Indonesia Central. The isolated preview function returns an HTTP 200 JSON report containing the downstream Azure status. An unsigned request directly to Azure returned 401.

| Vercel preview | A approved | B approved |
| --- | --- | --- |
| [A](https://digital-estate-g7tt0ue61-vast4.vercel.app/api/check) · `dpl_2mWRQHT6hzwAtQ5w1esDWAKXQN8K` | 204 verified | 403 denied |
| [B](https://digital-estate-91gveppi7-vast4.vercel.app/api/check) · `dpl_7fr4k5Tmg3bjsydKHAsgs4gPs7Gv` | 403 denied | 204 verified |

Both previews used the same generation-1 disposable ring. This verifies rejection of a superseded caller. Production traffic was never switched. Neither a production rollback nor recovery of the Azure service itself was exercised.

This pilot cannot enforce rollback restrictions on a privileged Azure administrator or a compromised service image. The current vault access role is read-only but can access previous secret versions. Independent release history, restricted deployment permissions, recovery tests, and external sign-off remain required. Keep the production hold.
