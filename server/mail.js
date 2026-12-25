import nodemailer from "nodemailer";
export class MailConfigurationError extends Error {}

const required = {
  smtp: [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_SECURE",
    "SMTP_USER",
    "SMTP_PASS",
    "MAIL_FROM",
  ],
  emailjs: [
    "EMAILJS_SERVICE_ID",
    "EMAILJS_PUBLIC_KEY",
    "EMAILJS_PRIVATE_KEY",
    "EMAILJS_VERIFY_TEMPLATE_ID",
    "EMAILJS_RESET_TEMPLATE_ID",
  ],
};

function mailProvider(env) {
  const provider = env.MAIL_PROVIDER || "smtp";
  if (!Object.hasOwn(required, provider))
    throw new MailConfigurationError("MAIL_PROVIDER must be emailjs or smtp.");
  return provider;
}

export function missingMailEnvironment(env) {
  return required[mailProvider(env)].filter(
    (key) => !env[key]?.trim() || env[key].includes("REPLACE_"),
  );
}

export function createMailer(env, request = fetch) {
  const missing = missingMailEnvironment(env);
  if (missing.length)
    throw new MailConfigurationError(
      "Configure the mail environment variables: " + missing.join(", "),
    );

  if (mailProvider(env) === "emailjs") {
    const templates = {
      verify: {
        id: env.EMAILJS_VERIFY_TEMPLATE_ID,
        action: "Verify email",
        message:
          "Verify your email to finish creating your MindWeave account. This link expires in 24 hours.",
      },
      reset: {
        id: env.EMAILJS_RESET_TEMPLATE_ID,
        action: "Reset password",
        message:
          "Use this link within 30 minutes to reset your MindWeave password.",
      },
    };
    return async (to, subject, link, kind) => {
      if (!Object.hasOwn(templates, kind))
        throw new Error("Unknown account email template.");
      const { id, action, message } = templates[kind];
      const response = await request(
        "https://api.emailjs.com/api/v1.0/email/send",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          redirect: "error",
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify({
            service_id: env.EMAILJS_SERVICE_ID,
            template_id: id,
            user_id: env.EMAILJS_PUBLIC_KEY,
            accessToken: env.EMAILJS_PRIVATE_KEY,
            template_params: { email: to, subject, message, action, link },
          }),
        },
      );
      await response.body?.cancel();
      if (!response.ok)
        throw Object.assign(
          new Error("EmailJS returned HTTP " + response.status + "."),
          { provider: "EmailJS", providerStatus: response.status },
        );
    };
  }

  const port = Number(env.SMTP_PORT);
  if (
    !["true", "false"].includes(env.SMTP_SECURE) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  )
    throw new MailConfigurationError("Check SMTP_PORT and SMTP_SECURE.");
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: env.SMTP_SECURE === "true",
    requireTLS: true,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  return (to, subject, link) =>
    transport.sendMail({
      from: env.MAIL_FROM,
      to,
      subject,
      text: subject + "\n\n" + link,
    });
}
