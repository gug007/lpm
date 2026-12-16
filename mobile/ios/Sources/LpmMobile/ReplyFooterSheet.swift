import SwiftUI

/// Which buttons and details sit under a turn's reply, opened from its More menu as
/// the desktop's footer panel is. Every switch reaches every conversation's replies.
struct ReplyFooterSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Binding var footer: ReplyFooter
    /// Reading aloud is on, so replies have the button to show.
    let canRead: Bool
    /// The Mac keeps pins, so replies have the button to show.
    var canPin = false
    /// This reply's own details, said beside their switches.
    let samples: [ReplyFooterItem: String]

    var body: some View {
        NavigationStack {
            Form {
                Section("Buttons") {
                    ForEach(ReplyFooterItem.buttons.filter { ($0 != .read || canRead) && ($0 != .pin || canPin) }) { toggle($0) }
                    HStack {
                        Text("More")
                        Spacer()
                        Label("Always Shown", systemImage: "lock.fill")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                }
                Section {
                    ForEach(ReplyFooterItem.details) { toggle($0) }
                } header: {
                    Text("Details")
                } footer: {
                    Text("Applies to every conversation on this phone.")
                }
                Section {
                    Button("Reset to Default") { footer = ReplyFooter() }
                        .disabled(footer.isDefault)
                }
            }
            .navigationTitle("Reply Footer")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func toggle(_ item: ReplyFooterItem) -> some View {
        Toggle(isOn: Binding(get: { footer.shows(item) }, set: { footer = footer.with(item, shown: $0) })) {
            VStack(alignment: .leading, spacing: 2) {
                Text(item.label)
                if let sample = samples[item] {
                    Text(sample).font(.caption).foregroundStyle(.secondary)
                }
            }
        }
    }
}
