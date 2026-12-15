// ==============================================================================
// KAPLA Cloud DB Verification: Productivity Upgrades (Groups 1, 2, 3)
// Tests real Supabase Cloud DB cross-account sync after localStorage.clear()
// Cleans up all temporary test artifacts at the end.
// ==============================================================================

import ws from 'ws';
(globalThis as any).WebSocket = ws;

// Minimal browser localStorage polyfill for Node execution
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

import { realSupabase, StudentService, AssessmentService, RenewalService } from '../src/lib/supabase';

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

async function signInAs(email: string) {
  if (!realSupabase) throw new Error('realSupabase not initialized');
  await realSupabase.auth.signOut({ scope: 'local' });
  globalThis.localStorage.clear();
  const { data, error } = await realSupabase.auth.signInWithPassword({ email, password: PASSWORD });
  if (error || !data.user) throw new Error(`Failed to sign in as ${email}: ${error?.message}`);
  return data.user;
}

async function main() {
  console.log('\n=== KAPLA CLOUD DB TEST: PRODUCTIVITY UPGRADES (GROUPS 1-3) ===\n');
  if (!realSupabase) throw new Error('Supabase Cloud client is required.');

  const cmUser = await signInAs('cm.nhi@kapla.edu.vn');
  const students = await StudentService.getStudents(BRANCH_ID, cmUser.id, false, true);
  const classes = await StudentService.getClasses(BRANCH_ID);
  assert(students.length >= 2 && classes.length >= 2, `Loaded live Cloud DB (${students.length} students, ${classes.length} classes)`);

  const targetStu = students[0];
  const targetStu2 = students[1];
  const origClassId = targetStu.current_class_id || classes[0].id;
  const origHrtId = targetStu.assigned_hrt_id || null;
  const origTuition = targetStu.tuition_expiry_date || '';
  const origParentName = targetStu.parent_name || '';
  const origParentPhone = targetStu.parent_phone || '';
  const destClass = classes.find((c) => c.id !== origClassId) || classes[1];

  const createdAssessmentIds: string[] = [];
  let createdCareTaskId: string | null = null;
  const tag = `PROD_TEST_${Date.now()}`;

  try {
    // TEST 1: Batch Class Assessment (Group 1)
    console.log('TEST 1: AssessmentService.bulkCreateAssessments (Cross-Account Cloud Sync)');
    const todayIso = new Date().toISOString().slice(0, 10);
    const batchRes = await AssessmentService.bulkCreateAssessments([
      {
        student_id: targetStu.id,
        class_id: origClassId,
        branch_id: BRANCH_ID,
        period: `${tag} Batch`,
        assessment_date: todayIso,
        listening_score: 4,
        speaking_score: 4,
        reading_score: 4,
        writing_score: 4,
        listening_level: 'On Track',
        speaking_level: 'On Track',
        reading_level: 'On Track',
        writing_level: 'On Track',
        progress_status: 'Improved',
        progress_notes: `Batch note 1 ${tag}`,
        assessed_by: cmUser.id,
      },
      {
        student_id: targetStu2.id,
        class_id: targetStu2.current_class_id || origClassId,
        branch_id: BRANCH_ID,
        period: `${tag} Batch`,
        assessment_date: todayIso,
        listening_score: 2,
        speaking_score: 4,
        reading_score: 4,
        writing_score: 4,
        listening_level: 'Below Level',
        speaking_level: 'On Track',
        reading_level: 'On Track',
        writing_level: 'On Track',
        progress_status: 'Needs Attention',
        progress_notes: `Batch note 2 ${tag}`,
        assessed_by: cmUser.id,
      },
    ]);
    assert(batchRes.savedCount === 2 && batchRes.failedCount === 0, 'CM saved 2 batch assessments to Cloud DB');

    // Switch to Head Teacher (cross-account with branch scope) after clearing localStorage
    await signInAs('ht.jamie@kapla.edu.vn');
    const htAssessments = await AssessmentService.getAssessments(BRANCH_ID);
    const matchedBatch = htAssessments.filter((a) => a.period === `${tag} Batch`);
    matchedBatch.forEach((a) => createdAssessmentIds.push(a.id));
    assert(matchedBatch.length === 2, 'Head Teacher sees both batch assessments after localStorage.clear()');

    // TEST 2: Bulk Excel Import Tuition & Parent Info (Group 1)
    console.log('\nTEST 2: StudentService.bulkUpdateStudentTuitionAndParent (Cross-Account + Renewal Sync)');
    await signInAs('cm.nhi@kapla.edu.vn');
    const testExpiry = '2027-08-15';
    const testParentName = `Parent ${tag}`;
    const testParentPhone = '0909888777';
    const upRes = await StudentService.bulkUpdateStudentTuitionAndParent([
      {
        studentId: targetStu.id,
        tuition_expiry_date: testExpiry,
        parent_name: testParentName,
        parent_phone: testParentPhone,
      },
    ]);
    assert(upRes.updatedCount === 1 && upRes.failedCount === 0, 'CM applied Excel tuition & parent update');

    const adminUser = await signInAs('admin@kapla.edu.vn');
    const adminStudents = await StudentService.getStudents(BRANCH_ID, adminUser.id, true, true);
    const updatedStu = adminStudents.find((s) => s.id === targetStu.id);
    assert(updatedStu?.tuition_expiry_date === testExpiry, 'Admin sees updated tuition_expiry_date from Cloud DB');
    assert(updatedStu?.parent_name === testParentName, 'Admin sees updated parent_name from Cloud DB');
    assert(updatedStu?.parent_phone === testParentPhone, 'Admin sees updated parent_phone from Cloud DB');
    const renewals = await RenewalService.getRecords(BRANCH_ID);
    const syncedRenewal = renewals.find((r) => r.student_id === targetStu.id);
    assert(syncedRenewal?.current_expiry_date === testExpiry, 'Renewal tracking auto-synced with imported tuition date');

    // TEST 3: Bulk Transfer & Class Promotion (Group 1)
    console.log('\nTEST 3: StudentService.bulkTransferClass (Cross-Account + Transfer History)');
    await signInAs('cm.nhi@kapla.edu.vn');
    const trRes = await StudentService.bulkTransferClass({
      studentIds: [targetStu.id],
      toClassId: destClass.id,
      reason: `Promotion test ${tag}`,
      syncClassDefaults: true,
    });
    assert(trRes.transferredCount === 1 && trRes.failedCount === 0, 'CM promoted student via bulkTransferClass');

    await signInAs('admin@kapla.edu.vn');
    const afterTransferStudents = await StudentService.getStudents(BRANCH_ID, adminUser.id, true, true);
    const movedStu = afterTransferStudents.find((s) => s.id === targetStu.id);
    assert(movedStu?.current_class_id === destClass.id, 'Admin sees student in destination class after localStorage.clear()');
    const transfers = await StudentService.getTransfers(targetStu.id);
    const foundTransfer = transfers.find((t) => t.reason?.includes(tag));
    assert(Boolean(foundTransfer), 'Transfer history logged in class_transfers table');

    // TEST 4: 1-Click Quick Care Log (Group 2)
    console.log('\nTEST 4: Quick Care Log via StudentService.createCareTask (Cross-Account Cloud Sync)');
    await signInAs('cm.nhi@kapla.edu.vn');
    const careTask = await StudentService.createCareTask({
      student_id: targetStu.id,
      branch_id: BRANCH_ID,
      title: `Called – Confirmed Renewal (${tag})`,
      task_type: 'call_care',
      due_date: todayIso,
      status: 'completed',
      notes: `Quick Care Log test ${tag}`,
    });
    createdCareTaskId = careTask.id;
    assert(Boolean(careTask.id), 'CM created 1-click Quick Care Log in Cloud DB');

    await signInAs('admin@kapla.edu.vn');
    const adminTasks = await StudentService.getCareTasks(BRANCH_ID, adminUser.id, true, true);
    assert(adminTasks.some((t) => t.id === careTask.id), 'Admin sees Quick Care Log after localStorage.clear()');
  } finally {
    // Cleanup all test mutations so live Cloud DB stays spotless
    console.log('\nCleaning up temporary test data...');
    await signInAs('admin@kapla.edu.vn');

    await realSupabase.from('student_assessments').delete().ilike('period', 'PROD_TEST_%');
    if (createdAssessmentIds.length > 0) {
      await realSupabase.from('student_assessments').delete().in('id', createdAssessmentIds);
    }
    if (createdCareTaskId) {
      await realSupabase.from('student_tasks').delete().eq('id', createdCareTaskId);
    }
    // Restore original student state
    await realSupabase
      .from('students')
      .update({
        current_class_id: origClassId,
        assigned_hrt_id: origHrtId,
        tuition_expiry_date: origTuition || '1970-01-01',
        parent_name: origParentName || null,
        parent_phone: origParentPhone || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', targetStu.id);

    if (!origTuition || origTuition.startsWith('1970-01-01')) {
      await realSupabase.from('renewal_tracking').delete().eq('student_id', targetStu.id);
    } else {
      await realSupabase
        .from('renewal_tracking')
        .update({ current_expiry_date: origTuition })
        .eq('student_id', targetStu.id);
    }
    await realSupabase.from('class_transfers').delete().ilike('reason', `%${tag}%`);
    console.log('Cleanup complete.');
  }

  console.log(`\n=== RESULT: ${passed}/${passed + failed} PASSED ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('FATAL TEST ERROR:', err);
  process.exit(1);
});
