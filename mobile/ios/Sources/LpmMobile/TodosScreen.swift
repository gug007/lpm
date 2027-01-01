import SwiftUI

/// The Mac's to-dos, the desktop's To-dos page: what needs your answer or your
/// review, what's running, then what's next and later, each with its project, and one project's
/// at a tap of its chip. Pick one to run it with an agent on the Mac.
struct TodosScreen: View {
    @Environment(AppModel.self) private var model
    @State private var scope: TodoScope
    @State private var adding = false
    @State private var opened: TodoItem?
    @State private var showDone = false
    @State private var showEarlier = false
    @State private var openTerminal: TerminalTarget?

    private var store: TodosStore { model.todos }

    init(scope: TodoScope = .all) {
        _scope = State(initialValue: scope)
    }

    var body: some View {
        let sections = TodoListing.sections(store.items, scope, asks: model.todoNeedsYou)
        let done = TodoListing.done(store.items, scope)
        List {
            Section {
                chips
                    .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
                    .listRowBackground(Color.clear)
            }
            ForEach(sections) { section in
                Section(section.label) {
                    ForEach(section.items) { row($0) }
                }
            }
            if !done.week.isEmpty || !done.earlier.isEmpty {
                // Past the week, the earlier ones wait behind a line at its end.
                let listed = done.week.isEmpty || (showDone && showEarlier)
                Section {
                    if !done.week.isEmpty {
                        DisclosureGroup("Done this week (\(done.week.count))", isExpanded: $showDone) {
                            ForEach(done.week) { row($0) }
                            if !listed, !done.earlier.isEmpty {
                                Button("Show \(done.earlier.count) from earlier") {
                                    withAnimation { showEarlier = true }
                                }
                                .font(.subheadline)
                            }
                        }
                    }
                    if listed, !done.earlier.isEmpty {
                        DisclosureGroup("Done earlier (\(done.earlier.count))", isExpanded: $showEarlier) {
                            ForEach(done.earlier) { row($0) }
                        }
                    }
                }
            }
        }
        .overlay {
            if store.loaded && sections.isEmpty && done.week.isEmpty && done.earlier.isEmpty {
                ContentUnavailableView {
                    Label(scope == .all ? "Nothing to do yet" : "Nothing to do here yet", systemImage: "checklist")
                } description: {
                    Text("Write down work for later, then run it with an agent when you're ready.")
                } actions: {
                    Button("New To-do") { adding = true }
                }
            } else if !store.loaded {
                ProgressView()
            }
        }
        .navigationTitle("To-dos")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { adding = true } label: { Image(systemName: "plus") }
                    .accessibilityLabel("New To-do")
            }
        }
        .refreshable { store.load() }
        .todoUndoBar(store)
        .task { store.load() }
        .sheet(isPresented: $adding) {
            TodoNewSheet(project: scopeProject)
        }
        .sheet(item: $opened) { todo in
            TodoSheet(todo: todo) { ref in
                opened = nil
                openTerminal = TerminalTarget(project: ref.project, terminalId: ref.tab)
            }
        }
        .navigationDestination(item: $openTerminal) { target in
            NotificationTerminalDestination(projectName: target.project, terminalId: target.terminalId)
        }
        .todoErrorAlert(store, shown: opened == nil)
    }

    private var scopeProject: String {
        if case .project(let name) = scope { return name }
        return ""
    }

    private func row(_ todo: TodoItem) -> some View {
        TodoListRow(todo: todo, scope: scope,
                    projectLabel: scope == .all ? model.todoProjectTitle(todo.project) : nil) { opened = todo }
    }

    private var chips: some View {
        let order = model.projects.map(\.name)
        let projects = TodoListing.projects(store.items, order: order)
        let inbox = TodoListing.openCount(store.items, .inbox)
        return ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 7) {
                chip("All", TodoListing.openCount(store.items), .all)
                if inbox > 0 { chip(TodoListing.inbox, inbox, .inbox) }
                ForEach(projects, id: \.self) { name in
                    chip(model.todoProjectTitle(name), TodoListing.openCount(store.items, .project(name)), .project(name))
                }
            }
            .padding(.horizontal, 2)
        }
    }

    private func chip(_ label: String, _ count: Int, _ target: TodoScope) -> some View {
        let on = scope == target
        return Button { scope = target } label: {
            HStack(spacing: 5) {
                Text(label)
                Text("\(count)").foregroundStyle(on ? Color(.systemBackground).opacity(0.6) : .secondary)
            }
            .font(.subheadline)
            .padding(.horizontal, 12)
            .frame(height: 30)
            .background(Capsule().fill(on ? Color.primary : Color(.secondarySystemGroupedBackground)))
            .foregroundStyle(on ? Color(.systemBackground) : .primary)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}
