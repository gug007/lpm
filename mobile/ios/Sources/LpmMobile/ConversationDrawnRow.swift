import Foundation

/// A row as the reader's view of the chat draws it. The desktop's
/// conversation/viewRows.ts.
struct ConversationDrawnRow: Identifiable, Equatable {
    let row: ConversationRow
    /// Under its turn's work line, beside the line down from it.
    var inWork = false
    var joins: ConversationStepJoins?

    var id: String { row.id }
}

/// Whether more of the run some steps were cut from is right above or below them.
struct ConversationStepJoins: Equatable {
    var above = false
    var below = false
}

extension ConversationItem {
    /// Said rather than done: what the focus view shows.
    var isSaid: Bool { tool == nil }
}

extension ConversationRow {
    /// The chat's `rows` as `mode` draws them, with the turns' work the reader
    /// `opened`, or in the detailed view `shut`:
    /// - normal: as they are;
    /// - focus: without the agent's work. A turn's work opened from elsewhere, such as
    ///   on the way to a pinned message in it, shows until it's shut;
    /// - detailed: a turn's work under its line, and each step, a row of its own, so
    ///   only those near the screen are drawn. Work the reader shut is one line.
    static func drawn(_ rows: [ConversationRow], as mode: ConversationViewMode,
                      opened: Set<String> = [], shut: Set<String> = []) -> [ConversationDrawnRow] {
        switch mode {
        case .normal:
            return rows.map { ConversationDrawnRow(row: $0) }
        case .focus:
            return rows.compactMap { row in
                switch row {
                case .work: return opened.contains(row.id) ? ConversationDrawnRow(row: row) : nil
                case .steps, .agent, .agents, .plan: return nil
                case .item(let item) where !item.isSaid: return nil
                default: return ConversationDrawnRow(row: row.withItsTime)
                }
            }
        case .detailed:
            return rows.flatMap { row -> [ConversationDrawnRow] in
                guard case .work(let work) = row else { return stepByStep(row) }
                guard !shut.contains(row.id) else { return [ConversationDrawnRow(row: row)] }
                let inside = work.rows.flatMap(stepByStep).map { inner in
                    ConversationDrawnRow(row: inner.row, inWork: true, joins: inner.joins)
                }
                return [ConversationDrawnRow(row: row)] + inside
            }
        }
    }

    /// With no work line over it, the reply's own says how long the turn took.
    private var withItsTime: ConversationRow {
        guard case .reply(let item, let lead, var meta?) = self, meta.workLine else { return self }
        meta.workLine = false
        return .reply(item, lead: lead, meta: meta)
    }

    private static func stepByStep(_ row: ConversationRow) -> [ConversationDrawnRow] {
        guard case .steps(let steps, _) = row else { return [ConversationDrawnRow(row: row)] }
        let lines = stepLines(steps.flatMap { step in step.calls.map(ConversationStep.tool) })
        return lines.enumerated().map { i, line in
            let steps = (line.thought.map { [ConversationStep.tool($0)] } ?? []) + [line.step]
            return ConversationDrawnRow(row: .steps(steps),
                                        joins: ConversationStepJoins(above: i > 0, below: i < lines.count - 1))
        }
    }

    /// The first entry the row shows; nil for a line between turns.
    fileprivate var entry: String? {
        switch self {
        case .item(let item), .agent(let item), .proposal(let item), .stopped(let item, _): return item.id
        case .reply(let item, let lead, _): return lead.first?.id ?? item.id
        case .agents(let items): return items.first?.id
        case .plan(let id, _): return id
        case .steps(let steps, _): return steps.first?.firstCall?.id
        case .work(let work): return work.rows.lazy.compactMap(\.entry).first
        case .day, .gap, .turnEnd, .fork: return nil
        }
    }
}

extension [ConversationDrawnRow] {
    /// The row entry `id` is in: the innermost, since a turn's work line holds what's
    /// drawn under it too.
    func holder(of id: String) -> ConversationDrawnRow? {
        last { $0.row.holds(id) }
    }

    /// The row of the chat's `rows` to go to for entry `id`, and whether it's `folded`
    /// there with a turn's work, which has to open to show it.
    func place(of id: String, in rows: [ConversationRow]) -> (row: String, folded: Bool)? {
        guard let row = holder(of: id)?.row ?? rows.first(where: { $0.holds(id) }) else { return nil }
        if case .work = row { return (row.id, true) }
        return (row.id, false)
    }

    /// The row entry `id` is in, or the next one down when this view of the chat, all
    /// of which is `rows`, leaves it out.
    func row(at id: String, of rows: [ConversationRow]) -> String? {
        if let holder = holder(of: id) { return holder.id }
        guard let from = rows.firstIndex(where: { $0.holds(id) }) else { return nil }
        let ids = Set(map(\.id))
        return rows[from...].first { ids.contains($0.id) }?.id
    }

    /// What pins are placed in. In the focus view that's all of the chat's `rows`, since a
    /// message in work it leaves out is gone to by opening that work. In the detailed view
    /// it's the rows drawn, each message in its own rather than its turn's work line.
    func pinnable(_ rows: [ConversationRow], as mode: ConversationViewMode) -> [ConversationRow] {
        guard mode == .detailed else { return rows }
        return enumerated().map { at, drawn in
            guard case .work(var work) = drawn.row, at + 1 < count, self[at + 1].inWork else { return drawn.row }
            work.rows = []
            return .work(work)
        }
    }

    /// Where the reader is in these once row `id` of what was drawn before, `was`, has gone.
    func standIn(for id: String, was: [ConversationDrawnRow], of rows: [ConversationRow]) -> String? {
        if contains(where: { $0.id == id }) { return id }
        let gone = was.first { $0.id == id }?.row
        return gone?.entry.flatMap { row(at: $0, of: rows) } ?? last?.id
    }
}
