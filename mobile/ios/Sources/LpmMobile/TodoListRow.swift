import SwiftUI

/// A to-do as a list shows it: a tap opens it, as Run does to pick the agent, a
/// swipe ticks or deletes it, and a hold moves a waiting one to the top of what
/// `scope` lists, unless it waits for its day.
struct TodoListRow: View {
    @Environment(AppModel.self) private var model
    let todo: TodoItem
    let scope: TodoScope
    /// The project's name for its tag; nil leaves the tag out (one project's list).
    let projectLabel: String?
    let onOpen: () -> Void

    private var store: TodosStore { model.todos }

    var body: some View {
        Button(action: onOpen) {
            TodoRowView(
                todo: todo,
                projectLabel: projectLabel,
                agentLabel: { providerMeta($0).short },
                asks: model.todoNeedsYou(todo),
                onTick: { store.setDone(todo, todo.status != .done) },
                onRun: onOpen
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
            if todo.status == .todo && todo.nextOn.isEmpty {
                Button { store.moveToTop(todo, in: scope) } label: {
                    Label("Move to Top", systemImage: "arrow.up.to.line")
                }
            }
            Button(role: .destructive) { store.remove(todo) } label: {
                Label("Delete", systemImage: "trash")
            }
        }
    }
}
