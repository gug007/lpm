// The writes, and the reports read back from them (scripts/report.mjs). A
// week runs Monday to Sunday and a month is a calendar month, both in UTC, as
// dailyping.rs counts them.

export const COUNT_PING = `INSERT INTO counts
  (day, version, os, arch, kind, cohort, age, weeks, daily, weekly, monthly, installs,
   tracked, adding, project, service, terminal, agent, phone)
  VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)
  ON CONFLICT (day, version, os, arch, kind, cohort, age, weeks) DO UPDATE SET
    daily = daily + 1,
    weekly = weekly + excluded.weekly,
    monthly = monthly + excluded.monthly,
    installs = installs + excluded.installs,
    tracked = tracked + excluded.tracked,
    adding = adding + excluded.adding,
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

const week = (column: string) => `date(${column}, 'weekday 0', '-6 days')`;

// "41% (69 of 167)", or nothing when there is nobody to take a share of.
const share = (n: string, of: string) =>
  `CASE WHEN ${of} > 0 THEN printf('%d%% (%d of %d)', round(100.0 * ${n} / ${of}), ${n}, ${of}) ELSE '' END`;

// Enough of the pings say a field for a share read from it to mean something.
const mostSay = (said: string, all: string) => `${said} * 5 >= ${all} * 4`;

// Desktop rows twice: under their own OS, and under "all".
const byOs = (columns: string, from: string) =>
  `SELECT ${columns}, os FROM ${from} UNION ALL SELECT ${columns}, 'all' AS os FROM ${from}`;

const sumDays = (column: string, first: number, last: number) =>
  `SUM(CASE WHEN day BETWEEN date(week, '${first} days') AND date(week, '${last} days') THEN ${column} ELSE 0 END)`;

const counted = (name: string, from: number, when = "1") =>
  `CASE WHEN ${when} AND date(week, '${from} days') >= (SELECT MIN(day) FROM counts)
      THEN ${share(name, `${name}_of`)} ELSE '' END AS ${name}`;

// For each finished week, how many of the people who installed some time before
// used lpm in it. The next day is exact, and so is month 2, which counts
// calendar weeks (4 to 7 of them). Week 2 (days 7–13) and weeks 3–4 (days
// 14–29) are estimates: their groups are of days, so who is in one changes
// during the week, and each is set against the installs in it on the Monday.
// A share is left out when too few pings said what it reads, or when it needs
// installs from before they were counted.
const comingBack = (thisWeek: string) => `WITH pings AS (
    ${byOs("day, age, weeks, daily, weekly, installs", "counts WHERE kind = 'desktop'")}
  ), days AS (
    SELECT day, os, SUM(installs) AS installs,
      SUM(CASE WHEN age = '1' THEN daily ELSE 0 END) AS next_day,
      SUM(CASE WHEN age = '7' THEN weekly ELSE 0 END) AS week_2,
      SUM(CASE WHEN age = '14' THEN weekly ELSE 0 END) AS weeks_3_4,
      SUM(CASE WHEN weeks = '4' THEN weekly ELSE 0 END) AS month_2
    FROM pings GROUP BY day, os
  ), finished AS (
    SELECT ${week("day")} AS week,
      ${mostSay("SUM(CASE WHEN weeks != '' THEN weekly ELSE 0 END)", "SUM(weekly)")} AS says_weeks
    FROM counts WHERE kind = 'desktop' AND day >= date(${thisWeek}, '-42 days') AND day < ${thisWeek}
    GROUP BY week HAVING ${mostSay("SUM(CASE WHEN age != '' THEN daily ELSE 0 END)", "SUM(daily)")}
  ), sums AS (
    SELECT week, os, says_weeks,
      ${sumDays("installs", 0, 6)} AS installs,
      ${sumDays("next_day", 0, 6)} AS next_day, ${sumDays("installs", -1, 5)} AS next_day_of,
      ${sumDays("week_2", 0, 6)} AS week_2, ${sumDays("installs", -13, -7)} AS week_2_of,
      ${sumDays("weeks_3_4", 0, 6)} AS weeks_3_4, ${sumDays("installs", -29, -14)} AS weeks_3_4_of,
      ${sumDays("month_2", 0, 6)} AS month_2, ${sumDays("installs", -49, -22)} AS month_2_of
    FROM finished JOIN days ON day BETWEEN date(week, '-49 days') AND date(week, '6 days')
    GROUP BY week, os
  )
  SELECT week, os, installs, ${counted("next_day", -1)}, ${counted("week_2", -13)},
    ${counted("weeks_3_4", -29)}, ${counted("month_2", -49, "says_weeks")}
  FROM sums ORDER BY week DESC, os != 'all', os`;

// Of the people who installed in a week, how many used lpm one, two and three
// calendar weeks later, once those weeks are over: distinct computers, since a
// computer says its weeks once a week. Someone still on an lpm that doesn't
// say them is missed, so weeks when too few installs did are left out.
const stillUsing = (thisWeek: string) => {
  const later = (n: number) =>
    `CASE WHEN date(week, '${7 * n} days') < ${thisWeek} THEN ${share(`week_${n}`, "installs")} ELSE '' END AS week_${n}`;
  const used = (n: number) => `SUM(CASE WHEN weeks = '${n}' THEN weekly ELSE 0 END) AS week_${n}`;
  return `WITH pings AS (
    ${byOs("day, weeks, weekly, installs", "counts WHERE kind = 'desktop'")}
  ), cohorts AS (
    SELECT date(${week("day")}, '-' || (7 * CAST(weeks AS INTEGER)) || ' days') AS week, os,
      SUM(installs) AS installs, SUM(CASE WHEN weeks != '' THEN installs ELSE 0 END) AS said,
      ${used(1)}, ${used(2)}, ${used(3)}
    FROM pings WHERE weeks IN ('', '0', '1', '2', '3') GROUP BY week, os
  )
  SELECT week AS installed, os, installs, ${later(1)}, ${later(2)}, ${later(3)}
  FROM cohorts WHERE week >= date(${thisWeek}, '-56 days') AND week < ${thisWeek} AND installs > 0 AND ${mostSay("said", "installs")}
  ORDER BY week DESC, os != 'all', os`;
};

// `adding` came later than the other steps, in the same lpm as `weeks`, so it
// is a share of the installs that say those.
const firstSteps = (since: string) => `WITH taken AS (
    ${byOs("day, step, age, n", "steps")}
  ), pings AS (
    ${byOs("day, weeks, installs", "counts WHERE kind = 'desktop'")}
  ), new AS (
    SELECT os, SUM(installs) AS installs, SUM(CASE WHEN weeks != '' THEN installs ELSE 0 END) AS can_say_adding
    FROM pings WHERE day > ${since} GROUP BY os
  ), sums AS (
    SELECT os, step, SUM(CASE WHEN age = '0' THEN n ELSE 0 END) AS first_day,
      SUM(CASE WHEN age IN ('1', '2') THEN n ELSE 0 END) AS rest_of_week
    FROM taken WHERE day > ${since} GROUP BY os, step
  ), counted AS (
    SELECT sums.*, first_day + rest_of_week AS took,
      CASE WHEN step = 'adding' THEN can_say_adding ELSE installs END AS installs
    FROM sums LEFT JOIN new USING (os)
  )
  SELECT os, step, first_day, rest_of_week, ${share("took", "installs")} AS of_installs
  FROM counted ORDER BY os != 'all', os, step`;

function day(today: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error(`not a day: ${today}`);
  return `'${today}'`;
}

export function reports(today: string): Record<string, string> {
  const t = day(today);
  const thisWeek = week(t);
  return {
    "Daily active": `SELECT day, ${byKind("daily")},
        SUM(CASE WHEN kind = 'desktop' THEN installs ELSE 0 END) AS new_installs
      FROM counts WHERE day > date(${t}, '-14 days')
      GROUP BY day ORDER BY day DESC`,
    "Weekly active": `SELECT ${week("day")} AS week, ${byKind("weekly")}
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
    "New installs' first steps, last 14 days": firstSteps(`date(${t}, '-14 days')`),
    "Coming back after installing, by week": comingBack(thisWeek),
    "Still using it, by the week they installed": stillUsing(thisWeek),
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
