//! How big a picture is, read from the start of its file, so a conversation
//! can keep its space before the picture loads.
use std::io::Read;
use std::path::Path;

/// Enough for every header but JPEG's.
const HEADER_BYTES: u64 = 32;
/// JPEG's size can come after its metadata, which a phone photo fills.
const JPEG_BYTES: u64 = 256 << 10;

pub(crate) fn image_size(path: &Path) -> Option<(u32, u32)> {
    let mut file = std::fs::File::open(path).ok()?;
    let mut head = Vec::new();
    (&mut file).take(HEADER_BYTES).read_to_end(&mut head).ok()?;
    if head.starts_with(b"\xff\xd8") {
        file.take(JPEG_BYTES - HEADER_BYTES)
            .read_to_end(&mut head)
            .ok()?;
    }
    size_of(&head)
}

pub(crate) fn size_of(b: &[u8]) -> Option<(u32, u32)> {
    let size = if b.starts_with(b"\x89PNG\r\n\x1a\n") {
        png(b)
    } else if b.starts_with(b"GIF8") {
        gif(b)
    } else if b.starts_with(b"\xff\xd8") {
        jpeg(b)
    } else if b.len() > 12 && &b[..4] == b"RIFF" && &b[8..12] == b"WEBP" {
        webp(b)
    } else {
        None
    };
    size.filter(|&(w, h)| w > 0 && h > 0)
}

fn be16(b: &[u8], at: usize) -> Option<u32> {
    Some(u32::from(u16::from_be_bytes(
        b.get(at..at + 2)?.try_into().ok()?,
    )))
}

fn le16(b: &[u8], at: usize) -> Option<u32> {
    Some(u32::from(u16::from_le_bytes(
        b.get(at..at + 2)?.try_into().ok()?,
    )))
}

fn le24(b: &[u8], at: usize) -> Option<u32> {
    let p = b.get(at..at + 3)?;
    Some(u32::from(p[0]) | u32::from(p[1]) << 8 | u32::from(p[2]) << 16)
}

fn png(b: &[u8]) -> Option<(u32, u32)> {
    let w = u32::from_be_bytes(b.get(16..20)?.try_into().ok()?);
    let h = u32::from_be_bytes(b.get(20..24)?.try_into().ok()?);
    Some((w, h))
}

fn gif(b: &[u8]) -> Option<(u32, u32)> {
    Some((le16(b, 6)?, le16(b, 8)?))
}

/// The first start-of-frame marker says the size; every segment before it is
/// stepped over by its length.
fn jpeg(b: &[u8]) -> Option<(u32, u32)> {
    let mut at = 2;
    while at + 4 <= b.len() {
        if b[at] != 0xff {
            return None;
        }
        let marker = b[at + 1];
        if marker == 0xff {
            at += 1;
            continue;
        }
        let frame = matches!(marker, 0xc0..=0xcf) && !matches!(marker, 0xc4 | 0xc8 | 0xcc);
        if frame {
            return Some((be16(b, at + 7)?, be16(b, at + 5)?));
        }
        at += 2 + usize::try_from(be16(b, at + 2)?).ok()?;
    }
    None
}

fn webp(b: &[u8]) -> Option<(u32, u32)> {
    match b.get(12..16)? {
        b"VP8 " => Some((le16(b, 26)? & 0x3fff, le16(b, 28)? & 0x3fff)),
        b"VP8L" => {
            let bits = u32::from_le_bytes(b.get(21..25)?.try_into().ok()?);
            Some(((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1))
        }
        b"VP8X" => Some((le24(b, 24)? + 1, le24(b, 27)? + 1)),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_a_png_header() {
        let mut b = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR".to_vec();
        b.extend(1536u32.to_be_bytes());
        b.extend(1024u32.to_be_bytes());
        assert_eq!(size_of(&b), Some((1536, 1024)));
    }

    #[test]
    fn reads_a_gif_header() {
        let mut b = b"GIF89a".to_vec();
        b.extend(320u16.to_le_bytes());
        b.extend(200u16.to_le_bytes());
        assert_eq!(size_of(&b), Some((320, 200)));
    }

    #[test]
    fn steps_over_jpeg_metadata_to_the_frame() {
        let mut b = vec![0xff, 0xd8, 0xff, 0xe1, 0x00, 0x06, 1, 2, 3, 4];
        b.extend([0xff, 0xc0, 0x00, 0x11, 0x08]);
        b.extend(768u16.to_be_bytes());
        b.extend(1344u16.to_be_bytes());
        assert_eq!(size_of(&b), Some((1344, 768)));
    }

    #[test]
    fn reads_an_extended_webp_header() {
        let mut b = b"RIFF\0\0\0\0WEBPVP8X".to_vec();
        b.extend([0u8; 8]);
        b.extend([0xff, 0x03, 0x00]);
        b.extend([0xff, 0x01, 0x00]);
        assert_eq!(size_of(&b), Some((1024, 512)));
    }

    #[test]
    fn anything_else_has_no_size() {
        assert_eq!(size_of(b"not a picture"), None);
        assert_eq!(size_of(b"\xff\xd8\xff"), None);
    }
}
