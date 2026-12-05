import Foundation

/// One conversation `chatSearch` found the words in: its Resume Session row,
/// and where it says them.
struct ChatSearchChat: Identifiable, Equatable {
    let session: AgentSession
    let found: [ChatSearchPlace]

    var id: String { session.key }

    init(_ o: [String: Any]) {
        session = AgentSession(o["session"] as? [String: Any] ?? [:])
        found = (o["found"] as? [[String: Any]] ?? []).map(ChatSearchPlace.init)
    }
}

/// The words around one match, on one line.
struct ChatSearchPlace: Equatable {
    /// What was asked ("prompt") or what the agent answered ("reply").
    let saidBy: String
    let before: String
    let found: String
    let after: String

    init(_ o: [String: Any]) {
        saidBy = o["saidBy"] as? String ?? "reply"
        before = o["before"] as? String ?? ""
        found = o["found"] as? String ?? ""
        after = o["after"] as? String ?? ""
    }
}

struct ChatSearchPage {
    let project: String
    let query: String
    let chats: [ChatSearchChat]?
    let searched: Int
    let more: Bool
    let error: String?

    init(_ o: [String: Any]) {
        let ok = o["ok"] as? Bool ?? false
        project = o["project"] as? String ?? ""
        query = o["query"] as? String ?? ""
        chats = ok ? (o["chats"] as? [[String: Any]] ?? []).map(ChatSearchChat.init) : nil
        searched = o["searched"] as? Int ?? 0
        more = o["more"] as? Bool ?? false
        error = ok ? nil : (o["error"] as? String ?? "Couldn't search the conversations.")
    }
}

/// What one project's conversations say of the words searched for, kept up
/// while newer words are looked for.
struct ChatSearchList {
    /// Fewer characters than this find too much to be worth reading every transcript for.
    static let minQuery = 2

    var query = ""
    var chats: [ChatSearchChat] = []
    var searched = 0
    var more = false
    var loading = false
    var error: String?
}
