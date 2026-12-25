//! Reading a folder and what its files take in one call for many files, where
//! `readdir` needs three more for each. Whenever the system leaves something
//! out, as on a disk that isn't APFS, the caller reads the folder one by one.
use super::{File, Listing};
use crate::diskusage::Links;
use std::ffi::{CStr, OsStr};
use std::os::fd::AsRawFd;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::OpenOptionsExt;
use std::path::Path;
use std::time::{Duration, SystemTime};

const COMMON: u32 = libc::ATTR_CMN_RETURNED_ATTRS
    | libc::ATTR_CMN_NAME
    | libc::ATTR_CMN_DEVID
    | libc::ATTR_CMN_OBJTYPE
    | libc::ATTR_CMN_MODTIME
    | libc::ATTR_CMN_FILEID;
const OF_FILES: u32 = libc::ATTR_FILE_LINKCOUNT;
const EXTENDED: u32 = libc::ATTR_CMNEXT_PRIVATESIZE;

// `enum vtype` in <sys/vnode.h>.
const REGULAR: u32 = 1;
const DIRECTORY: u32 = 2;

const BUFFER: usize = 128 * 1024;

#[derive(Default)]
pub(super) struct Reader {
    buffer: Vec<u8>,
}

impl Reader {
    /// None when the system doesn't say everything that's needed.
    pub(super) fn list(&mut self, dir: &Path, skip: &[&OsStr]) -> Option<Listing> {
        let open = std::fs::OpenOptions::new()
            .read(true)
            .custom_flags(libc::O_DIRECTORY | libc::O_NOFOLLOW)
            .open(dir)
            .ok()?;
        self.buffer.resize(BUFFER, 0);
        let mut wanted: libc::attrlist = unsafe { std::mem::zeroed() };
        wanted.bitmapcount = libc::ATTR_BIT_MAP_COUNT;
        wanted.commonattr = COMMON;
        wanted.fileattr = OF_FILES;
        wanted.forkattr = EXTENDED;

        let mut found = Listing::default();
        loop {
            let count = unsafe {
                libc::getattrlistbulk(
                    open.as_raw_fd(),
                    std::ptr::addr_of_mut!(wanted).cast(),
                    self.buffer.as_mut_ptr().cast(),
                    self.buffer.len(),
                    u64::from(libc::FSOPT_ATTR_CMN_EXTENDED),
                )
            };
            match count {
                0 => return Some(found),
                n if n < 0 => {
                    let failed = std::io::Error::last_os_error();
                    if failed.kind() != std::io::ErrorKind::Interrupted {
                        return None;
                    }
                }
                n => {
                    let mut rest = &self.buffer[..];
                    for _ in 0..n {
                        let len = Fields(rest).u32()? as usize;
                        keep(rest.get(..len)?, dir, skip, &mut found)?;
                        rest = &rest[len..];
                    }
                }
            }
        }
    }
}

/// Adds one entry to `found`. Its attributes come in the order of their bits.
fn keep(entry: &[u8], dir: &Path, skip: &[&OsStr], found: &mut Listing) -> Option<()> {
    let mut fields = Fields(entry.get(4..)?);
    let (common, _volume, _dir, file, extended) = (
        fields.u32()?,
        fields.u32()?,
        fields.u32()?,
        fields.u32()?,
        fields.u32()?,
    );
    if common & COMMON != COMMON {
        return None;
    }
    let name_at = fields.0;
    let (offset, _length) = (fields.u32()? as usize, fields.u32()?);
    let name = CStr::from_bytes_until_nul(name_at.get(offset..)?).ok()?;
    let name = OsStr::from_bytes(name.to_bytes());
    let device = fields.u32()?.cast_signed();
    let kind = fields.u32()?;
    let (seconds, nanos) = (fields.u64()?.cast_signed(), fields.u64()?);
    let id = fields.u64()?;
    if skip.contains(&name) {
        return Some(());
    }
    if kind == DIRECTORY {
        found.dirs.push(dir.join(name));
    }
    if kind != REGULAR {
        return Some(());
    }
    if file & OF_FILES != OF_FILES || extended & EXTENDED != EXTENDED {
        return None;
    }
    let names = u64::from(fields.u32()?);
    found.files.push(File {
        bytes: u64::try_from(fields.u64()?.cast_signed()).ok()?,
        modified: Some(time(seconds, nanos)?),
        links: (names > 1).then_some(Links {
            // As `MetadataExt::dev` has it.
            file: (device as u64, id),
            count: names,
        }),
    });
    Some(())
}

fn time(seconds: i64, nanos: u64) -> Option<SystemTime> {
    let whole = Duration::from_secs(seconds.unsigned_abs());
    let at = if seconds < 0 {
        SystemTime::UNIX_EPOCH.checked_sub(whole)?
    } else {
        SystemTime::UNIX_EPOCH.checked_add(whole)?
    };
    at.checked_add(Duration::from_nanos(nanos))
}

/// The fields of an entry, one after another and packed to four bytes.
struct Fields<'a>(&'a [u8]);

impl Fields<'_> {
    fn take<const N: usize>(&mut self) -> Option<[u8; N]> {
        let (field, rest) = self.0.split_first_chunk::<N>()?;
        self.0 = rest;
        Some(*field)
    }

    fn u32(&mut self) -> Option<u32> {
        self.take().map(u32::from_ne_bytes)
    }

    fn u64(&mut self) -> Option<u64> {
        self.take().map(u64::from_ne_bytes)
    }
}
