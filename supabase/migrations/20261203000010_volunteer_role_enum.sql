-- New role for the volunteer desk. Run this file on its own (before 011): a new enum value
-- cannot be used in the same transaction that adds it.
alter type public.app_role add value if not exists 'volunteer';
