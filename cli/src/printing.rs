//! `println!` and friends for output whose reader may stop early, as in
//! `lpm list | head -1`. std's panic on a closed pipe, which exits 101 instead
//! of the 0, 1 or 2 the help promises; these drop what nobody reads, and the
//! command goes on to its own exit code. `main.rs` declares this module first,
//! so they take the place of std's in every other one.

use std::fmt::Arguments;
use std::io::{ErrorKind, Write};

/// Writes `text` to `out`, which `name` names in the panic a failed write other
/// than a closed pipe still is, as with std's macros.
pub fn write_to(name: &str, mut out: impl Write, text: Arguments) {
    match out.write_fmt(text) {
        Err(e) if e.kind() != ErrorKind::BrokenPipe => panic!("failed printing to {name}: {e}"),
        _ => {}
    }
}

// The test harness only captures what std's own macros print.
#[cfg(not(test))]
macro_rules! print {
    ($($arg:tt)*) => {
        $crate::printing::write_to("stdout", std::io::stdout(), format_args!($($arg)*))
    };
}

#[cfg(not(test))]
macro_rules! println {
    () => { print!("\n") };
    ($($arg:tt)*) => { print!("{}\n", format_args!($($arg)*)) };
}

#[cfg(not(test))]
macro_rules! eprintln {
    ($($arg:tt)*) => {
        $crate::printing::write_to("stderr", std::io::stderr(), format_args!("{}\n", format_args!($($arg)*)))
    };
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Failing(ErrorKind);

    impl Write for Failing {
        fn write(&mut self, _: &[u8]) -> std::io::Result<usize> {
            Err(self.0.into())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }

    #[test]
    fn a_reader_that_left_is_no_failure() {
        write_to("stdout", Failing(ErrorKind::BrokenPipe), format_args!("a line\n"));
    }

    #[test]
    #[should_panic(expected = "failed printing to stdout")]
    fn a_full_disk_still_is() {
        write_to("stdout", Failing(ErrorKind::StorageFull), format_args!("a line\n"));
    }

    #[test]
    fn writes_what_it_is_given() {
        let mut out = Vec::new();
        write_to("stdout", &mut out, format_args!("{} files\n", 3));
        assert_eq!(out, b"3 files\n");
    }
}
