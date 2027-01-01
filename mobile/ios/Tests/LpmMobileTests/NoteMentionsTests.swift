import XCTest
@testable import LpmMobile

@MainActor
final class NoteMentionsTests: XCTestCase {
    private func note(_ id: String, _ ts: Int, _ text: String) -> MentionNote {
        MentionNote(["id": id, "chatTitle": "General", "ts": ts, "text": text])
    }

    func testTheNewestFiveHoldingWhatsTypedOnceEach() {
        let notes = (1...7).map { note("n\($0)", $0, "Billing \($0)") } + [note("n7", 7, "Billing 7"), note("x", 9, "Plans page")]
        XCTAssertEqual(notes.matching("bill").map(\.id), ["n7", "n6", "n5", "n4", "n3"])
        XCTAssertEqual(notes.matching("").first?.id, "x")
        XCTAssertEqual(notes.matching("stripe"), [])
    }

    func testARowShowsTheWordsWithoutTheirMarks() {
        XCTAssertEqual(note("a", 1, "# Before **billing**\n\n- run `npm run migrate`, see [Plans](https://x.y)").start,
                       "Before billing run npm run migrate, see Plans")
    }

    func testAPickedNoteGoesInWholeAndReadsBackAsItsChip() {
        let picked = note("a", 1, "Use the staging key for every check\n```\nsk_test\n```")
        XCTAssertTrue(picked.block.hasPrefix("Project note:\n````\nUse the staging key"))
        guard case .block(let chip) = PromptPieces.of(picked.block).first else { return XCTFail() }
        XCTAssertEqual(chip.kind, .note)
        XCTAssertEqual(chip.label, "Use the staging key…")
    }

    func testTheDemoMacSendsTheNotesHoldingWhatsTyped() async {
        let model = AppModel()
        model.enterDemo()
        defer { model.exitDemo() }
        await until { model.client?.hostFeatures.contains(LpmClient.notesMentionsFeature) == true }
        let project = "storefront"
        await model.notes.mentions.read(project, fragment: "")
        let all = model.notes.mentions.notes(project, matching: "")
        XCTAssertFalse(all.isEmpty)
        let word = String(all[0].text.split(whereSeparator: { !$0.isLetter }).first { $0.count > 4 } ?? "")
        await model.notes.mentions.read(project, fragment: word)
        XCTAssertTrue(model.notes.mentions.notes(project, matching: word).contains(all[0]))
        XCTAssertEqual(model.notes.mentions.notes(project, matching: "b"), [])
    }
}
