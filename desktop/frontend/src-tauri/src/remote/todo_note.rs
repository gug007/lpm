//! A note a phone saves as a to-do. The phone sends the note's words; its
//! pictures, which the Mac has whole, are named and put under them here.
use crate::notes_cmds::NotesState;
use crate::upload::quote_image_path;
use serde_json::Value;

/// The pictures `v` names, as their hash and MIME type.
fn pictures(v: &Value) -> Vec<(&str, &str)> {
    v.get("pictures")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|p| Some((p.get("hash")?.as_str()?, p.get("mimeType")?.as_str()?)))
        .filter(|(_, mime)| mime.starts_with("image/") && *mime != "image/svg+xml")
        .collect()
}

/// `text` with each picture of the note under it, written to a file the to-do
/// then keeps a copy of.
pub(super) fn with_pictures(
    text: &str,
    v: &Value,
    write: impl Fn(&str, &str) -> Result<String, String>,
) -> Result<String, String> {
    let paths = pictures(v)
        .into_iter()
        .map(|(hash, mime)| write(hash, mime).map(|path| quote_image_path(&path)))
        .collect::<Result<Vec<_>, _>>()?;
    Ok(match paths.is_empty() {
        true => text.to_string(),
        false => format!("{}\n{}", text.trim(), paths.join(" ")),
    })
}

/// Writes a picture of one of `project`'s notes to a file of its own.
pub(super) fn write_picture(
    notes: &NotesState,
    project: &str,
    hash: &str,
    mime: &str,
) -> Result<String, String> {
    crate::clipboard::save_image(&notes.attachment(project, hash)?, mime)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn saved(v: Value) -> Result<String, String> {
        with_pictures("Fix this\n", &v, |hash, mime| match hash {
            "gone" => Err("notes: blob not found".into()),
            _ => Ok(format!(
                "/tmp/my {hash}.{}",
                mime.trim_start_matches("image/")
            )),
        })
    }

    #[test]
    fn a_note_brings_its_pictures_and_none_of_its_other_files() {
        let v = json!({ "pictures": [
            { "hash": "a", "mimeType": "image/png" },
            { "hash": "log", "mimeType": "text/plain" },
            { "hash": "logo", "mimeType": "image/svg+xml" },
            { "mimeType": "image/png" },
            { "hash": "b", "mimeType": "image/gif" },
        ] });
        assert_eq!(
            saved(v).unwrap(),
            "Fix this\n\"/tmp/my a.png\" \"/tmp/my b.gif\""
        );
    }

    #[test]
    fn words_alone_stay_as_they_were_sent() {
        assert_eq!(saved(json!({})).unwrap(), "Fix this\n");
        let gone = json!({ "pictures": [{ "hash": "gone", "mimeType": "image/png" }] });
        assert!(saved(gone).is_err());
    }
}
