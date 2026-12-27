import XCTest
@testable import LpmMobile

/// The desktop's conversation/plainText.test.ts, firstSentence.
final class ReportGistTests: XCTestCase {
    func testIsTheFirstThingAReportSaysPastItsHeadingsAndWhatLeadsUpToIt() {
        let said = [
            "# Results\n\n**Three of 318** links are broken, all in `deploy`. The rest work.":
                "Three of 318 links are broken, all in deploy",
            "Here is what I found:\n\n- Seven screenshots show the old sidebar\n- Two are missing":
                "Seven screenshots show the old sidebar",
            "I checked all the\npages. Fine.": "I checked all the pages",
            "Uses v1.2 of the client, e.g. in deploy.ts. Update it.": "Uses v1.2 of the client, e.g. in deploy.ts",
            "Does it work? Yes.": "Does it work?",
            "| Page | Links |\n| --- | --- |\n\nAll done…": "All done…",
        ]
        for (report, sentence) in said { XCTAssertEqual(ReportGist.firstSentence(report), sentence) }
    }

    func testIsNothingForAReportOfCodeAloneAndTheLeadWhereNothingFollows() {
        XCTAssertEqual(ReportGist.firstSentence("```\nnpm test\n```"), "")
        XCTAssertEqual(ReportGist.firstSentence("Files to change:"), "Files to change:")
        XCTAssertEqual(ReportGist.firstSentence(""), "")
    }
}
