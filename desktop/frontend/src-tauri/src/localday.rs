//! When a day begins on this computer's clock, which some time zones move.
use chrono::{DateTime, Local, NaiveDate, TimeZone};

pub(crate) fn midnight(date: NaiveDate) -> Result<DateTime<Local>, String> {
    date.and_hms_opt(0, 0, 0)
        .and_then(|value| Local.from_local_datetime(&value).earliest())
        .ok_or_else(|| "could not resolve local date".to_string())
}
