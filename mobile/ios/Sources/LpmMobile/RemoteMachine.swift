import Foundation

/// One machine the connected Mac itself connects to — a Linux server or another
/// Mac — as listed by the `machines` reply.
struct RemoteMachine: Identifiable {
    enum State: String {
        /// The Mac is connected to it and can get this phone a pairing code.
        case ready
        /// The Mac isn't connected to it right now.
        case offline
        /// Its lpm is too old to hand out a pairing code on request.
        case update
    }

    let slug: String
    let name: String
    let platform: String?
    /// The id it gives phones, matching `MacRecord.serverId`. Nil until the Mac has
    /// talked to a build of it that reports one.
    let serverId: String?
    let state: State
    /// Its own projects as the Mac's sidebar shows them. Nil when the Mac didn't
    /// send them: it isn't connected, didn't answer, or the Mac predates them.
    let projects: [Project]?
    /// The Mac can carry this phone to it, so it opens without being added here.
    let relay: Bool
    /// Why it isn't answering, or only slowly. Nil while it's fine, and from a Mac
    /// that predates saying.
    let trouble: MachineTrouble?

    var id: String { slug }
    var isLinuxHost: Bool { platform == "linux" }
    var isConnected: Bool { state != .offline }
    /// Whether the projects list has it. One that isn't connected needs its reason:
    /// a Mac that doesn't send one leaves it out.
    var isListed: Bool { isConnected || trouble != nil }

    static func savedSlug(_ localId: UUID) -> String { "saved:" + localId.uuidString }

    /// A machine saved on this phone, listed beside the live Mac's own.
    init(record: MacRecord, projects: [Project]?, connected: Bool) {
        slug = Self.savedSlug(record.localId)
        name = record.displayName
        platform = record.platform
        serverId = record.serverId
        state = connected ? .ready : .offline
        self.projects = projects
        relay = false
        trouble = nil
    }

    init(_ o: [String: Any]) {
        slug = o["slug"] as? String ?? ""
        name = o["name"] as? String ?? ""
        platform = nonEmpty(o["platform"])
        serverId = nonEmpty(o["serverId"])
        state = State(rawValue: o["state"] as? String ?? "") ?? .offline
        projects = (o["projects"] as? [[String: Any]])?.map(Project.init)
        relay = o["relay"] as? Bool ?? false
        trouble = MachineTrouble(o["trouble"] as? [String: Any])
    }
}

/// A pairing code one of the Mac's machines armed for this phone, with every
/// address the phone might reach it at and the certificate to pin.
struct MachinePairOffer {
    let slug: String
    let code: String
    let hosts: [String]
    let port: Int
    let fingerprint: String?
    let serverId: String?
    let name: String
    let platform: String?

    init(_ o: [String: Any]) {
        slug = o["slug"] as? String ?? ""
        code = o["code"] as? String ?? ""
        hosts = o["hosts"] as? [String] ?? []
        let p = o["port"] as? Int ?? 0
        port = p > 0 ? p : Int(MacStore.defaultPort)
        fingerprint = nonEmpty(o["fingerprint"])
        serverId = nonEmpty(o["serverId"])
        name = o["name"] as? String ?? ""
        platform = nonEmpty(o["platform"])
    }
}

private func nonEmpty(_ value: Any?) -> String? {
    guard let s = (value as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty else {
        return nil
    }
    return s
}
