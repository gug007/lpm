import Foundation

/// What a finished turn's reply ran on and took, said beside its actions: from its
/// prompt's `turn` and when the reply came (the desktop's conversation/replyMeta.ts).
struct ConversationReplyMeta: Equatable {
    var turn: ConversationTurnStats?
    /// When the reply was written.
    var at: Date?
    /// Seconds the turn took, from its prompt to its reply.
    var worked: TimeInterval?
    /// The files the turn changed.
    var changes: ConversationChanges?
    /// The turn's work line, over the reply, says how long it worked.
    var workLine = false
    /// lpm saved the files before the turn, so it can be undone.
    var undo: TurnUndo?

    /// Nil when there's nothing to say: a reply with no time, in a turn that names no
    /// stats, took no time and changed nothing. `items` are the turn's entries; without
    /// `files`, the files it changed are left out.
    init?(prompt: ConversationItem?, reply: [ConversationItem], items: [ConversationItem] = [],
          worked: TimeInterval? = nil, files: Bool = true, workLine: Bool = false) {
        guard let last = reply.last else { return nil }
        let started = prompt?.startsTurn == true
        turn = started ? prompt?.turn : nil
        at = last.at
        self.worked = worked
        changes = started && files ? ConversationChanges(items[...], least: 1) : nil
        undo = started ? TurnUndo(prompt, paths: ConversationRewind.editedPaths(items[...], changes)) : nil
        guard turn != nil || at != nil || worked != nil || changes != nil || undo != nil else { return nil }
        self.workLine = workLine
    }

    init(turn: ConversationTurnStats?, at: Date?, worked: TimeInterval? = nil, changes: ConversationChanges? = nil) {
        self.turn = turn
        self.at = at
        self.worked = worked
        self.changes = changes
    }

    /// "Worked 2m 14s", "3 files", "Fable 5.2", "High", "18k tokens", "$0.42",
    /// "8:05 PM", each left out when unknown. `options` are the Mac's agents, for
    /// Codex's model and the levels' names.
    func parts(provider: String, options: [AgentOption]? = nil) -> [String] {
        tagged(provider: provider, options: options).map(\.text)
    }

    /// The parts, each with the reply footer item that says it.
    func tagged(provider: String, options: [AgentOption]? = nil) -> [(item: ReplyFooterItem, text: String)] {
        var parts: [(item: ReplyFooterItem, text: String)] = []
        if let worked { parts.append((.worked, "Worked \(formatDuration(Int(worked.rounded())))")) }
        if let changes { parts.append((.files, changes.files.count == 1 ? "1 file" : "\(changes.files.count) files")) }
        let model = turn?.model ?? ""
        if !model.isEmpty { parts.append((.model, Self.modelName(provider, model, options: options))) }
        if let effort = turn?.effort, !effort.isEmpty {
            parts.append((.effort, Self.effortName(provider, model, effort, options: options)))
        }
        if let tokens = turn?.tokens, tokens.outputTokens > 0 { parts.append((.tokens, tokensLabel(tokens.outputTokens))) }
        if let cost = turn.flatMap({ Self.cost(provider, $0) }), cost > 0 { parts.append((.cost, formatCost(cost))) }
        if let at { parts.append((.time, at.formatted(date: .omitted, time: .shortened))) }
        return parts
    }

    /// What a turn's tokens would cost at API prices, as the Stats screen prices them.
    /// Nothing for OpenCode, which runs any maker's models.
    static func cost(_ provider: String, _ turn: ConversationTurnStats) -> Double? {
        guard provider != "opencode", let tokens = turn.tokens, !turn.model.isEmpty else { return nil }
        return estimateModelCost(tokens, turn.model, provider: provider, fast: turn.fast)
    }

    static func modelName(_ provider: String, _ model: String, options: [AgentOption]?) -> String {
        if provider == "codex" { return option(options, provider, model)?.label ?? model }
        let name = claudeModelName(model)
        return name.isEmpty ? model : name
    }

    private static func effortName(_ provider: String, _ model: String, _ effort: String,
                                   options: [AgentOption]?) -> String {
        let value = provider == "codex" ? model : claudeModelValue(model)
        if let label = option(options, provider, value)?.efforts.first(where: { $0.value == effort })?.label {
            return label
        }
        return effort == "xhigh" ? "Extra High" : effort.prefix(1).uppercased() + effort.dropFirst()
    }

    private static func option(_ options: [AgentOption]?, _ provider: String, _ model: String) -> AgentModelOption? {
        options?.first { $0.id == provider }?.models.first { $0.value == model }
    }
}

private let claudeModelPattern = try? NSRegularExpression(
    pattern: #"claude-([a-z]+)\b((?:-\d{1,2}(?!\d))*)"#, options: .caseInsensitive)
private let claudeFamilyPattern = try? NSRegularExpression(
    pattern: #"claude-([a-z]+)\b"#, options: .caseInsensitive)

/// A model id as Claude names it on screen: "claude-fable-5-2" is "Fable 5.2",
/// "claude-haiku-4-5-20251001" "Haiku 4.5". Version parts are one or two digits, so a
/// date suffix is never read as one. "" for an id naming no family.
func claudeModelName(_ model: String) -> String {
    guard let match = claudeModelPattern?.firstMatch(in: model, range: NSRange(model.startIndex..., in: model)),
          let family = Range(match.range(at: 1), in: model) else { return "" }
    let digits = Range(match.range(at: 2), in: model).map { model[$0] } ?? ""
    let version = digits.split(separator: "-").joined(separator: ".")
    let name = model[family].prefix(1).uppercased() + model[family].dropFirst().lowercased()
    return version.isEmpty ? name : "\(name) \(version)"
}

/// The family a Claude model id names, as its model menu's value: "fable".
func claudeModelValue(_ model: String) -> String {
    guard let match = claudeFamilyPattern?.firstMatch(in: model, range: NSRange(model.startIndex..., in: model)),
          let family = Range(match.range(at: 1), in: model) else { return "" }
    return model[family].lowercased()
}
