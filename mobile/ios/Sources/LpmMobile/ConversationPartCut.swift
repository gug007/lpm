import SwiftUI

/// How much of a part was left out, at the side it's missing from, and the way to read
/// all of it. The desktop's ConversationPartCut.
struct ConversationPartCut: View {
    let missing: String
    let load: (() async throws -> Void)?
    /// As it's asked for.
    var onAsk: () -> Void = {}
    /// Once all of it is here.
    var onLoaded: () -> Void = {}
    @State private var loading = false
    @State private var failed = false

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(missing)
                .foregroundStyle(.secondary)
                .monospacedDigit()
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 8)
            if load != nil {
                Button(loading ? "Loading…" : "Load All") {
                    onAsk()
                    loading = true
                }
                .fontWeight(.semibold)
                .buttonStyle(.borderless)
                .disabled(loading)
                .fixedSize()
            }
        }
        .font(.footnote)
        .frame(minHeight: 28)
        .task(id: loading) {
            guard loading, let load else { return }
            do {
                try await load()
                onLoaded()
            } catch {
                failed = true
            }
            loading = false
        }
        .alert("Couldn't load the rest", isPresented: $failed) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Try again in a moment.")
        }
    }
}
