-- =================================================================================================
-- DEPARTMENT FUNCTIONS MIGRATION: 20260128000004_department_functions.sql
-- Description: Functions for department tree operations, CRUD, and employee management.
-- =================================================================================================

-- =================================================================================================
-- TREE QUERY FUNCTIONS
-- =================================================================================================

-- 1. Get full department tree with employee counts
CREATE OR REPLACE FUNCTION public.get_department_tree()
RETURNS TABLE (
    id UUID,
    name TEXT,
    description TEXT,
    parent_id UUID,
    path ltree,
    level INT,
    sort_order INT,
    employee_count BIGINT,
    active_employee_count BIGINT,
    has_children BOOLEAN,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
BEGIN
    IF v_org_id IS NULL THEN
        RAISE EXCEPTION 'Organization not found for current user';
    END IF;

    RETURN QUERY
    SELECT
        d.id,
        d.name,
        d.description,
        d.parent_id,
        d.path,
        d.level,
        d.sort_order,
        COUNT(e.id) AS employee_count,
        COUNT(e.id) FILTER (WHERE e.is_active = true) AS active_employee_count,
        EXISTS (
            SELECT 1 FROM public.departments child
            WHERE child.parent_id = d.id
        ) AS has_children,
        d.created_at,
        d.updated_at
    FROM public.departments d
    LEFT JOIN public.employees e ON e.department_id = d.id
    WHERE d.organization_id = v_org_id
    GROUP BY d.id, d.name, d.description, d.parent_id, d.path, d.level, d.sort_order, d.created_at, d.updated_at
    ORDER BY d.path, d.sort_order, d.name;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_department_tree() TO authenticated;

-- 2. Get department subtree (department and all descendants)
CREATE OR REPLACE FUNCTION public.get_department_subtree(p_department_id UUID)
RETURNS TABLE (
    id UUID,
    name TEXT,
    description TEXT,
    parent_id UUID,
    path ltree,
    level INT,
    sort_order INT,
    employee_count BIGINT,
    relative_level INT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_root_path ltree;
    v_root_level INT;
BEGIN
    -- Get root department path
    SELECT d.path, d.level INTO v_root_path, v_root_level
    FROM public.departments d
    WHERE d.id = p_department_id
    AND d.organization_id = v_org_id;

    IF v_root_path IS NULL THEN
        RAISE EXCEPTION 'Department not found in your organization';
    END IF;

    RETURN QUERY
    SELECT
        d.id,
        d.name,
        d.description,
        d.parent_id,
        d.path,
        d.level,
        d.sort_order,
        COUNT(e.id) FILTER (WHERE e.is_active = true) AS employee_count,
        d.level - v_root_level AS relative_level
    FROM public.departments d
    LEFT JOIN public.employees e ON e.department_id = d.id
    WHERE d.organization_id = v_org_id
    AND d.path <@ v_root_path
    GROUP BY d.id
    ORDER BY d.path, d.sort_order, d.name;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_department_subtree(UUID) TO authenticated;

-- 3. Get department ancestors (path to root)
CREATE OR REPLACE FUNCTION public.get_department_ancestors(p_department_id UUID)
RETURNS TABLE (
    id UUID,
    name TEXT,
    level INT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_path ltree;
BEGIN
    SELECT d.path INTO v_path
    FROM public.departments d
    WHERE d.id = p_department_id
    AND d.organization_id = v_org_id;

    IF v_path IS NULL THEN
        RAISE EXCEPTION 'Department not found in your organization';
    END IF;

    RETURN QUERY
    SELECT
        d.id,
        d.name,
        d.level
    FROM public.departments d
    WHERE d.organization_id = v_org_id
    AND v_path <@ d.path
    ORDER BY d.level ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_department_ancestors(UUID) TO authenticated;

-- 4. Get direct children of a department
CREATE OR REPLACE FUNCTION public.get_department_children(p_department_id UUID DEFAULT NULL)
RETURNS TABLE (
    id UUID,
    name TEXT,
    description TEXT,
    sort_order INT,
    employee_count BIGINT,
    has_children BOOLEAN
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
BEGIN
    -- Verify department exists in org (NULL parent_id means get root departments)
    IF p_department_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.departments
            WHERE departments.id = p_department_id
            AND departments.organization_id = v_org_id
        ) THEN
            RAISE EXCEPTION 'Department not found in your organization';
        END IF;
    END IF;

    RETURN QUERY
    SELECT
        d.id,
        d.name,
        d.description,
        d.sort_order,
        COUNT(e.id) FILTER (WHERE e.is_active = true) AS employee_count,
        EXISTS (
            SELECT 1 FROM public.departments child
            WHERE child.parent_id = d.id
        ) AS has_children
    FROM public.departments d
    LEFT JOIN public.employees e ON e.department_id = d.id
    WHERE d.organization_id = v_org_id
    AND (
        (p_department_id IS NULL AND d.parent_id IS NULL)
        OR d.parent_id = p_department_id
    )
    GROUP BY d.id
    ORDER BY d.sort_order, d.name;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_department_children(UUID) TO authenticated;

-- =================================================================================================
-- DEPARTMENT CRUD FUNCTIONS
-- =================================================================================================

-- 5. Create department
CREATE OR REPLACE FUNCTION public.create_department(
    p_name TEXT,
    p_description TEXT DEFAULT NULL,
    p_parent_id UUID DEFAULT NULL,
    p_sort_order INT DEFAULT 0
)
RETURNS TABLE (
    id UUID,
    name TEXT,
    description TEXT,
    parent_id UUID,
    path ltree,
    level INT,
    sort_order INT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_new_id UUID;
    v_parent_level INT;
BEGIN
    -- Check permissions
    IF NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Only owners and admins can create departments';
    END IF;

    IF v_org_id IS NULL THEN
        RAISE EXCEPTION 'Organization not found for current user';
    END IF;

    -- Validate department name
    IF p_name IS NULL OR length(trim(p_name)) = 0 THEN
        RAISE EXCEPTION 'Department name cannot be empty';
    END IF;

    IF length(p_name) > 100 THEN
        RAISE EXCEPTION 'Department name cannot exceed 100 characters';
    END IF;

    -- Validate parent if specified
    IF p_parent_id IS NOT NULL THEN
        SELECT d.level INTO v_parent_level
        FROM public.departments d
        WHERE d.id = p_parent_id
        AND d.organization_id = v_org_id;

        IF v_parent_level IS NULL THEN
            RAISE EXCEPTION 'Parent department not found in your organization';
        END IF;

        -- Enforce maximum depth of 10 levels
        IF v_parent_level >= 9 THEN
            RAISE EXCEPTION 'Department hierarchy cannot exceed 10 levels';
        END IF;
    END IF;

    -- Insert department (trigger will handle path/level)
    INSERT INTO public.departments (
        organization_id,
        name,
        description,
        parent_id,
        sort_order
    ) VALUES (
        v_org_id,
        p_name,
        p_description,
        p_parent_id,
        p_sort_order
    )
    RETURNING departments.id INTO v_new_id;

    -- Log action
    INSERT INTO public.audit_logs (
        organization_id,
        actor_employee_id,
        action,
        entity,
        entity_id,
        meta
    ) VALUES (
        v_org_id,
        public.jwt_employee_id(),
        'CREATE_DEPARTMENT',
        'departments',
        v_new_id,
        jsonb_build_object(
            'name', p_name,
            'parent_id', p_parent_id,
            'created_at', NOW()
        )
    );

    RETURN QUERY
    SELECT
        d.id,
        d.name,
        d.description,
        d.parent_id,
        d.path,
        d.level,
        d.sort_order
    FROM public.departments d
    WHERE d.id = v_new_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_department(TEXT, TEXT, UUID, INT) TO authenticated;

-- 6. Update department
CREATE OR REPLACE FUNCTION public.update_department(
    p_department_id UUID,
    p_name TEXT DEFAULT NULL,
    p_description TEXT DEFAULT NULL,
    p_parent_id UUID DEFAULT NULL,
    p_sort_order INT DEFAULT NULL,
    p_clear_parent BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
    id UUID,
    name TEXT,
    description TEXT,
    parent_id UUID,
    path ltree,
    level INT,
    sort_order INT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_current RECORD;
    v_parent_level INT;
    v_subtree_depth INT;
BEGIN
    -- Check permissions
    IF NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Only owners and admins can update departments';
    END IF;

    -- Validate department name if provided
    IF p_name IS NOT NULL THEN
        IF length(trim(p_name)) = 0 THEN
            RAISE EXCEPTION 'Department name cannot be empty';
        END IF;

        IF length(p_name) > 100 THEN
            RAISE EXCEPTION 'Department name cannot exceed 100 characters';
        END IF;
    END IF;

    -- Get current department
    SELECT * INTO v_current
    FROM public.departments d
    WHERE d.id = p_department_id
    AND d.organization_id = v_org_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Department not found in your organization';
    END IF;

    -- Validate new parent if specified
    IF p_parent_id IS NOT NULL THEN
        SELECT d.level INTO v_parent_level
        FROM public.departments d
        WHERE d.id = p_parent_id
        AND d.organization_id = v_org_id;

        IF v_parent_level IS NULL THEN
            RAISE EXCEPTION 'Parent department not found in your organization';
        END IF;

        -- Prevent setting self as parent
        IF p_parent_id = p_department_id THEN
            RAISE EXCEPTION 'Department cannot be its own parent';
        END IF;

        -- Check max depth: get deepest descendant relative to current department
        SELECT COALESCE(MAX(d.level) - v_current.level, 0) INTO v_subtree_depth
        FROM public.departments d
        WHERE d.path <@ v_current.path
        AND d.id != p_department_id;

        -- New level would be parent_level + 1 + subtree_depth
        IF (v_parent_level + 1 + v_subtree_depth) > 9 THEN
            RAISE EXCEPTION 'Moving this department would exceed maximum hierarchy depth of 10 levels';
        END IF;
    END IF;

    -- Update department
    UPDATE public.departments d
    SET
        name = COALESCE(p_name, d.name),
        description = COALESCE(p_description, d.description),
        parent_id = CASE
            WHEN p_clear_parent THEN NULL
            WHEN p_parent_id IS NOT NULL THEN p_parent_id
            ELSE d.parent_id
        END,
        sort_order = COALESCE(p_sort_order, d.sort_order)
    WHERE d.id = p_department_id;

    -- Log action
    INSERT INTO public.audit_logs (
        organization_id,
        actor_employee_id,
        action,
        entity,
        entity_id,
        meta
    ) VALUES (
        v_org_id,
        public.jwt_employee_id(),
        'UPDATE_DEPARTMENT',
        'departments',
        p_department_id,
        jsonb_build_object(
            'previous_name', v_current.name,
            'previous_parent_id', v_current.parent_id,
            'new_name', COALESCE(p_name, v_current.name),
            'new_parent_id', CASE WHEN p_clear_parent THEN NULL ELSE COALESCE(p_parent_id, v_current.parent_id) END,
            'updated_at', NOW()
        )
    );

    RETURN QUERY
    SELECT
        d.id,
        d.name,
        d.description,
        d.parent_id,
        d.path,
        d.level,
        d.sort_order
    FROM public.departments d
    WHERE d.id = p_department_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_department(UUID, TEXT, TEXT, UUID, INT, BOOLEAN) TO authenticated;

-- 7. Delete department
CREATE OR REPLACE FUNCTION public.delete_department(p_department_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_department RECORD;
BEGIN
    -- Check permissions
    IF NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Only owners and admins can delete departments';
    END IF;

    -- Get department
    SELECT * INTO v_department
    FROM public.departments d
    WHERE d.id = p_department_id
    AND d.organization_id = v_org_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Department not found in your organization';
    END IF;

    -- Delete (trigger will check for employees/children)
    DELETE FROM public.departments
    WHERE id = p_department_id;

    -- Log action
    INSERT INTO public.audit_logs (
        organization_id,
        actor_employee_id,
        action,
        entity,
        entity_id,
        meta
    ) VALUES (
        v_org_id,
        public.jwt_employee_id(),
        'DELETE_DEPARTMENT',
        'departments',
        p_department_id,
        jsonb_build_object(
            'name', v_department.name,
            'deleted_at', NOW()
        )
    );

    RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_department(UUID) TO authenticated;

-- 8. Move department (change parent)
CREATE OR REPLACE FUNCTION public.move_department(
    p_department_id UUID,
    p_new_parent_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM public.update_department(
        p_department_id,
        NULL,  -- name
        NULL,  -- description
        p_new_parent_id,
        NULL,  -- sort_order
        p_new_parent_id IS NULL  -- clear_parent if NULL
    );

    RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.move_department(UUID, UUID) TO authenticated;

-- =================================================================================================
-- EMPLOYEE DEPARTMENT OPERATIONS
-- =================================================================================================

-- 9. Transfer employee to department
CREATE OR REPLACE FUNCTION public.transfer_employee_to_department(
    p_employee_id UUID,
    p_department_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_employee RECORD;
    v_old_department_name TEXT;
    v_new_department_name TEXT;
BEGIN
    -- Check permissions (admin or manager of target department)
    IF NOT (
        public.jwt_is_admin()
        OR (
            public.jwt_app_role() = 'manager'
            AND p_department_id = public.jwt_department_id()
        )
    ) THEN
        RAISE EXCEPTION 'Insufficient permissions to transfer employee';
    END IF;

    -- Get employee
    SELECT * INTO v_employee
    FROM public.employees e
    WHERE e.id = p_employee_id
    AND e.organization_id = v_org_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Employee not found in your organization';
    END IF;

    -- Get old department name
    SELECT name INTO v_old_department_name
    FROM public.departments
    WHERE id = v_employee.department_id;

    -- Validate target department if specified
    IF p_department_id IS NOT NULL THEN
        SELECT name INTO v_new_department_name
        FROM public.departments
        WHERE id = p_department_id
        AND organization_id = v_org_id;

        IF v_new_department_name IS NULL THEN
            RAISE EXCEPTION 'Target department not found in your organization';
        END IF;
    END IF;

    -- Update employee
    UPDATE public.employees
    SET department_id = p_department_id
    WHERE id = p_employee_id;

    -- Log action
    INSERT INTO public.audit_logs (
        organization_id,
        actor_employee_id,
        action,
        entity,
        entity_id,
        meta
    ) VALUES (
        v_org_id,
        public.jwt_employee_id(),
        'TRANSFER_EMPLOYEE',
        'employees',
        p_employee_id,
        jsonb_build_object(
            'employee_name', v_employee.full_name,
            'from_department', v_old_department_name,
            'to_department', v_new_department_name,
            'transferred_at', NOW()
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'employee_id', p_employee_id,
        'from_department', v_old_department_name,
        'to_department', v_new_department_name
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.transfer_employee_to_department(UUID, UUID) TO authenticated;

-- 10. Bulk transfer employees between departments
CREATE OR REPLACE FUNCTION public.bulk_transfer_employees(
    p_employee_ids UUID[],
    p_target_department_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_count INT := 0;
    v_employee_id UUID;
BEGIN
    -- Check admin permissions only
    IF NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Only admins can perform bulk transfers';
    END IF;

    -- Validate target department
    IF p_target_department_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.departments
            WHERE id = p_target_department_id
            AND organization_id = v_org_id
        ) THEN
            RAISE EXCEPTION 'Target department not found in your organization';
        END IF;
    END IF;

    -- Transfer each employee
    FOREACH v_employee_id IN ARRAY p_employee_ids
    LOOP
        UPDATE public.employees
        SET department_id = p_target_department_id
        WHERE id = v_employee_id
        AND organization_id = v_org_id;

        IF FOUND THEN
            v_count := v_count + 1;
        END IF;
    END LOOP;

    -- Log action
    INSERT INTO public.audit_logs (
        organization_id,
        actor_employee_id,
        action,
        entity,
        entity_id,
        meta
    ) VALUES (
        v_org_id,
        public.jwt_employee_id(),
        'BULK_TRANSFER_EMPLOYEES',
        'departments',
        COALESCE(p_target_department_id, '00000000-0000-0000-0000-000000000000'::uuid),
        jsonb_build_object(
            'employee_ids', p_employee_ids,
            'transferred_count', v_count,
            'transferred_at', NOW()
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'transferred_count', v_count,
        'target_department_id', p_target_department_id
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.bulk_transfer_employees(UUID[], UUID) TO authenticated;

-- 11. Get employees in department (with optional subtree)
CREATE OR REPLACE FUNCTION public.get_department_employees(
    p_department_id UUID,
    p_include_subtree BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
    id UUID,
    email TEXT,
    full_name TEXT,
    role TEXT,
    department_id UUID,
    department_name TEXT,
    is_active BOOLEAN,
    hire_date DATE
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_dept_path ltree;
BEGIN
    -- Get department path
    SELECT path INTO v_dept_path
    FROM public.departments d
    WHERE d.id = p_department_id
    AND d.organization_id = v_org_id;

    IF v_dept_path IS NULL THEN
        RAISE EXCEPTION 'Department not found in your organization';
    END IF;

    RETURN QUERY
    SELECT
        e.id,
        e.email,
        e.full_name,
        e.role,
        e.department_id,
        d.name AS department_name,
        e.is_active,
        e.hire_date
    FROM public.employees e
    LEFT JOIN public.departments d ON d.id = e.department_id
    WHERE e.organization_id = v_org_id
    AND (
        (NOT p_include_subtree AND e.department_id = p_department_id)
        OR (p_include_subtree AND d.path <@ v_dept_path)
    )
    ORDER BY d.path, e.full_name;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_department_employees(UUID, BOOLEAN) TO authenticated;
