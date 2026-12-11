// ==============================================================================
// KAPLA — CROSS-PAGE & CROSS-ACCOUNT LIVE CLOUD DB SYNC VERIFICATION SUITE
// Tests every cross-page & cross-account interaction on REAL Supabase Cloud DB:
// 1. Care Tasks / Reminders (Student Records <-> HRT Tasks across CM & HRT)
// 2. Tuition Expiry <-> Renewal Tracking 2-way sync (Student Records <-> Renewal)
// 3. Class Transfer by non-CM (Head Teacher -> CM verification)
// 4. Parent Feedback creation & resolution across CM <-> HRT
// 5. Competency Assessment creation across HT <-> CM
// ==============================================================================

import ws from 'ws';
(globalThis as any).WebSocket = ws;

const BRANCH_ID = 'a0000000-0000-0000-0000-000000000001';

let passed = 0;
let total = 0;

function assert(name: string, condition: boolean, detail?: string) {
  total++;
  if (condition) {
    passed++;
    console.log(`  ✅ [PASS] ${name}`);
    if (detail) console.log(`            ${detail}`);
  } else {
    console.error(`  ❌ [FAIL] ${name}`);
    if (detail) console.error(`            ${detail}`);
    throw new Error(`Assertion failed: ${name}`);
  }
}

async function runCrossPageSyncTest() {
  const {
    realSupabase,
    StudentService,
    RenewalService,
    FeedbackService,
    AssessmentService,
    InterventionService,
    SystemConfigService,
    SupplementaryService,
    EmailNotificationService,
    AuditNoteService,
  } = await import('../src/lib/supabase');

  if (!realSupabase) {
    throw new Error('realSupabase is not initialized.');
  }

  console.log('==============================================================================');
  console.log('  KAPLA — CROSS-PAGE & CROSS-ACCOUNT LIVE CLOUD DB SYNC VERIFICATION');
  console.log('==============================================================================\n');

  let testStudentId = '';
  const createdTaskIds: string[] = [];
  const createdFeedbackIds: string[] = [];
  const createdAssessmentIds: string[] = [];
  const createdInterventionIds: string[] = [];
  let createdCloudStaffEmail = '';

  try {
    // Sign in as Admin to set up temp student
    const { data: adminAuth } = await realSupabase.auth.signInWithPassword({
      email: 'admin@kapla.edu.vn',
      password: 'Kapla@2026',
    });
    assert('Admin signed in to Cloud DB', !!adminAuth.user);

    const { data: classes } = await realSupabase
      .from('classes')
      .select('id, name')
      .eq('branch_id', BRANCH_ID)
      .eq('status', 'active')
      .limit(2);
    assert('Fetched 2 active classes for cross-page testing', Boolean(classes && classes.length >= 2));

    const { data: memberships } = await realSupabase
      .from('branch_memberships')
      .select('user_id, profile:profiles(email)')
      .eq('status', 'active');
    const hrtMinhId = (memberships || []).find((m: any) => m.profile?.email === 'hrt.minh@kapla.edu.vn')?.user_id;
    const htJamieId = (memberships || []).find((m: any) => m.profile?.email === 'ht.jamie@kapla.edu.vn')?.user_id;

    const code = 'XSYNC-' + Date.now().toString().slice(-4);
    const createdStu = await StudentService.createStudent({
      branch_id: BRANCH_ID,
      student_code: code,
      full_name: 'Phạm Hoàng Bảo (Cross-Page Sync Test)',
      nickname: 'Kevin',
      date_of_birth: '2019-08-12',
      gender: 'male',
      parent_name: 'Phạm Văn An',
      parent_phone: '0909123456',
      tuition_expiry_date: '',
      status: 'active',
      current_class_id: classes![0].id,
      assigned_hrt_id: hrtMinhId,
      notes: 'Cross-page sync probe',
    });
    testStudentId = createdStu.id;
    assert('Created temp test student on Cloud DB', !!testStudentId, `Code: ${code}`);

    // --------------------------------------------------------------------------
    // TEST 1: Care Tasks / Schedule Reminder (CM -> HRT Minh)
    // --------------------------------------------------------------------------
    console.log('\n--- TEST 1: Care Tasks / Schedule Reminder (CM Nhi -> HRT Minh) ---');
    await realSupabase.auth.signInWithPassword({ email: 'cm.nhi@kapla.edu.vn', password: 'Kapla@2026' });

    const createdTask = await StudentService.createCareTask({
      student_id: testStudentId,
      branch_id: BRANCH_ID,
      title: 'Call parents regarding Cambridge Movers readiness',
      task_type: 'parent_meeting',
      due_date: '2026-12-22',
      status: 'pending',
      notes: 'Confirm Saturday 10AM slot',
    });
    createdTaskIds.push(createdTask.id);
    assert(
      'CM Nhi created care task in real Supabase Cloud DB (not localStorage)',
      Boolean(createdTask.id && createdTask.task_type === 'parent_meeting')
    );

    // Switch to HRT Minh and verify she sees the task from Cloud DB
    const { data: minhAuth } = await realSupabase.auth.signInWithPassword({
      email: 'hrt.minh@kapla.edu.vn',
      password: 'Kapla@2026',
    });
    const minhTasks = await StudentService.getCareTasks(BRANCH_ID, minhAuth.user!.id, false, false);
    const foundTask = minhTasks.find((t) => t.id === createdTask.id);
    assert(
      'HRT Minh immediately reads CM Nhi care task with exact UI classification "parent_meeting"',
      Boolean(foundTask && foundTask.task_type === 'parent_meeting' && foundTask.notes === 'Confirm Saturday 10AM slot')
    );

    // HRT Minh marks task completed; Admin verifies
    await StudentService.updateTaskStatus(createdTask.id, 'completed');
    await realSupabase.auth.signInWithPassword({ email: 'admin@kapla.edu.vn', password: 'Kapla@2026' });
    const adminTasks = await StudentService.getCareTasks(BRANCH_ID, adminAuth.user!.id, true, false);
    assert(
      'Admin sees care task marked "completed" by HRT Minh',
      adminTasks.find((t) => t.id === createdTask.id)?.status === 'completed'
    );

    // --------------------------------------------------------------------------
    // TEST 2: Tuition Expiry (Student Records) <-> Renewal Tracking 2-Way Sync
    // --------------------------------------------------------------------------
    console.log('\n--- TEST 2: Student Records Tuition Expiry <-> Renewal Tracking Sync ---');
    await StudentService.updateStudent(testStudentId, {
      tuition_expiry_date: '2026-12-25',
    });

    await realSupabase.auth.signInWithPassword({ email: 'cm.nhi@kapla.edu.vn', password: 'Kapla@2026' });
    const renewals = await RenewalService.getRecords(BRANCH_ID);
    const syncedRenewal = renewals.find((r) => r.student_id === testStudentId);
    assert(
      'Renewal & Retention page immediately sees tuition_expiry_date updated in Student Records',
      Boolean(syncedRenewal && syncedRenewal.current_expiry_date === '2026-12-25')
    );

    // CM renews student in RenewalView -> verify Student Records updates!
    await RenewalService.updateRecord(syncedRenewal!.id, {
      status: 'renewed',
      new_expiry_date: '2027-06-30',
      tuition_package: '6-Month Cambridge Package',
      notes: 'Parent transferred tuition fee',
    });

    await realSupabase.auth.signInWithPassword({ email: 'hrt.minh@kapla.edu.vn', password: 'Kapla@2026' });
    const stuAfterRenewal = (await StudentService.getStudents(BRANCH_ID, minhAuth.user!.id, false, false)).find(
      (s) => s.id === testStudentId
    );
    assert(
      'Student Records (as HRT Minh) immediately sees new tuition_expiry_date "2027-06-30" renewed by CM',
      stuAfterRenewal?.tuition_expiry_date === '2027-06-30'
    );

    // --------------------------------------------------------------------------
    // TEST 3: Class Transfer by CM -> Verified by HRT Minh & Admin
    // --------------------------------------------------------------------------
    console.log('\n--- TEST 3: Class Transfer by CM Nhi -> Verified by HRT Minh ---');
    await realSupabase.auth.signInWithPassword({ email: 'cm.nhi@kapla.edu.vn', password: 'Kapla@2026' });
    await StudentService.transferClass(testStudentId, classes![1].id, 'Level placement adjustment by CM');

    await realSupabase.auth.signInWithPassword({ email: 'hrt.minh@kapla.edu.vn', password: 'Kapla@2026' });
    const stuAfterTransfer = (await StudentService.getStudents(BRANCH_ID, minhAuth.user!.id, false, false)).find(
      (s) => s.id === testStudentId
    );
    assert(
      'HRT Minh immediately sees student transferred to new class by CM Nhi',
      stuAfterTransfer?.current_class_id === classes![1].id
    );

    // --------------------------------------------------------------------------
    // TEST 4: Parent Feedback (CM -> HRT Minh) & Monthly Assessment (HT -> CM)
    // --------------------------------------------------------------------------
    console.log('\n--- TEST 4: Parent Feedback & Monthly Assessment Cross-Account Sync ---');
    await realSupabase.auth.signInWithPassword({ email: 'cm.nhi@kapla.edu.vn', password: 'Kapla@2026' });
    const fb = await FeedbackService.createFeedback({
      student_id: testStudentId,
      branch_id: BRANCH_ID,
      parent_name: 'Phạm Văn An',
      parent_phone: '0909123456',
      feedback_type: 'academic_concern',
      channel: 'zalo',
      content: 'Parent requested extra speaking practice before mock exam',
      assigned_staff_id: hrtMinhId,
      due_date: '2026-12-20',
      status: 'open',
    });
    createdFeedbackIds.push(fb.id);

    await realSupabase.auth.signInWithPassword({ email: 'hrt.minh@kapla.edu.vn', password: 'Kapla@2026' });
    const minhFeedbacks = await FeedbackService.getFeedbacks(BRANCH_ID);
    assert(
      'HRT Minh immediately reads Parent Feedback created by CM Nhi',
      minhFeedbacks.some((f) => f.id === fb.id)
    );

    await FeedbackService.updateStatus(fb.id, 'resolved', 'Scheduled extra speaking club slot');

    await realSupabase.auth.signInWithPassword({ email: 'ht.jamie@kapla.edu.vn', password: 'Kapla@2026' });
    const assess = await AssessmentService.createAssessment({
      student_id: testStudentId,
      class_id: classes![1].id,
      branch_id: BRANCH_ID,
      period: 'Monthly Evaluation',
      assessment_date: '2026-12-09',
      listening_score: 4.5,
      speaking_score: 4.0,
      reading_score: 4.5,
      writing_score: 4.0,
      strengths: 'Strong vocabulary',
      weaknesses: 'Needs longer sentences',
      progress_notes: 'On Track',
      assessed_by: htJamieId,
    });
    createdAssessmentIds.push(assess.id);

    await realSupabase.auth.signInWithPassword({ email: 'cm.nhi@kapla.edu.vn', password: 'Kapla@2026' });
    const cmAssessments = await AssessmentService.getAssessments(BRANCH_ID);
    const cmFeedbacks = await FeedbackService.getFeedbacks(BRANCH_ID);
    assert(
      'CM Nhi immediately sees Monthly Assessment created by Head Teacher',
      cmAssessments.some((a) => a.id === assess.id)
    );
    assert(
      'CM Nhi immediately sees Parent Feedback resolved by HRT Minh',
      cmFeedbacks.find((f) => f.id === fb.id)?.status === 'resolved'
    );

    // --------------------------------------------------------------------------
    // TEST 5: Cloud Staff Directory (Zero localStorage) + Assign New Staff to Feedback & Intervention
    // --------------------------------------------------------------------------
    console.log('\n--- TEST 5: Cloud Staff Directory (Zero localStorage) & Non-Profile Staff Assignment ---');
    createdCloudStaffEmail = `sarah.test.${Date.now().toString().slice(-4)}@kapla.edu.vn`;
    const newStaff = await StudentService.createStaff({
      full_name: 'Sarah Jenkins (Cloud Test)',
      email: createdCloudStaffEmail,
      role: 'Main Teacher',
      phone: '0909888777',
      branch_id: BRANCH_ID,
      assigned_classes: [],
    });
    assert('CM Nhi created brand-new staff in Supabase Cloud DB', !!newStaff.id);

    // Clear localStorage to simulate a completely different computer / browser!
    globalThis.localStorage.clear();
    await realSupabase.auth.signInWithPassword({ email: 'hrt.minh@kapla.edu.vn', password: 'Kapla@2026' });

    const staffFromOtherMachine = await StudentService.getStaffList(BRANCH_ID);
    const foundNewStaff = staffFromOtherMachine.find((s) => s.email.toLowerCase() === createdCloudStaffEmail.toLowerCase());
    assert(
      'Other account (HRT Minh, fresh empty localStorage) sees newly added staff from Cloud DB',
      Boolean(foundNewStaff && foundNewStaff.full_name === 'Sarah Jenkins (Cloud Test)')
    );

    // Assign newly added non-profile staff to Parent Feedback (must NOT throw FK error!)
    await realSupabase.auth.signInWithPassword({ email: 'cm.nhi@kapla.edu.vn', password: 'Kapla@2026' });
    const fbNonProfile = await FeedbackService.createFeedback({
      student_id: testStudentId,
      branch_id: BRANCH_ID,
      parent_name: 'Parent',
      parent_phone: 'N/A',
      feedback_type: 'inquiry',
      channel: 'phone',
      content: 'Parent asked about speaking homework with Ms. Sarah',
      assigned_staff_id: newStaff.id,
      assigned_staff_name: newStaff.full_name,
      due_date: '2026-12-23',
      status: 'open',
    });
    createdFeedbackIds.push(fbNonProfile.id);

    // Clear localStorage and verify from HRT Minh account
    globalThis.localStorage.clear();
    await realSupabase.auth.signInWithPassword({ email: 'hrt.minh@kapla.edu.vn', password: 'Kapla@2026' });
    const fbReadBack = (await FeedbackService.getFeedbacks(BRANCH_ID)).find((f) => f.id === fbNonProfile.id);
    assert(
      'Feedback assigned to newly added staff persists in Cloud DB with clean content & exact staff name',
      Boolean(
        fbReadBack &&
          fbReadBack.assigned_staff_name === 'Sarah Jenkins (Cloud Test)' &&
          fbReadBack.content === 'Parent asked about speaking homework with Ms. Sarah'
      )
    );

    // Assign newly added non-profile staff to Academic Intervention (must NOT throw FK error!)
    await realSupabase.auth.signInWithPassword({ email: 'ht.jamie@kapla.edu.vn', password: 'Kapla@2026' });
    const intervNonProfile = await InterventionService.createIntervention({
      student_id: testStudentId,
      class_id: classes![1].id,
      branch_id: BRANCH_ID,
      issue_description: 'Needs extra pronunciation drills',
      action_plan: '20-minute phonics drill every Tuesday',
      assigned_staff_id: newStaff.id,
      assigned_staff_name: newStaff.full_name,
      due_date: '2026-12-28',
      created_by: htJamieId,
    });
    createdInterventionIds.push(intervNonProfile.id);

    globalThis.localStorage.clear();
    await realSupabase.auth.signInWithPassword({ email: 'cm.nhi@kapla.edu.vn', password: 'Kapla@2026' });
    const intervReadBack = (await InterventionService.getInterventions(BRANCH_ID)).find(
      (i) => i.id === intervNonProfile.id
    );
    assert(
      'Intervention assigned to newly added staff persists in Cloud DB with clean action_plan & exact staff name',
      Boolean(
        intervReadBack &&
          intervReadBack.assigned_staff_name === 'Sarah Jenkins (Cloud Test)' &&
          intervReadBack.action_plan === '20-minute phonics drill every Tuesday'
      )
    );

    // --------------------------------------------------------------------------
    // TEST 6: Unset Tuition Sentinel Filtering, Bulk Tuition Expiry Sync & Staff Removal
    // --------------------------------------------------------------------------
    console.log('\n--- TEST 6: Unset Tuition Sentinel Filter, Bulk Tuition Expiry & Cloud Staff Removal ---');
    const dueAlerts = await SystemConfigService.getStudentsDueForTuitionAlert(30, true);
    const has1970FalseAlarm = dueAlerts.some((a: any) => String(a.tuition_expiry_date).startsWith('1970'));
    assert(
      'Tuition alert RPC filter excludes all unset (1970-01-01) pending tuition records',
      !has1970FalseAlarm
    );

    // Bulk set tuition expiry as CM Nhi -> verify HRT Minh sees it in Renewals
    await StudentService.bulkUpdateTuitionExpiry({
      studentIds: [testStudentId],
      tuitionExpiryDate: '2026-12-25',
    });
    globalThis.localStorage.clear();
    await realSupabase.auth.signInWithPassword({ email: 'hrt.minh@kapla.edu.vn', password: 'Kapla@2026' });
    const renAfterBulkSet = (await RenewalService.getRecords(BRANCH_ID)).find((r) => r.student_id === testStudentId);
    assert(
      'Bulk Set Tuition Expiry syncs to Renewal & Retention across accounts',
      Boolean(renAfterBulkSet && renAfterBulkSet.current_expiry_date === '2026-12-25')
    );

    // Bulk clear tuition expiry back to pending -> verify stale renewal_tracking row is removed
    await realSupabase.auth.signInWithPassword({ email: 'cm.nhi@kapla.edu.vn', password: 'Kapla@2026' });
    await StudentService.bulkUpdateTuitionExpiry({
      studentIds: [testStudentId],
      tuitionExpiryDate: null,
    });
    const renAfterBulkClear = (await RenewalService.getRecords(BRANCH_ID)).find((r) => r.student_id === testStudentId);
    assert(
      'Clearing Tuition Expiry removes stale row from Renewal & Retention cleanly',
      !renAfterBulkClear
    );

    // Delete newly added Cloud Staff Directory member -> verify removed across accounts
    await StudentService.deleteStaffDirectoryItem(newStaff.id, BRANCH_ID);
    globalThis.localStorage.clear();
    await realSupabase.auth.signInWithPassword({ email: 'hrt.minh@kapla.edu.vn', password: 'Kapla@2026' });
    const staffAfterDelete = await StudentService.getStaffList(BRANCH_ID);
    assert(
      'Removed Cloud Directory staff disappears across all accounts (zero localStorage residue)',
      !staffAfterDelete.some((s) => s.email.toLowerCase() === createdCloudStaffEmail.toLowerCase())
    );
    createdCloudStaffEmail = '';

    // --------------------------------------------------------------------------
    // TEST 7: Head Teacher Cloud Staff Write + Cloud Email Logs & Cloud Audit Notes
    // --------------------------------------------------------------------------
    console.log('\n--- TEST 7: Head Teacher Staff Write, Cloud Email Logs & Cloud Audit Notes ---');
    await realSupabase.auth.signInWithPassword({ email: 'ht.jamie@kapla.edu.vn', password: 'Kapla@2026' });
    const htStaffEmail = `ht.added.${Date.now().toString().slice(-4)}@kapla.edu.vn`;
    createdCloudStaffEmail = htStaffEmail;
    const htStaff = await StudentService.createStaff({
      full_name: 'David Miller (HT Added)',
      email: htStaffEmail,
      role: 'Supplementary Teacher',
      branch_id: BRANCH_ID,
      assigned_classes: [],
    });
    globalThis.localStorage.clear();
    await realSupabase.auth.signInWithPassword({ email: 'hrt.minh@kapla.edu.vn', password: 'Kapla@2026' });
    const staffSeenByMinhFromHt = await StudentService.getStaffList(BRANCH_ID);
    assert(
      'Head Teacher can add Staff Directory entry in Cloud DB and HRT Minh reads it across devices',
      staffSeenByMinhFromHt.some((s) => s.email.toLowerCase() === htStaffEmail.toLowerCase())
    );

    // Verify metadata rows never leak into Supplementary Sessions
    const realSessions = await SupplementaryService.getSessions(BRANCH_ID);
    assert(
      'Cloud metadata rows never leak into Supplementary Tutoring Sessions list',
      !realSessions.some((s) => String(s.room || '').startsWith('__KAPLA_META__:'))
    );

    // Clean up HT-added staff
    await realSupabase.auth.signInWithPassword({ email: 'ht.jamie@kapla.edu.vn', password: 'Kapla@2026' });
    await StudentService.deleteStaffDirectoryItem(htStaff.id, BRANCH_ID);
    createdCloudStaffEmail = '';

    // Cloud Email Outbox Log across CM Nhi -> HRT Minh
    await realSupabase.auth.signInWithPassword({ email: 'cm.nhi@kapla.edu.vn', password: 'Kapla@2026' });
    const testEmailId = `em-cloudtest-${Date.now()}`;
    await EmailNotificationService._persistEmailLogToCloud(
      {
        id: testEmailId,
        sender: 'kapladashboard@gmail.com',
        recipients: ['hrt.minh@kapla.edu.vn'],
        title: `Cloud Sync Email Test ${testEmailId}`,
        action_type: 'reminder',
        actionType: 'reminder',
        content: 'Cross-machine cloud email outbox verification',
        status: 'delivered',
        dispatched_at: new Date().toISOString(),
      },
      BRANCH_ID
    );
    globalThis.localStorage.clear();
    await realSupabase.auth.signInWithPassword({ email: 'hrt.minh@kapla.edu.vn', password: 'Kapla@2026' });
    const cloudEmails = await EmailNotificationService.fetchCloudEmailLogs(BRANCH_ID);
    assert(
      'Automated Email Outbox log syncs via Cloud DB across accounts (zero localStorage)',
      cloudEmails.some((e) => e.id === testEmailId)
    );
    await realSupabase
      .from('supplementary_sessions')
      .delete()
      .eq('room', '__KAPLA_META__:EMAIL_LOG')
      .eq('topic', testEmailId);

    // Cloud Activity Log Annotation across CM Nhi -> Admin
    await realSupabase.auth.signInWithPassword({ email: 'cm.nhi@kapla.edu.vn', password: 'Kapla@2026' });
    const cmLogs = await AuditNoteService.getLogsWithCloudNotes(BRANCH_ID, false);
    if (cmLogs.length > 0) {
      const targetLogId = cmLogs[0].id;
      const uniqueNote = `Verified cloud audit annotation ${Date.now()}`;
      await AuditNoteService.saveLogNote(targetLogId, BRANCH_ID, {
        notes: uniqueNote,
        last_edited_by: 'cm.nhi@kapla.edu.vn',
        last_edited_at: new Date().toISOString(),
      });
      globalThis.localStorage.clear();
      await realSupabase.auth.signInWithPassword({ email: 'admin@kapla.edu.vn', password: 'Kapla@2026' });
      const adminLogs = await AuditNoteService.getLogsWithCloudNotes(BRANCH_ID, true);
      const syncedLog = adminLogs.find((l) => l.id === targetLogId);
      assert(
        'Activity Log note edit persists on Cloud DB across accounts without violating audit_logs immutability',
        (syncedLog?.details as any)?.notes === uniqueNote
      );
      await realSupabase
        .from('supplementary_sessions')
        .delete()
        .eq('room', '__KAPLA_META__:AUDIT_NOTE')
        .eq('topic', targetLogId);
    }
  } finally {
    await realSupabase.auth.signInWithPassword({ email: 'admin@kapla.edu.vn', password: 'Kapla@2026' });
    if (createdTaskIds.length > 0) await realSupabase.from('student_tasks').delete().in('id', createdTaskIds);
    if (createdFeedbackIds.length > 0) await realSupabase.from('parent_feedbacks').delete().in('id', createdFeedbackIds);
    if (createdAssessmentIds.length > 0) await realSupabase.from('student_assessments').delete().in('id', createdAssessmentIds);
    if (createdInterventionIds.length > 0) await realSupabase.from('interventions').delete().in('id', createdInterventionIds);
    if (createdCloudStaffEmail) {
      const existingCloud = await StudentService._loadCloudDirectoryStaff(BRANCH_ID);
      const cleaned = existingCloud.filter((s) => s.email.toLowerCase() !== createdCloudStaffEmail.toLowerCase());
      await StudentService._saveCloudDirectoryStaff(BRANCH_ID, cleaned);
    }
    if (testStudentId) {
      await realSupabase.from('renewal_tracking').delete().eq('student_id', testStudentId);
      await realSupabase.from('students').delete().eq('id', testStudentId);
      console.log('\n🧹 Cleaned up all temporary cross-page sync test records from Cloud DB.');
    }
  }

  console.log('\n==============================================================================');
  console.log(`  🎉 ALL ${passed}/${total} CROSS-PAGE & CROSS-ACCOUNT CLOUD SYNC TESTS PASSED (100%)!`);
  console.log('==============================================================================\n');
  process.exit(0);
}

runCrossPageSyncTest().catch((err) => {
  console.error('\n❌ Cross-page sync test failed:', err);
  process.exit(1);
});
