import SwiftUI

/// The horizontal row of queued attachment chips above the composer input. Each
/// chip shows an image or video thumbnail or a file glyph + name, its upload state
/// (spinner and progress / failed), and a remove button; tapping opens a preview. The Mac path
/// each upload returns is held on the chip and appended to the message on send —
/// it never appears in the text field.
struct ComposerAttachments: View, Equatable {
    let attachments: [Attachment]
    let onRetry: (UUID) -> Void
    let onRemove: (UUID) -> Void
    @State private var previewing: Attachment?

    // Only re-render when the chips' rendered content actually changes (add/remove,
    // upload state, thumbnail arrival) — not on every keystroke that re-runs the
    // parent composer body. Closures are excluded from the comparison.
    static func == (a: ComposerAttachments, b: ComposerAttachments) -> Bool {
        a.attachments.map(\.renderToken) == b.attachments.map(\.renderToken)
    }

    var body: some View {
        if !attachments.isEmpty {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(attachments) { att in
                        AttachmentChip(attachment: att,
                                       onTap: { att.isFailed ? onRetry(att.id) : (previewing = att) },
                                       onRemove: { onRemove(att.id) })
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
            }
            .sheet(item: $previewing) { att in
                AttachmentPreview(attachment: att)
            }
        }
    }
}

private struct AttachmentChip: View {
    let attachment: Attachment
    let onTap: () -> Void
    let onRemove: () -> Void

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Button(action: onTap) {
                content
                    .frame(width: 116, height: 56)
                    .background(SwiftUI.Color.primary.opacity(0.08))
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(SwiftUI.Color.primary.opacity(0.08)))
            }
            .buttonStyle(.plain)

            Button(action: onRemove) {
                Image(systemName: "xmark.circle.fill")
                    .font(.system(size: 18))
                    .symbolRenderingMode(.palette)
                    .foregroundStyle(.white, .black.opacity(0.55))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Remove")
            .offset(x: 6, y: -6)
        }
    }

    @ViewBuilder private var content: some View {
        HStack(spacing: 8) {
            thumbnail
            VStack(alignment: .leading, spacing: 2) {
                Text(attachment.filename)
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                    .truncationMode(.middle)
                statusLine
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 8)
    }

    @ViewBuilder private var thumbnail: some View {
        if let image = attachment.thumbnail {
            Image(uiImage: image)
                .resizable()
                .aspectRatio(contentMode: .fill)
                .frame(width: 38, height: 38)
                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                .overlay {
                    if attachment.kind == .video {
                        Image(systemName: "play.fill")
                            .font(.system(size: 12))
                            .foregroundStyle(.white)
                            .shadow(radius: 2)
                    }
                }
        } else {
            Image(systemName: attachment.kind == .video ? "film" : "doc.fill")
                .font(.system(size: 20))
                .foregroundStyle(.secondary)
                .frame(width: 38, height: 38)
                .background(SwiftUI.Color.primary.opacity(0.06))
                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        }
    }

    @ViewBuilder private var statusLine: some View {
        switch attachment.status {
        case .uploading:
            HStack(spacing: 4) {
                ProgressView().controlSize(.mini)
                Text(attachment.progress.map { "\(Int($0 * 100))%" } ?? "Uploading…")
                    .font(.system(size: 10))
                    .foregroundStyle(.secondary)
                    .monospacedDigit()
            }
        case .uploaded:
            status("Ready", systemImage: "checkmark.circle.fill", color: .green)
        case .failed:
            status("Tap to retry", systemImage: "arrow.clockwise", color: .orange)
        }
    }

    // Not a Label: the width it keeps for the icon wraps the words in this small chip.
    private func status(_ title: String, systemImage: String, color: SwiftUI.Color) -> some View {
        HStack(spacing: 3) {
            Image(systemName: systemImage)
                .accessibilityHidden(true)
            Text(title)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
        .font(.system(size: 10))
        .foregroundStyle(color)
    }
}

/// A full-screen image viewer (images) or filename detail (videos, files) for a
/// chip. A video's thumbnail is too small to fill the screen.
private struct AttachmentPreview: View {
    let attachment: Attachment
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ZStack {
                SwiftUI.Color.black.ignoresSafeArea()
                if attachment.kind == .image, let image = attachment.thumbnail {
                    Image(uiImage: image)
                        .resizable()
                        .aspectRatio(contentMode: .fit)
                        .padding()
                } else {
                    ContentUnavailableView {
                        Label(attachment.filename,
                              systemImage: attachment.kind == .video ? "film" : "doc.fill")
                    } description: {
                        Text(attachment.mime)
                    }
                }
            }
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
            .navigationBarTitleDisplayMode(.inline)
        }
        .preferredColorScheme(.dark)
    }
}
