import SwiftUI

/// Over the message box while it writes the answer to the agent's question
/// (AskAnswer.swift): which question, a plan's other way to send it (with a yes),
/// and a way out that keeps what's written. The desktop's ComposerAskBanner.
struct ComposerAskBanner: View {
    let target: AskAnswerTarget
    let canSend: Bool
    let onApprove: () -> Void
    let onCancel: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                Image(systemName: "pencil.line")
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(.orange)
                    .accessibilityHidden(true)
                let about = target.about
                (Text(target.label).fontWeight(.medium).foregroundColor(.orange)
                    + Text(about.isEmpty ? "" : " · \(about)").foregroundColor(.secondary))
                    .font(.footnote)
                    .lineLimit(1)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button(action: onCancel) {
                    Image(systemName: "xmark")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .frame(width: 28, height: 28)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Don't answer here")
            }
            if target.plan {
                Button(action: onApprove) {
                    Text("Approve with this feedback")
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(.primary)
                        .padding(.horizontal, 10)
                        .frame(minHeight: 28)
                        .background(Color.primary.opacity(0.08),
                                    in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .disabled(!canSend)
                .opacity(canSend ? 1 : 0.45)
                .padding(.leading, 22)
                .padding(.bottom, 4)
            }
        }
        .padding(.leading, 10)
        .padding(.trailing, 4)
        .padding(.vertical, 2)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.orange.opacity(0.1), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}
