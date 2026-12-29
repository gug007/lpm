import Foundation

/// How good a video's picture is, and so how long it takes to make. Kept in step with
/// the desktop's `videoQuality.ts` and Android's `VideoQuality`.
enum VideoQuality: String, CaseIterable, Identifiable {
    case low, normal, high

    var id: String { rawValue }

    var name: String {
        switch self {
        case .low: return "Low"
        case .normal: return "Normal"
        case .high: return "High"
        }
    }

    /// What it's best at, and for the normal one how long a video of an answer takes.
    var tag: String {
        switch self {
        case .low: return "Fastest"
        case .normal: return "5–15 min"
        case .high: return "Sharpest"
        }
    }

    /// Whether the text on screen gets checked.
    var check: String {
        switch self {
        case .low: return "On-screen text isn’t checked"
        case .normal: return "On-screen text is checked"
        case .high: return "On-screen text is checked. Slowest."
        }
    }

    /// The ones a video of this quality could be made again in.
    var better: [VideoQuality] { Array(Self.allCases.drop { $0 != self }.dropFirst()) }

    /// "Low quality"; nil for the normal one, which goes unsaid.
    var said: String? { self == .normal ? nil : "\(name) quality" }

    /// "Video · Low"; the normal one goes unsaid.
    func label(_ text: String) -> String { self == .normal ? text : "\(text) · \(name)" }

    init?(wire: Any?) {
        guard let raw = wire as? String else { return nil }
        self.init(rawValue: raw)
    }
}
