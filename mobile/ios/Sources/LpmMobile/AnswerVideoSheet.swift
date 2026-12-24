import SwiftUI

/// How far a video of an answer goes, the last one picked checked: a tap starts it.
struct AnswerVideoSheet: View {
    @Environment(\.dismiss) private var dismiss
    let depth: AnswerVideoDepth
    let onPick: (AnswerVideoDepth) -> Void
    @State private var height: CGFloat = 320

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Explain this answer in a video")
                .font(.headline)
                .accessibilityAddTraits(.isHeader)
            VStack(spacing: 0) {
                ForEach(AnswerVideoDepth.allCases) { option in
                    if option != AnswerVideoDepth.allCases.first { Divider().padding(.leading, 44) }
                    row(option)
                }
            }
            .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            Text("Your Mac makes it in 5 to 15 minutes. You’ll get a notification when it’s ready.")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, 20)
        .padding(.top, 28)
        .padding(.bottom, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        .presentationDetents([.height(height)])
        .presentationDragIndicator(.visible)
    }

    private func row(_ option: AnswerVideoDepth) -> some View {
        Button {
            Haptics.tap()
            onPick(option)
            dismiss()
        } label: {
            HStack(spacing: 10) {
                Image(systemName: "checkmark")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(AgentPause.tint)
                    .opacity(option == depth ? 1 : 0)
                    .frame(width: 20)
                Text(option.name)
                Spacer(minLength: 12)
                Text(option.length).foregroundStyle(.secondary)
            }
            .padding(.horizontal, 14)
            .frame(minHeight: 50)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(option.name), \(option.length)")
        .accessibilityAddTraits(option == depth ? [.isButton, .isSelected] : .isButton)
    }
}
