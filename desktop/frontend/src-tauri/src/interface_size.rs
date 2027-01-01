// The interface size: a zoom on every page lpm draws itself (its windows and
// the pages popups show), remembered per computer in settings.json. Browser
// panes show other sites and keep their own size. Every window applies the
// saved size when it starts; a change made in one reaches the others here.
use crate::bounds;
use std::sync::Mutex;
use tauri::{Emitter, LogicalPosition, LogicalSize, Manager, Runtime, Webview};

/// The sizes Settings offers, smallest first.
const SIZES: [f64; 5] = [0.9, 1.0, 1.1, 1.25, 1.5];

/// Past this a page needs more than the smallest window to show all it has, so
/// the smallest window grows with the size.
const ROOMY: f64 = 1.25;

/// Every window learns the size in effect, so its own measurements follow.
const EVENT: &str = "interface-size";

static ZOOM: Mutex<f64> = Mutex::new(1.0);

/// The offered size nearest `size`; anything unreadable is 100%.
fn snap(size: f64) -> f64 {
    if !size.is_finite() {
        return 1.0;
    }
    SIZES
        .iter()
        .copied()
        .min_by(|a, b| (a - size).abs().total_cmp(&(b - size).abs()))
        .unwrap_or(1.0)
}

/// A page lpm drew: a window of its own or a popup's page, never a browser pane.
fn own_page(label: &str) -> bool {
    label == "main"
        || label == crate::quicktermwin::LABEL
        || label.starts_with(crate::detached::LABEL_PREFIX)
        || label.starts_with(crate::popup_view::PREFIX)
}

fn current() -> f64 {
    *ZOOM.lock().unwrap_or_else(|e| e.into_inner())
}

/// A window whose size is the owner's to drag: the quick terminal has its own.
fn resizes(label: &str) -> bool {
    label == "main" || label.starts_with(crate::detached::LABEL_PREFIX)
}

/// Position and size in logical pixels.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Frame {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

/// The smallest window at `zoom`, in which a page has the room it has at 100% in
/// the smallest one. Never more than the screen has (`room`).
fn smallest(zoom: f64, room: (f64, f64)) -> (f64, f64) {
    if zoom <= ROOMY {
        return (bounds::MIN_W, bounds::MIN_H);
    }
    let side = |least: f64, room: f64| (least * zoom).min(room).max(least);
    (side(bounds::MIN_W, room.0), side(bounds::MIN_H, room.1))
}

/// `frame` grown to `least`, and moved only as far as that puts it off `area`.
fn grown(frame: Frame, least: (f64, f64), area: Frame) -> Frame {
    let (w, h) = (frame.w.max(least.0), frame.h.max(least.1));
    let at = |pos: f64, was: f64, now: f64, start: f64, room: f64| {
        if now > was {
            pos.min(start + room - now).max(start)
        } else {
            pos
        }
    };
    Frame {
        x: at(frame.x, frame.w, w, area.x, area.w),
        y: at(frame.y, frame.h, h, area.y, area.h),
        w,
        h,
    }
}

/// Keep `win` no smaller than its page needs at `zoom`.
fn fit_window(win: &crate::rt::Window, zoom: f64) -> tauri::Result<()> {
    let scale = win.scale_factor()?;
    let pos = win.outer_position()?.to_logical::<f64>(scale);
    let size = win.inner_size()?.to_logical::<f64>(scale);
    let outer = win.outer_size()?.to_logical::<f64>(scale);
    let borders = (outer.width - size.width, outer.height - size.height);
    let frame = Frame {
        x: pos.x,
        y: pos.y,
        w: size.width,
        h: size.height,
    };
    let area = win.current_monitor()?.map(|monitor| {
        let area = monitor.work_area();
        let (pos, size) = (
            area.position.to_logical::<f64>(monitor.scale_factor()),
            area.size.to_logical::<f64>(monitor.scale_factor()),
        );
        Frame {
            x: pos.x,
            y: pos.y,
            w: size.width - borders.0,
            h: size.height - borders.1,
        }
    });
    let least = smallest(zoom, area.map_or((f64::MAX, f64::MAX), |a| (a.w, a.h)));
    let to = grown(frame, least, area.unwrap_or(frame));
    let fills = win.is_maximized()? || win.is_fullscreen()?;
    if !fills && (to.w, to.h) != (frame.w, frame.h) {
        win.set_size(LogicalSize::new(to.w, to.h))?;
        if (to.x, to.y) != (frame.x, frame.y) && bounds::positions_supported() {
            win.set_position(LogicalPosition::new(to.x, to.y))?;
        }
    }
    win.set_min_size(Some(LogicalSize::new(least.0, least.1)))
}

/// A popup's page opens at the size the window around it is drawn at.
pub(crate) fn zoom_new<R: Runtime>(webview: &Webview<R>) {
    let zoom = current();
    if zoom != 1.0 {
        let _ = webview.set_zoom(zoom);
    }
}

/// Draw every page lpm owns at `size` and answer with the size applied. A
/// window starting up asks for the size already in effect: only it is drawn.
#[tauri::command(async)]
pub fn set_interface_size(
    app: crate::rt::AppHandle,
    webview: crate::rt::Webview,
    size: f64,
) -> f64 {
    let zoom = snap(size);
    let was = std::mem::replace(&mut *ZOOM.lock().unwrap_or_else(|e| e.into_inner()), zoom);
    let refits = was > ROOMY || zoom > ROOMY;
    if was == zoom {
        let _ = webview.set_zoom(zoom);
        if refits && resizes(webview.label()) {
            let _ = fit_window(&webview.window(), zoom);
        }
        return zoom;
    }
    if refits {
        for (label, window) in app.windows() {
            if resizes(&label) {
                let _ = fit_window(&window, zoom);
            }
        }
    }
    for (label, webview) in app.webviews() {
        if own_page(&label) {
            let _ = webview.set_zoom(zoom);
        }
    }
    let _ = app.emit(EVENT, zoom);
    zoom
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn snaps_to_an_offered_size() {
        assert_eq!(snap(1.0), 1.0);
        assert_eq!(snap(1.12), 1.1);
        assert_eq!(snap(1.2), 1.25);
        assert_eq!(snap(1.4), 1.5);
        assert_eq!(snap(3.0), 1.5);
        assert_eq!(snap(0.5), 0.9);
        assert_eq!(snap(f64::NAN), 1.0);
        assert_eq!(snap(f64::INFINITY), 1.0);
    }

    #[test]
    fn the_smallest_window_grows_past_125_as_far_as_the_screen_goes() {
        let big = (3000.0, 1900.0);
        assert_eq!(smallest(1.0, big), (700.0, 500.0));
        assert_eq!(smallest(1.25, big), (700.0, 500.0));
        assert_eq!(smallest(1.5, big), (1050.0, 750.0));
        assert_eq!(smallest(1.5, (1024.0, 680.0)), (1024.0, 680.0));
        assert_eq!(smallest(1.5, (640.0, 480.0)), (700.0, 500.0));
    }

    #[test]
    fn a_small_window_grows_in_place_and_stays_on_the_screen() {
        let frame = |x, y, w, h| Frame { x, y, w, h };
        let screen = frame(0.0, 25.0, 1440.0, 875.0);
        let least = (1050.0, 750.0);
        assert_eq!(
            grown(frame(100.0, 60.0, 700.0, 500.0), least, screen),
            frame(100.0, 60.0, 1050.0, 750.0)
        );
        assert_eq!(
            grown(frame(700.0, 380.0, 700.0, 500.0), least, screen),
            frame(390.0, 150.0, 1050.0, 750.0)
        );
        let roomy = frame(900.0, 90.0, 1200.0, 800.0);
        assert_eq!(grown(roomy, least, screen), roomy, "left where it is");
    }

    #[test]
    fn zooms_only_pages_lpm_draws() {
        assert!(own_page("main"));
        assert!(own_page("quick-terminal"));
        assert!(own_page("detached-saas-app"));
        assert!(own_page("popup-a1b2"));
        assert!(own_page("popup-tab-a1b2"));
        assert!(!own_page("browser-1"));
        assert!(!own_page("mainly"));
    }
}
