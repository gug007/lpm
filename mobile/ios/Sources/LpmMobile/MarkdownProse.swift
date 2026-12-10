import CoreText
import SwiftUI
import UIKit

/// A run of Markdown's prose blocks (headings, paragraphs, list items, callouts, a quote) as one
/// attributed string, set as `MarkdownText` sets them, for a text view whose words
/// can be selected across the run.
enum MarkdownProse {
    /// One color, so a string built again compares equal to the one shown.
    static let accent = UIColor(Color.accentColor)
    /// What's being read aloud: its sentence washed in the tint, as `MarkdownText`
    /// washes a block, and the word deeper.
    static let spokenSentence = accent.withAlphaComponent(MarkdownText.speakingOpacity)
    static let spokenWord = accent.withAlphaComponent(0.4)
    /// On each block's words, its id: where a sentence read aloud is, and what a tap lands in.
    static let blockKey = NSAttributedString.Key("lpm.markdownBlock")

    /// `mark` is what's being read aloud, in its block's words.
    static func attributed(_ blocks: [MarkdownBlock], link: ((String) -> URL?)?,
                           traits: UITraitCollection, mark: SpokenMark? = nil) -> NSAttributedString {
        let out = NSMutableAttributedString()
        let body = UIFont.preferredFont(forTextStyle: .callout, compatibleWith: traits)
        for (n, block) in blocks.enumerated() {
            let style = NSMutableParagraphStyle()
            style.paragraphSpacing = 8
            var font = body
            var color = UIColor.label
            var marker: NSAttributedString?
            switch block.kind {
            case .heading(let level):
                font = headingFont(level, traits: traits)
                style.paragraphSpacingBefore = MarkdownText.headingSpace(level)
            case .listItem(let symbol, let depth):
                let markerFont = body.monospacedDigits
                let indent = CGFloat(depth) * 16
                let opening = NSMutableAttributedString()
                let width: CGFloat
                if let done = MarkdownBlock.task(symbol) {
                    let box = taskIcon(done, traits: traits)
                    width = box.image?.size.width ?? body.pointSize
                    opening.append(NSAttributedString(attachment: box))
                } else {
                    width = (symbol as NSString).size(withAttributes: [.font: markerFont]).width
                    opening.append(NSAttributedString(string: symbol, attributes: [
                        .font: markerFont, .foregroundColor: UIColor.secondaryLabel,
                    ]))
                }
                opening.append(NSAttributedString(string: "\t", attributes: [.font: markerFont]))
                style.firstLineHeadIndent = indent
                style.headIndent = indent + ceil(width) + 7
                style.tabStops = [NSTextTab(textAlignment: .left, location: style.headIndent)]
                marker = opening
            case .callout(let kind):
                style.headIndent = calloutIndent
                style.tabStops = [NSTextTab(textAlignment: .left, location: calloutIndent)]
                let opening = NSMutableAttributedString(attachment: calloutIcon(kind, traits: traits))
                opening.append(NSAttributedString(string: "\t"))
                opening.append(NSAttributedString(string: kind.label + " ", attributes: [
                    .font: body.adding(bold: true), .foregroundColor: kind.uiColor,
                ]))
                marker = opening
            case .quote:
                color = .secondaryLabel
            case .paragraph, .code, .rule, .table:
                break
            }
            let start = out.length
            if n > 0 { out.append(NSAttributedString(string: "\n")) }
            if let marker { out.append(marker) }
            let words = out.length
            out.append(inline(block.text, font: font, body: body, color: color, link: link))
            out.addAttribute(blockKey, value: block.id, range: NSRange(location: words, length: out.length - words))
            out.addAttribute(.paragraphStyle, value: style, range: NSRange(location: start, length: out.length - start))
            if let mark, mark.block == block.id {
                let shown = NSRange(location: 0, length: out.length - words)
                for (range, color) in [(mark.sentence, spokenSentence), (mark.word, spokenWord)] {
                    guard let range, NSMaxRange(range) <= shown.length else { continue }
                    out.addAttribute(.backgroundColor, value: color,
                                     range: NSRange(location: words + range.location, length: range.length))
                }
            }
        }
        return out
    }

    /// How far a callout's words sit from its icon's edge.
    private static let calloutIndent: CGFloat = 22
    /// One icon a kind and size, so a string built again compares equal to the one shown.
    private static var calloutIcons: [String: NSTextAttachment] = [:]

    private static func calloutIcon(_ kind: CalloutKind, traits: UITraitCollection) -> NSTextAttachment {
        let font = UIFont.preferredFont(forTextStyle: .footnote, compatibleWith: traits)
        let key = "\(kind.rawValue):\(font.pointSize)"
        if let icon = calloutIcons[key] { return icon }
        let icon = NSTextAttachment()
        icon.image = UIImage(systemName: kind.symbol, withConfiguration: UIImage.SymbolConfiguration(font: font))?
            .withTintColor(kind.uiColor, renderingMode: .alwaysOriginal)
        calloutIcons[key] = icon
        return icon
    }

    /// One box a state and size, so a string built again compares equal to the one shown.
    private static var taskIcons: [String: NSTextAttachment] = [:]

    private static func taskIcon(_ done: Bool, traits: UITraitCollection) -> NSTextAttachment {
        let font = UIFont.preferredFont(forTextStyle: .callout, compatibleWith: traits)
        let key = "\(done):\(font.pointSize)"
        if let icon = taskIcons[key] { return icon }
        let icon = NSTextAttachment()
        icon.image = UIImage(systemName: done ? "checkmark.square.fill" : "square",
                             withConfiguration: UIImage.SymbolConfiguration(font: font))?
            .withTintColor(done ? accent : .secondaryLabel, renderingMode: .alwaysOriginal)
        taskIcons[key] = icon
        return icon
    }

    /// Block `block`'s words in `text`, a string `attributed` made.
    static func wordsRange(of block: Int, in text: NSAttributedString) -> NSRange? {
        var found: NSRange?
        text.enumerateAttribute(blockKey, in: NSRange(location: 0, length: text.length)) { value, range, stop in
            guard value as? Int == block else { return }
            found = range
            stop.pointee = true
        }
        return found
    }

    /// The block whose words hold character `index` of `text`, and how far into them it is.
    static func spot(at index: Int, in text: NSAttributedString) -> (block: Int, offset: Int)? {
        guard index >= 0, index < text.length else { return nil }
        var range = NSRange()
        guard let block = text.attribute(blockKey, at: index, longestEffectiveRange: &range,
                                         in: NSRange(location: 0, length: text.length)) as? Int else { return nil }
        return (block, index - range.location)
    }

    /// A block's words as `attributed` draws them, without their styles.
    static func plain(_ text: String) -> String {
        String(parse(text).characters).replacingOccurrences(of: "\n", with: "\u{2028}")
    }

    /// Emphasis, code and links, read by Foundation's own Markdown parser as
    /// `MarkdownText` reads them. A soft break stays inside its paragraph.
    private static func parse(_ text: String) -> AttributedString {
        let options = AttributedString.MarkdownParsingOptions(
            allowsExtendedAttributes: true,
            interpretedSyntax: .inlineOnlyPreservingWhitespace,
            failurePolicy: .returnPartiallyParsedIfPossible)
        return (try? AttributedString(markdown: text, options: options)) ?? AttributedString(text)
    }

    private static func inline(_ text: String, font: UIFont, body: UIFont, color: UIColor,
                               link: ((String) -> URL?)?) -> NSAttributedString {
        let parsed = parse(text)
        let out = NSMutableAttributedString()
        for run in parsed.runs {
            let words = String(parsed[run.range].characters).replacingOccurrences(of: "\n", with: "\u{2028}")
            let intent = run.inlinePresentationIntent ?? []
            var attributes: [NSAttributedString.Key: Any] = [.foregroundColor: color]
            if intent.contains(.code) {
                attributes[.font] = UIFont.monospacedSystemFont(ofSize: body.pointSize, weight: .regular)
                attributes[.foregroundColor] = accent
            } else {
                attributes[.font] = font.adding(bold: intent.contains(.stronglyEmphasized),
                                                italic: intent.contains(.emphasized))
            }
            if intent.contains(.strikethrough) {
                attributes[.strikethroughStyle] = NSUnderlineStyle.single.rawValue
            }
            // A file a step touched, named in code or bold, opens it.
            if let link, intent.contains(.code) || intent.contains(.stronglyEmphasized),
               let url = link(String(parsed[run.range].characters)) {
                attributes[.link] = url
                attributes[.underlineStyle] = NSUnderlineStyle.single.rawValue
            } else if let url = run.link {
                attributes[.link] = url
            }
            out.append(NSAttributedString(string: words, attributes: attributes))
        }
        return out
    }

    private static func headingFont(_ level: Int, traits: UITraitCollection) -> UIFont {
        switch level {
        case 1: return UIFont.preferredFont(forTextStyle: .title2, compatibleWith: traits).adding(bold: true)
        case 2: return UIFont.preferredFont(forTextStyle: .title3, compatibleWith: traits).weighted(.semibold)
        case 3: return UIFont.preferredFont(forTextStyle: .headline, compatibleWith: traits)
        default: return UIFont.preferredFont(forTextStyle: .callout, compatibleWith: traits).weighted(.semibold)
        }
    }
}

private extension UIFont {
    func adding(bold: Bool = false, italic: Bool = false) -> UIFont {
        var traits = fontDescriptor.symbolicTraits
        if bold { traits.insert(.traitBold) }
        if italic { traits.insert(.traitItalic) }
        guard traits != fontDescriptor.symbolicTraits,
              let descriptor = fontDescriptor.withSymbolicTraits(traits) else { return self }
        return UIFont(descriptor: descriptor, size: pointSize)
    }

    func weighted(_ weight: UIFont.Weight) -> UIFont {
        UIFont.systemFont(ofSize: pointSize, weight: weight)
    }

    var monospacedDigits: UIFont {
        let descriptor = fontDescriptor.addingAttributes([.featureSettings: [[
            UIFontDescriptor.FeatureKey.type: kNumberSpacingType,
            UIFontDescriptor.FeatureKey.selector: kMonospacedNumbersSelector,
        ]]])
        return UIFont(descriptor: descriptor, size: pointSize)
    }
}
