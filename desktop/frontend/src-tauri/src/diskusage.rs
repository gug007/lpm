// What deleting a file gives the disk back. Its length overstates that when the
// data lives on elsewhere: a hard link (pnpm's store) frees nothing, and on APFS
// a clone frees only the blocks it no longer shares with the file it was copied
// from, which for a fresh duplicate is almost none.
use std::fs::Metadata;
use std::path::Path;

/// What deleting this one name of a file frees.
#[cfg(unix)]
pub(crate) fn own_bytes(path: &Path, meta: &Metadata) -> u64 {
    match links(path, meta) {
        Some(_) => 0,
        None => data_bytes(path, meta),
    }
}

#[cfg(windows)]
pub(crate) fn own_bytes(_path: &Path, meta: &Metadata) -> u64 {
    meta.len()
}

/// What deleting a file by all its names frees.
#[cfg(target_os = "macos")]
pub(crate) fn data_bytes(path: &Path, meta: &Metadata) -> u64 {
    use std::os::unix::fs::MetadataExt;
    private_size(path).unwrap_or_else(|| meta.blocks().saturating_mul(512))
}

#[cfg(all(unix, not(target_os = "macos")))]
pub(crate) fn data_bytes(_path: &Path, meta: &Metadata) -> u64 {
    use std::os::unix::fs::MetadataExt;
    meta.blocks().saturating_mul(512)
}

#[cfg(windows)]
pub(crate) fn data_bytes(_path: &Path, meta: &Metadata) -> u64 {
    meta.len()
}

/// A file that has more than one name.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Links {
    /// The same for all of them: its disk and its number there.
    pub file: (u64, u64),
    pub count: u64,
}

#[cfg(unix)]
pub(crate) fn links(_path: &Path, meta: &Metadata) -> Option<Links> {
    use std::os::unix::fs::MetadataExt;
    (meta.nlink() > 1).then(|| Links {
        file: (meta.dev(), meta.ino()),
        count: meta.nlink(),
    })
}

/// Windows says it only for a file that's open, which takes too long for the
/// many small ones: those count by each name.
#[cfg(windows)]
pub(crate) fn links(path: &Path, meta: &Metadata) -> Option<Links> {
    use std::os::windows::fs::OpenOptionsExt;
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Storage::FileSystem::{
        GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION, FILE_FLAG_OPEN_REPARSE_POINT,
    };
    const WORTH_ASKING: u64 = 1024 * 1024;
    if meta.len() < WORTH_ASKING {
        return None;
    }
    // Asks for no access to what's in it, so another program's file will do.
    let file = std::fs::OpenOptions::new()
        .access_mode(0)
        .custom_flags(FILE_FLAG_OPEN_REPARSE_POINT)
        .open(path)
        .ok()?;
    let mut said: BY_HANDLE_FILE_INFORMATION = unsafe { std::mem::zeroed() };
    if unsafe { GetFileInformationByHandle(file.as_raw_handle(), &mut said) } == 0 {
        return None;
    }
    let number = (u64::from(said.nFileIndexHigh) << 32) | u64::from(said.nFileIndexLow);
    (said.nNumberOfLinks > 1).then(|| Links {
        file: (u64::from(said.dwVolumeSerialNumber), number),
        count: u64::from(said.nNumberOfLinks),
    })
}

/// APFS's count of the bytes a file shares with no other file. None off APFS,
/// where the attribute isn't kept.
#[cfg(target_os = "macos")]
fn private_size(path: &Path) -> Option<u64> {
    use std::os::unix::ffi::OsStrExt;
    #[repr(C, packed(4))]
    struct Reply {
        length: u32,
        private: libc::off_t,
    }
    let c = std::ffi::CString::new(path.as_os_str().as_bytes()).ok()?;
    let mut list: libc::attrlist = unsafe { std::mem::zeroed() };
    list.bitmapcount = libc::ATTR_BIT_MAP_COUNT;
    list.forkattr = libc::ATTR_CMNEXT_PRIVATESIZE;
    let mut reply = Reply {
        length: 0,
        private: 0,
    };
    let rc = unsafe {
        libc::getattrlist(
            c.as_ptr(),
            std::ptr::addr_of_mut!(list).cast(),
            std::ptr::addr_of_mut!(reply).cast(),
            std::mem::size_of::<Reply>(),
            libc::FSOPT_NOFOLLOW | libc::FSOPT_ATTR_CMN_EXTENDED,
        )
    };
    let (length, private) = (reply.length, reply.private);
    (rc == 0 && length as usize >= std::mem::size_of::<Reply>() && private >= 0)
        .then_some(private as u64)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn own(path: &Path) -> u64 {
        own_bytes(path, &std::fs::symlink_metadata(path).unwrap())
    }

    // Flushed, so APFS has given the data its blocks before they are counted.
    fn write_synced(path: &Path, bytes: usize) {
        use std::io::Write;
        let mut file = std::fs::File::create(path).unwrap();
        file.write_all(&vec![1u8; bytes]).unwrap();
        file.sync_all().unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn a_hard_link_frees_nothing() {
        let dir = tempfile::tempdir().unwrap();
        let a = dir.path().join("a");
        std::fs::write(&a, vec![1u8; 64 * 1024]).unwrap();
        std::fs::hard_link(&a, dir.path().join("b")).unwrap();
        assert_eq!(own(&a), 0);
    }

    #[test]
    fn a_plain_file_frees_its_data() {
        let dir = tempfile::tempdir().unwrap();
        let a = dir.path().join("a");
        write_synced(&a, 64 * 1024);
        assert!(own(&a) >= 64 * 1024);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn an_apfs_clone_frees_only_what_it_changed() {
        let dir = tempfile::tempdir().unwrap();
        if !crate::diskspace::space(dir.path()).is_some_and(|s| s.clones) {
            return;
        }
        let a = dir.path().join("a");
        let b = dir.path().join("b");
        std::fs::write(&a, vec![1u8; 256 * 1024]).unwrap();
        let ok = std::process::Command::new("/bin/cp")
            .arg("-c")
            .arg(&a)
            .arg(&b)
            .status()
            .unwrap()
            .success();
        assert!(ok);
        assert_eq!(own(&b), 0);
        assert_eq!(own(&a), 0);
    }
}
