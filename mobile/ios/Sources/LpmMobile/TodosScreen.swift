import SwiftUI

/// The Mac's to-dos, the desktop's To-dos page: what needs your review, what's
/// running, then what's next and later, each with its project, and one project's
/// at a tap of its chip. Pick one to run it with an agent on the Mac.
struct TodosScreen: View {
    @Environment(AppModel.self) private var model
    @State private var scope: TodoScope = .all
    @State private var adding = false
    @State private var opened: TodoItem?
    @State private var showDone = false
    @State private var openTerminal: TerminalTarget?

    private var store: TodosStore { model.todos }

    var body: some View {
        let sections = TodoListing.sections(store.items, scope)
        let done = TodoListing.recentlyDone(store.items, scope)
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
            if !done.isEmpty {
                Section {
                    DisclosureGroup(isExpanded: $showDone) {
                        ForEach(done) { row($0) }
                    } label: {
                        Text("Done this week (\(done.count))")
                    }
                }
            }
        }
        .overlay {
            if store.loaded && sections.isEmpty && done.isEmpty {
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
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { adding = true } label: { Image(systemName: "plus") }
                    .accessibilityLabel("New To-do")
            }
        }
        .refreshable { store.load() }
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
        .alert("Couldn't Change the To-do", isPresented: Binding(
            get: { store.error != nil }, set: { if !$0 { store.error = nil } }
        )) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(store.error ?? "")
        }
    }

    private var scopeProject: String {
        if case .project(let name) = scope { return name }
        return ""
    }

    private func row(_ todo: TodoItem) -> some View {
        Button { opened = todo } label: {
            TodoRowView(
                todo: todo,
                projectLabel: scope == .all ? model.todoProjectTitle(todo.project) : nil,
                agentLabel: { providerMeta($0).short },
                onTick: { store.setDone(todo, todo.status != .done) },
                onRun: { opened = todo }
            )
        }
        .buttonStyle(.plain)
        .swipeActions(edge: .leading) {
            if todo.status != .running {
                Button(todo.status == .done ? "Not Done" : "Done") { store.setDone(todo, todo.status != .done) }
                    .tint(.green)
            }
        }
        .swipeActions(edge: .trailing) {
            Button("Delete", role: .destructive) { store.remove(todo) }
        }
        .contextMenu {
            if todo.status == .todo {
                Button { store.moveToTop(todo, in: scope) } label: {
                    Label("Move to Top", systemImage: "arrow.up.to.line")
                }
            }
            Button(role: .destructive) { store.remove(todo) } label: {
                Label("Delete", systemImage: "trash")
            }
        }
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
