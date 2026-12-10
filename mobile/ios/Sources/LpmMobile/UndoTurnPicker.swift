import SwiftUI

/// "Undo last turn…" from a tab's menu, for an agent whose turns aren't shown as a
/// chat: its recent turns lpm can undo, newest first. Picking one asks as the chat
/// does. The desktop's UndoTurnPicker.
struct UndoTurnPicker: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let terminal: String
    let onPick: (TurnCheckpoint) -> Void
    @State private var turns: [TurnCheckpoint]?
    @State private var error: String?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(turns ?? []) { turn in
                        Button { onPick(turn) } label: {
                            HStack {
                                Text("Started \(relativeAgo(Int(turn.at.timeIntervalSince1970)))")
                                    .foregroundStyle(Color.primary)
                                Spacer()
                                Text(UndoTurnText.turnLabel(turn))
                                    .font(.footnote)
                                    .foregroundStyle(Color.secondary)
                            }
                        }
                    }
                } header: {
                    Text(error ?? (turns?.isEmpty == true ? UndoTurnText.noTurns : UndoTurnText.pickText))
                        .textCase(nil)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
            }
            .overlay {
                if turns == nil, error == nil { ProgressView() }
            }
            .navigationTitle(UndoTurnText.pickTitle)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .task {
            do {
                turns = try await model.undoableTurns(terminal: terminal)
            } catch {
                self.error = error.localizedDescription
            }
        }
    }
}
