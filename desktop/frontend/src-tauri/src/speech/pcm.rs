// Speech as 16-bit samples: read from the WAV or raw PCM a voice sends back,
// joined across pieces, sped up without changing pitch, and written out again.

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Pcm {
    pub samples: Vec<i16>,
    pub rate: u32,
}

impl Pcm {
    pub(crate) fn append(&mut self, more: Pcm) {
        if self.samples.is_empty() {
            self.rate = more.rate;
        }
        self.samples.extend(more.samples);
    }
}

/// Little-endian 16-bit samples, as OpenAI's `pcm` and Gemini's L16 send them.
pub(crate) fn from_le(bytes: &[u8], rate: u32) -> Pcm {
    let samples = bytes
        .chunks_exact(2)
        .map(|b| i16::from_le_bytes([b[0], b[1]]))
        .collect();
    Pcm { samples, rate }
}

fn u16_at(b: &[u8], i: usize) -> Option<u16> {
    Some(u16::from_le_bytes(b.get(i..i + 2)?.try_into().ok()?))
}

fn u32_at(b: &[u8], i: usize) -> Option<u32> {
    Some(u32::from_le_bytes(b.get(i..i + 4)?.try_into().ok()?))
}

/// The samples in a 16-bit PCM WAV, mixed down to one channel. A streamed
/// WAV's data size is unknown, so data runs to the end of the file.
pub(crate) fn parse_wav(bytes: &[u8]) -> Result<Pcm, String> {
    const BAD: &str = "the voice sent audio lpm can't read";
    if bytes.get(0..4) != Some(b"RIFF") || bytes.get(8..12) != Some(b"WAVE") {
        return Err(BAD.into());
    }
    let mut at = 12;
    let mut format: Option<(u16, u16, u32)> = None;
    while at + 8 <= bytes.len() {
        let id = &bytes[at..at + 4];
        let size = u32_at(bytes, at + 4).ok_or(BAD)? as usize;
        let body = at + 8;
        if id == b"fmt " {
            let channels = u16_at(bytes, body + 2).ok_or(BAD)?;
            let rate = u32_at(bytes, body + 4).ok_or(BAD)?;
            let bits = u16_at(bytes, body + 14).ok_or(BAD)?;
            format = Some((channels.max(1), bits, rate));
        } else if id == b"data" {
            let (channels, bits, rate) = format.ok_or(BAD)?;
            if bits != 16 {
                return Err(format!("the voice sent {bits}-bit audio; lpm reads 16-bit"));
            }
            let end = body.saturating_add(size).min(bytes.len());
            let end = if size == 0 || size == u32::MAX as usize {
                bytes.len()
            } else {
                end
            };
            let raw = from_le(&bytes[body..end], rate);
            return Ok(Pcm {
                samples: mono(raw.samples, channels as usize),
                rate,
            });
        }
        at = body + size + (size & 1);
    }
    Err(BAD.into())
}

/// At half the rate, each pair of samples becoming their average.
pub(crate) fn halved(pcm: &Pcm) -> Pcm {
    Pcm {
        samples: pcm
            .samples
            .chunks(2)
            .map(|pair| {
                (pair.iter().map(|s| i32::from(*s)).sum::<i32>() / pair.len() as i32) as i16
            })
            .collect(),
        rate: pcm.rate / 2,
    }
}

fn mono(samples: Vec<i16>, channels: usize) -> Vec<i16> {
    if channels <= 1 {
        return samples;
    }
    samples
        .chunks(channels)
        .map(|frame| (frame.iter().map(|&s| s as i32).sum::<i32>() / frame.len() as i32) as i16)
        .collect()
}

pub(crate) fn wav(pcm: &Pcm) -> Vec<u8> {
    let data = (pcm.samples.len() * 2) as u32;
    let mut out = Vec::with_capacity(44 + data as usize);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(36 + data).to_le_bytes());
    out.extend_from_slice(b"WAVEfmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&pcm.rate.to_le_bytes());
    out.extend_from_slice(&(pcm.rate * 2).to_le_bytes());
    out.extend_from_slice(&2u16.to_le_bytes());
    out.extend_from_slice(&16u16.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data.to_le_bytes());
    for s in &pcm.samples {
        out.extend_from_slice(&s.to_le_bytes());
    }
    out
}

/// `pcm` played `factor` times as fast at the same pitch (WSOLA): windows of
/// about 30 ms laid half over each other, each read from near where the faster
/// clock puts it, at the offset that best continues the window before.
pub(crate) fn stretch(pcm: &Pcm, factor: f64) -> Pcm {
    let frame = ((pcm.rate as usize * 30 / 1000).max(64)) & !1;
    let hop = frame / 2;
    let tolerance = hop / 2;
    if (factor - 1.0).abs() < 0.01 || pcm.samples.len() < frame * 4 || factor <= 0.0 {
        return Pcm {
            samples: pcm.samples.clone(),
            rate: pcm.rate,
        };
    }
    let input: Vec<f32> = pcm.samples.iter().map(|&s| s as f32).collect();
    let window: Vec<f32> = (0..frame)
        .map(|i| 0.5 - 0.5 * (std::f32::consts::TAU * i as f32 / frame as f32).cos())
        .collect();
    let want = (input.len() as f64 / factor) as usize;
    let mut out = vec![0f32; want + frame];
    let mut weight = vec![0f32; want + frame];
    let mut last: Option<usize> = None;
    let mut written = 0;
    let mut place = 0;
    while place < want {
        let nominal = (place as f64 * factor) as usize;
        let start = match last {
            None => nominal,
            Some(prev) => {
                let follow = prev + hop;
                if follow + hop > input.len() {
                    break;
                }
                best_start(&input, follow, nominal, tolerance, hop, frame)
            }
        };
        if start + frame > input.len() {
            break;
        }
        for i in 0..frame {
            out[place + i] += input[start + i] * window[i];
            weight[place + i] += window[i];
        }
        written = place + frame;
        last = Some(start);
        place += hop;
    }
    let len = want.min(written);
    let samples = out[..len]
        .iter()
        .zip(&weight[..len])
        .map(|(&s, &w)| {
            let v = if w > 1e-3 { s / w } else { 0.0 };
            v.round().clamp(i16::MIN as f32, i16::MAX as f32) as i16
        })
        .collect();
    Pcm {
        samples,
        rate: pcm.rate,
    }
}

// The start near `nominal` whose first `len` samples best match those at
// `follow`, the natural continuation of the window before.
fn best_start(
    input: &[f32],
    follow: usize,
    nominal: usize,
    tolerance: usize,
    len: usize,
    frame: usize,
) -> usize {
    let lo = nominal.saturating_sub(tolerance);
    let hi = (nominal + tolerance).min(input.len().saturating_sub(frame));
    if lo > hi {
        return nominal;
    }
    let target = &input[follow..follow + len];
    let mut best = (f32::MIN, nominal.clamp(lo, hi));
    for start in lo..=hi {
        let cand = &input[start..start + len];
        let (mut dot, mut energy) = (0f32, 0f32);
        for i in (0..len).step_by(2) {
            dot += target[i] * cand[i];
            energy += cand[i] * cand[i];
        }
        let score = dot / energy.sqrt().max(1.0);
        if score > best.0 {
            best = (score, start);
        }
    }
    best.1
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone(seconds: f64, rate: u32) -> Pcm {
        let n = (seconds * rate as f64) as usize;
        let samples = (0..n)
            .map(|i| {
                ((i as f64 / rate as f64 * 220.0 * std::f64::consts::TAU).sin() * 8000.0) as i16
            })
            .collect();
        Pcm { samples, rate }
    }

    #[test]
    fn a_wav_round_trips() {
        let pcm = Pcm {
            samples: vec![0, 1, -1, i16::MAX, i16::MIN],
            rate: 24000,
        };
        assert_eq!(parse_wav(&wav(&pcm)).unwrap(), pcm);
    }

    #[test]
    fn stereo_mixes_down_and_a_streamed_size_reads_to_the_end() {
        let mut bytes = wav(&Pcm {
            samples: vec![10, 20, 30, 40],
            rate: 16000,
        });
        bytes[22] = 2;
        bytes[40..44].copy_from_slice(&u32::MAX.to_le_bytes());
        let pcm = parse_wav(&bytes).unwrap();
        assert_eq!(pcm.samples, vec![15, 35]);
        assert_eq!(pcm.rate, 16000);
    }

    #[test]
    fn not_a_wav_is_an_error() {
        assert!(parse_wav(b"ID3 not a wav at all").is_err());
        assert!(parse_wav(b"").is_err());
    }

    #[test]
    fn stretching_changes_the_length_by_the_factor() {
        let pcm = tone(2.0, 24000);
        let fast = stretch(&pcm, 2.0);
        let slow = stretch(&pcm, 0.5);
        let ratio = |p: &Pcm| p.samples.len() as f64 / pcm.samples.len() as f64;
        assert!((ratio(&fast) - 0.5).abs() < 0.03, "{}", ratio(&fast));
        assert!((ratio(&slow) - 2.0).abs() < 0.05, "{}", ratio(&slow));
        assert_eq!(stretch(&pcm, 1.0), pcm);
    }

    #[test]
    fn stretching_keeps_the_loudness() {
        let pcm = tone(1.0, 24000);
        let rms = |p: &Pcm| {
            let mid = &p.samples[p.samples.len() / 4..p.samples.len() * 3 / 4];
            (mid.iter().map(|&s| (s as f64).powi(2)).sum::<f64>() / mid.len() as f64).sqrt()
        };
        let fast = stretch(&pcm, 1.5);
        assert!((rms(&fast) / rms(&pcm) - 1.0).abs() < 0.1);
    }
}
