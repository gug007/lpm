// Phonon reads what follows a point as a number of its own, so "0.025" comes
// out as 0.25. Where that part starts with a zero, its digits are written out.
use regex::{Captures, Regex};
use std::borrow::Cow;
use std::sync::LazyLock;

// What follows the digits says whether this is a decimal at all: "1.05.2" is a
// version, and "2.05e-3" something else again.
static SMALL: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r#"(?x)
        (?P<before>^|[\s("'“‘\[~≈<>=+\-])
        (?P<money>[$€£]?)
        (?P<whole>\d[\d,]*)\.(?P<part>0\d*[1-9]\d*)
        (?P<unit>%|/?\p{L}{1,5})?
        (?P<after>[)\]"'”’.,;:!?…]*(?:\s|$))"#,
    )
    .unwrap()
});

const DIGITS: [&str; 10] = [
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
];

pub(super) fn spelled(text: &str) -> Cow<'_, str> {
    SMALL.replace_all(text, |found: &Captures| {
        let part = &found["part"];
        let money = match &found["money"] {
            "" => "",
            // Two digits are cents, which it says right.
            _ if part.len() < 3 => return found[0].to_string(),
            "$" => " dollars",
            "€" => " euros",
            _ => " pounds",
        };
        let digits: Vec<&str> = part
            .bytes()
            .map(|d| DIGITS[usize::from(d - b'0')])
            .collect();
        let unit = match found.name("unit").map_or("", |unit| unit.as_str()) {
            "" => String::new(),
            "%" => " percent".into(),
            unit => match unit.strip_prefix('/') {
                Some(each) => format!(" per {each}"),
                None => format!(" {unit}"),
            },
        };
        format!(
            "{}{} point {}{money}{unit}{}",
            &found["before"],
            &found["whole"],
            digits.join(" "),
            &found["after"]
        )
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zeros_after_the_point_are_said() {
        for (written, said) in [
            ("The gap is 0.003.", "The gap is 0 point zero zero three."),
            (
                "It costs $0.025/min, or €12.005.",
                "It costs 0 point zero two five dollars per min, or 12 point zero zero five euros.",
            ),
            (
                "From 3.05s to (1,200.07 MB)",
                "From 3 point zero five s to (1,200 point zero seven MB)",
            ),
            (
                "0.05%, then 0.01",
                "0 point zero five percent, then 0 point zero one",
            ),
        ] {
            assert_eq!(spelled(written), said);
        }
    }

    #[test]
    fn everything_it_says_right_stays_as_written() {
        for text in [
            "It took 3.14 seconds, 0.5 more, 2.50 in all.",
            "That's $5.00, $1.05 or $0.05.",
            "v0.08.6 and 1.05.2, at 10.0.0.1",
            "app.05 and 2.05e-3",
            "1.0, 7.00",
        ] {
            assert_eq!(spelled(text), text);
        }
    }
}
