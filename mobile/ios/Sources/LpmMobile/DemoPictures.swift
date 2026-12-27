import Foundation

/// The storefront's cart icon in the demo's commits: drawn when the cart API was
/// rate-limited, and again with its badge's fix. Mirrored in the Android demo.
enum DemoPictures {
    static let cartIcon = "public/cart-icon.png"
    private static let added = "c02f6e84a9b1d3f5e7c0a2b4d6f8e1a3c5b7d056"
    private static let redrawn = "9e04bb21d7f3a5c8e6b0d4f2a1c9e7b5d3f8a634"

    /// What `fileChunk`'s `git` asks for; nil when there's no such version.
    static func version(path: String, git: [String: Any]) -> Data? {
        guard path == cartIcon, let side = git["side"] as? String else { return nil }
        switch (git["commit"] as? String, side) {
        case (added, "new"), (redrawn, "old"): return Data(base64Encoded: before)
        case (redrawn, "new"): return Data(base64Encoded: after)
        default: return nil
        }
    }

    static var cartIconNow: Data? { Data(base64Encoded: after) }

    private static let before = """
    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\
    AAAASUVORK5CYII=
    """

    private static let after = """
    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\
    REFUAwCrQz5/36uxIwAAAABJRU5ErkJggg==
    """
}
