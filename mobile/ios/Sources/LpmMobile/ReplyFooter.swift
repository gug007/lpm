import Foundation

/// One of the buttons or details a turn's reply can show under it, as the desktop's
/// reply footer has them (conversation/replyFooter.ts). Pin, tokens and cost start off.
enum ReplyFooterItem: String, CaseIterable, Identifiable {
    case copy, read, video, quote, fork, pin, worked, files, model, effort, tokens, cost, time

    static let buttons: [Self] = [.copy, .read, .video, .quote, .fork, .pin]
    static let details: [Self] = [.worked, .files, .model, .effort, .tokens, .cost, .time]

    var id: String { rawValue }

    var label: String {
        switch self {
        case .copy: return "Copy"
        case .read: return "Read Aloud"
        case .video: return "Explain in a Video"
        case .quote: return "Quote in Reply"
        case .fork: return "Fork Session"
        case .pin: return "Pin"
        case .worked: return "Time Worked"
        case .files: return "Files Changed"
        case .model: return "Model"
        case .effort: return "Reasoning Level"
        case .tokens: return "Tokens"
        case .cost: return "Cost"
        case .time: return "Time"
        }
    }

    var shownByDefault: Bool { ![.pin, .tokens, .cost].contains(self) }
}

/// Which items a reply shows, kept on the phone for every conversation. More always
/// stays, since it holds the rest and the way back here. Saved as only the items
/// turned away from their default, so a default changed later reaches everyone who
/// never touched that item.
struct ReplyFooter: Equatable {
    static let storageKey = "conversation.replyFooter"

    private(set) var overrides: [ReplyFooterItem: Bool] = [:]

    init(raw: String = "") {
        guard let data = raw.data(using: .utf8),
              let saved = try? JSONSerialization.jsonObject(with: data) as? [String: Bool] else { return }
        for (key, on) in saved {
            if let item = ReplyFooterItem(rawValue: key), on != item.shownByDefault { overrides[item] = on }
        }
    }

    var raw: String {
        guard !overrides.isEmpty else { return "" }
        let saved = Dictionary(uniqueKeysWithValues: overrides.map { ($0.key.rawValue, $0.value) })
        guard let data = try? JSONSerialization.data(withJSONObject: saved, options: .sortedKeys) else { return "" }
        return String(decoding: data, as: UTF8.self)
    }

    var isDefault: Bool { overrides.isEmpty }

    func shows(_ item: ReplyFooterItem) -> Bool { overrides[item] ?? item.shownByDefault }

    func with(_ item: ReplyFooterItem, shown on: Bool) -> ReplyFooter {
        var next = self
        next.overrides[item] = on == item.shownByDefault ? nil : on
        return next
    }
}
