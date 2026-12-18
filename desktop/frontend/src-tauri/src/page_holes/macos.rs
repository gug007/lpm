//! Every page sits in one view over the app's own webview, as large as the
//! window's content. The holes are a mask on that view's layer, and its hit test
//! passes the pointer to the app underneath. The pages are WebKit's own views,
//! whose hit testing can't be overridden from outside.
use std::cell::RefCell;

use crate::rt::Webview;
use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use objc2::{define_class, msg_send, DefinedClass, MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{NSAutoresizingMaskOptions, NSView};
use objc2_core_graphics::CGMutablePath;
use objc2_foundation::{NSPoint, NSRect, NSSize};
use objc2_quartz_core::{kCAFillRuleEvenOdd, CALayer, CAShapeLayer, CATransaction};

use super::{now, Cut, Hole};

define_class!(
    #[unsafe(super(NSView))]
    #[thread_kind = MainThreadOnly]
    #[name = "LpmPageHost"]
    #[ivars = RefCell<Cut>]
    struct PageHost;

    impl PageHost {
        #[unsafe(method_id(hitTest:))]
        fn hit_test(&self, point: NSPoint) -> Option<Retained<NSView>> {
            self.hit(point)
        }

        #[unsafe(method(setFrameSize:))]
        fn set_frame_size(&self, size: NSSize) {
            let _: () = unsafe { msg_send![super(self), setFrameSize: size] };
            self.draw();
        }
    }
);

impl PageHost {
    fn new(mtm: MainThreadMarker, frame: NSRect) -> Retained<Self> {
        let this = Self::alloc(mtm).set_ivars(RefCell::new(Cut::NONE));
        let host: Retained<Self> = unsafe { msg_send![super(this), initWithFrame: frame] };
        host.setAutoresizingMask(
            NSAutoresizingMaskOptions::ViewWidthSizable
                | NSAutoresizingMaskOptions::ViewHeightSizable,
        );
        host.setWantsLayer(true);
        host
    }

    /// The page at `point`, or nothing where the app underneath takes it.
    fn hit(&self, point: NSPoint) -> Option<Retained<NSView>> {
        let parent = unsafe { self.superview() };
        let at = self.convertPoint_fromView(point, parent.as_deref());
        let y = self.bounds().size.height - at.y;
        let open = {
            let cut = self.ivars().borrow();
            cut.through || cut.holes.iter().any(|h| h.contains(at.x, y))
        };
        if open {
            return None;
        }
        let hit: Option<Retained<NSView>> = unsafe { msg_send![super(self), hitTest: point] };
        hit.filter(|view| !std::ptr::eq::<NSView>(&**view, &**self))
    }

    fn cut(&self, cut: Cut) {
        if *self.ivars().borrow() == cut {
            return;
        }
        *self.ivars().borrow_mut() = cut;
        self.draw();
    }

    fn draw(&self) {
        let Some(layer) = self.layer() else {
            return;
        };
        let cut = self.ivars().borrow();
        CATransaction::begin();
        CATransaction::setDisableActions(true);
        let mut mask: Option<Retained<CAShapeLayer>> = None;
        for holes in apart(&cut.holes) {
            let next = self.mask(&layer, &holes);
            unsafe { next.setMask(mask.as_deref().map(|m| &**m)) };
            mask = Some(next);
        }
        unsafe { layer.setMask(mask.as_deref().map(|m| &**m)) };
        self.setAlphaValue(1.0 - cut.dim.clamp(0.0, 1.0));
        CATransaction::commit();
    }

    fn mask(&self, layer: &CALayer, holes: &[Hole]) -> Retained<CAShapeLayer> {
        let bounds = self.bounds();
        let from_top = layer.contentsAreFlipped();
        let path = CGMutablePath::new();
        let identity = std::ptr::null();
        unsafe { CGMutablePath::add_rect(Some(&path), identity, bounds) };
        for hole in holes {
            let y = if from_top {
                hole.y
            } else {
                bounds.size.height - hole.y - hole.height
            };
            let rect = NSRect::new(
                NSPoint::new(hole.x, y),
                NSSize::new(hole.width, hole.height),
            );
            let radius = hole.corner();
            unsafe {
                CGMutablePath::add_rounded_rect(Some(&path), identity, rect, radius, radius);
            }
        }
        let mask = CAShapeLayer::new();
        mask.setFrame(bounds);
        mask.setFillRule(unsafe { kCAFillRuleEvenOdd });
        mask.setPath(Some(&path));
        mask
    }
}

/// The holes in groups that don't overlap. Even-odd filling would cover the
/// part two holes share, so each group gets a mask of its own, one masking the
/// next.
fn apart(holes: &[Hole]) -> Vec<Vec<Hole>> {
    let mut groups: Vec<Vec<Hole>> = Vec::new();
    for hole in holes {
        match groups
            .iter_mut()
            .find(|group| !group.iter().any(|other| other.overlaps(hole)))
        {
            Some(group) => group.push(*hole),
            None => groups.push(vec![*hole]),
        }
    }
    groups
}

impl Hole {
    fn overlaps(&self, other: &Hole) -> bool {
        self.x < other.x + other.width
            && other.x < self.x + self.width
            && self.y < other.y + other.height
            && other.y < self.y + self.height
    }

    fn contains(&self, x: f64, y: f64) -> bool {
        x >= self.x && x < self.x + self.width && y >= self.y && y < self.y + self.height
    }

    /// A path can't round a corner past half the box.
    fn corner(&self) -> f64 {
        self.radius
            .min(self.width / 2.0)
            .min(self.height / 2.0)
            .max(0.0)
    }
}

/// Runs `then` on the main thread with the page's view.
fn with_view(page: &Webview, then: impl FnOnce(MainThreadMarker, &NSView) + Send + 'static) {
    let _ = page.with_webview(move |pv| {
        let (Some(mtm), view) = (MainThreadMarker::new(), pv.inner().cast::<NSView>()) else {
            return;
        };
        if let Some(view) = unsafe { view.as_ref() } {
            then(mtm, view);
        }
    });
}

fn host_of(view: &NSView) -> Option<Retained<PageHost>> {
    let parent: Retained<AnyObject> = unsafe { view.superview() }?.into();
    parent.downcast::<PageHost>().ok()
}

/// Moves a new page into the window's host, making it for the first one.
pub(super) fn adopt(page: &Webview) {
    with_view(page, |mtm, view| {
        if host_of(view).is_some() {
            return;
        }
        let Some(parent) = (unsafe { view.superview() }) else {
            return;
        };
        let open = parent
            .subviews()
            .into_iter()
            .find_map(|v| Retained::<AnyObject>::from(v).downcast::<PageHost>().ok());
        let host = open.unwrap_or_else(|| {
            let host = PageHost::new(mtm, parent.bounds());
            parent.addSubview(&host);
            host
        });
        host.addSubview(view);
    });
}

pub(super) fn apply(page: &Webview) {
    with_view(page, |_, view| {
        if let Some(host) = host_of(view) {
            host.cut(now());
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hole(x: f64, width: f64) -> Hole {
        Hole {
            x,
            y: 0.0,
            width,
            height: 20.0,
            radius: 4.0,
        }
    }

    #[test]
    fn holes_that_overlap_get_masks_of_their_own() {
        let (menu, submenu, toast) = (hole(0.0, 100.0), hole(90.0, 100.0), hole(300.0, 50.0));
        assert_eq!(
            apart(&[menu, submenu, toast]),
            vec![vec![menu, toast], vec![submenu]]
        );
        assert!(apart(&[]).is_empty());
    }

    #[test]
    fn a_corner_is_never_rounder_than_the_box() {
        let pill = Hole {
            radius: 9999.0,
            ..hole(0.0, 100.0)
        };
        assert_eq!(pill.corner(), 10.0);
        assert!(pill.contains(99.0, 19.0));
        assert!(!pill.contains(100.0, 5.0));
    }
}
