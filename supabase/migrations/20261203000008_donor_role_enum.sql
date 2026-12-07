-- New role for the donor desk. This must run on its own (before 009), because a new enum value
-- cannot be used in the same transaction that adds it.
alter type public.app_role add value if not exists 'donor';
