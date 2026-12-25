//! What the install script prints as it goes (peerssh.rs), read back as the
//! steps a setup shows.
use crate::peerssh;

#[derive(Debug, PartialEq)]
pub(crate) enum Line {
    Bytes(u64, u64),
    Installing,
    Phase(&'static str),
}

pub(crate) fn parse_line(line: &str) -> Option<Line> {
    let line = line.trim();
    if let Some(rest) = line.strip_prefix(peerssh::BYTES_MARK) {
        let (bytes, total) = rest.split_once(':')?;
        return Some(Line::Bytes(
            bytes.trim().parse().ok()?,
            total.trim().parse().unwrap_or(0),
        ));
    }
    if line.strip_prefix(peerssh::STEP_MARK) == Some("install") {
        return Some(Line::Installing);
    }
    installer_phase(line).map(Line::Phase)
}

/// The installer's own `==>` headings, in the words the setup shows. Matched by
/// how they start, so a heading reworded in install.sh costs the detail line,
/// never the install.
fn installer_phase(line: &str) -> Option<&'static str> {
    let heading = line.strip_prefix("==> ")?;
    [
        (
            "Installing runtime dependencies",
            "Installing the system libraries lpm needs",
        ),
        ("Installing binaries", "Copying lpm into place"),
        (
            "Installing systemd units",
            "Setting lpm to start with the server",
        ),
        (
            "Installing the supervisor",
            "Setting lpm to start with the server",
        ),
        ("Restarting lpm", "Starting lpm"),
        ("Starting lpm", "Starting lpm"),
        ("Waiting for lpm", "Waiting for lpm to start"),
    ]
    .into_iter()
    .find(|(starts, _)| heading.starts_with(starts))
    .map(|(_, shown)| shown)
}
