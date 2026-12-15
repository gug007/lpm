//! Where a hole falls in a page's own window, in device pixels.
use super::Hole;

#[derive(Debug, PartialEq)]
pub(super) struct Corners {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
    /// The width of the ellipse that rounds each corner.
    pub round: i32,
}

/// `origin` is the page's top left in the window. The hole is rounded inward,
/// so no line of what's under the page shows beside the popup.
pub(super) fn corners(
    hole: &Hole,
    scale: f64,
    origin: (i32, i32),
    size: (i32, i32),
) -> Option<Corners> {
    let left = (hole.x * scale).ceil() as i32 - origin.0;
    let top = (hole.y * scale).ceil() as i32 - origin.1;
    let right = ((hole.x + hole.width) * scale).floor() as i32 - origin.0;
    let bottom = ((hole.y + hole.height) * scale).floor() as i32 - origin.1;
    let round = (hole.radius.max(0.0) * 2.0 * scale).round() as i32;
    let over = right > 0 && bottom > 0 && left < size.0 && top < size.1;
    (over && right > left && bottom > top).then_some(Corners {
        left,
        top,
        right,
        bottom,
        round,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hole(x: f64, y: f64, width: f64, height: f64) -> Hole {
        Hole {
            x,
            y,
            width,
            height,
            radius: 8.0,
        }
    }

    #[test]
    fn a_hole_is_measured_from_the_page_and_rounded_inward() {
        let at = corners(&hole(100.3, 50.2, 200.0, 80.0), 1.5, (30, 60), (1200, 900));
        assert_eq!(
            at,
            Some(Corners {
                left: 121,
                top: 16,
                right: 420,
                bottom: 135,
                round: 24,
            })
        );
    }

    #[test]
    fn a_popup_beside_the_page_cuts_nothing() {
        let page = ((300, 100), (800, 600));
        assert!(corners(&hole(0.0, 0.0, 290.0, 90.0), 1.0, page.0, page.1).is_none());
        assert!(corners(&hole(1100.0, 200.0, 50.0, 50.0), 1.0, page.0, page.1).is_none());
        assert!(corners(&hole(280.0, 90.0, 60.0, 60.0), 1.0, page.0, page.1).is_some());
    }
}
