import SwiftUI

/// One of the requests on a shared sheet: its prompt and file, with its own Edit
/// and a way to leave it out.
struct GenerateBatchRow: View {
    let request: GenerateRequest
    let facts: [String]
    @Binding var prompt: String
    @Binding var editing: Bool
    let busy: Bool
    let onLeaveOut: () -> Void

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            if let source = request.source {
                GenerateSourceThumb(request: request, source: source, side: 40)
            }
            VStack(alignment: .leading, spacing: 4) {
                if editing {
                    TextField(request.isSpeech ? "Text to speak" : "Prompt", text: $prompt, axis: .vertical)
                        .lineLimit(3...8)
                } else {
                    Text(prompt).font(.subheadline).lineLimit(3)
                }
                Text(([request.out] + facts).joined(separator: " · "))
                    .font(.caption.monospaced())
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .truncationMode(.middle)
                if let source = request.source { GenerateSourceLine(source: source) }
                Button(editing ? "Done" : "Edit") { editing.toggle() }
                    .font(.footnote)
                    .accessibilityLabel(editing ? "Done" : "Edit the prompt of \(request.out)")
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Button(action: onLeaveOut) {
                Image(systemName: "xmark")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.secondary)
                    .frame(width: 32, height: 32)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(busy)
            .accessibilityLabel("Don't make \(request.out)")
        }
        .padding(.vertical, 12)
        .padding(.leading, 14)
        .padding(.trailing, 6)
    }
}
