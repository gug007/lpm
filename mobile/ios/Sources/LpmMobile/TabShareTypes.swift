import Foundation

/// How someone joined a shared tab.
enum ShareVia: String {
    case lpm
    case browser

    /// What "From …" says, as the desktop's share list names it.
    var name: String { self == .browser ? "a browser" : "lpm" }
}

/// Someone let into a shared tab.
struct ShareGuest: Identifiable, Equatable {
    let id: String
    let name: String
    let connected: Bool
    let canType: Bool
    let via: ShareVia
    /// Asked to type, and nobody has answered yet.
    let asked: Bool

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty else { return nil }
        self.id = id
        name = o["name"] as? String ?? "Someone"
        connected = o["connected"] as? Bool ?? false
        canType = o["canType"] as? Bool ?? false
        via = ShareVia(rawValue: o["via"] as? String ?? "") ?? .lpm
        asked = o["asked"] as? Bool ?? false
    }

    /// What they're doing in the tab now.
    var status: String { !connected ? "Away" : canType ? "Can type" : "Watching" }
}

/// Someone asking to join a shared tab.
struct ShareWaiting: Identifiable, Equatable {
    let id: String
    let name: String
    /// Four emoji the person asking sees too; empty from an older Mac.
    let code: String
    let via: ShareVia

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty else { return nil }
        self.id = id
        name = o["name"] as? String ?? "Someone"
        code = o["code"] as? String ?? ""
        via = ShareVia(rawValue: o["via"] as? String ?? "") ?? .lpm
    }
}

/// One tab the Mac shares with other people (PROTOCOL.md, Sharing a tab with
/// someone): the same share the desktop shows on the tab.
struct TabShare: Identifiable, Equatable {
    let id: String
    let terminalId: String
    /// The project the tab is in, by its id; empty from an older Mac.
    let project: String
    let label: String
    /// What people let in from now on may do.
    let canType: Bool
    /// What the person is sent: lpm.cx's join page.
    let link: String
    /// A shorter link for the QR code, while a browser can open the share.
    let qrLink: String?
    /// The link also opens in a browser, with nothing to install.
    let browser: Bool
    let guests: [ShareGuest]
    let waiting: [ShareWaiting]

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty,
              let terminalId = o["terminalId"] as? String, !terminalId.isEmpty
        else { return nil }
        self.id = id
        self.terminalId = terminalId
        project = o["project"] as? String ?? ""
        label = o["label"] as? String ?? ""
        canType = o["canType"] as? Bool ?? false
        link = o["link"] as? String ?? ""
        qrLink = (o["qrLink"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        browser = o["browser"] as? Bool ?? false
        guests = (o["guests"] as? [[String: Any]] ?? []).compactMap(ShareGuest.init)
        waiting = (o["waiting"] as? [[String: Any]] ?? []).compactMap(ShareWaiting.init)
    }

    static func list(_ any: Any?) -> [TabShare] {
        (any as? [[String: Any]] ?? []).compactMap(TabShare.init)
    }

    var anyoneTypes: Bool { guests.contains { $0.canType } }
    var watching: Int { guests.filter(\.connected).count }

    /// The link short enough to read, its end kept so two can be told apart.
    var shortLink: String {
        let bare = link.replacingOccurrences(of: #"^https?://"#, with: "", options: .regularExpression)
        let parts = bare.split(separator: "#", maxSplits: 1)
        guard parts.count == 2 else { return bare }
        return "\(parts[0])#…\(parts[1].suffix(4))"
    }

    /// What the link's line under it says, as on the desktop.
    func hint(copied: Bool) -> String {
        switch (copied, browser) {
        case (true, true): "On your clipboard. It opens in lpm, or in any browser."
        case (true, false): "On your clipboard. It opens in lpm on their computer."
        case (false, true): "Opens in lpm, or in any browser with nothing to install."
        case (false, false): "Opens in lpm on their computer."
        }
    }
}

/// Someone at a shared tab's door: asking to join, or asking to type.
enum ShareKnock: Identifiable, Equatable {
    case join(TabShare, ShareWaiting)
    case ask(TabShare, ShareGuest)

    var id: String {
        switch self {
        case .join(_, let w): w.id
        case .ask(_, let g): "ask:\(g.id)"
        }
    }
}

extension Wire {
    static func tabShares() -> String { json(["t": "tabShares"]) }

    static func shareTab(project: String, id: String, label: String) -> String {
        json(["t": "shareTab", "project": project, "id": id, "label": label])
    }

    /// One change to a share: `op` and what it needs (PROTOCOL.md `shareEdit`).
    static func shareEdit(share: String, op: String, _ fields: [String: Any] = [:]) -> String {
        var o: [String: Any] = ["t": "shareEdit", "share": share, "op": op]
        o.merge(fields) { _, new in new }
        return json(o)
    }
}
