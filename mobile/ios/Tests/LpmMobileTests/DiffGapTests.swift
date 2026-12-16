import XCTest
@testable import LpmMobile

/// The unchanged lines a diff leaves out: how many, and putting them back.
@MainActor
final class DiffGapTests: XCTestCase {
    private let file = (1...100).map { "line \($0)" }

    /// Line 30 changed, and a line added after the old line 60, in a file of 99.
    private let diff = """
    @@ -29,3 +29,3 @@ func a() {
     line 29
    -old 30
    +line 30
     line 31
    @@ -60,2 +60,3 @@ func b() {
     line 60
    +line 61
     line 62
    """

    private func gaps(_ text: String) -> [DiffGap?] { ParsedDiff(text, ext: "ts").blocks.filter { $0.kind == .hunk }.map(\.gap) }

    private func opened(_ ranges: [ClosedRange<Int>]) throws -> String {
        try XCTUnwrap(DiffExpansion.text(diff, file: file, opened: ranges))
    }

    func testEachGapSaysHowManyLinesItHides() {
        XCTAssertEqual(gaps(diff), [DiffGap(place: .above, count: 28, start: 1), DiffGap(place: .between, count: 28, start: 32)])
        XCTAssertEqual(gaps("@@ -0,0 +1,2 @@\n+a\n+b"), [])
        XCTAssertEqual(gaps("@@ -20,0 +21,1 @@\n+a\n@@ -22 +23 @@\n-b\n+c").map { $0?.count }, [20, 1])
        XCTAssertEqual(gaps("@@\n+a"), [nil])
    }

    func testTitles() {
        func title(_ place: DiffGap.Place, _ count: Int?, opens: Bool = true) -> String {
            DiffGap(place: place, count: count, start: 1).title(opens: opens)
        }
        XCTAssertEqual(title(.above, 2), "Show 2 lines above")
        XCTAssertEqual(title(.between, 1), "Show 1 hidden line")
        XCTAssertEqual(title(.between, 312), "Show 40 of 312 hidden lines")
        XCTAssertEqual(title(.below, 90), "Show 20 of 90 lines below")
        XCTAssertEqual(title(.below, nil), "Show lines below")
        XCTAssertEqual(title(.between, 12, opens: false), "12 hidden lines")
    }

    func testOpeningAGapJoinsItsHunks() throws {
        let between = DiffGap(place: .between, count: 28, start: 32)
        let parsed = ParsedDiff(try opened(between.opening), ext: "ts")
        XCTAssertEqual(parsed.blocks.filter { $0.kind == .hunk }.map(\.gap), [DiffGap(place: .above, count: 28, start: 1)])
        XCTAssertEqual(parsed.lines.dropFirst().compactMap(\.newNumber), Array(29...62))
        XCTAssertEqual(parsed.lines.filter { $0.kind == .context }.map(\.text).prefix(3), ["line 29", "line 31", "line 32"])
        XCTAssertEqual((parsed.addedCount, parsed.removedCount).0, 2)
    }

    func testALongGapOpensNextToBothChanges() throws {
        let long = DiffGap(place: .between, count: 60, start: 10)
        XCTAssertEqual(long.opening, [10...29, 50...69])
        let parsed = ParsedDiff(try opened([1...5, 32...33, 58...59]), ext: "ts")
        let left = parsed.blocks.filter { $0.kind == .hunk }
        XCTAssertEqual(left.map(\.gap), [DiffGap(place: .between, count: 23, start: 6), DiffGap(place: .between, count: 24, start: 34)])
        XCTAssertEqual(left.map(\.hunkContext), ["func a() {", "func b() {"])
    }

    func testTheLinesBelowEndWithTheFile() throws {
        let parsed = ParsedDiff(diff, ext: "ts")
        XCTAssertNil(parsed.gapBelow(total: nil), "a hunk that ends early ends the file")
        XCTAssertEqual(parsed.gapBelow(total: 100), DiffGap(place: .below, count: 38, start: 62))
        let open = ParsedDiff(try opened([62...99]), ext: "ts")
        XCTAssertEqual(open.lines.last?.newNumber, 100)
        XCTAssertNil(open.gapBelow(total: 100))
        XCTAssertEqual(ParsedDiff("@@ -1,4 +1,4 @@\n-a\n+b\n c\n d\n e", ext: "ts").gapBelow(total: nil),
                       DiffGap(place: .below, count: nil, start: 5))
    }

    func testAnotherVersionOfTheFileOpensNothing() {
        XCTAssertNil(DiffExpansion.text(diff, file: file.map { $0 + "!" }, opened: [1...5]))
        XCTAssertNil(DiffExpansion.text(diff, file: Array(file.prefix(40)), opened: [1...5]))
    }

    func testATapAsksTheMacOnceAndANewDiffKeepsTheGapOpen() async {
        let store = DiffGapsStore()
        var asked = 0, shown = 0
        let gap = DiffGap(place: .above, count: 28, start: 1)
        store.open(gap, key: "k", last: 62, fetch: { asked += 1 }, show: { shown += 1 })
        XCTAssertEqual(store.steps["k"], .loading(gap))
        XCTAssertEqual(shown, 0)
        store.apply("k", text: file.joined(separator: "\n") + "\n")
        XCTAssertEqual(store.opened("k")?.ranges, [1...28])
        store.shown("k", fits: true)
        XCTAssertNil(store.steps["k"])
        XCTAssertEqual(store.total("k"), 100)

        store.refresh("k", fetch: { asked += 1 }, show: { shown += 1 })
        XCTAssertNil(store.opened("k"))
        store.apply("k", text: "a\nb")
        XCTAssertEqual(store.opened("k")?.file, ["a", "b"])
        XCTAssertEqual([asked, shown], [2, 2])
    }

    func testAFileThatDoesNotComeSaysSo() {
        let store = DiffGapsStore()
        let gap = DiffGap(place: .below, count: nil, start: 5)
        store.open(gap, key: "k", last: 4, fetch: {}, show: { XCTFail("nothing to show") })
        store.apply("k", text: nil)
        XCTAssertEqual(store.steps["k"], .failed(gap))
    }

    func testEveryGapInTheDemoOpens() {
        let server = DemoServer()
        for path in ["components/CheckoutForm.tsx", "app/checkout/page.tsx", "lib/payments.ts", "README.md"] {
            let diff = server.demoDiff(project: "storefront", path: path)
            let file = DiffExpansion.lines(server.demoFileContent(project: "storefront", path: path))
            let text = DiffExpansion.text(diff, file: file, opened: [1...500])
            XCTAssertNotNil(text, path)
            XCTAssertEqual(gaps(text ?? ""), [], path)
        }
    }
}
