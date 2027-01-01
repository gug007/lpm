import XCTest
@testable import LpmMobile

final class PromptPiecesTests: XCTestCase {
    private func shape(_ text: String) -> [String] {
        PromptPieces.of(text).map { piece in
            switch piece {
            case .text(let text): return "text:\(text)"
            case .command(let name): return "command:\(name)"
            case .mention(let chip): return "mention(\(chip.kind)):\(chip.label)"
            case .code(let language, let code): return "code(\(language)):\(code)"
            case .quote(let text): return "quote:\(text)"
            case .block(let chip): return "block(\(chip.kind)):\(chip.label) \(chip.detail ?? "")"
            }
        }
    }

    func testPlainWordsStayAsTheyAre() {
        XCTAssertEqual(shape("Rename useKept\nand update the tests"), ["text:Rename useKept\nand update the tests"])
    }

    func testFencedCodeComesOutWithItsLanguage() {
        XCTAssertEqual(shape("Why does this throw?\n```ts\nconst a = b!.c;\n```\nThanks"),
                       ["text:Why does this throw?", "code(ts):const a = b!.c;", "text:Thanks"])
        XCTAssertEqual(shape("see\n```ts\nconst a"), ["text:see\n```ts\nconst a"])
    }

    func testAPromptCutInsideABlockClosesIt() {
        let logs = "Fix it\napi service logs:\n````\n> next build\n```\nType err"
        XCTAssertEqual(PromptPieces.closeCut(logs + "…"), logs + "\n````")
        XCTAssertEqual(shape(PromptPieces.closeCut(logs + "…") ?? ""), ["text:Fix it", "block(service):api logs · 3 lines"])
        XCTAssertNil(PromptPieces.closeCut("```\na\n```\nand then the wor…"))
        XCTAssertNil(PromptPieces.closeCut("Only words…"))
    }

    func testCapturedBlocksFoldBackIntoChips() {
        let logs = "api service logs:\n````\n> next build\n```\nType error\n````\n"
        XCTAssertEqual(shape("Fix the failing build\n" + logs), ["text:Fix the failing build", "block(service):api logs · 3 lines"])
        let command = "Fix this\nLast terminal command (exit code 1):\n```\n$ npm run build\nType error\n```\n"
        XCTAssertEqual(shape(command), ["text:Fix this", "block(terminal):npm run build failed · 2 lines"])
        let stopped = "Last terminal command (exit code 130):\n```\n$ sleep 9\n```"
        XCTAssertEqual(shape(stopped), ["block(terminal):sleep 9 stopped · 1 line"])
        let branch = "Review\nChanges on this branch since origin/main (3 files):\n```diff\n+a\n```"
        XCTAssertEqual(shape(branch), ["text:Review", "block(diff):Changes on this branch 3 files"])
        let issue = "Look at Issue #182:\n```\n#182 Mention picker cuts paths\nhttps://github.com/acme/atlas/issues/182\n```"
        XCTAssertEqual(shape(issue), ["text:Look at ", "block(issue):#182 Mention picker cuts paths"])
        let note = "Follow this\nProject note:\n````\nBefore the billing release: run\n```\nnpm run migrate\n```\n````\n"
        XCTAssertEqual(shape(note), ["text:Follow this", "block(note):Before the billing… "])
        let pieces = PromptPieces.of(issue)
        guard case .block(let chip) = pieces.last else { return XCTFail() }
        XCTAssertTrue(chip.sent.hasPrefix("Issue #182:\n```"))
    }

    func testQuotedLinesReadAsAQuote() {
        XCTAssertEqual(shape("> The migration drops the table\n> before it copies the rows\n\nIs that safe?"),
                       ["quote:The migration drops the table\nbefore it copies the rows", "text:Is that safe?"])
    }

    func testALeadingSlashCommandIsAPillNotAPath() {
        XCTAssertEqual(shape("/lpm-memory auth-refactor"), ["command:/lpm-memory", "text: auth-refactor"])
        XCTAssertEqual(shape("/figma:figma-use"), ["command:/figma:figma-use"])
        XCTAssertEqual(shape("/Users/me/app is slow"), ["text:/Users/me/app is slow"])
    }

    func testMentionsOutsideCodeAreChips() {
        XCTAssertEqual(shape("Make @/Users/me/api match @/Users/me/web/src/a.ts."),
                       ["text:Make ", "mention(folder):api", "text: match ", "mention(file):a.ts", "text:."])
        XCTAssertEqual(shape("```\ncd @/Users/me/api\n```"), ["code():cd @/Users/me/api"])
        XCTAssertEqual(shape("mail me@/x"), ["text:mail me@/x"])
    }

    func testAQuoteFindsTheReplyItCameFrom() {
        let items = [
            ConversationItem(["id": "r1", "kind": "text", "text": "The migration **drops** the table first."])!,
            ConversationItem(["id": "p1", "kind": "prompt", "text": "> The migration drops the table first.\n\nSafe?"])!,
        ]
        XCTAssertEqual(ConversationQuoteSource.find("The migration drops the table first.", before: "p1", in: items,
                                                    agent: "Claude")?.id, "r1")
        XCTAssertNil(ConversationQuoteSource.find("Something else", before: "p1", in: items, agent: "Claude"))
    }

    func testAPromptReadsWhereItCameFrom() {
        let item = ConversationItem(["id": "p", "kind": "prompt", "text": "go",
                                     "origin": ["via": "automation", "name": "nightly"]])!
        XCTAssertEqual(item.origin?.label, "Automation · nightly")
        XCTAssertEqual(PromptOrigin(["via": "later", "name": "done"])?.label, "Sent when done")
        XCTAssertNil(PromptOrigin(["via": "fax"]))
    }
}
