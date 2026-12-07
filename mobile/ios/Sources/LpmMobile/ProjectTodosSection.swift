import SwiftUI

/// What the project's to-dos section has open: a to-do, a new one, the project's
/// whole list, and the tab a run opened.
struct ProjectTodoScreens {
    var opened: TodoItem?
    var adding = false
    var all = false
    var openTerminal: TerminalTarget?
}

/// The project's to-dos under its services: what needs your review, what's running,
/// then what's next, each opening as it does on the To-dos screen, and a new one
/// for the project. Only on a Mac that keeps to-dos.
struct ProjectTodosSection: View {
    @Environment(AppModel.self) private var model
    let project: String
    @Binding var screens: ProjectTodoScreens

    private var scope: TodoScope { .project(project) }

    var body: some View {
        if model.todos.available {
            let open = TodoListing.sections(model.todos.items, scope).flatMap(\.items)
            Section {
                ForEach(open.prefix(TodoListing.upNext)) { todo in
                    TodoListRow(todo: todo, scope: scope, projectLabel: nil) { screens.opened = todo }
                        .compactRow()
                }
                Button { screens.adding = true } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "plus")
                        Text("New To-do")
                    }
                }
                .compactRow()
            } header: {
                HStack {
                    SectionTitle(text: open.isEmpty ? "To-dos" : "To-dos · \(open.count)")
                    Spacer()
                    if !open.isEmpty {
                        Button("See all") { screens.all = true }
                            .font(.subheadline)
                            .textCase(nil)
                    }
                }
            }
        }
    }
}

extension View {
    /// The sheets and screens the project's to-dos section opens.
    func projectTodoScreens(_ screens: Binding<ProjectTodoScreens>, project: String) -> some View {
        modifier(ProjectTodoScreensHost(screens: screens, project: project))
    }
}

private struct ProjectTodoScreensHost: ViewModifier {
    @Environment(AppModel.self) private var model
    @Binding var screens: ProjectTodoScreens
    let project: String

    private var store: TodosStore { model.todos }

    func body(content: Content) -> some View {
        content
            .sheet(item: $screens.opened) { todo in
                TodoSheet(todo: todo) { ref in
                    screens.opened = nil
                    screens.openTerminal = TerminalTarget(project: ref.project, terminalId: ref.tab)
                }
                .environment(model)
            }
            .sheet(isPresented: $screens.adding) {
                TodoNewSheet(project: project).environment(model)
            }
            .navigationDestination(isPresented: $screens.all) {
                TodosScreen(scope: .project(project)).environment(model)
            }
            .navigationDestination(item: $screens.openTerminal) { target in
                NotificationTerminalDestination(projectName: target.project, terminalId: target.terminalId)
                    .environment(model)
            }
            // The To-dos screen says so itself while it's open.
            .alert("Couldn't Change the To-do", isPresented: Binding(
                get: { store.error != nil && !screens.all && screens.openTerminal == nil },
                set: { if !$0 { store.error = nil } }
            )) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(store.error ?? "")
            }
    }
}
