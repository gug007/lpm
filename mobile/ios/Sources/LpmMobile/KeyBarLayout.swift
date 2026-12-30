import Foundation

/// A key the terminal's key bar can show: one of the bar's own, ctrl that holds for
/// the next key, or a command of the reader's that's typed and run.
struct KeyBarKey: Identifiable, Hashable {
    enum Kind: String, CaseIterable {
        case ctrl, esc, tab, shiftTab, ctrlC, enter = "return", ctrlReturn, up, down, left, right, command

        static let builtIn: [Kind] = allCases.filter { $0 != .command }

        var isArrow: Bool { [.up, .down, .left, .right].contains(self) }

        /// What the key types; ctrl and a command type nothing themselves.
        var sequence: String {
            switch self {
            case .esc: return "\u{1b}"
            case .tab: return "\t"
            case .shiftTab: return "\u{1b}[Z"
            case .ctrlC: return "\u{03}"
            case .enter: return "\r"
            case .ctrlReturn: return KeyChord.sendNow
            case .up: return "\u{1b}[A"
            case .down: return "\u{1b}[B"
            case .left: return "\u{1b}[D"
            case .right: return "\u{1b}[C"
            case .ctrl, .command: return ""
            }
        }

        /// The cap's text; an arrow draws `symbol` instead.
        var cap: String {
            switch self {
            case .ctrl: return "ctrl"
            case .esc: return "esc"
            case .tab: return "tab"
            case .shiftTab: return "⇧⇥"
            case .ctrlC: return "⌃C"
            case .enter: return "⏎"
            case .ctrlReturn: return "⌃⏎"
            case .up, .down, .left, .right, .command: return ""
            }
        }

        var symbol: String? {
            switch self {
            case .up: return "chevron.up"
            case .down: return "chevron.down"
            case .left: return "chevron.left"
            case .right: return "chevron.right"
            default: return nil
            }
        }

        var spoken: String {
            switch self {
            case .ctrl: return "Control"
            case .esc: return "Escape"
            case .tab: return "Tab"
            case .shiftTab: return "Shift Tab"
            case .ctrlC: return "Control C"
            case .enter: return "Return"
            case .ctrlReturn: return "Control Return"
            case .up: return "Up"
            case .down: return "Down"
            case .left: return "Left"
            case .right: return "Right"
            case .command: return "Command"
            }
        }
    }

    let kind: Kind
    var text = ""
    var label = ""

    var id: String { kind == .command ? "command\u{1f}\(text)\u{1f}\(label)" : kind.rawValue }

    /// What the cap shows: a command its label, else the command itself, cut short.
    var cap: String {
        guard kind == .command else { return kind.cap }
        let shown = label.isEmpty ? text : label
        return shown.count > Self.capLength ? shown.prefix(Self.capLength - 1) + "…" : shown
    }

    private static let capLength = 24
    var spoken: String { kind == .command ? cap : kind.spoken }

    /// What the editor says the key does.
    var detail: String {
        switch kind {
        case .ctrl: return "Holds for the next key"
        case .ctrlReturn: return "Sends now in Claude"
        case .command: return label.isEmpty ? "Types and runs it" : text
        default: return kind.spoken
        }
    }

    static func builtIn(_ kind: Kind) -> KeyBarKey { KeyBarKey(kind: kind) }

    static func command(_ text: String, label: String = "") -> KeyBarKey {
        KeyBarKey(kind: .command, text: text, label: label)
    }
}

/// The key bar as the reader set it up, kept on the phone: its keys in order, and the
/// replies a chat's bar offers. Each is saved only once it differs from the default,
/// so a default changed later reaches everyone who never edited theirs.
enum KeyBarPrefs {
    static let keysKey = "terminal.keyBar"
    static let repliesKey = "terminal.chatReplies"

    static let defaultKeys: [KeyBarKey] =
        [.esc, .tab, .shiftTab, .ctrlC, .enter, .ctrlReturn, .up, .down, .left, .right].map(KeyBarKey.builtIn)
    static let defaultReplies = ["Yes", "No", "Continue"]

    static func keys(_ raw: String) -> [KeyBarKey] {
        guard !raw.isEmpty, let data = raw.data(using: .utf8),
              let saved = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { return defaultKeys }
        var seen: Set<String> = []
        return saved.compactMap { o -> KeyBarKey? in
            guard let kind = KeyBarKey.Kind(rawValue: o["key"] as? String ?? "") else { return nil }
            let key = KeyBarKey(kind: kind, text: o["text"] as? String ?? "", label: o["label"] as? String ?? "")
            if kind == .command, key.text.isEmpty { return nil }
            return seen.insert(key.id).inserted ? key : nil
        }
    }

    static func raw(_ keys: [KeyBarKey]) -> String {
        guard keys != defaultKeys else { return "" }
        let saved: [[String: String]] = keys.map { key in
            var o = ["key": key.kind.rawValue]
            if key.kind == .command {
                o["text"] = key.text
                if !key.label.isEmpty { o["label"] = key.label }
            }
            return o
        }
        return json(saved)
    }

    static func replies(_ raw: String) -> [String] {
        guard !raw.isEmpty, let data = raw.data(using: .utf8),
              let saved = try? JSONSerialization.jsonObject(with: data) as? [String] else { return defaultReplies }
        return saved.filter { !$0.isEmpty }
    }

    static func raw(replies: [String]) -> String {
        replies == defaultReplies ? "" : json(replies)
    }

    private static func json(_ value: Any) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: value, options: .sortedKeys) else { return "" }
        return String(decoding: data, as: UTF8.self)
    }
}

/// What a key sends with Control held: a letter or one of @ [ \ ] ^ _ its control
/// code, space NUL, ? DEL, an arrow its Control form, Return `sendNow` where that's
/// understood; anything else as it is.
enum KeyChord {
    /// Control Return as Claude reads it: what waits for its turn to end goes in now. A
    /// shell would print it, and other agents have other uses for the key.
    static let sendNow = "\u{1b}[13;5u"

    private static let arrows: Set<String> = ["\u{1b}[A", "\u{1b}[B", "\u{1b}[C", "\u{1b}[D"]

    /// Typed text Control can go with: one character, or an arrow.
    static func takesControl(_ text: String) -> Bool {
        text.unicodeScalars.count == 1 || arrows.contains(text)
    }

    static func control(_ text: String, sendsNow: Bool = false) -> String {
        if text == "\r", sendsNow { return sendNow }
        if arrows.contains(text), let last = text.last { return "\u{1b}[1;5\(last)" }
        guard text.unicodeScalars.count == 1, let scalar = text.unicodeScalars.first else { return text }
        let code: UInt32?
        switch scalar.value {
        case 0x61...0x7a: code = scalar.value - 0x60
        case 0x40...0x5f: code = scalar.value - 0x40
        case 0x20: code = 0
        case 0x3f: code = 0x7f
        default: code = nil
        }
        return code.flatMap(UnicodeScalar.init).map { String(Character($0)) } ?? text
    }
}

extension AppModel {
    /// Whether Control Return has the terminal's agent take what waits at once.
    func sendsNow(_ id: String) -> Bool { agentCli(id) == "claude" && !agentEnded(id) }

    /// A key from the key bar; with ctrl held for the terminal it goes with Control,
    /// and ctrl lets go.
    func typeKey(_ id: String, _ sequence: String) {
        guard ctrlHeld == id else { return input(id, sequence) }
        ctrlHeld = nil
        input(id, KeyChord.control(sequence, sendsNow: sendsNow(id)))
    }

    /// What was typed into the terminal itself. Held ctrl takes only a key, so a
    /// report the terminal sends on its own passes it by.
    func typeText(_ id: String, _ text: String) {
        if KeyChord.takesControl(text) { typeKey(id, text) } else { input(id, text) }
    }

    func toggleCtrl(_ id: String) {
        ctrlHeld = ctrlHeld == id ? nil : id
    }
}
