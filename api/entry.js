import { initialize, StartupError } from "../server/start.js";
import { MailConfigurationError } from "../server/mail.js";

let application;

export default async function handler(req, res) {
  const url = new URL(req.url, "http://localhost");
  const route = url.searchParams.get("mwRoute");
  if (route !== null) {
    url.searchParams.delete("mwRoute");
    req.url = "/api/" + route + url.search;
  }
  try {
    application ??= initialize({
      ...process.env,
      TRUST_PROXY_HOPS: process.env.TRUST_PROXY_HOPS || "1",
      NODE_ENV: "production",
    }).catch((error) => {
      application = undefined;
      throw error;
    });
    const app = await application;
    return app(req, res);
  } catch (error) {
    const configurationError = error instanceof StartupError || error instanceof MailConfigurationError;
    console.error("API initialization failed", configurationError ? error.message : error.name);
    res.setHeader("Cache-Control", "no-store");
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        message:
          "The account service is unavailable. Check the deployment configuration.",
      }),
    );
  }
}
