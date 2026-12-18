//! A project's About: a few lines on what it's for, with the links to its
//! ticket or thread. Kept in the project's own file next to its label, so a
//! duplicate's About never lands on its parent.

use crate::config;
use crate::rt::AppHandle;
use tauri::Emitter;

const MAX_CHARS: usize = 4000;

/// The phone may send `setProjectAbout` and a duplicate's `abouts`.
pub const PHONE_FEATURE: &str = "projectAbout";

/// The About as it's stored: line endings made one kind, the ends trimmed, and
/// cut to a size that still reads as a note.
pub(crate) fn normalize(about: &str) -> String {
    let text = about.replace("\r\n", "\n").replace('\r', "\n");
    let trimmed = text.trim();
    match trimmed.char_indices().nth(MAX_CHARS) {
        Some((cut, _)) => trimmed[..cut].trim_end().to_string(),
        None => trimmed.to_string(),
    }
}

pub(crate) fn apply(doc: &mut serde_norway::Value, about: &str) -> bool {
    config::set_text_key(doc, "about", &normalize(about))
}

#[tauri::command(async)]
pub fn set_project_about(app: AppHandle, name: String, about: String) -> Result<(), String> {
    let wrote = config::edit_project_yaml(&name, |doc| Ok(apply(doc, &about)))?;
    if wrote {
        let _ = app.emit("projects-changed", ());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn doc(yaml: &str) -> serde_norway::Value {
        serde_norway::from_str(yaml).unwrap()
    }

    #[test]
    fn normalize_trims_and_unifies_line_endings() {
        assert_eq!(normalize("  Fix it\r\nTicket: x\r  "), "Fix it\nTicket: x");
        assert_eq!(normalize("   "), "");
    }

    #[test]
    fn normalize_cuts_long_text_on_a_char_boundary() {
        let long = "é".repeat(MAX_CHARS + 10);
        assert_eq!(normalize(&long).chars().count(), MAX_CHARS);
    }

    #[test]
    fn apply_sets_changes_and_clears() {
        let mut d = doc("name: store\n");
        assert!(apply(
            &mut d,
            "Dark buttons\nhttps://acme.atlassian.net/browse/AND-1"
        ));
        assert_eq!(
            d["about"].as_str(),
            Some("Dark buttons\nhttps://acme.atlassian.net/browse/AND-1")
        );
        assert!(!apply(
            &mut d,
            " Dark buttons\nhttps://acme.atlassian.net/browse/AND-1 "
        ));
        assert!(apply(&mut d, ""));
        assert!(d.get("about").is_none());
        assert!(!apply(&mut d, "  "));
    }

    #[test]
    fn a_multiline_about_survives_a_write_and_read() {
        let mut d = doc("name: store\nlabel: Shop\n");
        apply(&mut d, "Line one\nLine: two");
        let text = serde_norway::to_string(&d).unwrap();
        let back: serde_norway::Value = serde_norway::from_str(&text).unwrap();
        assert_eq!(back["about"].as_str(), Some("Line one\nLine: two"));
        assert_eq!(back["label"].as_str(), Some("Shop"));
    }
}
