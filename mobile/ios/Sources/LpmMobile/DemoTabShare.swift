import Foundation

/// A tab the demo Mac shares, held as the Mac's share registry holds one.
struct DemoTabShare {
    struct Person {
        var id: String
        var name: String
        var code = ""
        var via = "browser"
        var canType = false
        var asked = false
    }

    var id: String
    var terminalId: String
    var project: String
    var label: String
    var canType = false
    var guests: [Person] = []
    var waiting: [Person] = []

    /// A link shaped like the Mac's, which opens nothing.
    static let link = "https://lpm.cx/join#eyJ2IjoxLCJzIjoiZGVtbyIsInUiOiJodHRwczovL2RlbW8ifQ"

    var json: [String: Any] {
        [
            "id": id, "terminalId": terminalId, "project": project, "label": label,
            "canType": canType, "link": Self.link, "qrLink": Self.link, "browser": true,
            "guests": guests.map {
                ["id": $0.id, "name": $0.name, "joinedAt": 0, "connected": true, "canType": $0.canType,
                 "via": $0.via, "asked": $0.asked, "typedAt": 0] as [String: Any]
            },
            "waiting": waiting.map { ["id": $0.id, "name": $0.name, "code": $0.code, "via": $0.via] },
        ]
    }
}

/// Sharing a tab in Demo Mode (`tabShares`, `shareTab`, `shareEdit`), by the
/// Mac's rules: a moment after the link is made, Sam opens it in a browser and
/// waits to be let in.
extension DemoServer {
    func registerTabShareHandlers() {
        register("tabShares") { [weak self] _ in
            guard let self else { return }
            self.push(self.tabSharesFrame("tabShares"))
        }
        register("shareTab") { [weak self] o in self?.demoShareTab(o) }
        register("shareEdit") { [weak self] o in self?.demoShareEdit(o) }
    }

    private func tabSharesFrame(_ t: String) -> [String: Any] {
        var frame: [String: Any] = ["t": t, "shares": world.tabShares.map(\.json)]
        if t != "tabShares" { frame["ok"] = true }
        return frame
    }

    private func demoShareTab(_ o: [String: Any]) {
        let id = o["id"] as? String ?? ""
        guard world.terminals.values.contains(where: { $0.contains { $0.id == id } }) else {
            return pushAfter(0.2, ["t": "shareTab", "id": id, "ok": false, "error": "This tab isn't running."])
        }
        if let i = world.tabShares.firstIndex(where: { $0.terminalId == id }) {
            world.tabShares[i].label = o["label"] as? String ?? world.tabShares[i].label
        } else {
            world.tabShareSeq += 1
            let share = DemoTabShare(id: "demo-share-\(world.tabShareSeq)", terminalId: id,
                                     project: o["project"] as? String ?? "", label: o["label"] as? String ?? "")
            world.tabShares.append(share)
            pushAfter(2.0) { [weak self] in self?.knock(on: share.id) }
        }
        var reply = tabSharesFrame("shareTab")
        reply["id"] = id
        pushAfter(0.3, reply)
    }

    /// Sam asks to join, while the share still stands.
    private func knock(on share: String) -> [String: Any]? {
        guard let i = world.tabShares.firstIndex(where: { $0.id == share }) else { return nil }
        world.tabShareSeq += 1
        world.tabShares[i].waiting.append(.init(id: "demo-waiting-\(world.tabShareSeq)", name: "Sam",
                                                code: "🦊 🌵 🎈 🚲"))
        return tabSharesFrame("tabShares")
    }

    private func demoShareEdit(_ o: [String: Any]) {
        let shareId = o["share"] as? String ?? ""
        let guest = o["guest"] as? String ?? ""
        let flag = o["canType"] as? Bool
        if let i = world.tabShares.firstIndex(where: { $0.id == shareId }) {
            switch o["op"] as? String ?? "" {
            case "stop":
                world.tabShares.remove(at: i)
            case "canType":
                world.tabShares[i].canType = flag ?? false
            case "respond":
                let request = o["request"] as? String ?? ""
                if let w = world.tabShares[i].waiting.firstIndex(where: { $0.id == request }) {
                    var person = world.tabShares[i].waiting.remove(at: w)
                    if o["allow"] as? Bool == true {
                        person.canType = flag ?? world.tabShares[i].canType
                        world.tabShares[i].guests.append(person)
                    }
                }
            case "guestCanType":
                if let g = world.tabShares[i].guests.firstIndex(where: { $0.id == guest }) {
                    world.tabShares[i].guests[g].canType = flag ?? false
                    world.tabShares[i].guests[g].asked = false
                }
            case "declineAsk":
                if let g = world.tabShares[i].guests.firstIndex(where: { $0.id == guest }) {
                    world.tabShares[i].guests[g].asked = false
                }
            case "removeGuest":
                world.tabShares[i].guests.removeAll { $0.id == guest }
            case "takeKeyboards":
                for g in world.tabShares[i].guests.indices {
                    world.tabShares[i].guests[g].canType = false
                    world.tabShares[i].guests[g].asked = false
                }
            default:
                return pushAfter(0.2, ["t": "shareEdit", "ok": false, "error": "Update lpm on this computer to do that."])
            }
        }
        pushAfter(0.3, tabSharesFrame("shareEdit"))
    }
}
