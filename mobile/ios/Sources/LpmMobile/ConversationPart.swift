import Foundation

/// What a tool call was given or what came back, under its opened line.
struct ConversationPart: Equatable {
    enum Style: String { case code, diff, markdown }

    private(set) var label: String
    let style: Style
    let text: String
    /// The characters cut from its start and its end, where `text` has an "…".
    let earlier: Int
    let later: Int
    /// What it holds, without the mark where it's cut.
    let held: String
    /// Its lines, for one that's drawn as lines rather than Markdown.
    let lines: [String]
    /// A diff with a line that may run past the box's edge.
    let offersWrap: Bool

    init(label: String = "", style: Style, text: String, earlier: Int = 0, later: Int = 0) {
        self.label = label
        self.style = style
        self.text = text
        self.earlier = earlier
        self.later = later
        held = Self.held(text, earlier: earlier, later: later)
        lines = style == .markdown ? [] : held.components(separatedBy: "\n")
        offersWrap = style == .diff && MarkdownCodeInfo.diffOffersWrap(held)
    }

    init(_ o: [String: Any]) {
        self.init(label: o["label"] as? String ?? "", style: Style(rawValue: o["style"] as? String ?? "") ?? .code,
                  text: o["text"] as? String ?? "", earlier: (o["earlier"] as? NSNumber)?.intValue ?? 0,
                  later: (o["later"] as? NSNumber)?.intValue ?? 0)
    }

    /// The part without its label, where the line above says what it is.
    var unlabeled: ConversationPart {
        var part = self
        part.label = ""
        return part
    }

    static func == (a: Self, b: Self) -> Bool {
        a.label == b.label && a.style == b.style && a.text == b.text && a.earlier == b.earlier && a.later == b.later
    }

    private static func held(_ text: String, earlier: Int, later: Int) -> String {
        if earlier > 0, text.hasPrefix("…") {
            let rest = text.dropFirst()
            return String(rest.first == "\n" ? rest.dropFirst() : rest)
        }
        if later > 0, text.hasSuffix("…") {
            let rest = text.dropLast()
            return String(rest.last == "\n" ? rest.dropLast() : rest)
        }
        return text
    }
}

extension [ConversationPart] {
    /// A subagent started to work on its own reports after its call is over.
    func reporting(_ report: String) -> [ConversationPart] {
        guard !report.isEmpty, !contains(where: { $0.label == "Output" }) else { return self }
        return self + [ConversationPart(label: "Report", style: .markdown, text: report)]
    }
}

extension [ConversationPart] {
    /// The part an edit's file heads: its diff, or what a new file holds.
    var changeIndex: Int? { firstIndex { $0.style == .diff } ?? firstIndex { $0.label == "Contents" } }
}
