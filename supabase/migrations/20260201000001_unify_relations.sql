-- Migration: Unify Department Relations
-- Combines hierarchical parent-child relationships and manual relations into a single system
-- with two types: subordination (for hierarchy) and collaboration (for cross-team links)

-- 1. Drop dependent functions first (they reference the old enum type)
DROP FUNCTION IF EXISTS get_department_relations();
DROP FUNCTION IF EXISTS create_department_relation(uuid, uuid, department_relation_type, boolean, text, text, date, date);
DROP FUNCTION IF EXISTS update_department_relation(uuid, department_relation_type, boolean, text, text, date, date, boolean, boolean, boolean);

-- 2. Remove default value from column (depends on enum)
ALTER TABLE department_relations ALTER COLUMN relation_type DROP DEFAULT;

-- 3. Convert column to text first
ALTER TABLE department_relations
  ALTER COLUMN relation_type TYPE text;

-- 4. Migrate old types to new types
UPDATE department_relations SET relation_type = 'subordination' WHERE relation_type = 'reporting';
UPDATE department_relations SET relation_type = 'collaboration' WHERE relation_type IN ('collaboration', 'project');

-- 5. Now we can safely drop the old enum and create new one
DROP TYPE IF EXISTS public.department_relation_type;
CREATE TYPE public.department_relation_type AS ENUM ('subordination', 'collaboration');

-- 6. Convert column back to enum type with new default
ALTER TABLE department_relations
  ALTER COLUMN relation_type TYPE department_relation_type USING relation_type::department_relation_type;
ALTER TABLE department_relations
  ALTER COLUMN relation_type SET DEFAULT 'collaboration'::department_relation_type;

-- 7. Remove date columns (project type is gone)
ALTER TABLE department_relations DROP COLUMN IF EXISTS starts_at;
ALTER TABLE department_relations DROP COLUMN IF EXISTS ends_at;

-- 8. Trigger: auto-create subordination relation when parent_id is set
CREATE OR REPLACE FUNCTION sync_subordination_relation()
RETURNS TRIGGER AS $$
BEGIN
  -- On INSERT or UPDATE with parent_id
  IF NEW.parent_id IS NOT NULL THEN
    INSERT INTO department_relations (organization_id, source_department_id, target_department_id, relation_type, is_bidirectional)
    VALUES (NEW.organization_id, NEW.parent_id, NEW.id, 'subordination', false)
    ON CONFLICT DO NOTHING;
  END IF;

  -- On UPDATE: remove old subordination if parent changed
  IF TG_OP = 'UPDATE' AND OLD.parent_id IS DISTINCT FROM NEW.parent_id AND OLD.parent_id IS NOT NULL THEN
    DELETE FROM department_relations
    WHERE source_department_id = OLD.parent_id
      AND target_department_id = OLD.id
      AND relation_type = 'subordination';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Drop trigger if exists before recreating
DROP TRIGGER IF EXISTS departments_sync_subordination ON departments;

CREATE TRIGGER departments_sync_subordination
  AFTER INSERT OR UPDATE OF parent_id ON departments
  FOR EACH ROW EXECUTE FUNCTION sync_subordination_relation();

-- 9. Backfill: create subordination relations for existing parent-child relationships
INSERT INTO department_relations (organization_id, source_department_id, target_department_id, relation_type, is_bidirectional)
SELECT d.organization_id, d.parent_id, d.id, 'subordination', false
FROM departments d
WHERE d.parent_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- 10. Recreate get_department_relations function (no is_active, no dates)
CREATE OR REPLACE FUNCTION get_department_relations()
RETURNS TABLE (
  id uuid,
  source_department_id uuid,
  source_department_name text,
  target_department_id uuid,
  target_department_name text,
  relation_type department_relation_type,
  is_bidirectional boolean,
  label text,
  color text,
  created_at timestamptz
) AS $$
DECLARE
  v_org_id uuid;
BEGIN
  -- Get organization from JWT claims using helper function
  v_org_id := public.jwt_org_id();

  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'Organization ID not found in JWT claims';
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
    r.created_at
  FROM department_relations r
  JOIN departments sd ON r.source_department_id = sd.id
  JOIN departments td ON r.target_department_id = td.id
  WHERE r.organization_id = v_org_id
  ORDER BY r.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 11. Recreate create_department_relation function (no date params)
CREATE OR REPLACE FUNCTION create_department_relation(
  p_source_id uuid,
  p_target_id uuid,
  p_relation_type text DEFAULT 'collaboration',
  p_is_bidirectional boolean DEFAULT false,
  p_label text DEFAULT NULL,
  p_color text DEFAULT NULL
)
RETURNS jsonb AS $$
DECLARE
  v_org_id uuid;
  v_relation_id uuid;
  v_result jsonb;
BEGIN
  -- Get organization from JWT claims using helper function
  v_org_id := public.jwt_org_id();

  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'Organization ID not found in JWT claims';
  END IF;

  -- Verify both departments exist and belong to same organization
  IF NOT EXISTS (
    SELECT 1 FROM departments
    WHERE id = p_source_id AND organization_id = v_org_id
  ) THEN
    RAISE EXCEPTION 'Source department not found or access denied';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM departments
    WHERE id = p_target_id AND organization_id = v_org_id
  ) THEN
    RAISE EXCEPTION 'Target department not found or access denied';
  END IF;

  -- Check for existing relation between same departments
  IF EXISTS (
    SELECT 1 FROM department_relations
    WHERE organization_id = v_org_id
      AND (
        (source_department_id = p_source_id AND target_department_id = p_target_id)
        OR (source_department_id = p_target_id AND target_department_id = p_source_id)
      )
  ) THEN
    RAISE EXCEPTION 'A relation already exists between these departments';
  END IF;

  -- Insert the relation
  INSERT INTO department_relations (
    organization_id,
    source_department_id,
    target_department_id,
    relation_type,
    is_bidirectional,
    label,
    color
  ) VALUES (
    v_org_id,
    p_source_id,
    p_target_id,
    p_relation_type::department_relation_type,
    p_is_bidirectional,
    p_label,
    p_color
  )
  RETURNING id INTO v_relation_id;

  v_result := jsonb_build_object('id', v_relation_id);
  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 12. Recreate update_department_relation function (no date handling)
CREATE OR REPLACE FUNCTION update_department_relation(
  p_relation_id uuid,
  p_relation_type text DEFAULT NULL,
  p_is_bidirectional boolean DEFAULT NULL,
  p_label text DEFAULT NULL,
  p_color text DEFAULT NULL,
  p_clear_label boolean DEFAULT false,
  p_clear_color boolean DEFAULT false
)
RETURNS jsonb AS $$
DECLARE
  v_org_id uuid;
  v_result jsonb;
BEGIN
  -- Get organization from JWT claims using helper function
  v_org_id := public.jwt_org_id();

  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'Organization ID not found in JWT claims';
  END IF;

  -- Verify relation exists and belongs to organization
  IF NOT EXISTS (
    SELECT 1 FROM department_relations
    WHERE id = p_relation_id AND organization_id = v_org_id
  ) THEN
    RAISE EXCEPTION 'Relation not found or access denied';
  END IF;

  -- Update the relation
  UPDATE department_relations
  SET
    relation_type = COALESCE(p_relation_type::department_relation_type, relation_type),
    is_bidirectional = COALESCE(p_is_bidirectional, is_bidirectional),
    label = CASE
      WHEN p_clear_label THEN NULL
      WHEN p_label IS NOT NULL THEN p_label
      ELSE label
    END,
    color = CASE
      WHEN p_clear_color THEN NULL
      WHEN p_color IS NOT NULL THEN p_color
      ELSE color
    END,
    updated_at = now()
  WHERE id = p_relation_id;

  v_result := jsonb_build_object('success', true);
  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
