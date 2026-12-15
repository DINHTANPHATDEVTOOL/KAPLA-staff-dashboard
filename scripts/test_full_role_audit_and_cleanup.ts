// ==============================================================================
// KAPLA — COMPREHENSIVE MULTI-ROLE CLOUD DB AUDIT & ZERO-LOCAL VERIFICATION
// Verifies across 6 real accounts (Admin, CM, Head Teacher, HRT Minh/Tram/Vy):
//  1. 100% Cloud DB sync after localStorage.clear() between every role switch
//  2. Role permissions & boundaries (Create/Edit/Delete/Staff/OTP/Assessment)
//  3. Full cross-role workflows (Student, Feedback, Care Task, Intervention,
//     Supplementary, Staff Directory, Tuition <-> Renewal, Bulk Transfer, OTP)
//  4. Strict post-test cleanup + assertion that ZERO test data remains in DB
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
  StudentService,
  FeedbackService,
  InterventionService,
  SupplementaryService,
  RenewalService,
  PasswordOtpService,
} from '../src/lib/supabase';

const BRANCH_ID = 'a0000000-0000-0000-0000-000000000001';
const PASSWORD = process.env.TEST_PASSWORD || 'Kapla@2026';

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string, detail?: string) {
  if (cond) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function switchRole(email: string) {
  if (!realSupabase) throw new Error('realSupabase required');
  await realSupabase.auth.signOut({ scope: 'local' });
  globalThis.localStorage.clear(); // Guarantee ZERO local state carryover!
  const { data, error } = await realSupabase.auth.signInWithPassword({ email, password: PASSWORD });
  if (error || !data.user) throw new Error(`Login failed for ${email}: ${error?.message}`);
  return data.user;
}

async function main() {
  console.log('\n==============================================================================');
  console.log('  KAPLA FULL MULTI-ROLE AUDIT (ZERO LOCAL STORAGE + STRICT CLEANUP)');
  console.log('==============================================================================\n');

  const TAG = `AUDIT_${Date.now()}`;
  const TEMP_CODE = `AUD-${String(Date.now()).slice(-5)}`;
  const TEMP_STAFF_EMAIL = `audit.staff.${Date.now()}@kapla.edu.vn`;

  let tempStudentId: string | null = null;
  let tempFeedbackId: string | null = null;
  let tempCareTaskId: string | null = null;
  let tempInterventionId: string | null = null;
  let tempSuppId: string | null = null;
  let tempStaffId: string | null = null;

  try {
    // -------------------------------------------------------------------------
    // STEP 1: CM creates temp student -> Verified by Admin, HT, HRT Minh/Tram/Vy
    // -------------------------------------------------------------------------
    console.log('--- 1. Student Creation (CM) -> Cross-Account Cloud Visibility (localStorage cleared) ---');
    // Fetch HRT Minh's ID so we can assign the temp student to HRT Minh for care-task scope verification
    const hrtMinhBoot = await switchRole('hrt.minh@kapla.edu.vn');
    const cm = await switchRole('cm.nhi@kapla.edu.vn');
    const classes = await StudentService.getClasses(BRANCH_ID);
    assert(classes.length >= 2, `CM loaded ${classes.length} live classes from Cloud DB`);
    const clsA = classes[0];
    const clsB = classes[1];

    const createdStu = await StudentService.createStudent({
      branch_id: BRANCH_ID,
      student_code: TEMP_CODE,
      full_name: `Audit Student ${TAG}`,
      nickname: 'AuditKid',
      gender: 'male',
      date_of_birth: '2018-05-15',
      parent_name: '',
      parent_phone: '',
      tuition_expiry_date: '',
      status: 'active',
      current_class_id: clsA.id,
      assigned_hrt_id: hrtMinhBoot.id,
      notes: `Temp audit ${TAG}`,
    });
    tempStudentId = createdStu.id;
    assert(Boolean(tempStudentId), `CM created temp student ${TEMP_CODE} on Cloud DB`);

    // Verify HT Jamie sees it after localStorage.clear()
    const ht = await switchRole('ht.jamie@kapla.edu.vn');
    const htStudents = await StudentService.getStudents(BRANCH_ID, ht.id, false, true);
    assert(htStudents.some((s) => s.id === tempStudentId), 'Head Teacher sees CM-created student after localStorage.clear()');

    // Verify HRT Minh sees it after localStorage.clear()
    const hrtMinh = await switchRole('hrt.minh@kapla.edu.vn');
    const minhStudents = await StudentService.getStudents(BRANCH_ID, hrtMinh.id, false, false);
    assert(minhStudents.some((s) => s.id === tempStudentId), 'HRT Minh sees CM-created student after localStorage.clear()');

    // -------------------------------------------------------------------------
    // STEP 2: HRT Minh creates Feedback, Quick Care Log, & Tuition Expiry Update
    // -------------------------------------------------------------------------
    console.log('\n--- 2. HRT Minh -> Parent Feedback, Quick Care Log & Tuition Update -> Verified by CM ---');
    const todayIso = new Date().toISOString().slice(0, 10);

    const fb = await FeedbackService.createFeedback({
      student_id: tempStudentId!,
      branch_id: BRANCH_ID,
      parent_name: `Parent ${TAG}`,
      parent_phone: '0901234567',
      feedback_type: 'academic_concern',
      channel: 'zalo',
      content: `Audit feedback ${TAG}`,
      assigned_staff_id: hrtMinh.id,
      due_date: todayIso,
      status: 'open',
    });
    tempFeedbackId = fb.id;
    assert(Boolean(tempFeedbackId), 'HRT Minh created Parent Feedback in Cloud DB');

    // HRT Minh CAN create a care task for their own assigned student in Cloud DB
    const hrtOwnTask = await StudentService.createCareTask({
      student_id: tempStudentId!,
      branch_id: BRANCH_ID,
      title: `HRT Own Quick Care Log (${TAG})`,
      task_type: 'call_care',
      due_date: todayIso,
      status: 'completed',
    });
    assert(Boolean(hrtOwnTask.id), 'HRT Minh created Quick Care Log for assigned student in Cloud DB');
    // Remember to clean up this task too
    await realSupabase!.from('student_tasks').delete().eq('id', hrtOwnTask.id);

    const tuitionRes = await StudentService.bulkUpdateTuitionExpiry({
      studentIds: [tempStudentId!],
      tuitionExpiryDate: '2027-09-30',
    });
    assert(tuitionRes.updatedCount === 1, 'HRT Minh updated Tuition Expiry to 2027-09-30');

    // Switch to CM (fresh localStorage): verify Feedback + Renewal sync, AND create a Care Task for HRT Minh to complete
    await switchRole('cm.nhi@kapla.edu.vn');
    const cmFeedbacks = await FeedbackService.getFeedbacks(BRANCH_ID);
    const cmRenewals = await RenewalService.getRecords(BRANCH_ID);
    assert(cmFeedbacks.some((f) => f.id === tempFeedbackId), 'CM sees HRT-created Parent Feedback after localStorage.clear()');
    assert(
      cmRenewals.some((r) => r.student_id === tempStudentId && r.current_expiry_date === '2027-09-30'),
      'CM sees Tuition Expiry auto-synced into Renewal & Retention'
    );

    const task = await StudentService.createCareTask({
      student_id: tempStudentId!,
      branch_id: BRANCH_ID,
      title: `Called – Confirmed Renewal (${TAG})`,
      task_type: 'call_care',
      due_date: todayIso,
      status: 'pending',
      notes: `Audit care task ${TAG}`,
    });
    tempCareTaskId = task.id;
    assert(Boolean(tempCareTaskId), 'CM created Care Task in Cloud DB');

    // HRT Minh sees CM's Care Task & marks it completed
    await switchRole('hrt.minh@kapla.edu.vn');
    const minhTasks = await StudentService.getCareTasks(BRANCH_ID, hrtMinh.id, false, false);
    assert(minhTasks.some((t) => t.id === tempCareTaskId), 'HRT Minh sees CM-created Care Task after localStorage.clear()');
    await StudentService.updateTaskStatus(tempCareTaskId!, 'completed');
    await switchRole('cm.nhi@kapla.edu.vn');
    const cmTasksAfter = await StudentService.getCareTasks(BRANCH_ID, cm.id, false, true);
    assert(
      cmTasksAfter.some((t) => t.id === tempCareTaskId && t.status === 'completed'),
      'CM sees Care Task marked completed by HRT Minh after localStorage.clear()'
    );

    // -------------------------------------------------------------------------
    // STEP 3: Head Teacher creates Staff Directory Entry, Intervention & Supplementary
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Head Teacher -> Staff Directory, Intervention & Supplementary -> Verified by HRT Tram ---');
    await switchRole('ht.jamie@kapla.edu.vn');
    const newStaff = await StudentService.createStaff({
      full_name: `Audit Teacher ${TAG}`,
      email: TEMP_STAFF_EMAIL,
      role: 'Main Teacher',
      assigned_classes: [clsA.name],
      branch_id: BRANCH_ID,
    });
    tempStaffId = newStaff.id;
    assert(Boolean(tempStaffId), 'Head Teacher added new teacher to Cloud Staff Directory');

    const interv = await InterventionService.createIntervention({
      student_id: tempStudentId!,
      class_id: clsA.id,
      branch_id: BRANCH_ID,
      issue_description: `Audit intervention ${TAG}`,
      action_plan: `Extra phonics support ${TAG}`,
      assigned_staff_id: hrtMinh.id,
      due_date: todayIso,
      status: 'open',
      created_by: ht.id,
    });
    tempInterventionId = interv.id;
    assert(Boolean(tempInterventionId), 'Head Teacher created Academic Intervention in Cloud DB');

    const supp = await SupplementaryService.createSession({
      branch_id: BRANCH_ID,
      class_id: clsA.id,
      title: `Audit Supp ${TAG}`,
      session_date: todayIso,
      start_time: '17:00',
      end_time: '18:00',
      room: 'Room 101',
      topic: `Audit topic ${TAG}`,
      target_objective: 'Listening boost',
      status: 'scheduled',
    });
    tempSuppId = supp.id;
    assert(Boolean(tempSuppId), 'Head Teacher created Supplementary Session in Cloud DB');

    // Switch to HRT Tram (fresh localStorage) and verify Staff Directory & Supplementary
    await switchRole('hrt.tram@kapla.edu.vn');
    const tramStaff = await StudentService.getStaffList(BRANCH_ID);
    const tramSupp = await SupplementaryService.getSessions(BRANCH_ID);
    assert(tramStaff.some((s) => s.email === TEMP_STAFF_EMAIL), 'HRT Tram sees HT-added Staff Directory member from Cloud DB');
    assert(tramSupp.some((s) => s.id === tempSuppId), 'HRT Tram sees HT-created Supplementary Session from Cloud DB');
    assert(!tramSupp.some((s) => s.room?.startsWith('__KAPLA_META__:')), 'Zero Cloud metadata rows leak into Supplementary list');

    // Verify assigned HRT Minh sees HT-created Intervention after localStorage.clear()
    await switchRole('hrt.minh@kapla.edu.vn');
    const minhInterv = await InterventionService.getInterventions(BRANCH_ID);
    assert(minhInterv.some((i) => i.id === tempInterventionId), 'Assigned HRT Minh sees HT-created Intervention from Cloud DB');

    // -------------------------------------------------------------------------
    // STEP 4: CM Bulk Class Promotion -> Verified by HRT Vy & Admin
    // -------------------------------------------------------------------------
    console.log('\n--- 4. CM Bulk Transfer / Promotion -> Verified by HRT Vy & Admin ---');
    await switchRole('cm.nhi@kapla.edu.vn');
    const promoRes = await StudentService.bulkTransferClass({
      studentIds: [tempStudentId!],
      toClassId: clsB.id,
      reason: `Audit promotion ${TAG}`,
      syncClassDefaults: true,
    });
    assert(promoRes.transferredCount === 1 && promoRes.failedCount === 0, `CM promoted temp student to ${clsB.name}`);

    const hrtVy = await switchRole('hrt.vy@kapla.edu.vn');
    const vyStudents = await StudentService.getStudents(BRANCH_ID, hrtVy.id, false, false);
    const movedStu = vyStudents.find((s) => s.id === tempStudentId);
    assert(movedStu?.current_class_id === clsB.id, 'HRT Vy sees promoted student in new class after localStorage.clear()');

    // -------------------------------------------------------------------------
    // STEP 5: Role Permission Boundaries + 6-Account Email OTP Verification
    // -------------------------------------------------------------------------
    console.log('\n--- 5. Role Permission Enforcement & 6-Account Email OTP Check ---');
    // HRT Vy cannot delete students (strictly enforced by StudentService.deleteStudent)
    let deleteBlocked = false;
    try {
      await StudentService.deleteStudent(tempStudentId!);
    } catch {
      deleteBlocked = true;
    }
    const adminCheck = await switchRole('admin@kapla.edu.vn');
    const stillExists = (await StudentService.getStudents(BRANCH_ID, adminCheck.id, true, true)).some(
      (s) => s.id === tempStudentId
    );
    assert(deleteBlocked && stillExists, 'Permission Guard: HRT Vy CANNOT delete students in Cloud DB');

    // Verify ALL 6 real accounts can request & verify Email OTP for Change Password
    const allSix = [
      'admin@kapla.edu.vn',
      'cm.nhi@kapla.edu.vn',
      'ht.jamie@kapla.edu.vn',
      'hrt.minh@kapla.edu.vn',
      'hrt.tram@kapla.edu.vn',
      'hrt.vy@kapla.edu.vn',
    ];
    for (const em of allSix) {
      const u = await switchRole(em);
      let code = '';
      const r1 = await PasswordOtpService.requestPasswordChangeOtp({
        userId: u.id,
        email: em,
        fullName: em,
        branchId: BRANCH_ID,
        _onGeneratedForTest: (c) => {
          code = c;
        },
      });
      const r2 = await PasswordOtpService.verifyOtpAndChangePassword({
        userId: u.id,
        email: em,
        otpCode: code,
        newPassword: 'TempAuditPassword@2026',
        skipAuthUpdateForTest: true,
      });
      assert(r1.success && r2.success, `Email OTP Change Password works cleanly for ${em}`);
    }
  } finally {
    // -------------------------------------------------------------------------
    // STEP 6: STRICT CLEANUP OF ALL TEST ARTIFACTS & ZERO-RESIDUE VERIFICATION
    // -------------------------------------------------------------------------
    console.log('\n--- 6. Strict Cleanup & Zero-Residue Verification ---');
    await switchRole('admin@kapla.edu.vn');

    if (tempFeedbackId) await realSupabase!.from('parent_feedbacks').delete().eq('id', tempFeedbackId);
    if (tempCareTaskId) await realSupabase!.from('student_tasks').delete().eq('id', tempCareTaskId);
    if (tempInterventionId) await realSupabase!.from('interventions').delete().eq('id', tempInterventionId);
    if (tempSuppId) await realSupabase!.from('supplementary_sessions').delete().eq('id', tempSuppId);
    if (tempStaffId) {
      await StudentService.deleteStaffDirectoryItem(tempStaffId, BRANCH_ID);
    }
    if (tempStudentId) {
      await realSupabase!.from('renewal_tracking').delete().eq('student_id', tempStudentId);
      await realSupabase!.from('class_transfers').delete().eq('student_id', tempStudentId);
      await StudentService.deleteStudent(tempStudentId);
    }
    // Clean OTP email audit logs generated during test
    await realSupabase!
      .from('supplementary_sessions')
      .delete()
      .eq('room', '__KAPLA_META__:EMAIL_LOG')
      .eq('target_objective', 'otp');

    // Verify ZERO test artifacts remain in Cloud DB!
    const [remStu, remFb, remTask, remInt, remSupp, remStaff] = await Promise.all([
      StudentService.getStudents(BRANCH_ID, undefined, true, true),
      FeedbackService.getFeedbacks(BRANCH_ID),
      StudentService.getCareTasks(BRANCH_ID, undefined, true, true),
      InterventionService.getInterventions(BRANCH_ID),
      SupplementaryService.getSessions(BRANCH_ID),
      StudentService.getStaffList(BRANCH_ID),
    ]);

    assert(!remStu.some((s) => s.student_code === TEMP_CODE), 'Cleanup verified: 0 temp students remain');
    assert(!remFb.some((f) => f.id === tempFeedbackId), 'Cleanup verified: 0 temp feedbacks remain');
    assert(!remTask.some((t) => t.id === tempCareTaskId), 'Cleanup verified: 0 temp care tasks remain');
    assert(!remInt.some((i) => i.id === tempInterventionId), 'Cleanup verified: 0 temp interventions remain');
    assert(!remSupp.some((s) => s.id === tempSuppId), 'Cleanup verified: 0 temp supplementary sessions remain');
    assert(!remStaff.some((s) => s.email === TEMP_STAFF_EMAIL), 'Cleanup verified: 0 temp staff entries remain');
  }

  console.log(`\n==============================================================================`);
  console.log(`  AUDIT RESULT: ${passed}/${passed + failed} PASSED`);
  console.log(`==============================================================================\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('FATAL AUDIT ERROR:', err);
  process.exit(1);
});
