// How long the default output device takes to sound what's played to it, in
// seconds. The webview's audio clock leaves it out — WebKit reports a few
// milliseconds for AirPods that are about 0.17 s behind — so the word marked as
// being read aloud would run ahead of the voice.

#[tauri::command(async)]
pub fn audio_output_latency() -> f64 {
    imp::latency().unwrap_or(0.0)
}

#[cfg(target_os = "macos")]
mod imp {
    use std::ffi::c_void;

    #[repr(C)]
    struct PropertyAddress {
        selector: u32,
        scope: u32,
        element: u32,
    }

    #[link(name = "CoreAudio", kind = "framework")]
    extern "C" {
        fn AudioObjectGetPropertyData(
            object: u32,
            address: *const PropertyAddress,
            qualifier_size: u32,
            qualifier: *const c_void,
            data_size: *mut u32,
            data: *mut c_void,
        ) -> i32;
    }

    const fn code(name: &[u8; 4]) -> u32 {
        u32::from_be_bytes(*name)
    }

    const SYSTEM_OBJECT: u32 = 1;
    const DEFAULT_OUTPUT_DEVICE: u32 = code(b"dOut");
    const SCOPE_GLOBAL: u32 = code(b"glob");
    const SCOPE_OUTPUT: u32 = code(b"outp");
    const LATENCY: u32 = code(b"ltnc");
    const SAFETY_OFFSET: u32 = code(b"saft");
    const SAMPLE_RATE: u32 = code(b"nsrt");
    const STREAMS: u32 = code(b"stm#");

    fn get<T: Copy + Default>(object: u32, selector: u32, scope: u32) -> Option<T> {
        let address = PropertyAddress {
            selector,
            scope,
            element: 0,
        };
        let mut value = T::default();
        let mut size = std::mem::size_of::<T>() as u32;
        // SAFETY: `value` is a plain number or array of numbers `size` bytes long,
        // and CoreAudio writes at most `size` bytes into it.
        let status = unsafe {
            AudioObjectGetPropertyData(
                object,
                &address,
                0,
                std::ptr::null(),
                &mut size,
                (&mut value as *mut T).cast(),
            )
        };
        (status == 0 && size > 0).then_some(value)
    }

    // The device's own latency and safety offset, and its first output stream's.
    pub fn latency() -> Option<f64> {
        let device: u32 = get(SYSTEM_OBJECT, DEFAULT_OUTPUT_DEVICE, SCOPE_GLOBAL)?;
        let rate: f64 = get(device, SAMPLE_RATE, SCOPE_GLOBAL)?;
        if !rate.is_finite() || rate <= 0.0 {
            return None;
        }
        let mut frames = get::<u32>(device, LATENCY, SCOPE_OUTPUT).unwrap_or(0)
            + get::<u32>(device, SAFETY_OFFSET, SCOPE_OUTPUT).unwrap_or(0);
        if let Some(streams) = get::<[u32; 8]>(device, STREAMS, SCOPE_OUTPUT) {
            frames += get::<u32>(streams[0], LATENCY, SCOPE_GLOBAL).unwrap_or(0);
        }
        Some(f64::from(frames) / rate).filter(|s| *s < 2.0)
    }
}

#[cfg(not(target_os = "macos"))]
mod imp {
    pub fn latency() -> Option<f64> {
        None
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn the_delay_is_a_plausible_number_of_seconds() {
        let seconds = super::audio_output_latency();
        assert!((0.0..2.0).contains(&seconds), "{seconds}");
    }
}
