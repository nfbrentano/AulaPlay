import nodemailer from "nodemailer";

export type InviteLocale = "pt-BR" | "en-US";

export interface InviteEmailDictionary {
  subject: string;
  eyebrow: string;
  heading: string;
  intro: string;
  validityNote: string;
  ctaLabel: string;
  fallbackLabel: string;
  ignoreNote: string;
}

const INVITE_EMAIL_COPY: Record<InviteLocale, InviteEmailDictionary> = {
  "pt-BR": {
    subject: "Convite para acessar o AulaPlay (link válido por 24 horas)",
    eyebrow: "AulaPlay · Convite de Professor",
    heading: "Conclua seu cadastro no AulaPlay",
    intro:
      "Um administrador convidou você para usar o AulaPlay. Abra o link abaixo para informar seu nome completo e definir sua senha pessoal:",
    validityNote:
      "Este link é de uso único e válido por 24 horas. Caso expire, solicite ao administrador o reenvio do convite.",
    ctaLabel: "Concluir meu cadastro",
    fallbackLabel: "Se o botão não abrir, copie e cole este endereço no navegador:",
    ignoreNote:
      "Se você não reconhece este convite, pode ignorar este e-mail com segurança.",
  },
  "en-US": {
    subject: "Your AulaPlay invitation (link valid for 24 hours)",
    eyebrow: "AulaPlay · Teacher Invitation",
    heading: "Complete your AulaPlay registration",
    intro:
      "An administrator invited you to AulaPlay. Open the link below to enter your full name and set your personal password:",
    validityNote:
      "This is a single-use link valid for 24 hours. If it expires, ask your administrator to resend the invitation.",
    ctaLabel: "Complete my registration",
    fallbackLabel: "If the button does not open, copy and paste this URL into your browser:",
    ignoreNote:
      "If you were not expecting this invitation, you can safely ignore this email.",
  },
};

export function resolveInviteLocale(raw?: string): InviteLocale {
  return raw === "en-US" ? "en-US" : "pt-BR";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildInviteEmailMessage(input: {
  locale?: string;
  inviteLink: string;
}): {
  locale: InviteLocale;
  subject: string;
  text: string;
  html: string;
} {
  const locale = resolveInviteLocale(input.locale);
  const copy = INVITE_EMAIL_COPY[locale];
  const safeUrl = escapeHtml(input.inviteLink);

  const text = [
    copy.heading,
    "",
    copy.intro,
    "",
    input.inviteLink,
    "",
    copy.validityNote,
    "",
    copy.ignoreNote,
  ].join("\n");

  const html = `<!doctype html>
<html lang="${locale}">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;">
      <tr>
        <td>
          <p style="margin:0 0 12px;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#4f46e5;">
            ${escapeHtml(copy.eyebrow)}
          </p>
          <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#0f172a;">
            ${escapeHtml(copy.heading)}
          </h1>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#334155;">
            ${escapeHtml(copy.intro)}
          </p>
          <p style="margin:0 0 20px;">
            <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#4f46e5;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;">
              ${escapeHtml(copy.ctaLabel)}
            </a>
          </p>
          <p style="margin:0 0 16px;padding:12px 14px;border-radius:10px;background:#eef2ff;color:#312e81;font-size:13px;line-height:1.5;">
            ${escapeHtml(copy.validityNote)}
          </p>
          <p style="margin:0 0 8px;font-size:12px;color:#64748b;">
            ${escapeHtml(copy.fallbackLabel)}
          </p>
          <p style="margin:0 0 20px;word-break:break-all;font-size:12px;color:#475569;">
            ${safeUrl}
          </p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />
          <p style="margin:0;font-size:12px;color:#64748b;">
            ${escapeHtml(copy.ignoreNote)}
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return {
    locale,
    subject: copy.subject,
    text,
    html,
  };
}

export interface SendInviteEmailInput {
  to: string;
  inviteLink: string;
  locale?: string;
}

export interface SendInviteEmailResult {
  sent: boolean;
  provider: "resend" | "smtp" | "none";
  reason?: string;
}

export interface InviteMailerEnv {
  RESEND_API_KEY?: string;
  INVITE_EMAIL_FROM?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_SECURE?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  SMTP_FROM?: string;
}

export async function sendInviteEmailWithEnv(
  input: SendInviteEmailInput,
  env: InviteMailerEnv = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<SendInviteEmailResult> {
  const message = buildInviteEmailMessage({
    locale: input.locale,
    inviteLink: input.inviteLink,
  });

  const resendApiKey = env.RESEND_API_KEY?.trim();
  if (resendApiKey) {
    const from =
      env.INVITE_EMAIL_FROM?.trim() || "AulaPlay <onboarding@resend.dev>";
    const response = await fetchFn("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
    });
    if (!response.ok) {
      throw new Error(`Email delivery failed (resend:${response.status}).`);
    }
    return { sent: true, provider: "resend" };
  }

  const smtpHost = env.SMTP_HOST?.trim();
  const smtpUser = env.SMTP_USER?.trim();
  const smtpPass = env.SMTP_PASS?.trim();
  if (smtpHost && smtpUser && smtpPass) {
    const port = Number(env.SMTP_PORT?.trim() || "587");
    const secure = env.SMTP_SECURE?.trim() === "true" || port === 465;
    const from =
      env.SMTP_FROM?.trim() ||
      env.INVITE_EMAIL_FROM?.trim() ||
      `AulaPlay <${smtpUser}>`;

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number.isFinite(port) && port > 0 ? port : 587,
      secure,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    await transporter.sendMail({
      from,
      to: input.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    return { sent: true, provider: "smtp" };
  }

  return {
    sent: false,
    provider: "none",
    reason: "mailer_not_configured",
  };
}
