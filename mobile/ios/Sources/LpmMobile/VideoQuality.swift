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

    /// How long until a video of an answer is in.
    var wait: String {
        switch self {
        case .low: return "Low is the fastest to make."
        case .normal: return "Your Mac makes it in 5 to 15 minutes."
        case .high: return "High takes longer than Normal."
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
