import Foundation

/// An MCP server's request for input as Claude Code draws it: its message, a
/// field per thing it asks with one highlighted, and Accept and Decline — or no
/// fields, or a link it asks to open (PROTOCOL.md, An MCP server's form).
struct McpForm: Equatable {
    let server: String
    let message: String
    let fields: [McpFormField]
    /// Fields scrolled out of sight above and below the ones shown.
    let above: Int
    let below: Int
    /// The link the server asks to open, in place of fields.
    let url: [String]?

    var current: McpFormField? { fields.first(where: \.current) }
}

struct McpFormField: Equatable {
    enum Kind: String { case text, list, toggle }

    let label: String
    let required: Bool
    /// What it holds, "" while it holds nothing.
    let value: String
    /// The Mac's screen has room for the start of `value` only, and "…" after it.
    var cut = false
    let current: Bool
    /// How the highlighted field takes an answer; nil on the others.
    let kind: Kind?
    /// An open list's choices, any number of them picked when `many`.
    let choices: [McpFormChoice]?
    let many: Bool
    /// Choices scrolled out of sight above and below the ones shown.
    var choicesAbove = 0
    var choicesBelow = 0
    let description: String?
    let error: String?

    /// What its text field starts out with: one cut short is only ever written again.
    var written: String { cut ? "" : value }
}

struct McpFormChoice: Equatable {
    let label: String
    let picked: Bool
}

/// What the form's controls do, as its keys would: go to a field, write a text
/// field's words, open or close a list, turn it by a page, pick in it, say yes or
/// no, clear, send, or turn it down.
enum McpFormAction: Equatable {
    case field(Int)
    case text(String)
    case open
    case close
    case choose(Int)
    case more(Int)
    case toggle(Bool)
    case unset
    case accept
    case decline

    var wire: [String: Any] {
        switch self {
        case .field(let to): ["kind": "field", "to": to]
        case .text(let text): ["kind": "text", "text": text]
        case .open: ["kind": "open"]
        case .close: ["kind": "close"]
        case .choose(let to): ["kind": "choose", "to": to]
        case .more(let by): ["kind": "more", "by": by]
        case .toggle(let yes): ["kind": "toggle", "to": yes ? "Yes" : "No"]
        case .unset: ["kind": "unset"]
        case .accept: ["kind": "accept"]
        case .decline: ["kind": "decline"]
        }
    }

    /// Sends the form or turns it down: the question ends.
    var ends: Bool { self == .accept || self == .decline }

    /// How many keys it types into `form`, one write each, about.
    func keys(on form: McpForm) -> Int {
        switch self {
        case .text: (form.current?.value.count ?? 0) + 1
        case .accept, .decline: form.fields.count + form.below + 2
        case .field(let to): abs(to - (form.fields.firstIndex(where: \.current) ?? form.fields.count)) + 2
        default: 3
        }
    }
}

extension McpForm {
    init?(_ o: [String: Any]?) {
        guard let o, let server = o["server"] as? String else { return nil }
        self.init(server: server, message: o["message"] as? String ?? "",
                  fields: (o["fields"] as? [[String: Any]] ?? []).map(McpFormField.init),
                  above: o["above"] as? Int ?? 0, below: o["below"] as? Int ?? 0,
                  url: o["url"] as? [String])
    }
}

extension McpFormField {
    init(_ o: [String: Any]) {
        self.init(label: o["label"] as? String ?? "", required: o["required"] as? Bool ?? false,
                  value: o["value"] as? String ?? "", cut: o["cut"] as? Bool ?? false,
                  current: o["current"] as? Bool ?? false,
                  kind: (o["kind"] as? String).flatMap(Kind.init),
                  choices: (o["choices"] as? [[String: Any]])?.map {
                      McpFormChoice(label: $0["label"] as? String ?? "", picked: $0["picked"] as? Bool ?? false)
                  },
                  many: o["many"] as? Bool ?? false,
                  choicesAbove: o["choicesAbove"] as? Int ?? 0, choicesBelow: o["choicesBelow"] as? Int ?? 0,
                  description: o["description"] as? String, error: o["error"] as? String)
    }
}
