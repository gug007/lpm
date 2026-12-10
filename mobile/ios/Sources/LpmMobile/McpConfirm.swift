import SwiftUI

/// What the MCP servers screens ask before they drop unsaved changes, remove a
/// server, or write a secret into a file that's usually committed. The desktop's
/// McpConfirm.
enum McpConfirm: Identifiable {
    case discard
    case remove(McpServerRow)
    case secret([String])

    var id: String {
        switch self {
        case .discard: return "discard"
        case .remove(let row): return "remove:\(row.key)"
        case .secret(let keys): return "secret:\(keys.joined(separator: ","))"
        }
    }

    var title: String {
        switch self {
        case .discard: return "Discard your changes?"
        case .remove(let row): return "Remove \(row.name)?"
        case .secret: return "Save a secret in the project's files?"
        }
    }

    var body: String {
        switch self {
        case .discard:
            return "The server you're editing has changes that aren't saved."
        case .remove(let row):
            let files = row.sources.count == 1 ? "its file" : "the \(row.sources.count) files it's in"
            return "It's taken out of \(files). Agents already running keep it until they restart."
        case .secret(let keys):
            return "\(keys.joined(separator: ", ")) will be written as plain text in the project's files, which are "
                + "usually committed and shared. Use From your shell ($) to keep it out, or switch on Just for me."
        }
    }

    var confirmLabel: String {
        switch self {
        case .discard: return "Discard"
        case .remove: return "Remove"
        case .secret: return "Save anyway"
        }
    }

    var destructive: Bool {
        if case .secret = self { return false }
        return true
    }
}

extension View {
    func mcpConfirm(_ confirm: Binding<McpConfirm?>, onConfirm: @escaping (McpConfirm) -> Void) -> some View {
        alert(confirm.wrappedValue?.title ?? "", isPresented: Binding(
            get: { confirm.wrappedValue != nil },
            set: { if !$0 { confirm.wrappedValue = nil } }
        ), presenting: confirm.wrappedValue) { c in
            Button("Cancel", role: .cancel) {}
            Button(c.confirmLabel, role: c.destructive ? .destructive : nil) { onConfirm(c) }
        } message: { c in
            Text(c.body)
        }
    }

    /// The store's toast at the foot of the screen, gone after a few seconds.
    func mcpToast(_ store: McpServersStore) -> some View {
        modifier(McpToastHost(store: store))
    }
}

private struct McpToastHost: ViewModifier {
    let store: McpServersStore

    func body(content: Content) -> some View {
        content
            .overlay(alignment: .bottom) {
                if let toast = store.toast {
                    HStack(spacing: 8) {
                        Image(systemName: toast.failed ? "exclamationmark.triangle.fill" : "checkmark.circle.fill")
                            .foregroundStyle(toast.failed ? Color.orange : Color.green)
                        Text(toast.text)
                            .foregroundStyle(.white)
                            .lineLimit(3)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .font(.footnote)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 9)
                    .background(.black.opacity(0.8), in: Capsule())
                    .padding(.horizontal, 16)
                    .padding(.bottom, 12)
                    .id(toast.id)
                    .transition(.opacity.combined(with: .offset(y: 8)))
                    .allowsHitTesting(false)
                    .task(id: toast.id) {
                        UIAccessibility.post(notification: .announcement, argument: toast.text)
                        try? await Task.sleep(for: .seconds(6))
                        if !Task.isCancelled { store.dismiss(toast.id) }
                    }
                }
            }
            .animation(.easeOut(duration: 0.2), value: store.toast)
    }
}
