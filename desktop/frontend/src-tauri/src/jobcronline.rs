// What a five-field cron line says: its fields, whether any date matches them,
// and how close together its runs are. The CLI reads a line with this same file,
// so it needs nothing else of the app's; the dates themselves are jobcron.rs's.

const MONTH_NAMES: [&str; 12] = [
    "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
];
const DAY_NAMES: [&str; 7] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

const MACROS: [(&str, &str); 7] = [
    ("@yearly", "0 0 1 1 *"),
    ("@annually", "0 0 1 1 *"),
    ("@monthly", "0 0 1 * *"),
    ("@weekly", "0 0 * * 0"),
    ("@daily", "0 0 * * *"),
    ("@midnight", "0 0 * * *"),
    ("@hourly", "0 * * * *"),
];

struct Field {
    name: &'static str,
    min: u32,
    max: u32,
    names: &'static [&'static str],
    names_from: u32,
}

const MINUTE: Field = Field {
    name: "minute",
    min: 0,
    max: 59,
    names: &[],
    names_from: 0,
};
const HOUR: Field = Field {
    name: "hour",
    min: 0,
    max: 23,
    names: &[],
    names_from: 0,
};
const DOM: Field = Field {
    name: "day of month",
    min: 1,
    max: 31,
    names: &[],
    names_from: 0,
};
const MONTH: Field = Field {
    name: "month",
    min: 1,
    max: 12,
    names: &MONTH_NAMES,
    names_from: 1,
};
// 7 is Sunday too; it's folded onto 0 once parsed.
const DOW: Field = Field {
    name: "day of week",
    min: 0,
    max: 7,
    names: &DAY_NAMES,
    names_from: 0,
};

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct CronSpec {
    /// The line as written, whitespace collapsed — what the editor shows back.
    pub(crate) source: String,
    pub(crate) minutes: u64,
    pub(crate) hours: u64,
    pub(crate) dom: u64,
    pub(crate) months: u64,
    pub(crate) dow: u64,
    /// A day field written starting with `*` doesn't restrict the day on its
    /// own, so the other field alone decides (the Vixie rule).
    pub(crate) dom_any: bool,
    pub(crate) dow_any: bool,
}

pub(crate) fn parse(expr: &str, min_gap_secs: u64) -> Result<CronSpec, String> {
    let source = expr.split_whitespace().collect::<Vec<_>>().join(" ");
    let lower = source.to_ascii_lowercase();
    let line = MACROS
        .iter()
        .find(|(name, _)| *name == lower)
        .map_or(lower.as_str(), |(_, line)| line);
    if line.starts_with('@') {
        return Err(format!("“{source}” isn't a schedule lpm knows."));
    }
    let parts: Vec<&str> = line.split(' ').collect();
    let [minute, hour, dom, month, dow] = parts.as_slice() else {
        return Err(
            "A cron line has five fields: minute, hour, day of month, month and day of week."
                .into(),
        );
    };
    let mut days = field(dow, &DOW)?;
    if days & (1 << 7) != 0 {
        days = (days | 1) & !(1 << 7);
    }
    let spec = CronSpec {
        minutes: field(minute, &MINUTE)?,
        hours: field(hour, &HOUR)?,
        dom: field(dom, &DOM)?,
        months: field(month, &MONTH)?,
        dow: days,
        dom_any: dom.starts_with('*'),
        dow_any: dow.starts_with('*'),
        source,
    };
    if !spec.has_a_day() {
        return Err("That cron line never runs — no month has that date.".into());
    }
    if (spec.min_gap_minutes() as u64) * 60 < min_gap_secs {
        return Err(format!(
            "A cron job can run at most every {} minutes.",
            min_gap_secs / 60
        ));
    }
    Ok(spec)
}

fn field(text: &str, f: &Field) -> Result<u64, String> {
    let mut bits = 0u64;
    for item in text.split(',') {
        let (range, step) = match item.split_once('/') {
            Some((range, step)) => {
                let step = step.parse::<u32>().ok().filter(|n| *n > 0).ok_or_else(|| {
                    format!(
                        "“{item}” needs a whole step above 0 in the {} field.",
                        f.name
                    )
                })?;
                (range, Some(step))
            }
            None => (item, None),
        };
        let (lo, hi) = if range == "*" {
            (f.min, f.max)
        } else if let Some((a, b)) = range.split_once('-') {
            (value(a, f)?, value(b, f)?)
        } else {
            let v = value(range, f)?;
            (v, if step.is_some() { f.max } else { v })
        };
        if lo > hi {
            return Err(format!("“{range}” runs backwards in the {} field.", f.name));
        }
        let mut v = lo;
        while v <= hi {
            bits |= 1 << v;
            v += step.unwrap_or(1);
        }
    }
    Ok(bits)
}

fn value(text: &str, f: &Field) -> Result<u32, String> {
    let n = match text.parse::<u32>() {
        Ok(n) => n,
        Err(_) => match f.names.iter().position(|n| n.eq_ignore_ascii_case(text)) {
            Some(i) => i as u32 + f.names_from,
            None => return Err(format!("“{text}” isn't a valid {}.", f.name)),
        },
    };
    if n < f.min || n > f.max {
        return Err(format!(
            "The {} field takes {}–{}, not {n}.",
            f.name, f.min, f.max
        ));
    }
    Ok(n)
}

pub(crate) fn has(bits: u64, n: u32) -> bool {
    bits & (1 << n) != 0
}

impl CronSpec {
    /// Whether any date at all satisfies the day fields. Only a restricted day
    /// of month left to decide alone can miss — "the 30th of February".
    fn has_a_day(&self) -> bool {
        // A restricted weekday is in every month, whichever way the days combine.
        if !self.dow_any {
            return true;
        }
        const LONGEST: [u32; 12] = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        (1..=12u32)
            .filter(|m| has(self.months, *m))
            .any(|m| (1..=LONGEST[m as usize - 1]).any(|d| has(self.dom, d)))
    }

    /// The shortest wait between two runs, in minutes: between minutes in one
    /// hour, and across the top of the hour when two hours in a row are on.
    fn min_gap_minutes(&self) -> u32 {
        let minutes: Vec<u32> = (0..60).filter(|m| has(self.minutes, *m)).collect();
        let mut gap = minutes
            .windows(2)
            .map(|w| w[1] - w[0])
            .min()
            .unwrap_or(u32::MAX);
        let back_to_back = (0..24).any(|h| has(self.hours, h) && has(self.hours, (h + 1) % 24));
        if let (true, Some(first), Some(last)) = (back_to_back, minutes.first(), minutes.last()) {
            gap = gap.min(60 - last + first);
        }
        gap
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const GAP: u64 = 300;

    #[test]
    fn reads_lists_ranges_steps_and_names() {
        let s = parse("15 9-17/4 * jan,JUL MON-fri", GAP).unwrap();
        assert_eq!(s.minutes, 1 << 15);
        assert_eq!(s.hours, (1 << 9) | (1 << 13) | (1 << 17));
        assert_eq!(s.months, (1 << 1) | (1 << 7));
        assert_eq!(s.dow, 0b0111110);
        assert!(s.dom_any && !s.dow_any);
    }

    #[test]
    fn folds_seven_onto_sunday_and_expands_shorthands() {
        assert_eq!(parse("0 0 * * 7", GAP).unwrap().dow, 1);
        assert_eq!(parse("0 0 * * 5-7", GAP).unwrap().dow, 0b1100001);
        let weekly = parse("@weekly", GAP).unwrap();
        assert_eq!(weekly.source, "@weekly");
        assert_eq!(weekly.dow, 1);
        assert!(parse("@reboot", GAP).is_err());
    }

    #[test]
    fn refuses_lines_that_are_malformed_too_frequent_or_impossible() {
        assert!(parse("0 9 * *", GAP).unwrap_err().contains("five fields"));
        assert!(parse("60 9 * * *", GAP).unwrap_err().contains("0–59"));
        assert!(parse("0 17-9 * * *", GAP)
            .unwrap_err()
            .contains("backwards"));
        assert!(parse("*/0 * * * *", GAP).unwrap_err().contains("step"));
        assert!(parse("0 9 * * funday", GAP).unwrap_err().contains("funday"));
        assert!(parse("* * * * *", GAP)
            .unwrap_err()
            .contains("every 5 minutes"));
        assert!(parse("58,2 * * * *", GAP).is_err());
        assert!(parse("*/5 * * * *", GAP).is_ok());
        assert!(parse("58,2 9 * * *", GAP).is_ok());
        assert!(parse("0 0 30 2 *", GAP).unwrap_err().contains("never runs"));
        assert!(parse("0 0 29 2 *", GAP).is_ok());
    }
}
