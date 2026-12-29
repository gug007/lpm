-- The first ping of a week also says how many calendar weeks ago lpm was
-- installed (dailyping.rs), which joins the key: 0, 1, 2, 3, 4 (4 to 7) or 8
-- (8 or more). It is '' on the week's other pings and on those from before.
-- `adding` is one more first step: began to add a project.
CREATE TABLE counts_new (
  day TEXT NOT NULL,
  version TEXT NOT NULL,
  os TEXT NOT NULL,
  arch TEXT NOT NULL,
  kind TEXT NOT NULL,
  cohort TEXT NOT NULL,
  age TEXT NOT NULL DEFAULT '',
  weeks TEXT NOT NULL DEFAULT '',
  daily INTEGER NOT NULL,
  weekly INTEGER NOT NULL,
  monthly INTEGER NOT NULL,
  installs INTEGER NOT NULL,
  tracked INTEGER NOT NULL DEFAULT 0,
  adding INTEGER NOT NULL DEFAULT 0,
  project INTEGER NOT NULL DEFAULT 0,
  service INTEGER NOT NULL DEFAULT 0,
  terminal INTEGER NOT NULL DEFAULT 0,
  agent INTEGER NOT NULL DEFAULT 0,
  phone INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, version, os, arch, kind, cohort, age, weeks)
) WITHOUT ROWID;

INSERT INTO counts_new (day, version, os, arch, kind, cohort, age, daily, weekly, monthly, installs,
    tracked, project, service, terminal, agent, phone)
  SELECT day, version, os, arch, kind, cohort, age, daily, weekly, monthly, installs,
    tracked, project, service, terminal, agent, phone FROM counts;
DROP TABLE counts;
ALTER TABLE counts_new RENAME TO counts;
