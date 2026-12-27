import SwiftUI

/// Asks before a turn, or one file of it, is undone, saying what goes back, what stays
/// and the files it changes. The desktop's UndoTurnDialog.
struct UndoTurnQuestion: View {
    let ask: UndoTurnAsk
    let onAnswer: (Bool) -> Void
    @State private var height: CGFloat = 280

    var body: some View {
        let plan = ask.plan
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(UndoTurnText.title(plan, file: ask.target.file))
                    .font(.headline)
                    .accessibilityAddTraits(.isHeader)
                ForEach(UndoTurnText.text(plan, prompt: ask.target.prompt, file: ask.target.file), id: \.self) { line in
                    Text(line)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                if ask.target.file == nil, !plan.list.isEmpty {
                    UndoTurnFiles(files: plan.list, total: plan.files)
                }
                HStack(spacing: 12) {
                    button("Cancel") { onAnswer(false) }
                        .buttonStyle(.bordered)
                    button(UndoTurnText.confirm(plan, file: ask.target.file)) { onAnswer(true) }
                        .buttonStyle(.borderedProminent)
                        .tint(plan.applies ? .accentColor : .red)
                }
                .controlSize(.large)
                .padding(.top, 6)
            }
            .fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, 20)
            .padding(.top, 28)
            .padding(.bottom, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .presentationDetents([.height(height)])
        .presentationDragIndicator(.visible)
        // See-through, the words fade over a dark terminal.
        .presentationBackground(Color(.systemBackground))
    }

    private func button(_ title: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .fontWeight(.semibold)
                .frame(maxWidth: .infinity)
        }
    }
}
