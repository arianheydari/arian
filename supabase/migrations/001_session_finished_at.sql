-- Adds the "Done" state to a session.
--
-- Until now a session was created with status 'done' and never ended: the log
-- screen owned Today for the rest of the day. finished_at is when the log was
-- closed by hand. Null means still logging, which is what every existing row
-- gets, so nothing already logged changes behaviour.
alter table sessions add column if not exists finished_at timestamptz;
