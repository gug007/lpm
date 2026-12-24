import SwiftUI

/// An agent in the projects list that waits on you, in a tab that opens from here:
/// the desktop's `SidebarAsk` (sidebarAskDock.ts).
struct ProjectAsk: Identifiable, Equatable {
    let id: String
    let project: String
    /// The project as the list names it.
    let label: String
    /// The machine the project lives on, when it isn't the live Mac.
    let machine: String?
    let agent: ProjectAgentRow
    let terminal: String

    static func all(_ project: Project, machine: String? = nil, agents: [ProjectAgentRow]) -> [ProjectAsk] {
        agents.filter { $0.state == .needsYou && !$0.seen }.compactMap { agent in
            agent.terminalId.map {
                ProjectAsk(id: ListEdgeRow.agentID(agent.id, project: project.name, machine: machine),
                           project: project.name, label: project.label, machine: machine, agent: agent, terminal: $0)
            }
        }
    }
}

enum ListEnd: CaseIterable {
    case above, below
}

/// The asks past each end of the list. One counts as gone once any of its row is cut
/// off, since the answers sit at its bottom.
struct AsksOutOfView: Equatable {
    var above: Set<String> = []
    var below: Set<String> = []

    init(rows: [ListEdgeRow], inView: Set<String>, cut: [String: ListEnd]) {
        guard let shown = ListEdgeRow.shown(rows, inView: inView) else { return }
        for (index, row) in rows.enumerated() where !row.asks.isEmpty {
            let end = cut[row.id] ?? (index < shown.first ? .above : index > shown.last ? .below : nil)
            switch end {
            case .above: above.formUnion(row.asks.map(\.id))
            case .below: below.formUnion(row.asks.map(\.id))
            case nil: break
            }
        }
    }

    subscript(end: ListEnd) -> Set<String> { end == .above ? above : below }

    /// As `held` has the `known` asks. The keyboard covers half the list, which moves
    /// no question: one being answered in its dock stays there, and one being answered
    /// in its row gets no dock.
    func holding(_ held: AsksOutOfView, of known: Set<String>) -> AsksOutOfView {
        var out = self
        out.above = held.above.union(above.subtracting(known))
        out.below = held.below.union(below.subtracting(known))
        return out
    }
}

/// What waits at one end of the list.
struct AskDock: Equatable {
    let end: ListEnd
    let ask: ProjectAsk
    /// Where `ask` comes among the asks past this end.
    let index: Int
    let count: Int
    /// Whether it shows the question whole, or says who asks in one line.
    let open: Bool
    /// The ask after this one, back to the first past the last.
    let next: String

    /// The docks for the asks past each end, the longest wait first. One end opens at
    /// a time: the one holding `current`, else the one with the longest wait.
    static func docks(_ asks: [ProjectAsk], out: AsksOutOfView, current: String?, folded: Bool) -> [AskDock] {
        let past = asks.filter { out.above.contains($0.id) || out.below.contains($0.id) }
            .sorted { ($0.agent.since ?? .max) < ($1.agent.since ?? .max) }
        let shown = past.first { $0.id == current } ?? past.first
        return ListEnd.allCases.compactMap { end in
            let here = past.filter { out[end].contains($0.id) }
            guard !here.isEmpty else { return nil }
            let index = here.firstIndex { $0.id == shown?.id } ?? 0
            return AskDock(end: end, ask: here[index], index: index, count: here.count,
                           open: !folded && here[index].id == shown?.id, next: here[(index + 1) % here.count].id)
        }
    }

    /// The most a dock takes of a list `height` tall: some rows still show beside it,
    /// but in a short one, as with the keyboard up, the answers come first.
    static func most(of height: CGFloat) -> CGFloat {
        max(height * 0.66, min(height - 72, 320))
    }
}

/// The questions past the ends of the projects list, each docked at its end to answer
/// from there until its own row is back in view: the desktop sidebar's ask docks
/// (SidebarAskDock.tsx). They cover the rows there and take no room from the list.
struct ProjectAskDocks: View {
    @AppStorage("projectAskDockFolded") private var folded = false
    @StateObject private var keyboard = KeyboardObserver()
    @State private var current: String?
    /// What was past the ends as the keyboard came up, among the asks there were.
    @State private var held: (out: AsksOutOfView, known: Set<String>)?
    let rows: [ListEdgeRow]
    let inView: ListRowsInView
    /// Brings a row of the list into view.
    let show: (_ row: String) -> Void
    let open: (ProjectAsk) -> Void

    private var out: AsksOutOfView { AsksOutOfView(rows: rows, inView: inView.ids, cut: inView.cut) }

    var body: some View {
        let asks = rows.flatMap(\.asks)
        let docks = asks.isEmpty ? [] : AskDock.docks(asks, out: held.map { out.holding($0.out, of: $0.known) } ?? out,
                                                      current: current, folded: folded)
        GeometryReader { geo in
            ZStack {
                ForEach(docks, id: \.end) { dock in
                    ProjectDockedAsk(dock: dock, most: AskDock.most(of: geo.size.height),
                                     show: { reveal(dock.ask) },
                                     next: { current = dock.next },
                                     fold: { folded = true },
                                     unfold: {
                                         current = dock.ask.id
                                         folded = false
                                     },
                                     open: { open(dock.ask) })
                        .id(dock.ask.id)
                        .frame(maxHeight: .infinity, alignment: dock.end == .above ? .top : .bottom)
                        .transition(.opacity)
                }
            }
            .frame(maxWidth: .infinity)
            .animation(.easeOut(duration: 0.16), value: docks.map(\.ask.id))
        }
        .onChange(of: keyboard.isShown) { _, shown in
            held = shown ? (out, Set(rows.flatMap(\.asks).map(\.id))) : nil
        }
    }

    private func reveal(_ ask: ProjectAsk) {
        guard let row = rows.first(where: { $0.asks.contains { $0.id == ask.id } }) else { return }
        show(row.id)
    }
}
