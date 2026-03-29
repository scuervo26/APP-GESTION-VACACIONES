-- =================================================================================================
-- DEPARTMENT RELATIONS MIGRATION: 20260131000001_department_relations.sql
-- Description: Adds non-hierarchical relationships between departments (reporting, collaboration)
-- =================================================================================================

-- 1. CREATE RELATION TYPE ENUM
CREATE TYPE public.department_relation_type AS ENUM (
    'reporting',      -- Dotted-line reporting relationship
    'collaboration',  -- Bidirectional collaboration
    'project'         -- Temporary project-based relationship
);

-- 2. CREATE DEPARTMENT_RELATIONS TABLE
CREATE TABLE public.department_relations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,

    -- Relationship endpoints
    source_department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
    target_department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,

    -- Relationship metadata
    relation_type public.department_relation_type NOT NULL DEFAULT 'collaboration',
    is_bidirectional BOOLEAN NOT NULL DEFAULT false,
    label TEXT,                    -- Optional display label
    color TEXT,                    -- Optional custom color (hex)

    -- Temporal bounds (for project relationships)
    starts_at DATE,
    ends_at DATE,

    -- Audit fields
    created_by UUID REFERENCES public.employees(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT department_relations_no_self_loop
        CHECK (source_department_id != target_department_id),
    CONSTRAINT department_relations_valid_dates
        CHECK (starts_at IS NULL OR ends_at IS NULL OR starts_at <= ends_at),
    CONSTRAINT department_relations_unique_pair
        UNIQUE (organization_id, source_department_id, target_department_id, relation_type)
);

COMMENT ON TABLE public.department_relations IS 'Non-hierarchical relationships between departments.';
COMMENT ON COLUMN public.department_relations.relation_type IS 'Type: reporting (dotted-line), collaboration (bidirectional), project (temporary).';
COMMENT ON COLUMN public.department_relations.is_bidirectional IS 'If true, relation applies in both directions.';
COMMENT ON COLUMN public.department_relations.label IS 'Optional display label for the connection.';
COMMENT ON COLUMN public.department_relations.color IS 'Optional hex color for visual distinction.';

-- 3. INDEXES
CREATE INDEX idx_dept_relations_org ON public.department_relations(organization_id);
CREATE INDEX idx_dept_relations_source ON public.department_relations(source_department_id);
CREATE INDEX idx_dept_relations_target ON public.department_relations(target_department_id);
CREATE INDEX idx_dept_relations_type ON public.department_relations(relation_type);
CREATE INDEX idx_dept_relations_ends_at ON public.department_relations(organization_id, ends_at);

-- 4. UPDATED_AT TRIGGER
CREATE TRIGGER set_department_relations_updated_at
    BEFORE UPDATE ON public.department_relations
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at();

-- 5. ROW LEVEL SECURITY
ALTER TABLE public.department_relations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view relations in their organization"
    ON public.department_relations FOR SELECT
    USING (organization_id = public.jwt_org_id());

CREATE POLICY "Admins can insert relations"
    ON public.department_relations FOR INSERT
    WITH CHECK (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

CREATE POLICY "Admins can update relations"
    ON public.department_relations FOR UPDATE
    USING (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

CREATE POLICY "Admins can delete relations"
    ON public.department_relations FOR DELETE
    USING (organization_id = public.jwt_org_id() AND public.jwt_is_admin());

-- =================================================================================================
-- API FUNCTIONS
-- =================================================================================================

-- 6. Get all relations for the organization
CREATE OR REPLACE FUNCTION public.get_department_relations()
RETURNS TABLE (
    id UUID,
    source_department_id UUID,
    source_department_name TEXT,
    target_department_id UUID,
    target_department_name TEXT,
    relation_type public.department_relation_type,
    is_bidirectional BOOLEAN,
    label TEXT,
    color TEXT,
    starts_at DATE,
    ends_at DATE,
    is_active BOOLEAN,
    created_at TIMESTAMPTZ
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
        r.id,
        r.source_department_id,
        sd.name AS source_department_name,
        r.target_department_id,
        td.name AS target_department_name,
        r.relation_type,
        r.is_bidirectional,
        r.label,
        r.color,
        r.starts_at,
        r.ends_at,
        (r.ends_at IS NULL OR r.ends_at >= CURRENT_DATE) AS is_active,
        r.created_at
    FROM public.department_relations r
    JOIN public.departments sd ON sd.id = r.source_department_id
    JOIN public.departments td ON td.id = r.target_department_id
    WHERE r.organization_id = v_org_id
    ORDER BY r.created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_department_relations() TO authenticated;

-- 7. Create a new relation
CREATE OR REPLACE FUNCTION public.create_department_relation(
    p_source_id UUID,
    p_target_id UUID,
    p_relation_type public.department_relation_type DEFAULT 'collaboration',
    p_is_bidirectional BOOLEAN DEFAULT false,
    p_label TEXT DEFAULT NULL,
    p_color TEXT DEFAULT NULL,
    p_starts_at DATE DEFAULT NULL,
    p_ends_at DATE DEFAULT NULL
)
RETURNS public.department_relations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_employee_id UUID;
    v_relation public.department_relations;
    v_source_name TEXT;
    v_target_name TEXT;
BEGIN
    -- Permission check
    IF NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Only owners and admins can create department relations';
    END IF;

    -- Get current employee ID
    v_employee_id := public.jwt_employee_id();

    -- Validate source department exists in org
    SELECT name INTO v_source_name
    FROM public.departments
    WHERE id = p_source_id AND organization_id = v_org_id;

    IF v_source_name IS NULL THEN
        RAISE EXCEPTION 'Source department not found in your organization';
    END IF;

    -- Validate target department exists in org
    SELECT name INTO v_target_name
    FROM public.departments
    WHERE id = p_target_id AND organization_id = v_org_id;

    IF v_target_name IS NULL THEN
        RAISE EXCEPTION 'Target department not found in your organization';
    END IF;

    -- Prevent duplicate relations (considering bidirectionality)
    IF EXISTS (
        SELECT 1 FROM public.department_relations
        WHERE organization_id = v_org_id
        AND relation_type = p_relation_type
        AND (
            (source_department_id = p_source_id AND target_department_id = p_target_id)
            OR (is_bidirectional AND source_department_id = p_target_id AND target_department_id = p_source_id)
        )
    ) THEN
        RAISE EXCEPTION 'A relation of this type already exists between these departments';
    END IF;

    -- Insert relation
    INSERT INTO public.department_relations (
        organization_id,
        source_department_id,
        target_department_id,
        relation_type,
        is_bidirectional,
        label,
        color,
        starts_at,
        ends_at,
        created_by
    ) VALUES (
        v_org_id,
        p_source_id,
        p_target_id,
        p_relation_type,
        p_is_bidirectional,
        p_label,
        p_color,
        p_starts_at,
        p_ends_at,
        v_employee_id
    )
    RETURNING * INTO v_relation;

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
        v_employee_id,
        'CREATE_DEPARTMENT_RELATION',
        'department_relations',
        v_relation.id,
        jsonb_build_object(
            'source_department', v_source_name,
            'target_department', v_target_name,
            'relation_type', p_relation_type,
            'created_at', NOW()
        )
    );

    RETURN v_relation;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_department_relation(UUID, UUID, public.department_relation_type, BOOLEAN, TEXT, TEXT, DATE, DATE) TO authenticated;

-- 8. Update a relation
CREATE OR REPLACE FUNCTION public.update_department_relation(
    p_relation_id UUID,
    p_relation_type public.department_relation_type DEFAULT NULL,
    p_is_bidirectional BOOLEAN DEFAULT NULL,
    p_label TEXT DEFAULT NULL,
    p_color TEXT DEFAULT NULL,
    p_starts_at DATE DEFAULT NULL,
    p_ends_at DATE DEFAULT NULL,
    p_clear_label BOOLEAN DEFAULT FALSE,
    p_clear_color BOOLEAN DEFAULT FALSE,
    p_clear_dates BOOLEAN DEFAULT FALSE
)
RETURNS public.department_relations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_relation public.department_relations;
BEGIN
    -- Permission check
    IF NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Only owners and admins can update department relations';
    END IF;

    -- Get existing relation
    SELECT * INTO v_relation
    FROM public.department_relations
    WHERE id = p_relation_id AND organization_id = v_org_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Relation not found in your organization';
    END IF;

    -- Update relation
    UPDATE public.department_relations
    SET
        relation_type = COALESCE(p_relation_type, relation_type),
        is_bidirectional = COALESCE(p_is_bidirectional, is_bidirectional),
        label = CASE
            WHEN p_clear_label THEN NULL
            ELSE COALESCE(p_label, label)
        END,
        color = CASE
            WHEN p_clear_color THEN NULL
            ELSE COALESCE(p_color, color)
        END,
        starts_at = CASE
            WHEN p_clear_dates THEN NULL
            ELSE COALESCE(p_starts_at, starts_at)
        END,
        ends_at = CASE
            WHEN p_clear_dates THEN NULL
            ELSE COALESCE(p_ends_at, ends_at)
        END
    WHERE id = p_relation_id
    RETURNING * INTO v_relation;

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
        'UPDATE_DEPARTMENT_RELATION',
        'department_relations',
        p_relation_id,
        jsonb_build_object(
            'relation_type', v_relation.relation_type,
            'updated_at', NOW()
        )
    );

    RETURN v_relation;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_department_relation(UUID, public.department_relation_type, BOOLEAN, TEXT, TEXT, DATE, DATE, BOOLEAN, BOOLEAN, BOOLEAN) TO authenticated;

-- 9. Delete a relation
CREATE OR REPLACE FUNCTION public.delete_department_relation(p_relation_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_relation RECORD;
BEGIN
    -- Permission check
    IF NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Only owners and admins can delete department relations';
    END IF;

    -- Get relation for logging
    SELECT r.*, sd.name as source_name, td.name as target_name
    INTO v_relation
    FROM public.department_relations r
    JOIN public.departments sd ON sd.id = r.source_department_id
    JOIN public.departments td ON td.id = r.target_department_id
    WHERE r.id = p_relation_id AND r.organization_id = v_org_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Relation not found in your organization';
    END IF;

    -- Delete
    DELETE FROM public.department_relations
    WHERE id = p_relation_id AND organization_id = v_org_id;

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
        'DELETE_DEPARTMENT_RELATION',
        'department_relations',
        p_relation_id,
        jsonb_build_object(
            'source_department', v_relation.source_name,
            'target_department', v_relation.target_name,
            'relation_type', v_relation.relation_type,
            'deleted_at', NOW()
        )
    );

    RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_department_relation(UUID) TO authenticated;
