import CoreGraphics
import Foundation

/// A changed picture in one of the reviews, and how to ask the Mac for what it
/// was and what it is.
struct ChangedPicture: Hashable {
    /// Where the change is: not committed yet, an agent's last turn, the branch's own
    /// commits, one commit, or a pull request.
    enum Review: Hashable {
        case working, turn(base: String, head: String), branch, commit(String), pr(Int)
    }

    enum Side: String {
        case old, new
    }

    let project: String
    let path: String
    let status: String
    let oldPath: String?
    let review: Review
    /// What says it changed again: a new one reads it again.
    let stamp: String

    /// nil for a file that isn't a picture.
    init?(project: String, path: String, status: String, oldPath: String?, review: Review, stamp: String = "") {
        guard Self.names(path) else { return nil }
        self.project = project
        self.path = path
        self.status = status
        self.oldPath = oldPath
        self.review = review
        self.stamp = stamp
    }

    private static let extensions: Set<String> = [
        "png", "jpg", "jpeg", "gif", "webp", "bmp", "tif", "tiff", "heic", "heif", "avif", "ico",
    ]

    static func names(_ path: String) -> Bool {
        extensions.contains((path as NSString).pathExtension.lowercased())
    }

    /// The versions a change of this kind has.
    var sides: [Side] {
        switch status {
        case "added", "untracked": [.new]
        case "deleted": [.old]
        default: [.old, .new]
        }
    }

    /// `fileChunk`'s `git`.
    func wire(_ side: Side) -> [String: Any] {
        var o: [String: Any] = ["side": side.rawValue, "status": status]
        if let oldPath { o["oldPath"] = oldPath }
        switch review {
        case .working: o["from"] = "working"
        case .turn(let base, let head):
            o["from"] = "turn"
            o["base"] = base
            o["head"] = head
        case .branch: o["from"] = "branch"
        case .commit(let hash):
            o["from"] = "commit"
            o["commit"] = hash
        case .pr(let number):
            o["from"] = "pr"
            o["number"] = number
        }
        return o
    }

    /// How big two pictures drawn over each other are in `box`: both at one scale,
    /// so a picture that grew looks bigger, and never larger than they are.
    static func layers(_ before: CGSize, _ after: CGSize, in box: CGSize) -> (stage: CGSize, before: CGSize, after: CGSize) {
        let both = CGSize(width: max(before.width, after.width), height: max(before.height, after.height))
        guard both.width > 0, both.height > 0 else { return (.zero, .zero, .zero) }
        let scale = min(1, box.width / both.width, box.height / both.height)
        func fit(_ size: CGSize) -> CGSize { CGSize(width: size.width * scale, height: size.height * scale) }
        return (fit(both), fit(before), fit(after))
    }
}

/// How a changed picture is compared, one choice for every review.
enum PictureCompare: String, CaseIterable, Identifiable {
    case sides, swipe, fade

    static let key = "gitReview.pictures"

    var id: Self { self }
    var label: String {
        switch self {
        case .sides: "Side by side"
        case .swipe: "Swipe"
        case .fade: "Fade"
        }
    }
}
