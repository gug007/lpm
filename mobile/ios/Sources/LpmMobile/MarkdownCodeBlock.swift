import SwiftUI
import UIKit

/// A fenced block of Markdown under its header, always in sight: what it's written
/// in and the file it shows, then Wrap for code with a long line, Run in Terminal for
/// a block of commands where `run` is given, Open for a file that `link` can open, and Copy.
/// The paths its lines name that `link` can open take a tap, and look as they did.
/// A long one folds to its first lines behind a fade that says how many it has. A
/// diagram's code is drawn, with a button for the code. As the desktop's code blocks
/// have them.
struct MarkdownCodeBlock: View {
    @Environment(\.openURL) private var openURL
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.diagrams) private var diagrams
    let code: String
    let language: String
    var file: CodeFile?
    /// Code keeps its lines and scrolls sideways; a block of words wraps.
    let wraps: Bool
    /// Code wraps too once the reader picks Wrap, in every block.
    @AppStorage("codeBlock.wrap") private var wrapsLines = false
    var run: ((String) -> Void)?
    var link: ((String) -> URL?)?
    /// Being read aloud: a block of plain text is read, and tinted while it is.
    var reading = false
    @State private var copied = false
    @State private var whole = false
    @State private var drawn: DiagramDrawing?
    @State private var showsCode = false

    /// Past this many lines a block folds.
    private static let foldLines = 25
    private static let foldedHeight: CGFloat = 300

    var body: some View {
        let lineCount = code.utf8.lazy.filter { $0 == UInt8(ascii: "\n") }.count + 1
        VStack(alignment: .leading, spacing: 0) {
            header
            Divider()
            if canDraw && !showsCode {
                MarkdownDiagram(picture: drawing?.picture, lineCount: lineCount)
            } else {
                lines(lineCount)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(.secondarySystemBackground),
                    in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
        .overlay {
            if reading {
                RoundedRectangle(cornerRadius: 10, style: .continuous)
                    .fill(Color.accentColor.opacity(MarkdownText.speakingOpacity))
                    .allowsHitTesting(false)
            }
        }
        .task(id: copied) {
            guard copied else { return }
            try? await Task.sleep(for: .seconds(1.5))
            copied = false
        }
        .task(id: drawer == nil ? "" : "\(colorScheme)\n\(code)") { await draw() }
    }

    // MARK: A diagram

    private var drawer: (any DiagramDrawer)? { MarkdownDiagram.isDiagram(language) ? diagrams : nil }

    private var drawing: DiagramDrawing? {
        drawn ?? drawer?.drawn(code, dark: colorScheme == .dark)
    }

    /// Code not drawn yet is taken to be a diagram.
    private var canDraw: Bool {
        guard drawer != nil else { return false }
        return drawing == nil || drawing?.picture != nil
    }

    private func draw() async {
        guard let drawer else { return }
        let dark = colorScheme == .dark
        if let known = drawer.drawn(code, dark: dark) {
            drawn = known
            return
        }
        try? await Task.sleep(for: MarkdownDiagram.settle)
        guard !Task.isCancelled else { return }
        let drawing = await drawer.draw(code, dark: dark)
        if !Task.isCancelled { drawn = drawing }
    }

    // MARK: Its lines

    @ViewBuilder
    private func lines(_ lineCount: Int) -> some View {
        let folds = lineCount > Self.foldLines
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
            if canDraw {
                Button(showsCode ? "Diagram" : "Code") {
                    Haptics.tap()
                    showsCode.toggle()
                }
                .font(.caption.weight(.medium))
                .padding(.horizontal, 6)
                .frame(minHeight: 32)
            }
            if !wraps && !(canDraw && !showsCode) && MarkdownCodeInfo.offersWrap(code) {
                Button("Wrap") {
                    Haptics.tap()
                    wrapsLines.toggle()
                }
                .font(.caption.weight(.medium))
                .foregroundStyle(wrapsLines ? Color.accentColor : Color.secondary)
                .padding(.horizontal, 6)
                .frame(minHeight: 32)
                .accessibilityAddTraits(wrapsLines ? .isSelected : [])
            }
            if let run {
                let command = ShellCommand.offered(code, language: language, file: file)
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
        let text = Text(linked)
            .font(.system(.footnote, design: .monospaced))
            .tint(Color.primary)
            .padding(10)
        if wraps || wrapsLines {
            text
        } else {
            ScrollView(.horizontal, showsIndicators: false) { text }
        }
    }

    /// The code, with the files it names that `link` can open as links.
    private var linked: AttributedString {
        guard let link else { return AttributedString(code) }
        let text = code[...]
        var out = AttributedString()
        var at = text.startIndex
        for range in MarkdownCodeInfo.paths(in: text) {
            guard let url = link(String(text[range])) else { continue }
            out += AttributedString(text[at..<range.lowerBound])
            var path = AttributedString(text[range])
            path.link = url
            out += path
            at = range.upperBound
        }
        out += AttributedString(text[at...])
        return out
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
