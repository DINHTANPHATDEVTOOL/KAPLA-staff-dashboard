// ==============================================================================
// KAPLA Cloud DB Verification: 2-Step Email OTP Password Change Flow
// Tests OTP generation, SHA-256 hashing (no plaintext in DB/logs), wrong OTP,
// brute-force lockout, single-use replay prevention, and email template rendering.
// ==============================================================================

import ws from 'ws';
(globalThis as any).WebSocket = ws;

const memStore = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (memStore.has(k) ? memStore.get(k)! : null),
  setItem: (k: string, v: string) => {
    memStore.set(k, String(v));
  },
  removeItem: (k: string) => {
    memStore.delete(k);
  },
  clear: () => {
    memStore.clear();
  },
  get length() {
    return memStore.size;
  },
  key: (i: number) => Array.from(memStore.keys())[i] ?? null,
};

import {
  realSupabase,
  PasswordOtpService,
  SupplementaryService,
  EmailNotificationService,
} from '../src/lib/supabase';
import { buildKaplaEmailHtml } from '../netlify/functions/emailTemplate';

const BRANCH_ID = 'a0000000-0000-0000-0000-000000000001';
const PASSWORD = process.env.TEST_PASSWORD || 'Kapla@2026';

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string) {
  if (cond) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}`);
  }
}

async function main() {
  console.log('\n=== KAPLA CLOUD DB TEST: 2-STEP EMAIL OTP PASSWORD CHANGE ===\n');
  if (!realSupabase) throw new Error('realSupabase required');

  await realSupabase.auth.signOut({ scope: 'local' });
  globalThis.localStorage.clear();

  const { data: authData, error: authErr } = await realSupabase.auth.signInWithPassword({
    email: 'cm.nhi@kapla.edu.vn',
    password: PASSWORD,
  });
  if (authErr || !authData.user) throw new Error(`Login failed: ${authErr?.message}`);
  const user = authData.user;

  try {
    // 1. Request OTP
    let generatedOtp = '';
    const reqRes = await PasswordOtpService.requestPasswordChangeOtp({
      userId: user.id,
      email: 'cm.nhi@kapla.edu.vn',
      fullName: 'Phương Nhi',
      branchId: BRANCH_ID,
      _onGeneratedForTest: (code) => {
        generatedOtp = code;
      },
    });
    assert(reqRes.success === true, 'Requested password change OTP in Cloud DB');
    assert(/^\d{6}$/.test(generatedOtp), `Generated valid 6-digit OTP (${generatedOtp})`);

    // 2. Verify NO plaintext OTP stored in Cloud DB row
    const { data: rawRows } = await realSupabase
      .from('supplementary_sessions')
      .select('id, notes')
      .eq('room', '__KAPLA_META__:PWD_OTP')
      .eq('topic', user.id);
    assert(Boolean(rawRows && rawRows.length === 1), 'OTP record persisted in Supabase Cloud DB');
    assert(
      !String(rawRows?.[0]?.notes || '').includes(generatedOtp),
      'Plaintext OTP is NEVER stored in Cloud DB (SHA-256 hash only)'
    );

    // 3. Verify OTP metadata row never leaks into Supplementary Sessions
    const suppList = await SupplementaryService.getSessions(BRANCH_ID);
    assert(
      !suppList.some((s) => s.room?.startsWith('__KAPLA_META__:')),
      'OTP metadata row does NOT leak into Supplementary Tutoring Sessions'
    );

    // 4. Verify Cloud Email Outbox redacts OTP
    await new Promise((r) => setTimeout(r, 400));
    const emailLogs = await EmailNotificationService.fetchCloudEmailLogs(BRANCH_ID);
    const otpLog = emailLogs.find((e) => e.actionType === 'otp' && e.recipients.includes('cm.nhi@kapla.edu.vn'));
    assert(Boolean(otpLog), 'OTP email dispatch logged to Cloud Email Outbox');
    assert(
      Boolean(otpLog && !otpLog.content.includes(generatedOtp)),
      'Cloud Email Outbox redacts actual OTP code (••••••)'
    );

    // 5. Reject malformed OTP and short password
    const badFormat = await PasswordOtpService.verifyOtpAndChangePassword({
      userId: user.id,
      email: 'cm.nhi@kapla.edu.vn',
      otpCode: '123',
      newPassword: 'NewPassword@2026',
      skipAuthUpdateForTest: true,
    });
    assert(!badFormat.success, 'Rejects non-6-digit OTP cleanly');

    const shortPwd = await PasswordOtpService.verifyOtpAndChangePassword({
      userId: user.id,
      email: 'cm.nhi@kapla.edu.vn',
      otpCode: generatedOtp,
      newPassword: '123',
      skipAuthUpdateForTest: true,
    });
    assert(!shortPwd.success, 'Rejects password shorter than 6 characters');

    // 6. Reject wrong OTP & decrement remaining attempts
    const wrongCode = generatedOtp === '000000' ? '111111' : '000000';
    const wrongRes = await PasswordOtpService.verifyOtpAndChangePassword({
      userId: user.id,
      email: 'cm.nhi@kapla.edu.vn',
      otpCode: wrongCode,
      newPassword: 'NewPassword@2026',
      skipAuthUpdateForTest: true,
    });
    assert(!wrongRes.success && Boolean(wrongRes.error?.includes('4 attempt')), 'Wrong OTP rejected with 4 attempts remaining');

    // 7. Accept valid 6-digit OTP & consume it (single-use)
    const okRes = await PasswordOtpService.verifyOtpAndChangePassword({
      userId: user.id,
      email: 'cm.nhi@kapla.edu.vn',
      otpCode: generatedOtp,
      newPassword: 'NewPassword@2026',
      skipAuthUpdateForTest: true,
    });
    assert(okRes.success === true, 'Valid 6-digit OTP verified successfully');

    // 8. Replay attack prevention (cannot reuse same OTP)
    const replayRes = await PasswordOtpService.verifyOtpAndChangePassword({
      userId: user.id,
      email: 'cm.nhi@kapla.edu.vn',
      otpCode: generatedOtp,
      newPassword: 'NewPassword@2026',
      skipAuthUpdateForTest: true,
    });
    assert(!replayRes.success, 'Replay attack blocked: consumed OTP cannot be reused');

    // 9. Brute-force lockout after 5 wrong attempts
    let otp2 = '';
    await PasswordOtpService.requestPasswordChangeOtp({
      userId: user.id,
      email: 'cm.nhi@kapla.edu.vn',
      fullName: 'Phương Nhi',
      branchId: BRANCH_ID,
      _onGeneratedForTest: (c) => {
        otp2 = c;
      },
    });
    const wrong2 = otp2 === '999999' ? '888888' : '999999';
    for (let i = 0; i < 5; i++) {
      await PasswordOtpService.verifyOtpAndChangePassword({
        userId: user.id,
        email: 'cm.nhi@kapla.edu.vn',
        otpCode: wrong2,
        newPassword: 'NewPassword@2026',
        skipAuthUpdateForTest: true,
      });
    }
    const lockedRes = await PasswordOtpService.verifyOtpAndChangePassword({
      userId: user.id,
      email: 'cm.nhi@kapla.edu.vn',
      otpCode: otp2,
      newPassword: 'NewPassword@2026',
      skipAuthUpdateForTest: true,
    });
    assert(!lockedRes.success, 'Brute-force protection: OTP invalidated after 5 failed attempts');

    // 10. Branded HTML email template renders OTP box
    const html = buildKaplaEmailHtml({
      subject: '[KAPLA Security] Password Change Verification Code (OTP)',
      title: 'Password Change Verification',
      text: 'Enter this code to confirm your password change.',
      actionType: 'otp',
      otpCode: '654321',
      otpExpiresMinutes: 10,
      userName: 'Phương Nhi',
    });
    assert(html.includes('654321') && html.includes('10 minutes'), 'Branded KAPLA OTP email template renders 6-digit code & 10-minute expiry');
  } finally {
    // Cleanup OTP test rows & test OTP email logs
    await realSupabase
      .from('supplementary_sessions')
      .delete()
      .eq('room', '__KAPLA_META__:PWD_OTP')
      .eq('topic', user.id);
    await realSupabase
      .from('supplementary_sessions')
      .delete()
      .eq('room', '__KAPLA_META__:EMAIL_LOG')
      .eq('target_objective', 'otp');
  }

  console.log(`\n=== RESULT: ${passed}/${passed + failed} PASSED ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('FATAL TEST ERROR:', err);
  process.exit(1);
});
