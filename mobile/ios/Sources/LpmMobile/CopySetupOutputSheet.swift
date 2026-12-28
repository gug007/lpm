import SwiftUI

/// What a copy's setup prints, as it prints it.
struct CopySetupOutputSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let project: String

    private var text: String { model.copyWork.output[project] ?? "" }
    private var isOver: Bool { !model.projects.contains { $0.name == project && $0.setup != nil } }

    var body: some View {
        NavigationStack {
            ScrollView {
                LogText(text: text)
                    .padding()
            }
            .defaultScrollAnchor(.bottom)
            .overlay {
                if text.isEmpty { Text("Nothing printed yet.").foregroundStyle(.secondary) }
            }
            .safeAreaInset(edge: .bottom) {
                if isOver {
                    Text("The setup is over.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity)
                        .padding(12)
                        .background(Color(.systemBackground))
                }
            }
            .navigationTitle("Setup output")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationBackground(Color(.systemBackground))
        .preferredColorScheme(.dark)
        .task(id: model.link.isReady) {
            if model.link.isReady { model.copyWork.read(project) }
        }
        .onDisappear { model.copyWork.stopReading(project) }
    }
}
