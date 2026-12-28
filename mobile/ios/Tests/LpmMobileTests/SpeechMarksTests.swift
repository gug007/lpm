import UIKit
import XCTest
@testable import LpmMobile

@MainActor
final class SpeechMarksTests: XCTestCase {
    private let markdown = "Regenerated the API reference — **authentication** now works. "
        + "See https://example.com/docs for more."

    /// Segment `segment` of `text` marked, at `word` in what's read when given.
    private func mark(_ text: String, _ segment: Int, word: String? = nil,
                      options: NSString.CompareOptions = []) -> SpokenMark? {
        let segments = SpeechText.segments(text)
        let said = segments.indices.contains(segment) ? segments[segment].text as NSString : ""
        return SpeechMarks(text, segments: segments)
            .mark(segment: segment, word: word.map { said.range(of: $0, options: options) })
    }

    private func shown(_ mark: SpokenMark?, in text: String) -> (sentence: String, word: String?) {
        let page = MarkdownProse.plain(text) as NSString
        guard let mark else { return ("", nil) }
        return (page.substring(with: mark.sentence), mark.word.map(page.substring(with:)))
    }

    func testMarksTheSentenceAndWordAsShownThoughReadingDroppedSome() {
        let first = mark(markdown, 0, word: "authentication")
        XCTAssertEqual(first?.block, 0)
        XCTAssertEqual(shown(first, in: markdown).sentence, "Regenerated the API reference — authentication now works.")
        XCTAssertEqual(shown(first, in: markdown).word, "authentication")

        let second = mark(markdown, 1, word: "for")
        XCTAssertEqual(shown(second, in: markdown).sentence, "See https://example.com/docs for more.")
        XCTAssertEqual(shown(second, in: markdown).word, "for")
    }

    func testAWordSaidTwiceIsFoundWhereTheVoiceIs() {
        XCTAssertEqual(mark("Put the cat by the door.", 0, word: "the", options: .backwards)?.word,
                       NSRange(location: 15, length: 3))
    }

    func testTheMacsClipMarksOnlyTheSentence() {
        let only = mark(markdown, 1)
        XCTAssertEqual(shown(only, in: markdown).sentence, "See https://example.com/docs for more.")
        XCTAssertNil(only?.word)
    }

    func testAListItemIsMarkedInItsOwnWords() {
        let text = "Two steps:\n\n- Build the app\n- Ship it"
        XCTAssertEqual(mark(text, 2, word: "Ship"),
                       SpokenMark(block: 2, sentence: NSRange(location: 0, length: 7), word: NSRange(location: 0, length: 4)))
    }

    func testAPositionPastTheTextMarksNothing() {
        XCTAssertNil(mark(markdown, 9))
    }

    func testTheProseWashesTheSentenceAndDeepensTheWordAfterAListMarker() {
        let blocks = MarkdownBlock.parse("- Build the app")
        let mark = SpokenMark(block: blocks[0].id, sentence: NSRange(location: 0, length: 13),
                              word: NSRange(location: 6, length: 3))
        let text = MarkdownProse.attributed(blocks, link: nil, traits: UITraitCollection(), mark: mark)
        let words = (text.string as NSString).range(of: "Build").location
        let background = { (i: Int) in text.attribute(.backgroundColor, at: i, effectiveRange: nil) as? UIColor }
        XCTAssertNil(background(0))
        XCTAssertEqual(background(words), MarkdownProse.spokenSentence)
        XCTAssertEqual(background(words + 6), MarkdownProse.spokenWord)
        XCTAssertEqual(background(words + 10), MarkdownProse.spokenSentence)
    }

    func testReadsARangeWrittenWithATildeAsOne() {
        XCTAssertEqual(SpeechText.segments("It takes 5~10 min and 20~30 MB.").map(\.text), ["It takes 5–10 min and 20–30 MB."])
    }

    func testReadsAWrappedListItemWithoutStoppingAtItsLines() {
        let text = "- Cover the parser\n  and the empty case.\n\n  Then ship it."
        let segments = SpeechText.segments(text)
        XCTAssertEqual(segments.map(\.text), ["Cover the parser and the empty case.", "Then ship it."])
        XCTAssertEqual(segments.map(\.blockID), [0, 0])
    }

    func testATapReadsOnFromTheSentenceItLandsIn() {
        let text = "First one here. Second one there.\n\n- An item"
        let marks = SpeechMarks(text, segments: SpeechText.segments(text))
        let page = MarkdownProse.plain("First one here. Second one there.") as NSString
        XCTAssertEqual(marks.segment(block: 0, at: 0), 0)
        XCTAssertEqual(marks.segment(block: 0, at: 5), 0)
        XCTAssertEqual(marks.segment(block: 0, at: page.range(of: "Second").location), 1)
        XCTAssertEqual(marks.segment(block: 0, at: page.length - 1), 1)
        XCTAssertEqual(marks.segment(block: 1, at: 3), 2)
        XCTAssertNil(marks.segment(block: 7, at: 0))
    }

    func testTheProseFindsEachBlocksWordsAndWhereATapLands() {
        let blocks = MarkdownBlock.parse("Intro line.\n\n- Build the app")
        let text = MarkdownProse.attributed(blocks, link: nil, traits: UITraitCollection())
        let build = (text.string as NSString).range(of: "Build").location
        let item = MarkdownProse.wordsRange(of: blocks[1].id, in: text)
        XCTAssertEqual(item?.location, build)
        XCTAssertEqual(item?.length, 13)
        XCTAssertEqual(MarkdownProse.spot(at: build + 6, in: text)?.block, blocks[1].id)
        XCTAssertEqual(MarkdownProse.spot(at: build + 6, in: text)?.offset, 6)
        XCTAssertEqual(MarkdownProse.spot(at: 3, in: text)?.offset, 3)
        XCTAssertNil(MarkdownProse.spot(at: build - 1, in: text))
    }
}
