// Isolated Vercel preview function. The deployment supplies the fixed hostname.
import { hostname } from "../../destination.mjs";

export default async function check(request, response) {
  response.setHeader("Cache-Control", "private, no-store");
  if (process.env.VERCEL_ENV !== "preview" || request.method !== "GET") {
    return response.status(404).end();
  }
  const token = request.headers["x-vercel-oidc-token"];
  if (!token) return response.status(503).json({ result: "No preview identity" });
  if (!/^de-vault-probe\.[a-z0-9-]+\.indonesiacentral\.azurecontainerapps\.io$/.test(hostname)) {
    return response.status(503).json({ result: "Invalid pilot destination" });
  }
  try {
    const probe = await fetch("https://" + hostname + "/v1/probe", {
      method: "POST", redirect: "error", cache: "no-store",
      headers: { authorization: "Bearer " + token },
      signal: AbortSignal.timeout(45000),
    });
    return response.status(200).json({
      deployment: process.env.VERCEL_DEPLOYMENT_ID,
      verified: probe.status === 204,
      azureStatus: probe.status,
    });
  } catch {
    return response.status(502).json({ result: "Pilot unavailable" });
  }
}
