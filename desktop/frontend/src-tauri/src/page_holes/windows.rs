//! Each page has a window of its own (wry's container around WebView2). The
//! holes are cut out of that window's region, which clips the page's picture and
//! its pointer alike. A region can't darken the page, so a dialog's dimming is
//! left to the frontend (see `page_still`).
use std::ptr::null_mut;

use crate::rt::Webview;
use windows_sys::Win32::Foundation::{HWND, POINT, RECT};
use windows_sys::Win32::Graphics::Gdi::{
    CombineRgn, CreateRectRgn, CreateRoundRectRgn, DeleteObject, ScreenToClient, SetWindowRgn,
    HRGN, RGN_DIFF,
};
use windows_sys::Win32::UI::HiDpi::GetDpiForWindow;
use windows_sys::Win32::UI::Input::KeyboardAndMouse::EnableWindow;
use windows_sys::Win32::UI::WindowsAndMessaging::{GetParent, GetWindowRect};

use super::region::corners;
use super::{now, Cut};

pub(super) fn apply(page: &Webview) {
    let _ = page.with_webview(|pv| unsafe {
        let mut window = Default::default();
        if pv.controller().ParentWindow(&mut window).is_ok() && !window.is_invalid() {
            cut(window.0 as HWND, &now());
        }
    });
}

unsafe fn cut(window: HWND, cut: &Cut) {
    let region = region_around(window, cut).unwrap_or(null_mut());
    // The window owns the region from here, unless it was refused.
    if SetWindowRgn(window, region, 1) == 0 && !region.is_null() {
        DeleteObject(region);
    }
    // The pointer skips a disabled child window for the one beneath it, the
    // app's own.
    EnableWindow(window, i32::from(!cut.through));
}

/// The whole window without the holes over it, or none when it has no hole.
unsafe fn region_around(window: HWND, cut: &Cut) -> Option<HRGN> {
    let mut rect = RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    if GetWindowRect(window, &mut rect) == 0 {
        return None;
    }
    let mut origin = POINT {
        x: rect.left,
        y: rect.top,
    };
    if ScreenToClient(GetParent(window), &mut origin) == 0 {
        return None;
    }
    let scale = f64::from(GetDpiForWindow(window).max(96)) / 96.0;
    let size = (rect.right - rect.left, rect.bottom - rect.top);
    let holes: Vec<_> = cut
        .holes
        .iter()
        .filter_map(|hole| corners(hole, scale, (origin.x, origin.y), size))
        .collect();
    if holes.is_empty() {
        return None;
    }
    let region = CreateRectRgn(0, 0, size.0, size.1);
    for at in holes {
        // A rounded region leaves out its last column and row.
        let hole = CreateRoundRectRgn(
            at.left,
            at.top,
            at.right + 1,
            at.bottom + 1,
            at.round,
            at.round,
        );
        CombineRgn(region, region, hole, RGN_DIFF);
        DeleteObject(hole);
    }
    Some(region)
}
