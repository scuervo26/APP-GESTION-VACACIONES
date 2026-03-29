-- =================================================================================================
-- REVERSE SYNC MIGRATION: 20260201000002_sync_parent_on_relation_delete.sql
-- Description: Clears departments.parent_id when subordination relation is deleted
-- Problem: Deleting subordination relation left stale parent_id, causing sync issues
-- =================================================================================================

-- Reverse sync: when subordination relation is deleted, clear parent_id
CREATE OR REPLACE FUNCTION sync_parent_on_relation_delete()
RETURNS TRIGGER AS $$
BEGIN
  -- Only act on subordination relations
  IF OLD.relation_type = 'subordination' THEN
    -- Clear parent_id on the child department (target_department_id)
    -- The WHERE clause ensures we only clear if it matches the deleted relation
    UPDATE departments
    SET parent_id = NULL
    WHERE id = OLD.target_department_id
      AND parent_id = OLD.source_department_id;
  END IF;

  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- Create trigger that fires AFTER DELETE on department_relations
-- Only fires for subordination relations (WHEN clause)
DROP TRIGGER IF EXISTS department_relations_sync_parent ON department_relations;
CREATE TRIGGER department_relations_sync_parent
  AFTER DELETE ON department_relations
  FOR EACH ROW
  WHEN (OLD.relation_type = 'subordination')
  EXECUTE FUNCTION sync_parent_on_relation_delete();

-- Add comment for documentation
COMMENT ON FUNCTION sync_parent_on_relation_delete() IS
  'Clears parent_id on child department when subordination relation is deleted. Ensures bidirectional sync between departments.parent_id and department_relations.';
