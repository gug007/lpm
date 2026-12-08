/// A turn's rows, its runs of steps that the agent has written past marked `over`
/// (the desktop's conversation/stepsOver.ts).
func markOver(_ rows: [ConversationRow]) -> [ConversationRow] {
    guard let words = rows.lastIndex(where: \.isWords) else { return rows }
    return rows.enumerated().map { i, row in
        guard i < words, case .steps(let steps, _) = row, folds(steps) else { return row }
        return .steps(steps, over: true)
    }
}

/// One line, with the calls still failed under it, has to come out shorter than the
/// run; a thought's line is none it saves. A call still running stays in view.
private func folds(_ steps: [ConversationStep]) -> Bool {
    let calls = steps.flatMap(\.calls).compactMap(\.tool)
    let lines = steps.filter { !$0.isThought }.count
    let failed = calls.filter { $0.state == .failed && !$0.retried }.count
    return lines > 1 + failed && !calls.contains { $0.state == .running }
}

extension ConversationRow {
    /// What the agent wrote, rather than did.
    var isWords: Bool {
        switch self {
        case .reply: return true
        case .item(let item):
            if case .text = item.kind { return true }
            return false
        default: return false
        }
    }
}
