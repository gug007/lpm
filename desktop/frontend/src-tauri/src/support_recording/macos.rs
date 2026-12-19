//! ScreenCaptureKit's own recording of lpm's window (macOS 15+), clicks
//! circled. An app records its own windows without the Screen Recording
//! permission, and stops when the user says, which `screencapture -v` can't.
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use block2::{DynBlock, RcBlock};
use objc2::rc::Retained;
use objc2::runtime::{AnyClass, NSObject, NSObjectProtocol, ProtocolObject};
use objc2::{define_class, msg_send, AllocAnyThread, DefinedClass};
use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep};
use objc2_core_graphics::CGImage;
use objc2_foundation::{NSDictionary, NSError, NSString, NSURL};
use objc2_screen_capture_kit::{
    SCContentFilter, SCRecordingOutput, SCRecordingOutputConfiguration, SCRecordingOutputDelegate,
    SCScreenshotManager, SCShareableContent, SCStream, SCStreamConfiguration,
};

use crate::rt::AppHandle;
use crate::support_attach::discard;

const WAIT: Duration = Duration::from_secs(10);
/// Past the app's own limit, a recording whose stop never comes is ended.
const GRACE: Duration = Duration::from_secs(15);

type Done = Result<(), String>;

pub(super) fn available() -> bool {
    AnyClass::get(c"SCRecordingOutput").is_some()
}

fn described(error: *mut NSError) -> Done {
    match unsafe { error.as_ref() } {
        Some(error) => Err(error.localizedDescription().to_string()),
        None => Ok(()),
    }
}

define_class!(
    #[unsafe(super(NSObject))]
    #[name = "LpmSupportRecordingEnd"]
    #[ivars = Mutex<Option<Sender<Done>>>]
    struct Ended;

    unsafe impl NSObjectProtocol for Ended {}

    unsafe impl SCRecordingOutputDelegate for Ended {
        #[unsafe(method(recordingOutputDidFinishRecording:))]
        fn did_finish(&self, _output: &SCRecordingOutput) {
            self.send(Ok(()));
        }

        #[unsafe(method(recordingOutput:didFailWithError:))]
        fn did_fail(&self, _output: &SCRecordingOutput, error: &NSError) {
            self.send(Err(error.localizedDescription().to_string()));
        }
    }
);

impl Ended {
    fn new(tx: Sender<Done>) -> Retained<Self> {
        let this = Self::alloc().set_ivars(Mutex::new(Some(tx)));
        unsafe { msg_send![super(this), init] }
    }

    fn send(&self, done: Done) {
        if let Some(tx) = self.ivars().lock().ok().and_then(|mut tx| tx.take()) {
            let _ = tx.send(done);
        }
    }
}

pub(super) struct Recording {
    stream: Retained<SCStream>,
    filter: Retained<SCContentFilter>,
    pictures: Retained<SCStreamConfiguration>,
    _output: Retained<SCRecordingOutput>,
    _ended: Retained<Ended>,
    finished: Receiver<Done>,
}

// ScreenCaptureKit's objects answer from any thread.
unsafe impl Send for Recording {}

fn answered<T>(rx: Receiver<Result<T, String>>) -> Result<T, String> {
    rx.recv_timeout(WAIT)
        .unwrap_or_else(|_| Err("macOS didn't answer the recording.".into()))
}

/// Waits for a call whose completion handler gets an error or none.
fn completed(call: impl FnOnce(&DynBlock<dyn Fn(*mut NSError)>)) -> Done {
    let (tx, rx) = mpsc::channel();
    let done = RcBlock::new(move |error: *mut NSError| {
        let _ = tx.send(described(error));
    });
    call(&done);
    answered(rx)
}

/// The CGWindowID of lpm's main window, asked on the main thread as AppKit wants.
fn window_number(app: &AppHandle) -> Result<u32, String> {
    use tauri::Manager;
    let window = app.get_window("main").ok_or("lpm's window isn't open.")?;
    let (tx, rx) = mpsc::channel();
    app.run_on_main_thread(move || {
        let number = window.ns_window().ok().map(|ns| {
            let ns = unsafe { &*ns.cast::<NSObject>() };
            let n: isize = unsafe { msg_send![ns, windowNumber] };
            n as u32
        });
        let _ = tx.send(number);
    })
    .map_err(|e| e.to_string())?;
    rx.recv_timeout(WAIT)
        .ok()
        .flatten()
        .ok_or_else(|| "lpm's window isn't open.".into())
}

fn own_windows() -> Result<Retained<SCShareableContent>, String> {
    let (tx, rx) = mpsc::channel();
    let done = RcBlock::new(
        move |content: *mut SCShareableContent, error: *mut NSError| {
            let found = unsafe { Retained::retain(content) }
                .ok_or(())
                .or_else(|()| {
                    described(error)?;
                    Err("macOS found no lpm window to record.".to_string())
                });
            let _ = tx.send(found);
        },
    );
    unsafe { SCShareableContent::getCurrentProcessShareableContentWithCompletionHandler(&done) };
    answered(rx)
}

/// The window at `scale` pixels to a point, the cursor and its clicks shown.
fn sized(filter: &SCContentFilter, scale: f64) -> Retained<SCStreamConfiguration> {
    let config = unsafe { SCStreamConfiguration::new() };
    unsafe {
        let size = filter.contentRect().size;
        config.setWidth((size.width * scale).round() as usize);
        config.setHeight((size.height * scale).round() as usize);
        config.setShowsCursor(true);
        config.setShowMouseClicks(true);
    }
    config
}

fn start(app: &AppHandle, file: &Path) -> Result<Recording, String> {
    let number = window_number(app)?;
    let content = own_windows()?;
    let windows = unsafe { content.windows() };
    let window = (0..windows.count())
        .map(|i| windows.objectAtIndex(i))
        .find(|w| unsafe { w.windowID() } == number)
        .ok_or("lpm's window isn't on screen to record.")?;
    let filter = unsafe {
        SCContentFilter::initWithDesktopIndependentWindow(SCContentFilter::alloc(), &window)
    };
    let config = sized(&filter, f64::from(unsafe { filter.pointPixelScale() }));
    let settings = unsafe { SCRecordingOutputConfiguration::new() };
    let url = NSURL::fileURLWithPath(&NSString::from_str(&file.to_string_lossy()));
    unsafe { settings.setOutputURL(&url) };
    let (tx, finished) = mpsc::channel();
    let ended = Ended::new(tx);
    let output = unsafe {
        SCRecordingOutput::initWithConfiguration_delegate(
            SCRecordingOutput::alloc(),
            &settings,
            ProtocolObject::from_ref(&*ended),
        )
    };
    let stream = unsafe {
        SCStream::initWithFilter_configuration_delegate(SCStream::alloc(), &filter, &config, None)
    };
    unsafe { stream.addRecordingOutput_error(&output) }
        .map_err(|e| e.localizedDescription().to_string())?;
    completed(|done| unsafe { stream.startCaptureWithCompletionHandler(Some(done)) })?;
    Ok(Recording {
        stream,
        pictures: sized(&filter, 1.0),
        filter,
        _output: output,
        _ended: ended,
        finished,
    })
}

impl Recording {
    /// Ends it once the video is written.
    fn stop(self) -> Done {
        completed(|done| unsafe { self.stream.stopCaptureWithCompletionHandler(Some(done)) })?;
        self.finished
            .recv_timeout(WAIT)
            .unwrap_or_else(|_| Err("macOS didn't finish the recording.".into()))
    }

    /// The window as it is now, as a PNG a point to a pixel: an agent shrinks
    /// a bigger picture before reading it.
    fn frame(&self) -> Result<Vec<u8>, String> {
        let (tx, rx) = mpsc::channel();
        let done = RcBlock::new(move |image: *mut CGImage, error: *mut NSError| {
            let png = match unsafe { image.as_ref() } {
                Some(image) => png(image),
                None => described(error).and(Err("macOS took no picture.".into())),
            };
            let _ = tx.send(png);
        });
        unsafe {
            SCScreenshotManager::captureImageWithFilter_configuration_completionHandler(
                &self.filter,
                &self.pictures,
                Some(&done),
            )
        };
        answered(rx)
    }
}

fn png(image: &CGImage) -> Result<Vec<u8>, String> {
    objc2::rc::autoreleasepool(|_| {
        let rep = NSBitmapImageRep::initWithCGImage(NSBitmapImageRep::alloc(), image);
        unsafe {
            rep.representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::new())
        }
        .map(|data| data.to_vec())
        .ok_or_else(|| "macOS couldn't save the picture.".into())
    })
}

struct Taking {
    recording: Recording,
    video: PathBuf,
    frames: usize,
}

static TAKING: Mutex<Option<Taking>> = Mutex::new(None);

fn taking() -> MutexGuard<'static, Option<Taking>> {
    TAKING.lock().unwrap_or_else(|e| e.into_inner())
}

/// Starts recording lpm's window for at most `limit`.
pub(super) fn begin(app: &AppHandle, limit: Duration) -> Done {
    let mut slot = taking();
    if slot.is_some() {
        return Err("lpm is already recording.".into());
    }
    let video = crate::support_attach::attachment_path("recording.mp4")?;
    let recording = start(app, &video).inspect_err(|_| discard(&video))?;
    *slot = Some(Taking {
        recording,
        video: video.clone(),
        frames: 0,
    });
    std::thread::spawn(move || {
        std::thread::sleep(limit + GRACE);
        let left = taking().take_if(|t| t.video == video);
        if let Some(t) = left {
            let _ = t.recording.stop();
        }
    });
    Ok(())
}

pub(super) fn frame() -> Result<String, String> {
    let mut slot = taking();
    let taking = slot.as_mut().ok_or("lpm isn't recording.")?;
    let path = taking
        .video
        .with_file_name(format!("frame-{:02}.png", taking.frames));
    std::fs::write(&path, taking.recording.frame()?).map_err(|e| e.to_string())?;
    taking.frames += 1;
    Ok(path.to_string_lossy().into_owned())
}

pub(super) fn end() -> Result<String, String> {
    let taking = taking().take().ok_or("lpm isn't recording.")?;
    taking.recording.stop()?;
    Ok(taking.video.to_string_lossy().into_owned())
}
