-- ==============================================================================
-- KAPLA Staff Portal — Grant Head Teacher & SOO Permission to Assign Teachers to Classes
-- Run this script once in Supabase Dashboard -> SQL Editor -> Run
-- ==============================================================================

BEGIN;

-- 1. Allow Head Teacher and SOO (in addition to System Admin & CM) to manage/update classes
--    so they can assign Main Teacher, HRT, and TA to classes in their branch.
DROP POLICY IF EXISTS "Admin và CM/Head Teacher quản lý lớp học" ON public.classes;
CREATE POLICY "Admin, CM, Head Teacher và SOO quản lý lớp học"
    ON public.classes FOR ALL
    TO authenticated
    USING (
        public.is_system_admin(auth.uid())
        OR public.is_cm_of_branch(auth.uid(), branch_id)
        OR EXISTS (
            SELECT 1 FROM public.branch_memberships bm
            JOIN public.profiles p ON p.id = bm.user_id
            WHERE bm.user_id = auth.uid()
              AND bm.branch_id = classes.branch_id
              AND bm.role IN ('Head Teacher', 'SOO')
              AND bm.status = 'active'
              AND p.status = 'active'
        )
    )
    WITH CHECK (
        public.is_system_admin(auth.uid())
        OR public.is_cm_of_branch(auth.uid(), branch_id)
        OR EXISTS (
            SELECT 1 FROM public.branch_memberships bm
            JOIN public.profiles p ON p.id = bm.user_id
            WHERE bm.user_id = auth.uid()
              AND bm.branch_id = classes.branch_id
              AND bm.role IN ('Head Teacher', 'SOO')
              AND bm.status = 'active'
              AND p.status = 'active'
        )
    );

-- 2. Allow SOO & Head Teacher in validate_supplementary_integrity() trigger
--    so they can add/edit Teachers & assign classes in Cloud Staff Directory (Branches & Classes).
CREATE OR REPLACE FUNCTION public.validate_supplementary_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID := auth.uid();
    v_is_admin BOOLEAN;
    v_is_cm_or_ht BOOLEAN;
    v_is_authorized_staff BOOLEAN;
BEGIN
    IF (session_user = 'postgres' AND auth.uid() IS NULL) THEN
        RETURN NEW;
    END IF;

    IF v_caller_id IS NOT NULL THEN
        v_is_admin := public.is_system_admin(v_caller_id);
        v_is_cm_or_ht := public.is_ht_or_cm_of_branch(v_caller_id, NEW.branch_id);

        SELECT EXISTS (
            SELECT 1 FROM public.branch_memberships bm
            JOIN public.profiles p ON p.id = bm.user_id
            WHERE bm.user_id = v_caller_id
              AND bm.branch_id = NEW.branch_id
              AND bm.role IN ('Main Teacher', 'Head Teacher', 'Supplementary Teacher', 'SOO')
              AND bm.status = 'active'
              AND p.status = 'active'
        ) INTO v_is_authorized_staff;

        IF NOT (v_is_admin OR v_is_cm_or_ht OR v_is_authorized_staff) THEN
            RAISE EXCEPTION 'Permission denied: Only Admin, CM, Head Teacher, SOO, or Teachers of this campus can update this record.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- 3. Allow Head Teacher and SOO to UPDATE students in their branch
--    (e.g., Assign Teacher / Bulk Assign Teacher in Student Records).
DROP POLICY IF EXISTS "Head Teacher và SOO cập nhật phân công học viên" ON public.students;
CREATE POLICY "Head Teacher và SOO cập nhật phân công học viên"
    ON public.students FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.branch_memberships bm
            JOIN public.profiles p ON p.id = bm.user_id
            WHERE bm.user_id = auth.uid()
              AND bm.branch_id = students.branch_id
              AND bm.role IN ('Head Teacher', 'SOO')
              AND bm.status = 'active'
              AND p.status = 'active'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.branch_memberships bm
            JOIN public.profiles p ON p.id = bm.user_id
            WHERE bm.user_id = auth.uid()
              AND bm.branch_id = students.branch_id
              AND bm.role IN ('Head Teacher', 'SOO')
              AND bm.status = 'active'
              AND p.status = 'active'
        )
    );

COMMIT;
