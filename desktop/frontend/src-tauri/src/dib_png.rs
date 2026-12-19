// A clipboard bitmap (CF_DIB: a BITMAPINFOHEADER, then rows of pixels) as a
// PNG, the picture format every agent reads. Written with flate2, which lpm
// already has, rather than a whole image crate.
use std::io::Write;

use flate2::write::ZlibEncoder;
use flate2::{Compression, Crc};

const BI_RGB: u32 = 0;
const BI_BITFIELDS: u32 = 3;

fn u16_at(b: &[u8], at: usize) -> Option<u16> {
    Some(u16::from_le_bytes(b.get(at..at + 2)?.try_into().ok()?))
}

fn u32_at(b: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_le_bytes(b.get(at..at + 4)?.try_into().ok()?))
}

/// A bitmap's pixels as they sit in memory.
struct Pixels<'a> {
    width: usize,
    height: usize,
    bottom_up: bool,
    size: usize,
    stride: usize,
    data: &'a [u8],
}

impl Pixels<'_> {
    /// Row `y` from the top as RGB, led by PNG's "no filter" byte.
    fn row_into(&self, y: usize, out: &mut Vec<u8>) {
        let at = if self.bottom_up {
            self.height - 1 - y
        } else {
            y
        };
        out.clear();
        out.push(0);
        for px in self.data[at * self.stride..][..self.width * self.size].chunks_exact(self.size) {
            out.extend([px[2], px[1], px[0]]);
        }
    }
}

fn pixels(dib: &[u8]) -> Option<Pixels<'_>> {
    let header = u32_at(dib, 0)? as usize;
    let width = u32_at(dib, 4)? as i32;
    let height = u32_at(dib, 8)? as i32;
    let bits = u16_at(dib, 14)?;
    let compression = u32_at(dib, 16)?;
    let palette = u32_at(dib, 32)? as usize;
    if width <= 0 || height == 0 || !matches!(bits, 24 | 32) {
        return None;
    }
    let masks = if compression == BI_BITFIELDS && header == 40 {
        12
    } else {
        0
    };
    if compression != BI_RGB && compression != BI_BITFIELDS {
        return None;
    }
    let (w, h) = (width as usize, height.unsigned_abs() as usize);
    let stride = (w * usize::from(bits)).div_ceil(32) * 4;
    let start = header + masks + palette * 4;
    Some(Pixels {
        width: w,
        height: h,
        bottom_up: height > 0,
        size: usize::from(bits / 8),
        stride,
        data: dib.get(start..start + stride * h)?,
    })
}

fn chunk(png: &mut Vec<u8>, kind: &[u8; 4], data: &[u8]) {
    let mut crc = Crc::new();
    crc.update(kind);
    crc.update(data);
    png.extend((data.len() as u32).to_be_bytes());
    png.extend(kind);
    png.extend(data);
    png.extend(crc.sum().to_be_bytes());
}

pub(crate) fn png_from_dib(dib: &[u8]) -> Result<Vec<u8>, String> {
    let image = pixels(dib).ok_or("The screenshot isn't a picture lpm can read.")?;
    let mut zlib = ZlibEncoder::new(Vec::new(), Compression::default());
    let mut row = Vec::with_capacity(1 + image.width * 3);
    for y in 0..image.height {
        image.row_into(y, &mut row);
        zlib.write_all(&row).map_err(|e| e.to_string())?;
    }
    let pixels = zlib.finish().map_err(|e| e.to_string())?;
    let mut header = Vec::with_capacity(13);
    header.extend((image.width as u32).to_be_bytes());
    header.extend((image.height as u32).to_be_bytes());
    header.extend([8, 2, 0, 0, 0]);
    let mut png = b"\x89PNG\r\n\x1a\n".to_vec();
    chunk(&mut png, b"IHDR", &header);
    chunk(&mut png, b"IDAT", &pixels);
    chunk(&mut png, b"IEND", &[]);
    Ok(png)
}

#[cfg(test)]
mod tests {
    use super::png_from_dib;
    use std::io::Read;

    /// A 2×2 bitmap: red, green on the top row, blue, white below it.
    fn dib(bits: u16, top_down: bool) -> Vec<u8> {
        let mut d = Vec::new();
        d.extend(40u32.to_le_bytes());
        d.extend(2i32.to_le_bytes());
        d.extend((if top_down { -2i32 } else { 2 }).to_le_bytes());
        d.extend(1u16.to_le_bytes());
        d.extend(bits.to_le_bytes());
        d.extend([0u8; 24]);
        let px = |b: u8, g: u8, r: u8| {
            if bits == 32 {
                vec![b, g, r, 0]
            } else {
                vec![b, g, r]
            }
        };
        let row = |a: Vec<u8>, b: Vec<u8>| {
            let mut r = [a, b].concat();
            r.resize(r.len().div_ceil(4) * 4, 0);
            r
        };
        let top = row(px(0, 0, 255), px(0, 255, 0));
        let bottom = row(px(255, 0, 0), px(255, 255, 255));
        if top_down {
            d.extend(top.iter().chain(&bottom));
        } else {
            d.extend(bottom.iter().chain(&top));
        }
        d
    }

    fn pixels(png: &[u8]) -> (Vec<u8>, Vec<u8>) {
        assert_eq!(&png[..8], b"\x89PNG\r\n\x1a\n");
        let ihdr = png[16..29].to_vec();
        let len = u32::from_be_bytes(png[33..37].try_into().unwrap()) as usize;
        assert_eq!(&png[37..41], b"IDAT");
        let mut raw = Vec::new();
        flate2::read::ZlibDecoder::new(&png[41..41 + len])
            .read_to_end(&mut raw)
            .unwrap();
        (ihdr, raw)
    }

    #[test]
    fn a_bitmap_becomes_the_same_picture_top_row_first() {
        let expected = [0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 255, 255, 255, 255];
        for (bits, top_down) in [(24, false), (32, false), (32, true)] {
            let (ihdr, raw) = pixels(&png_from_dib(&dib(bits, top_down)).unwrap());
            assert_eq!(ihdr, [0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0]);
            assert_eq!(raw, expected, "{bits} bits, top down {top_down}");
        }
    }

    #[test]
    fn what_isnt_a_whole_bitmap_is_refused() {
        let mut short = dib(24, false);
        short.truncate(50);
        assert!(png_from_dib(&short).is_err());
        let mut paletted = dib(24, false);
        paletted[14] = 8;
        assert!(png_from_dib(&paletted).is_err());
    }
}
