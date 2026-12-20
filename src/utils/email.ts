import { env } from '../config/env.js';

export interface SendResetEmailOptions {
  to: string;
  userName: string;
  resetUrl: string;
  expiresMinutes?: number;
}

export interface SendEmailResult {
  delivered: boolean;
  provider: 'resend' | 'disabled';
  reason?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildResetPasswordHtml({
  userName,
  resetUrl,
  expiresMinutes = 15,
}: Omit<SendResetEmailOptions, 'to'>): string {
  const safeName = escapeHtml(userName);
  const safeUrl = escapeHtml(resetUrl);

  return `<!DOCTYPE html>
<html lang="vi">
  <head><meta charset="utf-8" /></head>
  <body style="margin:0;padding:32px 16px;background-color:#030816;color:#e2e8f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#08122b;border:1px solid rgba(125,211,252,0.2);border-radius:20px;overflow:hidden;">
      <tr>
        <td style="padding:32px 28px;">
          <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#7dd3fc;font-weight:700;">
            CineFlow Security
          </p>
          <h1 style="margin:0 0 16px;font-size:22px;color:#ffffff;">
            Đặt lại mật khẩu tài khoản
          </h1>
          <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#cbd5e1;">
            Xin chào <strong>${safeName}</strong>,
          </p>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#cbd5e1;">
            Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản CineFlow của bạn. Nhấn nút bên dưới để tạo mật khẩu mới (liên kết có hiệu lực trong <strong>${expiresMinutes} phút</strong>):
          </p>
          <p style="margin:0 0 24px;text-align:center;">
            <a href="${safeUrl}" style="display:inline-block;padding:12px 26px;background:linear-gradient(135deg,#7dd3fc,#818cf8);color:#030a18;font-size:14px;font-weight:700;text-decoration:none;border-radius:999px;">
              Đặt lại mật khẩu ngay
            </a>
          </p>
          <p style="margin:0 0 12px;font-size:12px;line-height:1.5;color:#94a3b8;">
            Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này — tài khoản của bạn vẫn an toàn.
          </p>
          <p style="margin:0;font-size:11px;word-break:break-all;color:#64748b;">
            Hoặc dán liên kết này vào trình duyệt: ${safeUrl}
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendPasswordResetEmail(
  options: SendResetEmailOptions,
  fetchImpl: typeof fetch = fetch,
  apiKeyOverride?: string,
): Promise<SendEmailResult> {
  const apiKey = apiKeyOverride !== undefined ? apiKeyOverride : env.RESEND_API_KEY;
  if (!apiKey) {
    return {
      delivered: false,
      provider: 'disabled',
      reason: 'RESEND_API_KEY is not configured',
    };
  }

  try {
    const res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM || 'CineFlow <onboarding@resend.dev>',
        to: [options.to],
        subject: 'Đặt lại mật khẩu CineFlow (hiệu lực 15 phút)',
        html: buildResetPasswordHtml(options),
      }),
    });

    if (!res.ok) {
      return {
        delivered: false,
        provider: 'resend',
        reason: `Resend API returned HTTP ${res.status}`,
      };
    }

    return { delivered: true, provider: 'resend' };
  } catch {
    return {
      delivered: false,
      provider: 'resend',
      reason: 'Network error while calling Resend API',
    };
  }
}
