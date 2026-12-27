import SwiftUI

/// Copies a part whole, folded or cut or not. The desktop's ConversationPartCopy.
struct ConversationPartCopy: View {
    let part: ConversationPart
    /// Reads all of a part that's cut.
    var read: (() async throws -> String)?
    @State private var reading = false
    @State private var copied = false
    @State private var failed = false

    var body: some View {
        if part.isCut, let read {
            Button { reading = true } label: {
                Image(systemName: copied ? "checkmark" : "doc.on.doc")
                    .font(.caption)
                    .foregroundStyle(copied ? Color.green : Color.secondary)
                    .opacity(reading ? 0.4 : 1)
                    .frame(width: 28, height: 28)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(reading)
            .accessibilityLabel(copied ? "Copied" : "Copy \(part.label)")
            .task(id: reading) {
                guard reading else { return }
                do {
                    UIPasteboard.general.string = try await read()
                    Haptics.tap()
                    copied = true
                } catch {
                    failed = true
                }
                reading = false
            }
            .task(id: copied) {
                guard copied else { return }
                try? await Task.sleep(for: .seconds(1.5))
                copied = false
            }
            .modifier(CopyFailedAlert(failed: $failed))
        } else {
            CopyIconButton(text: part.held, label: "Copy \(part.label)", size: CGSize(width: 28, height: 28), font: .caption)
        }
    }
}

/// Says that the rest of a cut part couldn't be read to copy it.
struct CopyFailedAlert: ViewModifier {
    @Binding var failed: Bool

    func body(content: Content) -> some View {
        content.alert("Copy failed", isPresented: $failed) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Couldn't read the rest of it. Try again in a moment.")
        }
    }
}
