import XCTest
@testable import LpmMobile

/// The desktop's src/conversation/closingQuestion.test.ts.
final class ClosingQuestionTests: XCTestCase {
    func testOffersTheTwoWaysAQuestionNames() {
        XCTAssertEqual(ClosingQuestion.of("Tests pass.\n\nShould I push it now, or wait for review?"),
                       ClosingQuestion(question: "Should I push it now, or wait for review?",
                                       options: ["Push it now", "Wait for review"]))
        XCTAssertEqual(ClosingQuestion.of("Want me to keep the cache or drop it?")?.options, ["Keep the cache", "Drop it"])
    }

    func testOffersYesAndNoToAQuestionThatTakesThem() {
        XCTAssertEqual(ClosingQuestion.of("Done. Should I open a PR?"),
                       ClosingQuestion(question: "Should I open a PR?", options: ["Yes", "No"]))
        XCTAssertEqual(ClosingQuestion.of("Want me to run the **full** suite?")?.options, ["Yes", "No"])
        XCTAssertEqual(ClosingQuestion.of("Should I push it or not?")?.options, ["Yes", "No"])
    }

    func testTakesAQuestionThatOpensWithAVerbAsAnOffer() {
        for question in ["Refit and score it so you see the honest ones before this is committed?", "Push it?",
                         "Now run the full suite?", "Also re-run the migration?", "Push it or not?"] {
            XCTAssertEqual(ClosingQuestion.of("Done. \(question)"),
                           ClosingQuestion(question: question, options: ["Yes", "No"]))
        }
        XCTAssertEqual(ClosingQuestion.of("Keep the cache or drop it?")?.options, ["Keep the cache", "Drop it"])
        XCTAssertEqual(ClosingQuestion.of("So, merge it now, or wait for review?")?.options, ["Merge it now", "Wait for review"])
    }

    func testAsksForWordsWhenAVerbAsksForSomethingOrForWhichOne() {
        for question in ["Send me the log?", "Pick one of these?", "Use which port?", "Run it when the build is done?",
                         "Any objections?", "Additional context?", "Release notes?",
                         "Use Postgres, SQLite or keep the files?"] {
            XCTAssertEqual(ClosingQuestion.of(question), ClosingQuestion(question: question, options: []))
        }
    }

    func testAsksForWordsWhenTheAnswerCantBePicked() {
        XCTAssertEqual(ClosingQuestion.of("Which port should the server use?"),
                       ClosingQuestion(question: "Which port should the server use?", options: []))
        XCTAssertEqual(ClosingQuestion.of("Is this for iOS or Android?")?.options, [])
        XCTAssertEqual(ClosingQuestion.of("Should I use Postgres, SQLite or keep the files?")?.options, [])
        XCTAssertEqual(
            ClosingQuestion.of("Should I rewrite the whole parser from scratch using the new grammar, or patch it?")?.options, [])
    }

    func testLeavesAListOfNextStepsToItsOwnChips() {
        let text = "Next steps:\n\n- Add tests\n- Update docs\n\nWant me to do any of these?"
        XCTAssertEqual(ClosingQuestion.of(text), ClosingQuestion(question: "Want me to do any of these?", options: []))
    }

    func testIsNilForAReplyThatDoesntEndOnAQuestion() {
        XCTAssertNil(ClosingQuestion.of("All done."))
        XCTAssertNil(ClosingQuestion.of("Did it work?\n\nYes, it did."))
        XCTAssertNil(ClosingQuestion.of("- What about `x`?"))
        XCTAssertNil(ClosingQuestion.of("```\nwhy?\n```"))
        XCTAssertNil(ClosingQuestion.of(""))
    }

    func testReadsCodeAndLinksAsTheirWords() {
        XCTAssertEqual(ClosingQuestion.of("Should I rename `user_id`?")?.question, "Should I rename user_id?")
        XCTAssertEqual(ClosingQuestion.of("Should I follow [the guide](https://x.dev)?")?.question, "Should I follow the guide?")
    }

    func testNamesAnOfferInFewerWords() {
        let short = { (question: String) in ClosingQuestion(question: question, options: []).short }
        XCTAssertEqual(short("Want me to wire it into the sidebar nav?"), "Wire it into the sidebar nav?")
        XCTAssertEqual(short("So, should I push it now, or wait for review?"), "Push it now, or wait for review?")
        XCTAssertEqual(short("Would you like me to open a PR?"), "Open a PR?")
        for question in ["Which port should the server use?", "Do you want it?", "Should I?", "Is this for iOS?"] {
            XCTAssertEqual(short(question), question)
        }
    }
}
