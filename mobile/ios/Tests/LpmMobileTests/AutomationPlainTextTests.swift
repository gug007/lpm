import XCTest
@testable import LpmMobile

/// A run's words without their Markdown: the desktop's samples (`markdownPlain.test.ts`),
/// so a row reads the same on both.
final class AutomationPlainTextTests: XCTestCase {
    func testSignsThatArePartOfTheWordsStay() {
        for text in [
            "Set MAX_RETRY_COUNT to 3 in billing_worker.ts for #431. No new errors since.",
            "#431 is fixed",
            "snake_case and _private",
            "$_ and trailing_",
            "MAX_ and _min",
            "__init__ calls __main__",
            "src/pkg/__init__.py and __tests__/run.test.ts",
            "2 * 3 * 4 is 24, and 2*3*4 too",
            "def run(*args, **kwargs)",
            "Match *.ts, **/*.tsx and src/**/*.css",
            "cat log.txt | grep 500 > out.txt",
            "a -> b, x > 3",
            "Uses C# and F#",
            "A lone ` and a lone ** stay",
        ] {
            XCTAssertEqual(automationPlainText(text), text)
        }
    }

    func testMarksGo() {
        for (markdown, plain) in [
            ("**bold** and *italic* and ***both***", "bold and italic and both"),
            ("__two words__ and _one_", "two words and one"),
            ("Ran `npm ci`, then `npm test`.", "Ran npm ci, then npm test."),
            ("**Fixed #431:** retries in *checkout_worker*", "Fixed #431: retries in checkout_worker"),
            ("**run `a * b` _now_**", "run a * b now"),
            ("已修复**三个**问题", "已修复三个问题"),
            ("Edited `__init__.py` and `**/*.ts`", "Edited __init__.py and **/*.ts"),
            ("See [the *PR*](https://x.y/a_b_c)", "See the PR"),
            ("## Done\n### Next", "Done Next"),
            ("> quoted\n> > twice", "quoted twice"),
            ("* one\n* two\n- three", "one two - three"),
            ("Before\n***\nafter", "Before after"),
            ("| Job | Cost |\n|---|:--:|\n| triage | $0.38 |", "Job Cost triage $0.38"),
            ("Ran\n```\nnpm i\n```\nfine", "Ran fine"),
        ] {
            XCTAssertEqual(automationPlainText(markdown), plain)
        }
    }

    func testMarksDontPairAcrossLines() {
        XCTAssertEqual(automationPlainText("5 stars: *a\nand b* too"), "5 stars: *a and b* too")
    }

    func testANoteIsOneLineWithoutCitationsCutToItsLength() {
        XCTAssertEqual(automationNoteLine("Done \u{E200}cite\u{E202}turn0\u{E201} ok"), "Done ok")
        XCTAssertEqual(automationNoteLine("a b c", max: 3), "a b…")
        XCTAssertEqual(automationNoteLine("abc", max: 3), "abc")
        XCTAssertEqual(automationNoteLine(" \n# \n"), "")
    }

    func testTheFirstLineKeepsItsWords() {
        XCTAssertEqual(automationFirstLine("\n## **Fixed** the build\nmore"), "Fixed the build")
        XCTAssertEqual(automationFirstLine("- \n- All good"), "All good")
        XCTAssertEqual(automationFirstLine("#431 is fixed in *billing_worker.ts*"), "#431 is fixed in billing_worker.ts")
        XCTAssertNil(automationFirstLine("#\n---\n"))
    }
}
