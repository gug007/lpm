import XCTest
@testable import LpmMobile

/// .env lines pasted into a variable's KEY. The parsing cases are the desktop's
/// (`envPaste.test.ts`).
final class EnvPasteTests: XCTestCase {
    private func pairs(_ rows: [EnvRow]) -> [String] { rows.map { "\($0.key)=\($0.value)" } }
    private func rows(_ pairs: [(String, String)]) -> [EnvRow] { pairs.map { EnvRow(key: $0.0, value: $0.1) } }

    func testReadsLinesWithoutCommentsBlanksAndQuotes() {
        let text = ["# Payments", "STRIPE_KEY=sk_test_123", "", #"NAME="Acme Shop""#, "GREETING='hi there'",
                    "export PORT = 3000", "EMPTY=", "UNSET= # fill this in", "NOTE=hello # said on start",
                    "COLOR=#ff8800", "URL=https://acme.test/?a=1&b=2#top"].joined(separator: "\r\n")
        XCTAssertEqual(pairs(EnvPaste.parse(text)), [
            "STRIPE_KEY=sk_test_123", "NAME=Acme Shop", "GREETING=hi there", "PORT=3000", "EMPTY=", "UNSET=",
            "NOTE=hello", "COLOR=#ff8800", "URL=https://acme.test/?a=1&b=2#top",
        ])
    }

    func testKeepsAQuotedValueOverSeveralLinesWhole() {
        XCTAssertEqual(pairs(EnvPaste.parse("KEY=\"-----BEGIN-----\nabc==\n-----END-----\"\nNEXT=1")),
                       ["KEY=-----BEGIN-----\nabc==\n-----END-----", "NEXT=1"])
        XCTAssertEqual(pairs(EnvPaste.parse(#"KEY="a\nb \"c\" \d""#)), ["KEY=a\nb \"c\" \\d"])
    }

    func testTakesTheLastValueAndFindsNoneInOtherText() {
        XCTAssertEqual(pairs(EnvPaste.parse("A=1\nB=2\nA=3")), ["A=3", "B=2"])
        for text in ["API_KEY", "", "https://acme.test/?a=1", "two words", "# A=1"] {
            XCTAssertEqual(EnvPaste.parse(text), [], text)
        }
    }

    func testPastedLinesFillTheBlankRowAndUpdateNamesAlreadyThere() throws {
        let before = rows([("A", "1"), ("", ""), ("C", "3")])
        let after = try XCTUnwrap(EnvPaste.edited(before, at: before[1].id, from: "", to: "X=x\nC=9\nY=y"))
        XCTAssertEqual(pairs(after), ["A=1", "X=x", "Y=y", "C=9"])
        XCTAssertEqual(after[0].id, before[0].id)
    }

    func testPastedIntoAFilledRowTheyLandUnderIt() throws {
        let before = rows([("A", "1"), ("C", "3")])
        let after = try XCTUnwrap(EnvPaste.edited(before, at: before[0].id, from: "A", to: "AX=x\nY=y"))
        XCTAssertEqual(pairs(after), ["A=1", "X=x", "Y=y", "C=3"])
    }

    func testPastedOverANameTheyTakeItsPlace() throws {
        let before = rows([("AB", "old")])
        let after = try XCTUnwrap(EnvPaste.edited(before, at: before[0].id, from: "AB", to: "A=1"))
        XCTAssertEqual(pairs(after), ["A=1"])
    }

    func testTypingIsLeftAloneAndAReturnAddsNoLine() throws {
        let before = rows([("API", "1")])
        XCTAssertNil(EnvPaste.edited(before, at: before[0].id, from: "API", to: "API_"))
        XCTAssertNil(EnvPaste.edited(before, at: before[0].id, from: "API", to: "API_KEY"))
        let after = try XCTUnwrap(EnvPaste.edited(before, at: before[0].id, from: "API", to: "API\n"))
        XCTAssertEqual(pairs(after), ["API=1"])
    }
}
