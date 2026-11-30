-- What a ping adds from here on (dailyping.rs): how many days ago lpm was
-- installed, as the lower end of a group, which joins the key, and which first
-- steps it has taken, added up like the flags. `tracked` counts the pings that
-- say their steps, so a ping that says none isn't read as a ping that did none.
-- Rows from before say neither: their age is ''.
CREATE TABLE counts_new (
  day TEXT NOT NULL,
  version TEXT NOT NULL,
  os TEXT NOT NULL,
  arch TEXT NOT NULL,
  kind TEXT NOT NULL,
  cohort TEXT NOT NULL,
  age TEXT NOT NULL DEFAULT '',
  daily INTEGER NOT NULL,
  weekly INTEGER NOT NULL,
  monthly INTEGER NOT NULL,
  installs INTEGER NOT NULL,
  tracked INTEGER NOT NULL DEFAULT 0,
  project INTEGER NOT NULL DEFAULT 0,
  service INTEGER NOT NULL DEFAULT 0,
  terminal INTEGER NOT NULL DEFAULT 0,
  agent INTEGER NOT NULL DEFAULT 0,
  phone INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, version, os, arch, kind, cohort, age)
) WITHOUT ROWID;

INSERT INTO counts_new (day, version, os, arch, kind, cohort, daily, weekly, monthly, installs)
  SELECT day, version, os, arch, kind, cohort, daily, weekly, monthly, installs FROM counts;
DROP TABLE counts;
ALTER TABLE counts_new RENAME TO counts;

-- A new install sends each first step once, the moment it takes it, so the
-- ones that never come back are counted too. Totals only, like `counts`.
CREATE TABLE steps (
  day TEXT NOT NULL,
  version TEXT NOT NULL,
  os TEXT NOT NULL,
  step TEXT NOT NULL,
  age TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, version, os, step, age)
) WITHOUT ROWID;

-- The answers to "Why are you leaving?" on lpm.cx/uninstalled, which the
-- Windows uninstaller opens: each reason counted per day, and what people typed
-- kept apart, with no address and nothing to join it to a ping.
CREATE TABLE goodbyes (
  day TEXT NOT NULL,
  version TEXT NOT NULL,
  os TEXT NOT NULL,
  reason TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, version, os, reason)
) WITHOUT ROWID;

CREATE TABLE goodbye_notes (
  day TEXT NOT NULL,
  version TEXT NOT NULL,
  os TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT NOT NULL
);
