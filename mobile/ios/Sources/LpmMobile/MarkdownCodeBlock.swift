import SwiftUI
import UIKit

/// A fenced block of Markdown under its header, always in sight: what it's written
/// in and the file it shows, then Run in Terminal for a shell block where `run` is
/// given, Open for a file that `link` can open, and Copy. A long one folds to its
/// first lines behind a fade that says how many it has. As the desktop's code blocks
/// have them.
struct MarkdownCodeBlock: View {
    @Environment(\.openURL) private var openURL
    let code: String
    let language: String
    var file: CodeFile?
    /// Code keeps its lines and scrolls sideways; a block of words wraps.
    let wraps: Bool
    var run: ((String) -> Void)?
    var link: ((String) -> URL?)?
    @State private var copied = false
    @State private var whole = false

    /// Past this many lines a block folds.
    private static let foldLines = 25
    private static let foldedHeight: CGFloat = 300

    var body: some View {
        let lineCount = code.utf8.lazy.filter { $0 == UInt8(ascii: "\n") }.count + 1
        let folds = lineCount > Self.foldLines
        VStack(alignment: .leading, spacing: 0) {
            header
            Divider()
            content
                .frame(maxHeight: folds && !whole ? Self.foldedHeight : nil, alignment: .top)
                .clipped()
                .overlay(alignment: .bottom) {
                    if folds && !whole {
                        LinearGradient(colors: [Color(.secondarySystemBackground).opacity(0),
                                                Color(.secondarySystemBackground)],
                                       startPoint: .top, endPoint: .bottom)
                            .frame(height: 44)
                            .allowsHitTesting(false)
                    }
                }
            if folds {
                Divider()
                Button {
                    withAnimation(.snappy) { whole.toggle() }
                } label: {
                    Label(whole ? "Show Less" : "Show All \(lineCount) Lines",
                          systemImage: whole ? "chevron.up" : "chevron.down")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, minHeight: 32, alignment: .leading)
                        .padding(.horizontal, 10)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(.secondarySystemBackground),
                    in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
        .task(id: copied) {
            guard copied else { return }
            try? await Task.sleep(for: .seconds(1.5))
            copied = false
        }
    }

    private var header: some View {
        HStack(spacing: 6) {
            Text(language.isEmpty ? "text" : language)
                .font(.system(.caption, design: .monospaced))
                .foregroundStyle(.secondary)
                .layoutPriority(1)
            if let file {
                Text(file.label)
                    .font(.system(.caption, design: .monospaced))
                    .lineLimit(1)
                    .truncationMode(.head)
            }
            Spacer(minLength: 8)
            if let run, ShellCommand.isShell(language) {
                let command = ShellCommand.commands(code)
                if !command.isEmpty {
                    Button("Run in Terminal") {
                        Haptics.tap()
                        run(command)
                    }
                    .font(.caption.weight(.medium))
                    .padding(.horizontal, 6)
                    .frame(minHeight: 32)
                }
            }
            if let file, let url = link?(file.raw) {
                Button("Open") {
                    Haptics.tap()
                    openURL(url)
                }
                .font(.caption.weight(.medium))
                .padding(.horizontal, 6)
                .frame(minHeight: 32)
                .accessibilityLabel("Open \(file.label)")
            }
            copyButton
        }
        .padding(.leading, 10)
        .padding(.trailing, 4)
    }

    @ViewBuilder
    private var content: some View {
        let text = Text(code)
            .font(.system(.footnote, design: .monospaced))
            .padding(10)
        if wraps {
            text
        } else {
            ScrollView(.horizontal, showsIndicators: false) { text }
        }
    }

    private var copyButton: some View {
        Button {
            UIPasteboard.general.string = code
            Haptics.tap()
            copied = true
        } label: {
            Image(systemName: copied ? "checkmark" : "doc.on.doc")
                .font(.caption.weight(.medium))
                .foregroundStyle(copied ? Color.green : Color.secondary)
                .frame(width: 32, height: 32)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(copied ? "Copied" : "Copy")
    }
}
