-- Lock account and Deactivate account did the same thing: the person could not sign in, and the account could be reactivated.
-- Existing locked accounts become deactivated so User and access management has one reversible block.
UPDATE "users" SET "status" = 'DEACTIVATED' WHERE "status" = 'LOCKED';
