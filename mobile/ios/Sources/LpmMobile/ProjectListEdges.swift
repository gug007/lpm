import SwiftUI

/// One row under Projects, as the ends of the list read it: where it sits, and the
/// agent it stands for, if any. Rows off screen aren't drawn and can't be measured,
/// so the list's own order is what says which end a row has gone past.
struct ListEdgeRow: Equatable {
    let id: String
    /// One state for each agent worth raising, on an agent's line or a folded header.
    var states: [EdgeTone] = []
    /// The agents among them that wait on you, for the docks at the ends of the list.
    var asks: [ProjectAsk] = []

    /// Rows go by the ids the list's own `ForEach` knows them by, to scroll to one.
    static func folderID(_ id: String) -> String { "g:" + id }
    static func machineID(_ id: String) -> String { "m:" + id }
    static func pinnedID(_ name: String) -> String { "pin:" + name }
    static let tipID = "tip"
    static func usageID(_ id: String) -> String { usagePrefix + id }
    private static let usagePrefix = "u:"

    /// A usage row: the section the list ends on, so one on screen with none of
    /// the projects means they're all above.
    static func isUsage(_ id: String) -> Bool { id.hasPrefix(usagePrefix) }

    static func projectID(_ name: String, machine: String? = nil) -> String {
        "p:\(machine ?? "")/\(name)"
    }

    static func agentID(_ id: String, project: String, machine: String? = nil) -> String {
        "a:\(machine ?? "")/\(project)/\(id)"
    }

    /// A project's row and the agent lines under it. `asking` is whether its waiting
    /// agents can be reached from here.
    static func project(_ project: Project, machine: String? = nil, agents: [ProjectAgentRow],
                        asking: Bool) -> [ListEdgeRow] {
        [ListEdgeRow(id: projectID(project.name, machine: machine))] + agents.map {
            ListEdgeRow(id: agentID($0.id, project: project.name, machine: machine), states: [$0].edgeStates,
                        asks: asking ? ProjectAsk.all(project, machine: machine, agents: [$0]) : [])
        }
    }

    /// This row without the ask of the agent whose tab is on screen, beside the list:
    /// its question is already in front of you.
    func leavingOut(_ terminalOnScreen: String?) -> ListEdgeRow {
        guard let terminalOnScreen, !asks.isEmpty else { return self }
        var row = self
        row.asks.removeAll { $0.terminal == terminalOnScreen }
        return row
    }

    /// The first and last of `rows` on screen. With none of Projects there, the tip,
    /// Pinned or Usage rows that are say which side of it the list has stopped on.
    static func shown(_ rows: [ListEdgeRow], inView: Set<String>) -> (first: Int, last: Int)? {
        guard !inView.isEmpty else { return nil }
        let shown = rows.indices.filter { inView.contains(rows[$0].id) }
        let first = shown.first ?? (inView.contains(where: isUsage) ? rows.endIndex : 0)
        return (first, shown.last ?? first - 1)
    }
}

/// What the ends of the list speak up about, most urgent first. An agent its plan's
/// limit stopped is told apart from one that failed.
enum EdgeTone: Int, CaseIterable {
    case needsYou, error, limit, working

    init?(_ state: AgentState) {
        switch state {
        case .needsYou: self = .needsYou
        case .error: self = .error
        case .working: self = .working
        case .done, .idle: return nil
        }
    }
}

extension [ProjectAgentRow] {
    /// One state for each agent still going or waiting on someone, a tab's other
    /// agents included. Finished agents stay out, as they do from a folded folder
    /// on the desktop, and so does a row already looked at, however it ended.
    var edgeStates: [EdgeTone] {
        filter { !$0.seen }.flatMap { row in
            [row.limit == nil ? EdgeTone(row.state) : .limit].compactMap { $0 } + row.shared.compactMap(EdgeTone.init)
        }
    }
}

/// Each agent past an end of the list, most urgent first.
struct AgentsOutOfView: Equatable {
    var above: [EdgeTone] = []
    var below: [EdgeTone] = []

    init(rows: [ListEdgeRow], inView: Set<String>) {
        guard let shown = ListEdgeRow.shown(rows, inView: inView) else { return }
        above = Self.agents(rows[..<shown.first])
        below = Self.agents(rows[(shown.last + 1)...])
    }

    private static func agents(_ rows: ArraySlice<ListEdgeRow>) -> [EdgeTone] {
        rows.flatMap(\.states).sorted { $0.rawValue < $1.rawValue }
    }
}

/// Where each of `count` agents' pieces sits along a line `width` long: equal
/// pieces 2 apart, 6 after every fifth so a long run still reads in fives, on
/// whole points so the gaps stay sharp. Pieces that no longer fit are left off.
private func edgeLineSpans(count: Int, width: CGFloat) -> [Range<CGFloat>] {
    guard count > 0 else { return [] }
    let gap: CGFloat = 2
    let wide = gap * 3
    let gaps = CGFloat(count - 1) * gap + CGFloat((count - 1) / 5) * (wide - gap)
    let unit = max((width - gaps) / CGFloat(count), gap)
    var spans: [Range<CGFloat>] = []
    var position: CGFloat = 0
    for piece in 1...count {
        let start = position.rounded()
        guard start < width else { break }
        position += unit
        spans.append(start..<min(position.rounded(), width))
        position += piece % 5 == 0 ? wide : gap
    }
    return spans
}

/// Which rows have at least half of themselves showing in the list's visible box.
/// A row under the translucent bar is still on screen to the system, so `onAppear`
/// alone would leave its agent unreported until it had left the display.
@Observable
final class ListRowsInView {
    private(set) var ids: Set<String> = []
    /// The end each row on the display is cut off at. One too tall to ever show whole
    /// goes by its middle, as `ids` does.
    private(set) var cut: [String: ListEnd] = [:]
    var viewport: CGRect = .zero

    fileprivate func set(_ id: String, _ place: ListRowPlace) {
        if place.inView != ids.contains(id) {
            if place.inView { ids.insert(id) } else { ids.remove(id) }
        }
        if cut[id] != place.cut { cut[id] = place.cut }
    }
}

struct ListRowPlace: Equatable {
    var inView = false
    var cut: ListEnd?

    init() {}

    init(row: CGRect, viewport: CGRect) {
        inView = row.midY >= viewport.minY && row.midY <= viewport.maxY
        // Rows land on fractions of a point.
        let slack: CGFloat = 1
        let tall = row.height > viewport.height
        if (tall ? row.midY : row.minY + slack) < viewport.minY {
            cut = .above
        } else if (tall ? row.midY : row.maxY - slack) > viewport.maxY {
            cut = .below
        }
    }
}

private struct ListRowTracker: View {
    @Environment(ListRowsInView.self) private var rows: ListRowsInView?
    @State private var place = ListRowPlace()
    let id: String

    var body: some View {
        if let rows {
            let viewport = rows.viewport
            Color.clear
                .onGeometryChange(for: ListRowPlace.self) { geo in
                    ListRowPlace(row: geo.frame(in: .global), viewport: viewport)
                } action: { now in
                    place = now
                    rows.set(id, now)
                }
                .onAppear { rows.set(id, place) }
                .onDisappear { rows.set(id, ListRowPlace()) }
        }
    }
}

extension View {
    /// Reports this list row to the `ListRowsInView` in the environment. It rides
    /// in the row's background: a modifier wrapping the row hides the row's insets,
    /// separators and swipe actions from the List.
    func tracksListRow(_ id: String) -> some View {
        background { ListRowTracker(id: id) }
    }

    /// Lines the ends of a list when an agent sits past them, and docks there what one
    /// waiting on you asks. The bottom line hugs the display, since rows run on under
    /// the home indicator, or the bottom bar's top with the tabs up, since rows under
    /// those can't be read.
    func showsAgentEdges(rows: [ListEdgeRow], inView: ListRowsInView, overTabs: Bool,
                         open: @escaping (ProjectAsk) -> Void) -> some View {
        ScrollViewReader { scroll in
            agentEdges(rows: rows, inView: inView, overTabs: overTabs)
                .overlay {
                    ProjectAskDocks(rows: rows, inView: inView, show: { row in
                        withAnimation { scroll.scrollTo(row, anchor: .center) }
                    }, open: open)
                }
        }
    }

    private func agentEdges(rows: [ListEdgeRow], inView: ListRowsInView, overTabs: Bool) -> some View {
        environment(inView)
            .onGeometryChange(for: CGRect.self) { geo in
                var box = geo.frame(in: .global)
                if !overTabs { box.size.height += geo.safeAreaInsets.bottom }
                return box
            } action: { inView.viewport = $0 }
            .overlay { ListAgentEdges(rows: rows, inView: inView, overTabs: overTabs) }
    }
}

private struct ListAgentEdges: View {
    let rows: [ListEdgeRow]
    let inView: ListRowsInView
    let overTabs: Bool

    var body: some View {
        let edges = AgentsOutOfView(rows: rows, inView: inView.ids)
        let asks = AsksOutOfView(rows: rows, inView: inView.ids, cut: inView.cut)
        VStack(spacing: 0) {
            ListEdgeLine(states: line(edges.above, docked: !asks.above.isEmpty))
            Spacer(minLength: 0)
            ListEdgeLine(states: line(edges.below, docked: !asks.below.isEmpty))
        }
        .ignoresSafeArea(edges: overTabs ? [] : .bottom)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    /// The dock at an end speaks for those waiting past it.
    private func line(_ states: [EdgeTone], docked: Bool) -> [EdgeTone] {
        docked ? states.filter { $0 != .needsYou } : states
    }
}

/// A piece per agent, each state's pieces drawn as one shape so they sweep and
/// pulse together.
private struct ListEdgeLine: View {
    let states: [EdgeTone]

    var body: some View {
        ZStack {
            ForEach(EdgeTone.allCases.filter(states.contains), id: \.self) { tone in
                run(EdgePieces(states: states, tone: tone), tone).transition(.opacity)
            }
        }
        .frame(height: 2)
        .animation(.easeOut(duration: 0.16), value: states)
    }

    @ViewBuilder
    private func run(_ pieces: EdgePieces, _ tone: EdgeTone) -> some View {
        switch tone {
        case .needsYou: pieces.agentTone(.needsYou)
        case .error: pieces.agentTone(.error)
        case .limit: pieces.foregroundStyle(AgentLimit.tint)
        case .working: pieces.agentTone(.working)
        }
    }
}

/// `tone`'s pieces of a line split for each agent in `states`.
private struct EdgePieces: Shape {
    let states: [EdgeTone]
    let tone: EdgeTone

    func path(in rect: CGRect) -> Path {
        var path = Path()
        for (span, state) in zip(edgeLineSpans(count: states.count, width: rect.width), states) where state == tone {
            path.addRect(CGRect(x: rect.minX + span.lowerBound, y: rect.minY,
                                width: span.upperBound - span.lowerBound, height: rect.height))
        }
        return path
    }
}
