// ==============================================================================
// KAPLA — REAL SUPABASE CLOUD DB TEST SUITE
// Tests: Assigned Teacher, Single Assign HRT/Teacher, Bulk Assign HRT & Teacher,
// Cross-Role Permissions (Admin, CM, HT, HRT), Note/Nickname Preservation,
// and Real-time WebSocket Sync on Live Cloud Database.
// ==============================================================================

import { createClient } from '@supabase/supabase-js';
import ws from 'ws';
(globalThis as any).WebSocket = ws;

const SUPABASE_URL = 'https://kzyrpbuoehwtlffelpxs.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_WTt5wBZDemqTJu74efq1Uw_FZREcmKe';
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

async function waitForCondition(checkFn: () => boolean, timeoutMs = 8000, intervalMs = 150): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (checkFn()) return true;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return checkFn();
}

async function runRealDbBulkAssignTest() {
  const { realSupabase, StudentService } = await import('../src/lib/supabase');
  if (!realSupabase) {
    throw new Error('realSupabase is not initialized — cannot run real DB test.');
  }

  console.log('==============================================================================');
  console.log('  KAPLA — REAL SUPABASE CLOUD TEST: ASSIGN TEACHER & BULK ASSIGN HRT/TEACHER');
  console.log('==============================================================================\n');

  const createdIds: string[] = [];
  const createdClassIds: string[] = [];
  let wsChannel: any = null;
  let wsClassChannel: any = null;
  const watcherClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  try {
    // --------------------------------------------------------------------------
    // STEP 1: Authenticate Accounts & Start Real-time Listener
    // --------------------------------------------------------------------------
    console.log('--- STEP 1: Authenticate Admin & Watcher (CM) + Subscribe Realtime ---');

    const { data: cmWatchAuth, error: cmWatchErr } = await watcherClient.auth.signInWithPassword({
      email: 'cm.nhi@kapla.edu.vn',
      password: 'Kapla@2026',
    });
    assert('Watcher client (CM Nhi) logged in to Cloud DB', !cmWatchErr && !!cmWatchAuth.user);

    const { data: adminAuth, error: adminErr } = await realSupabase.auth.signInWithPassword({
      email: 'admin@kapla.edu.vn',
      password: 'Kapla@2026',
    });
    assert('Primary client (Admin) logged in to Cloud DB', !adminErr && !!adminAuth.user);

    // Fetch real HRT & Teacher profile IDs from live DB
    const { data: memberships } = await realSupabase
      .from('branch_memberships')
      .select('user_id, role, profile:profiles(id, full_name, email)')
      .eq('status', 'active');

    const hrtMinh = (memberships || []).find((m: any) => m.profile?.email === 'hrt.minh@kapla.edu.vn')?.user_id;
    const hrtTram = (memberships || []).find((m: any) => m.profile?.email === 'hrt.tram@kapla.edu.vn')?.user_id;
    const htJamie = (memberships || []).find((m: any) => m.profile?.email === 'ht.jamie@kapla.edu.vn')?.user_id;
    assert('Fetched real HRT Minh, HRT Tram, and HT Jamie UUIDs from Cloud DB', Boolean(hrtMinh && hrtTram && htJamie));

    const suffix = Date.now().toString().slice(-4);
    const batchCodes = [`BULK-ASGN-${suffix}-1`, `BULK-ASGN-${suffix}-2`, `BULK-ASGN-${suffix}-3`];
    let wsUpdateEvents = 0;

    await new Promise<void>((resolve) => {
      wsChannel = watcherClient
        .channel(`bulk-assign-rt-${suffix}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'students' }, (payload) => {
          const id = (payload.new as any)?.id;
          if (createdIds.includes(id)) {
            wsUpdateEvents++;
          }
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') resolve();
        });
    });
    await new Promise((r) => setTimeout(r, 1500));
    assert('CM Nhi WebSocket channel SUBSCRIBED to public.students', true);

    // --------------------------------------------------------------------------
    // STEP 2: Create 3 Test Students on Real Cloud DB
    // --------------------------------------------------------------------------
    console.log('\n--- STEP 2: Create 3 Test Students on Real Cloud DB ---');

    const bulkCreated = await StudentService.createStudentsBulk([
      {
        branch_id: BRANCH_ID,
        student_code: batchCodes[0],
        full_name: 'Nguyễn Gia Bảo (Test 1)',
        nickname: 'Leo',
        date_of_birth: '2019-05-10',
        gender: 'male',
        tuition_expiry_date: '',
        status: 'active',
        notes: '[Cohort: PH-L6-0029] Initial bulk test student 1',
      },
      {
        branch_id: BRANCH_ID,
        student_code: batchCodes[1],
        full_name: 'Trần Hạ An (Test 2)',
        nickname: 'Doris',
        date_of_birth: '2020-03-22',
        gender: 'female',
        tuition_expiry_date: '',
        status: 'active',
        notes: '[Cohort: PH-L6-0029] Initial bulk test student 2',
      },
      {
        branch_id: BRANCH_ID,
        student_code: batchCodes[2],
        full_name: 'Lê Minh Khôi (Test 3)',
        nickname: 'Max',
        date_of_birth: '2018-11-09',
        gender: 'male',
        tuition_expiry_date: '',
        status: 'active',
        notes: '[Cohort: PH-L6-0029] Initial bulk test student 3',
      },
    ]);

    bulkCreated.forEach((s) => createdIds.push(s.id));
    assert('Created 3 test students in Supabase Cloud DB', createdIds.length === 3);

    // --------------------------------------------------------------------------
    // STEP 3: Single Student Assign Teacher (Admin -> Leonid Formin)
    // --------------------------------------------------------------------------
    console.log('\n--- STEP 3: Single Assign Designated Teacher (Admin) ---');

    await StudentService.assignTeacher(createdIds[0], 'Leonid Formin', null, 'Individual speaking coach');

    const afterSingleTeacher = await StudentService.getStudents(BRANCH_ID, adminAuth.user!.id, true, false);
    const s0AfterSingle = afterSingleTeacher.find((s) => s.id === createdIds[0]);

    assert(
      'Student 1 has assigned_teacher_name = "Leonid Formin" in Cloud DB',
      s0AfterSingle?.assigned_teacher_name === 'Leonid Formin'
    );
    assert(
      'Student 1 effective_teacher_name indicates Designated Teacher',
      s0AfterSingle?.effective_teacher_name === 'Leonid Formin (Designated Teacher)'
    );
    assert(
      'Student 1 nickname "Leo" and [Cohort: PH-L6-0029] preserved after teacher assignment',
      s0AfterSingle?.nickname === 'Leo' && Boolean(s0AfterSingle?.notes?.includes('[Cohort: PH-L6-0029]'))
    );

    // --------------------------------------------------------------------------
    // STEP 4: Bulk Assign BOTH HRT & Teacher as CM Nhi
    // --------------------------------------------------------------------------
    console.log('\n--- STEP 4: Bulk Assign BOTH HRT & Teacher (as CM Nhi) ---');

    await realSupabase.auth.signInWithPassword({ email: 'cm.nhi@kapla.edu.vn', password: 'Kapla@2026' });
    wsUpdateEvents = 0;

    const bulkBothRes = await StudentService.bulkAssignStaff({
      studentIds: createdIds,
      updateHrt: true,
      hrtId: hrtMinh,
      updateTeacher: true,
      teacherName: 'Zandile Tanaka Hlomayi',
      teacherId: null,
      reason: 'Term 2 cohort allocation',
    });

    assert('bulkAssignStaff updated all 3 students', bulkBothRes.updatedCount === 3);

    await waitForCondition(() => wsUpdateEvents >= 3, 8000, 150);
    assert(
      'Watcher received all 3 Realtime UPDATE WebSocket events',
      wsUpdateEvents >= 3,
      `Received ${wsUpdateEvents} WebSocket UPDATE events`
    );

    const studentsAfterBoth = await StudentService.getStudents(BRANCH_ID, cmWatchAuth.user!.id, false, true);
    const targetAfterBoth = createdIds.map((id) => studentsAfterBoth.find((s) => s.id === id)!);

    assert(
      'All 3 students have assigned_hrt_id = HRT Minh in Cloud DB',
      targetAfterBoth.every((s) => s.assigned_hrt_id === hrtMinh && s.assigned_hrt?.full_name === 'Minh')
    );
    assert(
      'All 3 students have assigned_teacher_name = "Zandile Tanaka Hlomayi"',
      targetAfterBoth.every((s) => s.assigned_teacher_name === 'Zandile Tanaka Hlomayi')
    );
    assert(
      'All 3 students preserved nicknames (Leo, Doris, Max)',
      targetAfterBoth[0].nickname === 'Leo' &&
        targetAfterBoth[1].nickname === 'Doris' &&
        targetAfterBoth[2].nickname === 'Max'
    );

    // --------------------------------------------------------------------------
    // STEP 5: Head Teacher Bulk Assigns HRT ONLY (Verifies Non-CM RLS & Preservation)
    // --------------------------------------------------------------------------
    console.log('\n--- STEP 5: Head Teacher (Jamie) Bulk Assigns HRT ONLY on Students 1 & 2 ---');

    await realSupabase.auth.signInWithPassword({ email: 'ht.jamie@kapla.edu.vn', password: 'Kapla@2026' });

    const bulkHrtOnly = await StudentService.bulkAssignStaff({
      studentIds: [createdIds[0], createdIds[1]],
      updateHrt: true,
      hrtId: hrtTram,
      updateTeacher: false,
    });
    assert('Head Teacher bulk-assigned HRT Tram to 2 students without RPC permission errors', bulkHrtOnly.updatedCount === 2);

    // Also test single assignHrt fallback as Head Teacher
    await StudentService.assignHrt(createdIds[2], hrtTram, 'Single assign by HT');
    const studentsAfterHT = await StudentService.getStudents(BRANCH_ID, htJamie, false, false);
    const s0AfterHT = studentsAfterHT.find((s) => s.id === createdIds[0]);
    const s2AfterHT = studentsAfterHT.find((s) => s.id === createdIds[2]);

    assert(
      'Students 1 & 3 now assigned to HRT Tram (both bulk and single by HT succeeded)',
      s0AfterHT?.assigned_hrt_id === hrtTram && s2AfterHT?.assigned_hrt_id === hrtTram
    );
    assert(
      'Existing Teacher "Zandile Tanaka Hlomayi" remained untouched during HRT-only bulk update',
      s0AfterHT?.assigned_teacher_name === 'Zandile Tanaka Hlomayi'
    );

    // --------------------------------------------------------------------------
    // STEP 6: HRT Minh Bulk Assigns Teacher ONLY (Jamie) & Preserves HRT Tram
    // --------------------------------------------------------------------------
    console.log('\n--- STEP 6: HRT Minh Bulk Assigns Teacher ONLY (Jamie) on Students 2 & 3 ---');

    await realSupabase.auth.signInWithPassword({ email: 'hrt.minh@kapla.edu.vn', password: 'Kapla@2026' });

    await StudentService.bulkAssignStaff({
      studentIds: [createdIds[1], createdIds[2]],
      updateHrt: false,
      updateTeacher: true,
      teacherName: 'Jamie',
      teacherId: htJamie,
    });

    const { data: verifyRows } = await watcherClient
      .from('students')
      .select('id, assigned_hrt_id, notes')
      .in('id', [createdIds[1], createdIds[2]]);

    assert(
      'Watcher (CM Nhi) sees Teacher "Jamie" + TeacherId + preserved HRT Tram in Cloud DB',
      Boolean(
        verifyRows &&
          verifyRows.length === 2 &&
          verifyRows.every(
            (r: any) =>
              r.assigned_hrt_id === hrtTram &&
              r.notes?.includes('[Teacher: Jamie]') &&
              r.notes?.includes(`[TeacherId: ${htJamie}]`)
          )
      )
    );

    // --------------------------------------------------------------------------
    // STEP 7: updateStudent with Teacher + Bulk Revert to Class Default
    // --------------------------------------------------------------------------
    console.log('\n--- STEP 7: updateStudent + Bulk Revert HRT & Teacher to Class Default ---');

    await realSupabase.auth.signInWithPassword({ email: 'admin@kapla.edu.vn', password: 'Kapla@2026' });

    const editedS0 = await StudentService.updateStudent(createdIds[0], {
      assigned_teacher_name: 'Magriet De Wet',
      notes: s0AfterHT?.notes,
    });
    assert(
      'StudentService.updateStudent cleanly updated assigned_teacher_name = "Magriet De Wet"',
      editedS0.assigned_teacher_name === 'Magriet De Wet'
    );

    await StudentService.bulkAssignStaff({
      studentIds: createdIds,
      updateHrt: true,
      hrtId: null,
      updateTeacher: true,
      teacherName: null,
      teacherId: null,
    });

    const studentsReverted = await StudentService.getStudents(BRANCH_ID, adminAuth.user!.id, true, false);
    const revertedTargets = createdIds.map((id) => studentsReverted.find((s) => s.id === id)!);

    assert(
      'All 3 students reverted to Class Default (assigned_hrt_id = null, assigned_teacher_name = undefined)',
      revertedTargets.every(
        (s) => !s.assigned_hrt_id && !s.assigned_teacher_name && s.effective_teacher_name === 'Unassigned'
      )
    );
    assert(
      'Nicknames & Cohort tags survived full assign/update/revert lifecycle',
      revertedTargets[0].nickname === 'Leo' && Boolean(revertedTargets[0].notes?.includes('[Cohort: PH-L6-0029]'))
    );

    // --------------------------------------------------------------------------
    // STEP 8: 2-Way Staff Directory <-> Class <-> Student Records Cloud Sync
    // --------------------------------------------------------------------------
    console.log('\n--- STEP 8: 2-Way Staff Directory <-> Class <-> Student Records Sync (Cloud DB) ---');

    const syncClassName = `PH-SYNC-${suffix}`;
    const tempClass = await StudentService.createClass({
      branch_id: BRANCH_ID,
      name: syncClassName,
      level: 'Level 6',
      schedule: 'Mon - Wed 17:30 - 19:00',
    });
    createdClassIds.push(tempClass.id);

    // Move Student 1 into this temp class (with no individual HRT/Teacher override)
    await StudentService.updateStudent(createdIds[0], {
      current_class_id: tempClass.id,
      assigned_hrt_id: undefined,
      assigned_teacher_name: undefined,
      notes: '[Nickname: Leo] Sync test student',
    });

    let wsClassUpdateEvents = 0;
    await new Promise<void>((resolve) => {
      wsClassChannel = watcherClient
        .channel(`class-sync-rt-${suffix}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'classes' }, (payload) => {
          if ((payload.new as any)?.id === tempClass.id) {
            wsClassUpdateEvents++;
          }
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') resolve();
        });
    });
    await new Promise((r) => setTimeout(r, 1200));

    // A) Assign via updateStaffDirectory (Branches & Class Directory -> Staff Edit)
    const staffListBefore = await StudentService.getStaffList(BRANCH_ID);
    const zandileStaff = staffListBefore.find((s) => s.full_name.includes('Zandile'));
    const minhStaff = staffListBefore.find((s) => s.id === hrtMinh);
    assert('Found Zandile & HRT Minh in live Staff Directory', Boolean(zandileStaff && minhStaff));

    await StudentService.updateStaffDirectory(zandileStaff!.id, {
      ...zandileStaff!,
      assigned_classes: [...(zandileStaff!.assigned_classes || []), syncClassName],
    });
    await StudentService.updateStaffDirectory(minhStaff!.id, {
      ...minhStaff!,
      assigned_classes: [...(minhStaff!.assigned_classes || []), syncClassName],
    });

    await waitForCondition(() => wsClassUpdateEvents >= 2, 8000, 150);
    assert(
      'Watcher received Realtime UPDATE events on public.classes after Staff Directory edits',
      wsClassUpdateEvents >= 2,
      `Received ${wsClassUpdateEvents} class WebSocket events`
    );

    const studentsViaWatcher = await StudentService.getStudents(BRANCH_ID, cmWatchAuth.user!.id, false, true);
    const s0Synced = studentsViaWatcher.find((s) => s.id === createdIds[0]);

    assert(
      'Student in synced class now shows Class Default Teacher = "Zandile Tanaka Hlomayi"',
      s0Synced?.current_class?.main_teacher_name === 'Zandile Tanaka Hlomayi' &&
        s0Synced?.effective_teacher_name === 'Zandile Tanaka Hlomayi (Class Default)'
    );
    assert(
      'Student in synced class now shows Class Default HRT = "Minh"',
      s0Synced?.current_class?.default_hrt_name === 'Minh' &&
        s0Synced?.effective_hrt_name === 'Minh (Class Default)'
    );
    assert(
      'Class schedule remains clean without exposing internal metadata tags',
      s0Synced?.current_class?.schedule === 'Mon - Wed 17:30 - 19:00'
    );

    // B) Edit via updateClass (Classes & Teaching Teams -> Edit Class) and verify Staff Directory syncs
    await StudentService.updateClass(tempClass.id, {
      main_teacher_name: 'Leonid Formin',
      default_hrt_id: hrtTram,
      default_hrt_name: 'Trâm',
    });

    const staffListAfter = await StudentService.getStaffList(BRANCH_ID);
    const zandileAfter = staffListAfter.find((s) => s.full_name.includes('Zandile'));
    const leonidAfter = staffListAfter.find((s) => s.full_name.includes('Leonid'));
    const tramAfter = staffListAfter.find((s) => s.id === hrtTram);

    assert(
      'Staff Directory automatically reflects class reassignment (removed from Zandile, added to Leonid & Tram)',
      Boolean(
        !zandileAfter?.assigned_classes.includes(syncClassName) &&
          leonidAfter?.assigned_classes.includes(syncClassName) &&
          tramAfter?.assigned_classes.includes(syncClassName)
      )
    );

    const studentsAfterClassEdit = await StudentService.getStudents(BRANCH_ID, cmWatchAuth.user!.id, false, true);
    const s0AfterClassEdit = studentsAfterClassEdit.find((s) => s.id === createdIds[0]);
    assert(
      'Student Records immediately updates Class Default to Leonid Formin & Trâm',
      s0AfterClassEdit?.effective_teacher_name === 'Leonid Formin (Class Default)' &&
        s0AfterClassEdit?.effective_hrt_name === 'Trâm (Class Default)'
    );
  } finally {
    // Clean up test students & temp classes as Admin so Cloud DB stays 100% clean
    await realSupabase.auth.signInWithPassword({ email: 'admin@kapla.edu.vn', password: 'Kapla@2026' });
    if (createdIds.length > 0) {
      await realSupabase.from('students').delete().in('id', createdIds);
      console.log(`\n🧹 Cleaned up ${createdIds.length} temporary test students from Supabase Cloud DB.`);
    }
    if (createdClassIds.length > 0) {
      await realSupabase.from('classes').delete().in('id', createdClassIds);
      console.log(`🧹 Cleaned up ${createdClassIds.length} temporary test classes from Supabase Cloud DB.`);
    }
    if (wsChannel) {
      try {
        watcherClient.removeChannel(wsChannel);
      } catch {}
    }
    if (wsClassChannel) {
      try {
        watcherClient.removeChannel(wsClassChannel);
      } catch {}
    }
  }

  console.log('\n==============================================================================');
  console.log(`  🎉 ALL ${passed}/${total} REAL-DB ASSIGN TEACHER & BULK ASSIGN TESTS PASSED (100%)!`);
  console.log('==============================================================================\n');
  process.exit(0);
}

runRealDbBulkAssignTest().catch((err) => {
  console.error('\n❌ Real DB bulk assign test failed:', err);
  process.exit(1);
});
