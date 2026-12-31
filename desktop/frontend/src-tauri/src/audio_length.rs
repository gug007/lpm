//! How long a sound file runs, read from its headers, so a chat can say so
//! without the file being loaded to play.
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

/// Enough of an MP3 to find its first frame, past the tag before it.
const HEAD: usize = 4096;
/// An Ogg page is at most this long, so the last one starts within it.
const OGG_TAIL: u64 = 65_536;

pub(crate) fn seconds(path: &Path) -> Option<f64> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    let mut file = File::open(path).ok()?;
    let len = file.metadata().ok()?.len();
    let found = match ext.as_str() {
        "wav" => wav(&mut file, len),
        "mp3" => mp3(&mut file, len),
        "flac" => flac(&mut file),
        "opus" => opus(&mut file, len),
        _ => None,
    }?;
    (found.is_finite() && found > 0.0).then_some(found)
}

fn read_at<const N: usize>(file: &mut File, at: u64) -> Option<[u8; N]> {
    let mut bytes = [0u8; N];
    file.seek(SeekFrom::Start(at)).ok()?;
    file.read_exact(&mut bytes).ok()?;
    Some(bytes)
}

fn read_up_to(file: &mut File, at: u64, most: usize) -> Option<Vec<u8>> {
    let mut bytes = Vec::new();
    file.seek(SeekFrom::Start(at)).ok()?;
    file.take(most as u64).read_to_end(&mut bytes).ok()?;
    Some(bytes)
}

fn le32(b: &[u8]) -> u32 {
    u32::from_le_bytes([b[0], b[1], b[2], b[3]])
}

fn be32(b: &[u8]) -> u32 {
    u32::from_be_bytes([b[0], b[1], b[2], b[3]])
}

fn wav(file: &mut File, len: u64) -> Option<f64> {
    let head: [u8; 12] = read_at(file, 0)?;
    if &head[..4] != b"RIFF" || &head[8..] != b"WAVE" {
        return None;
    }
    let mut at = 12;
    let mut per_second = 0;
    while at + 8 <= len {
        let chunk: [u8; 8] = read_at(file, at)?;
        let (size, body) = (u64::from(le32(&chunk[4..])), at + 8);
        match &chunk[..4] {
            b"fmt " => per_second = le32(&read_at::<4>(file, body + 8)?),
            // A streamed WAV doesn't know its size, so it runs to the end.
            b"data" => {
                let left = len - body;
                let bytes = if size == 0 { left } else { size.min(left) };
                return (per_second > 0).then(|| bytes as f64 / f64::from(per_second));
            }
            _ => {}
        }
        at = body + size + (size & 1);
    }
    None
}

fn mp3(file: &mut File, len: u64) -> Option<f64> {
    let tag: [u8; 10] = read_at(file, 0)?;
    let start = if &tag[..3] == b"ID3" {
        10 + tag[6..]
            .iter()
            .fold(0u64, |n, b| n << 7 | u64::from(b & 0x7f))
    } else {
        0
    };
    let head = read_up_to(file, start, HEAD)?;
    let (at, frame) = (0..head.len().saturating_sub(4))
        .find_map(|i| Frame::read(&head[i..i + 4]).map(|frame| (i, frame)))?;
    let info = at + 4 + frame.side;
    let counted = head.get(info..info + 12).filter(|b| {
        (&b[..4] == b"Xing" || &b[..4] == b"Info") && b[7] & 1 == 1
    });
    if let Some(info) = counted {
        return Some(f64::from(be32(&info[8..])) * frame.samples / frame.rate);
    }
    Some((len - start - at as u64) as f64 * 8.0 / frame.bits)
}

/// What an MP3 frame's four bytes say.
struct Frame {
    rate: f64,
    bits: f64,
    samples: f64,
    /// Bytes between the header and where an encoder leaves its frame count.
    side: usize,
}

impl Frame {
    fn read(b: &[u8]) -> Option<Self> {
        const V1: [u32; 14] = [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
        const V2: [u32; 14] = [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
        const RATES: [f64; 3] = [44_100.0, 48_000.0, 32_000.0];
        let layer3 = b[1] & 0x06 == 0x02;
        if b[0] != 0xff || b[1] & 0xe0 != 0xe0 || !layer3 {
            return None;
        }
        let (first, slower) = match b[1] >> 3 & 3 {
            3 => (true, 1.0),
            2 => (false, 2.0),
            0 => (false, 4.0),
            _ => return None,
        };
        let bitrate = usize::from(b[2] >> 4).checked_sub(1)?;
        let bits = *(if first { V1 } else { V2 }).get(bitrate)?;
        let rate = RATES.get(usize::from(b[2] >> 2 & 3))? / slower;
        let mono = b[3] >> 6 == 3;
        Some(Self {
            rate,
            bits: f64::from(bits) * 1000.0,
            samples: if first { 1152.0 } else { 576.0 },
            side: match (first, mono) {
                (true, false) => 32,
                (true, true) | (false, false) => 17,
                (false, true) => 9,
            },
        })
    }
}

fn flac(file: &mut File) -> Option<f64> {
    let b: [u8; 26] = read_at(file, 0)?;
    if &b[..4] != b"fLaC" || b[4] & 0x7f != 0 {
        return None;
    }
    let packed = u64::from_be_bytes(b[18..26].try_into().ok()?);
    let (rate, samples) = (packed >> 44, packed & 0xf_ffff_ffff);
    (rate > 0).then(|| samples as f64 / rate as f64)
}

fn opus(file: &mut File, len: u64) -> Option<f64> {
    let head = read_up_to(file, 0, 64)?;
    let named = head.windows(8).position(|w| w == b"OpusHead")?;
    let skip = head.get(named + 10..named + 12)?;
    let skip = u64::from(u16::from_le_bytes([skip[0], skip[1]]));
    let tail = read_up_to(file, len.saturating_sub(OGG_TAIL), OGG_TAIL as usize)?;
    let last = tail.windows(4).rposition(|w| w == b"OggS")?;
    let samples = u64::from_le_bytes(tail.get(last + 6..last + 14)?.try_into().ok()?);
    Some(samples.checked_sub(skip)? as f64 / 48_000.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn length_of(name: &str, bytes: &[u8]) -> Option<f64> {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(name);
        std::fs::write(&path, bytes).unwrap();
        seconds(&path)
    }

    fn wav(size: u32, data: usize) -> Vec<u8> {
        let mut b = b"RIFF\0\0\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0".to_vec();
        b.extend(24_000u32.to_le_bytes());
        b.extend(48_000u32.to_le_bytes());
        b.extend([2, 0, 16, 0]);
        b.extend(b"data");
        b.extend(size.to_le_bytes());
        b.resize(b.len() + data, 0);
        b
    }

    #[test]
    fn a_wav_says_its_size_or_runs_to_its_end() {
        assert_eq!(length_of("a.wav", &wav(96_000, 96_000)), Some(2.0));
        assert_eq!(length_of("a.wav", &wav(u32::MAX, 48_000)), Some(1.0));
        assert_eq!(length_of("a.wav", &wav(0, 48_000)), Some(1.0));
        assert_eq!(length_of("a.wav", b"not a wav, not at all"), None);
    }

    #[test]
    fn an_mp3_goes_by_its_bitrate_or_its_frame_count() {
        // MPEG-2 layer III, 64 kbit/s at 24 kHz, mono, after a 5-byte tag.
        let frame = [0xff, 0xf3, 0x84, 0xc0];
        let mut plain = b"ID3\x04\0\0\0\0\0\x05.....".to_vec();
        plain.extend(frame);
        plain.resize(15 + 16_000, 0);
        assert_eq!(length_of("a.mp3", &plain), Some(2.0));

        let mut counted = frame.to_vec();
        counted.extend([0; 9]);
        counted.extend(b"Info\0\0\0\x01");
        counted.extend(125u32.to_be_bytes());
        assert_eq!(length_of("a.mp3", &counted), Some(3.0));
    }

    #[test]
    fn a_flac_and_an_opus_count_their_samples() {
        let mut flac = b"fLaC\x80\0\0\x22".to_vec();
        flac.extend([0; 10]);
        flac.extend((24_000u64 << 44 | 60_000).to_be_bytes());
        assert_eq!(length_of("a.flac", &flac), Some(2.5));

        let page = |samples: u64, body: &[u8]| {
            let mut b = b"OggS\0\0".to_vec();
            b.extend(samples.to_le_bytes());
            b.extend([0; 13]);
            b.extend(body);
            b
        };
        let mut opus = page(0, b"OpusHead\x01\x01\x38\x01");
        opus.extend(page(48_312, b"sound"));
        opus.extend(page(144_312, b"sound"));
        assert_eq!(length_of("a.opus", &opus), Some(3.0));
    }

    #[test]
    fn a_kind_that_doesnt_say_has_no_length() {
        assert_eq!(length_of("a.aac", b"\xff\xf1 sound"), None);
    }
}
