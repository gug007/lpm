// The writes, and the reports read back from them (scripts/report.mjs). A
// week runs Monday to Sunday and a month is a calendar month, both in UTC, as
// dailyping.rs counts them.

export const COUNT_PING = `INSERT INTO counts
  (day, version, os, arch, kind, cohort, age, daily, weekly, monthly, installs,
   tracked, project, service, terminal, agent, phone)
  VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
  ON CONFLICT (day, version, os, arch, kind, cohort, age) DO UPDATE SET
    daily = daily + 1,
    weekly = weekly + excluded.weekly,
    monthly = monthly + excluded.monthly,
    installs = installs + excluded.installs,
    tracked = tracked + excluded.tracked,
    project = project + excluded.project,
    service = service + excluded.service,
    terminal = terminal + excluded.terminal,
    agent = agent + excluded.agent,
    phone = phone + excluded.phone`;

export const COUNT_STEP = `INSERT INTO steps (day, version, os, step, age, n)
  VALUES (?1, ?2, ?3, ?4, ?5, 1)
  ON CONFLICT (day, version, os, step, age) DO UPDATE SET n = n + 1`;

export const COUNT_GOODBYE = `INSERT INTO goodbyes (day, version, os, reason, n)
  VALUES (?1, ?2, ?3, ?4, 1)
  ON CONFLICT (day, version, os, reason) DO UPDATE SET n = n + 1`;

export const KEEP_NOTE = `INSERT INTO goodbye_notes (day, version, os, reason, note)
  VALUES (?1, ?2, ?3, ?4, ?5)`;

const byKind = (column: string) =>
  `SUM(CASE WHEN kind = 'desktop' THEN ${column} ELSE 0 END) AS desktop,
   ${["macos", "windows", "linux"]
     .map((os) => `SUM(CASE WHEN kind = 'desktop' AND os = '${os}' THEN ${column} ELSE 0 END) AS ${os}`)
     .join(",\n   ")},
   SUM(CASE WHEN kind = 'host' THEN ${column} ELSE 0 END) AS hosts`;

function day(today: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error(`not a day: ${today}`);
  return `'${today}'`;
}

export function reports(today: string): Record<string, string> {
  const t = day(today);
  return {
    "Daily active": `SELECT day, ${byKind("daily")},
        SUM(CASE WHEN kind = 'desktop' THEN installs ELSE 0 END) AS new_installs
      FROM counts WHERE day > date(${t}, '-14 days')
      GROUP BY day ORDER BY day DESC`,
    "Weekly active": `SELECT date(day, 'weekday 0', '-6 days') AS week, ${byKind("weekly")}
      FROM counts WHERE day >= date(${t}, 'weekday 0', '-55 days')
      GROUP BY week ORDER BY week DESC`,
    "Monthly active": `SELECT substr(day, 1, 7) AS month, ${byKind("monthly")}
      FROM counts WHERE day >= date(${t}, 'start of month', '-5 months')
      GROUP BY month ORDER BY month DESC`,
    "This month's desktop users by install month": `SELECT cohort, SUM(monthly) AS users
      FROM counts WHERE day >= date(${t}, 'start of month') AND kind = 'desktop'
      GROUP BY cohort ORDER BY cohort DESC`,
    "Last 7 days by platform": `SELECT os, arch, kind, SUM(daily) AS pings
      FROM counts WHERE day > date(${t}, '-7 days')
      GROUP BY os, arch, kind ORDER BY pings DESC`,
    "Last 7 days by version": `SELECT version, SUM(daily) AS pings
      FROM counts WHERE day > date(${t}, '-7 days')
      GROUP BY version ORDER BY pings DESC LIMIT 10`,
    "New installs' first steps, last 14 days": `SELECT os, step,
        SUM(CASE WHEN age = '0' THEN n ELSE 0 END) AS first_day,
        SUM(CASE WHEN age IN ('1', '2') THEN n ELSE 0 END) AS rest_of_week
      FROM steps WHERE day > date(${t}, '-14 days')
      GROUP BY os, step ORDER BY os, step`,
    "Back the day after installing": `SELECT installed.day, installed.n AS installs, COALESCE(back.n, 0) AS back
      FROM (SELECT day, SUM(installs) AS n FROM counts
            WHERE kind = 'desktop' AND day > date(${t}, '-15 days') GROUP BY day) AS installed
      LEFT JOIN (SELECT date(day, '-1 day') AS day, SUM(daily) AS n FROM counts
            WHERE kind = 'desktop' AND age = '1' AND day > date(${t}, '-15 days') GROUP BY day) AS back USING (day)
      WHERE installed.day < ${t} ORDER BY installed.day DESC`,
    "Why people left, last 30 days": `SELECT reason, SUM(n) AS answers
      FROM goodbyes WHERE day > date(${t}, '-30 days')
      GROUP BY reason ORDER BY answers DESC`,
    "What they wrote, last 30 days": `SELECT day, version, reason, note
      FROM goodbye_notes WHERE day > date(${t}, '-30 days') AND note != ''
      ORDER BY day DESC LIMIT 50`,
  };
}
