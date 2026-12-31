import Foundation

/// The notification that a Mac is low on disk space, in its own words. A tap opens
/// the card that frees space there.
struct DiskNotice: Equatable {
    static let target = "disk"
    let title: String
    let body: String

    /// An older Mac doesn't mark it, so its title says so.
    init?(payload: [String: Any]) {
        guard payload["key"] as? String == "disk", let title = payload["title"] as? String,
              payload["low"] as? Bool == true || title.hasSuffix("is low on disk space") else { return nil }
        self.title = title
        body = payload["body"] as? String ?? ""
    }

    init?(userInfo: [AnyHashable: Any]) {
        guard let title = userInfo["diskTitle"] as? String else { return nil }
        self.title = title
        body = userInfo["diskBody"] as? String ?? ""
    }

    var userInfo: [String: String] { ["target": Self.target, "diskTitle": title, "diskBody": body] }
}
