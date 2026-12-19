import nodemailer from 'nodemailer';

const SENDER_EMAIL = process.env.GMAIL_USER || 'kapladashboard@gmail.com';
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD || 'dewjkuyquwhopahu';

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: {
    user: SENDER_EMAIL,
    pass: GMAIL_APP_PASSWORD,
  },
});

function buildFallbackEmailHtml(params: {
  title: string;
  text: string;
  otpCode?: string;
  userName?: string;
  actionUrl?: string;
  actionButtonText?: string;
}): string {
  const esc = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const otpBlock = params.otpCode
    ? `<div style="margin:20px 0;padding:16px;background:#f0f6ff;border:1px solid #bfdbfe;border-radius:10px;text-align:center;">
         <div style="font-size:12px;color:#475569;text-transform:uppercase;letter-spacing:1px;">Verification Code (OTP)</div>
         <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#043264;margin-top:6px;">${esc(params.otpCode)}</div>
       </div>`
    : '';
  const btnBlock = params.actionUrl
    ? `<div style="margin:24px 0;text-align:center;">
         <a href="${esc(params.actionUrl)}" style="display:inline-block;padding:12px 24px;background:#043264;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">${esc(params.actionButtonText || 'Open KAPLA Portal')}</a>
       </div>`
    : '';
  return `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background:#043264;color:#ffffff;padding:20px 24px;">
      <div style="font-size:18px;font-weight:800;letter-spacing:0.5px;">KAPLA OPERATIONS PORTAL</div>
      <div style="font-size:13px;opacity:0.85;margin-top:4px;">${esc(params.title)}</div>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;">
      ${params.userName ? `<p style="margin-top:0;">Hello <strong>${esc(params.userName)}</strong>,</p>` : ''}
      <p style="white-space:pre-line;">${esc(params.text)}</p>
      ${otpBlock}
      ${btnBlock}
    </div>
    <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
      KAPLA Educational Operations • Automated Notification (no-reply@kapla.io.vn)
    </div>
  </div>
</body>
</html>`;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'GET') {
    const activeSender = process.env.RESEND_FROM || 'Portal Notifications <no-reply@dashboardphamhung.io.vn>';
    return res.status(200).json({
      status: 'online',
      service: 'KAPLA Transactional Email Engine',
      domain: 'dashboardphamhung.io.vn',
      sender: activeSender,
      providers: ['resend', 'gmail_smtp'],
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const data = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const {
      to,
      subject,
      html,
      text,
      title,
      recipients,
      provider,
      resendApiKey,
      resendSender,
      otpCode,
      userName,
      actionUrl,
      actionButtonText,
    } = data;

    const recipientList = Array.isArray(to) ? to : to ? [to] : recipients || ['kapladashboard@gmail.com'];
    const emailRegex = /([a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/;
    const cleanedRecipients: string[] = [];

    recipientList.forEach((r: string) => {
      if (typeof r !== 'string') return;
      const match = r.match(emailRegex);
      if (match) {
        cleanedRecipients.push(match[1]);
      } else if (r.includes('@')) {
        cleanedRecipients.push(r.trim());
      }
    });

    if (cleanedRecipients.length === 0) {
      cleanedRecipients.push(SENDER_EMAIL);
    }

    const emailSubject = subject || title || 'Staff Portal Operations Alert';
    const emailText =
      text || (html ? html.replace(/<[^>]+>/g, '') : 'Automated notification from Staff Operations Portal');
    // Prioritize server-side RESEND_FROM env var so domain changes apply globally without client overrides
    const fromAddress =
      process.env.RESEND_FROM ||
      (resendSender && !String(resendSender).includes('kapla.io.vn') ? resendSender : '') ||
      'Portal Notifications <no-reply@dashboardphamhung.io.vn>';
    const fromEmailMatch = fromAddress.match(emailRegex);
    const alignedReplyTo = fromEmailMatch ? fromEmailMatch[1] : 'no-reply@dashboardphamhung.io.vn';

    const emailHtml =
      html ||
      buildFallbackEmailHtml({
        title: title || emailSubject,
        text: emailText,
        otpCode,
        userName,
        actionUrl,
        actionButtonText,
      });

    // 1. Transactional API Dispatch (Resend — always prioritize Vercel server env vars)
    const effectiveResendKey = process.env.RESEND_API_KEY || resendApiKey || '';
    const isResendTarget = (provider === 'resend' || !provider || !!process.env.RESEND_API_KEY) && !!effectiveResendKey;

    if (isResendTarget) {
      try {
        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${effectiveResendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromAddress,
            to: cleanedRecipients,
            subject: emailSubject,
            html: emailHtml,
            text: emailText,
            reply_to: alignedReplyTo,
          }),
        });

        const resendData: any = await resendRes.json();
        if (resendRes.ok && resendData?.id) {
          return res.status(200).json({
            success: true,
            provider: 'resend',
            messageId: resendData.id,
            from: fromAddress,
            recipients: cleanedRecipients,
          });
        } else {
          console.warn('Resend API response rejected, falling back to Google SMTP:', resendData);
        }
      } catch (resendErr) {
        console.warn('Resend dispatch failed, falling back to Google SMTP:', resendErr);
      }
    }

    // 2. Google Gmail SMTP Engine Fallback (keep Reply-To aligned with Gmail to avoid M365 impersonation quarantine)
    const mailOptions = {
      from: `"KAPLA Staff Portal" <${SENDER_EMAIL}>`,
      replyTo: SENDER_EMAIL,
      to: cleanedRecipients.join(', '),
      subject: emailSubject,
      text: emailText,
      html: emailHtml,
    };

    const info = await transporter.sendMail(mailOptions);

    return res.status(200).json({
      success: true,
      provider: 'gmail_smtp',
      messageId: info.messageId,
      from: SENDER_EMAIL,
      recipients: cleanedRecipients,
    });
  } catch (error: any) {
    console.error('Error dispatching email:', error);
    return res.status(500).json({
      success: false,
      error: error?.message || 'Failed to dispatch email',
    });
  }
}
