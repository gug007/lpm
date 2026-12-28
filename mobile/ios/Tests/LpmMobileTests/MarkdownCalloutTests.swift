import XCTest
@testable import LpmMobile

/// The desktop's remarkCallouts.test.tsx and remarkFollowUps' cases in
/// ConversationMarkdown.test.tsx.
final class MarkdownCalloutTests: XCTestCase {
    private func callouts(_ text: String, labels: Bool = false) -> [String] {
        MarkdownBlock.parse(text, labels: labels).compactMap { block in
            guard case .callout(let kind) = block.kind else { return nil }
            return "\(kind.label): \(block.text)"
        }
    }

    func testGitHubsAlertsAreCalloutsTheirMarkerGone() {
        XCTAssertEqual(callouts("> [!WARNING]\n> This drops the `sessions` table.\n\n> [!TIP]\n>\n> Run it twice."),
                       ["Warning: This drops the `sessions` table.", "Tip: Run it twice."])
        XCTAssertEqual(callouts("> [!CAUTION] Data loss\n> Everyone is signed out."),
                       ["Caution: **Data loss**\nEveryone is signed out."])
    }

    func testAPlainQuoteIsAQuoteNotACallout() {
        let blocks = MarkdownBlock.parse("Before\n> Quoted words.", labels: true)
        XCTAssertEqual(blocks.map(\.text), ["Before", "Quoted words."])
        guard case .quote = blocks[1].kind else { return XCTFail("not a quote: \(blocks[1].kind)") }
    }

    func testAnAgentsParagraphOpeningWithAKindsNameIsACalloutOnlyWhereAsked() {
        let text = ["**Warning:** this drops it.", "Note: the helper is unused.", "**Danger**: production.",
                    "\u{26A0}\u{FE0F} Careful here.", "Note that this stays.", "- Note: in a list"].joined(separator: "\n\n")
        XCTAssertEqual(callouts(text, labels: true), ["Warning: This drops it.", "Note: The helper is unused.",
                                                      "Caution: Production.", "Warning: Careful here."])
        XCTAssertEqual(callouts("Warning: this stays a paragraph."), [])
    }

    private func followUps(_ text: String) -> [String] {
        let blocks = MarkdownBlock.parse(text)
        let items = MarkdownFollowUps.items(blocks)
        return blocks.compactMap { items[$0.id] }
    }

    func testOffersToAskForEachNextStepAReplyEndsOn() {
        XCTAssertEqual(followUps("Done.\n\nNext steps you could take:\n\n- Add a test for `refresh()`\n- Run the **e2e** suite"),
                       ["Add a test for `refresh()`", "Run the e2e suite"])
        XCTAssertEqual(followUps("Done.\n\n- Split the module\n- Rename it\n\nWant me to do either?"),
                       ["Split the module", "Rename it"])
        XCTAssertEqual(followUps("Next steps:\n\n1. **Add tests**\n   Cover the parser.\n2. **Update the docs**\n   Mention the flag."),
                       ["Add tests Cover the parser.", "Update the docs Mention the flag."])
    }

    func testLeavesAListOfWhatWasDoneAndAListMidReply() {
        XCTAssertEqual(followUps("Changed:\n\n- auth.ts\n- session.ts"), [])
        XCTAssertEqual(followUps("Next steps:\n\n- One\n\nThat's all for now."), [])
        XCTAssertEqual(followUps("Next steps:\n\n- One\n  - nested"), [])
        XCTAssertEqual(followUps("Discounts work now.\n\n- `src/products.js` takes a `discount`\n- `src/discount.js` lists the sales\n\nShould I show it in the cart too?"), [])
        XCTAssertEqual(followUps("Done.\n\n- Split the module\n- Rename it\n\nShould I do any of these?"),
                       ["Split the module", "Rename it"])
    }

    /// The desktop's conversation/thoughtGist.test.ts.
    func testAThoughtsGistIsItsTitleOrFirstSentence() {
        XCTAssertEqual(thoughtGist("The `refresh()` call races the **logout**. So I should lock it."),
                       "The refresh() call races the logout")
        XCTAssertEqual(thoughtGist("**Investigating the token race**\n\nI'm looking at session.ts."),
                       "Investigating the token race")
        XCTAssertEqual(thoughtGist(String(repeating: "word ", count: 60) + "end.")?.hasSuffix("word…"), true)
        XCTAssertNil(thoughtGist("  \n\n "))
    }
}
