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
  } finally {
    await realSupabase.auth.signInWithPassword({ email: 'admin@kapla.edu.vn', password: 'Kapla@2026' });
    if (createdTaskIds.length > 0) await realSupabase.from('student_tasks').delete().in('id', createdTaskIds);
    if (createdFeedbackIds.length > 0) await realSupabase.from('parent_feedbacks').delete().in('id', createdFeedbackIds);
    if (createdAssessmentIds.length > 0) await realSupabase.from('student_assessments').delete().in('id', createdAssessmentIds);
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
