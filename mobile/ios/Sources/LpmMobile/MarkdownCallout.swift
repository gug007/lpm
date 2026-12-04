import SwiftUI
import UIKit

/// A note, tip or warning the words call out, as GitHub's five alerts name them: its
/// icon beside its first line, its kind's name in its colour leading the words, and no
/// box around it. The desktop's remarkCallouts.ts and MessageCallout.
enum CalloutKind: String, CaseIterable {
    case note, tip, important, warning, caution

    var label: String {
        switch self {
        case .note: return "Note"
        case .tip: return "Tip"
        case .important: return "Important"
        case .warning: return "Warning"
        case .caution: return "Caution"
        }
    }

    var symbol: String {
        switch self {
        case .note: return "info.circle"
        case .tip: return "lightbulb"
        case .important: return "exclamationmark.bubble"
        case .warning: return "exclamationmark.triangle"
        case .caution: return "exclamationmark.octagon"
        }
    }

    var color: Color {
        switch self {
        case .note: return .blue
        case .tip: return .green
        case .important: return .purple
        case .warning: return .orange
        case .caution: return .red
        }
    }

    var uiColor: UIColor { UIColor(color) }

    /// The words an agent opens a callout with, "Danger" being a caution.
    private static let named: [String: CalloutKind] = [
        "note": .note, "tip": .tip, "important": .important, "warning": .warning, "caution": .caution,
        "danger": .caution,
    ]

    /// A GitHub alert's marker line, `[!WARNING]` and any title after it.
    static func alert(_ line: String) -> (kind: CalloutKind, title: String)? {
        guard let match = line.wholeMatch(of: #/\[!(?<kind>[A-Za-z]+)\][ \t]*(?<title>.*)/#),
              let kind = CalloutKind(rawValue: match.kind.lowercased()) else { return nil }
        return (kind, match.title.trimmingCharacters(in: .whitespaces))
    }

    /// A paragraph that opens with a kind's name and a colon, `**Warning:**`,
    /// `**Warning**:` or `Warning:`, or with the warning sign: its kind and the words
    /// after, their first letter a capital.
    static func labeled(_ paragraph: String) -> (kind: CalloutKind, text: String)? {
        let patterns = [
            #/^\*\*(?<name>[A-Za-z]+)\s*:\s*\*\*\s*(?<rest>[\s\S]*)/#,
            #/^\*\*(?<name>[A-Za-z]+)\*\*\s*:\s*(?<rest>[\s\S]*)/#,
            #/^(?<name>[A-Za-z]+)\s*:\s*(?<rest>[\s\S]*)/#,
        ]
        for pattern in patterns {
            if let match = paragraph.wholeMatch(of: pattern), let kind = named[match.name.lowercased()] {
                return (kind, capitalized(String(match.rest)))
            }
        }
        if paragraph.unicodeScalars.first == "\u{26A0}" {
            let rest = paragraph.unicodeScalars.drop { $0 == "\u{26A0}" || $0 == "\u{FE0F}" || $0 == " " }
            return (.warning, capitalized(String(String.UnicodeScalarView(rest))))
        }
        return nil
    }

    private static func capitalized(_ text: String) -> String {
        guard let first = text.first else { return text }
        return first.uppercased() + text.dropFirst()
    }
}
