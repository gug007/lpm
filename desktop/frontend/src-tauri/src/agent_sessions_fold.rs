//! Case folding for the searches SQLite answers: the agents' session stores
//! and lpm's encrypted notes.
//! SQLite's LOWER and LIKE fold ASCII letters only, so a search lowercased in
//! Rust never met a title that starts "Über" or "Исправь".
use rusqlite::functions::FunctionFlags;
use rusqlite::types::ValueRef;
use rusqlite::Connection;

const FOLD: &str = "lpm_lower";

/// The SQL function to lowercase a column with, the way `str::to_lowercase`
/// lowercased the search: lpm's own on `connection`, or SQLite's when it can't
/// be added.
pub(crate) fn lower_fn(connection: &Connection) -> &'static str {
    let added = connection.create_scalar_function(
        FOLD,
        1,
        FunctionFlags::SQLITE_UTF8 | FunctionFlags::SQLITE_DETERMINISTIC,
        |ctx| {
            Ok(match ctx.get_raw(0) {
                ValueRef::Null => None,
                ValueRef::Integer(n) => Some(n.to_string()),
                ValueRef::Real(n) => Some(n.to_string()),
                ValueRef::Text(bytes) | ValueRef::Blob(bytes) => {
                    Some(String::from_utf8_lossy(bytes).to_lowercase())
                }
            })
        },
    );
    if added.is_ok() {
        FOLD
    } else {
        "LOWER"
    }
}
