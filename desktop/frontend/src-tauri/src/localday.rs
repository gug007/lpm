//! When a day begins on this computer's clock, which some time zones move.
use chrono::{DateTime, Duration, Local, NaiveDate, TimeZone};

/// The moment `date` begins: 01:00 on a day whose clock change skips midnight,
/// as it does in Cairo or Santiago.
pub(crate) fn midnight(date: NaiveDate) -> Result<DateTime<Local>, String> {
    let start = date
        .and_hms_opt(0, 0, 0)
        .ok_or("could not resolve local date")?;
    let on_the_clock = |at| Local.from_local_datetime(&at).earliest();
    on_the_clock(start)
        .or_else(|| on_the_clock(start + Duration::hours(1)))
        .ok_or_else(|| "could not resolve local date".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    // Run under TZ=Africa/Cairo or TZ=America/Santiago for the days without a midnight.
    #[test]
    fn every_day_has_a_beginning() {
        let first = NaiveDate::from_ymd_opt(2026, 1, 1).unwrap();
        for date in first.iter_days().take(3 * 365) {
            let start = midnight(date).unwrap();
            assert_eq!(start.date_naive(), date);
            assert!((start - Duration::seconds(1)).date_naive() < date);
        }
    }
}
