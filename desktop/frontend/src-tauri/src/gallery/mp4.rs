//! How long an MP4 runs, read from its `mvhd` box, so a tile can say so
//! without the file being loaded as a video.
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

pub(super) fn duration_secs(path: &Path) -> Option<f64> {
    let mut file = File::open(path).ok()?;
    let len = file.metadata().ok()?.len();
    let (moov, moov_end) = find_box(&mut file, 0, len, b"moov")?;
    let (mvhd, _) = find_box(&mut file, moov, moov_end, b"mvhd")?;
    file.seek(SeekFrom::Start(mvhd)).ok()?;
    let mut version = [0u8; 4];
    file.read_exact(&mut version).ok()?;
    let (timescale, duration) = if version[0] == 1 {
        let mut b = [0u8; 28];
        file.read_exact(&mut b).ok()?;
        (
            be32(&b[16..20]),
            u64::from_be_bytes(b[20..28].try_into().ok()?),
        )
    } else {
        let mut b = [0u8; 16];
        file.read_exact(&mut b).ok()?;
        (be32(&b[8..12]), u64::from(be32(&b[12..16])))
    };
    (timescale > 0 && duration > 0).then(|| duration as f64 / f64::from(timescale))
}

fn be32(b: &[u8]) -> u32 {
    u32::from_be_bytes([b[0], b[1], b[2], b[3]])
}

/// Where the contents of the first `kind` box between `at` and `end` begin
/// and end.
fn find_box(file: &mut File, mut at: u64, end: u64, kind: &[u8; 4]) -> Option<(u64, u64)> {
    while at + 8 <= end {
        file.seek(SeekFrom::Start(at)).ok()?;
        let mut header = [0u8; 8];
        file.read_exact(&mut header).ok()?;
        let (size, body) = match be32(&header[..4]) {
            0 => (end - at, at + 8),
            1 => {
                let mut large = [0u8; 8];
                file.read_exact(&mut large).ok()?;
                (u64::from_be_bytes(large), at + 16)
            }
            n => (u64::from(n), at + 8),
        };
        if size < body - at {
            return None;
        }
        if &header[4..8] == kind {
            return Some((body, at.saturating_add(size).min(end)));
        }
        at = at.checked_add(size)?;
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn boxed(kind: &[u8; 4], body: &[u8]) -> Vec<u8> {
        let mut out = ((body.len() + 8) as u32).to_be_bytes().to_vec();
        out.extend_from_slice(kind);
        out.extend_from_slice(body);
        out
    }

    fn mp4(mvhd: &[u8]) -> tempfile::NamedTempFile {
        let mut bytes = boxed(b"ftyp", b"isom\0\0\0\0");
        bytes.extend(boxed(b"free", &[0; 5]));
        let mut moov = boxed(b"trak", &[0; 3]);
        moov.extend(boxed(b"mvhd", mvhd));
        bytes.extend(boxed(b"moov", &moov));
        let file = tempfile::NamedTempFile::new().unwrap();
        std::fs::write(file.path(), bytes).unwrap();
        file
    }

    #[test]
    fn reads_the_length_of_a_version_0_header() {
        let mut mvhd = vec![0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 2];
        mvhd.extend(1000u32.to_be_bytes());
        mvhd.extend(12_500u32.to_be_bytes());
        mvhd.extend([0; 20]);
        assert_eq!(duration_secs(mp4(&mvhd).path()), Some(12.5));
    }

    #[test]
    fn reads_the_length_of_a_version_1_header() {
        let mut mvhd = vec![1, 0, 0, 0];
        mvhd.extend([0; 16]);
        mvhd.extend(600u32.to_be_bytes());
        mvhd.extend(54_000u64.to_be_bytes());
        assert_eq!(duration_secs(mp4(&mvhd).path()), Some(90.0));
    }

    #[test]
    fn a_file_without_a_movie_header_has_no_length() {
        let file = tempfile::NamedTempFile::new().unwrap();
        std::fs::write(file.path(), boxed(b"ftyp", b"isom")).unwrap();
        assert_eq!(duration_secs(file.path()), None);
        std::fs::write(file.path(), b"not an mp4").unwrap();
        assert_eq!(duration_secs(file.path()), None);
    }
}
