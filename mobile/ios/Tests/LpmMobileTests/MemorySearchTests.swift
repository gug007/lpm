import XCTest
@testable import LpmMobile

/// Finding a memory session: what the phone finds in what it holds, and what the
/// Mac adds from the rest of each session's text.
@MainActor
final class MemorySearchTests: XCTestCase {
    private let billing = MemorySession(["name": "billing-flow", "title": "Billing with Stripe", "content": """
        # Billing with Stripe

        ## Goal
        Retire the invoice job.

        ## Current state
        - The **Webhook** runs twice on a slow network.
        """])
    private let login = MemorySession(["name": "login", "title": "Login loop", "content": "# Login loop"])

    private func names(_ query: String, _ hits: [MemorySearchHit]? = nil) -> [String] {
        MemorySearch.rows([billing, login], query: query, hits: hits).map(\.id)
    }

    func testEveryWordHasToBeInTheTitleTheIdOrTheText() {
        XCTAssertEqual(names("STRIPE webhook"), ["billing-flow"])
        XCTAssertEqual(names("billing-flow"), ["billing-flow"])
        XCTAssertEqual(names("stripe login"), [])
        XCTAssertEqual(names("  "), ["billing-flow", "login"])
    }

    func testARowSaysWhereItsTextHasTheWordsOnlyWhenTitleAndGoalDont() {
        func found(_ query: String) -> String? {
            MemorySearch.rows([billing], query: query, hits: nil).first?.found
        }
        XCTAssertEqual(found("webhook"), "The Webhook runs twice on a slow network.")
        XCTAssertEqual(found("stripe invoice"), "")
        XCTAssertEqual(found("billing-flow"), "billing-flow")
    }

    func testTheMacsHitsJoinWhatThePhoneFindsInTheListsOrder() {
        let hits = [MemorySearchHit(name: "login", line: "The cookie from stripe is dropped")]
        XCTAssertEqual(names("stripe", hits), ["billing-flow", "login"])
        XCTAssertEqual(MemorySearch.rows([login], query: "stripe", hits: hits).first?.found,
                       "The cookie from stripe is dropped")
    }

    func testALongLineStartsNearTheWord() {
        let long = MemorySession(["name": "a", "title": "A",
                                  "content": String(repeating: "word ", count: 60) + "needle and more"])
        let found = MemorySearch.rows([long], query: "needle", hits: nil).first?.found ?? ""
        XCTAssertTrue(found.hasPrefix("…word"))
        XCTAssertTrue(found.prefix(60).contains("needle"))
    }

    func testTheRequestAndItsReply() throws {
        let sent = try XCTUnwrap(JSONSerialization.jsonObject(
            with: Data(Wire.memorySearch(project: "web", query: "stripe").utf8)) as? [String: String])
        XCTAssertEqual(sent, ["t": "memorySearch", "project": "web", "query": "stripe"])

        let reply = Wire.Inbound.parse(#"{"t":"memorySearch","project":"web","query":"stripe","ok":true,"hits":[{"name":"a","line":"b"}]}"#)
        guard case .memorySearch("web", "stripe", let hits, nil) = reply else { return XCTFail("not a search reply") }
        XCTAssertEqual(hits, [MemorySearchHit(name: "a", line: "b")])

        let refused = Wire.Inbound.parse(#"{"t":"memorySearch","project":"web","query":"stripe","ok":false,"error":"no"}"#)
        guard case .memorySearch(_, _, nil, "no") = refused else { return XCTFail("not a refusal") }
    }

    func testAnOlderMacIsNotWaitedFor() {
        let store = MemorySearchStore()
        store.ask("web", "stripe")
        XCTAssertFalse(store.searching("web", "stripe"))
        XCTAssertNil(store.hits("web", "stripe"))
        store.apply("web", query: "stripe", hits: [MemorySearchHit(name: "late", line: "")], error: nil)
        XCTAssertNil(store.hits("web", "stripe"), "nobody asked")
    }

    func testTheDemoMacSearchesTheWholeText() async {
        let model = AppModel()
        model.enterDemo()
        await until { model.memory.search.searchesText }
        model.memory.load("storefront")
        model.memory.search.ask("storefront", " cold run ")
        XCTAssertTrue(model.memory.search.searching("storefront", "cold run"))
        await until { !model.memory.search.searching("storefront", "cold run") }
        let hits = model.memory.search.hits("storefront", "cold run") ?? []
        XCTAssertEqual(hits.map(\.name), ["checkout-redesign"])
        XCTAssertTrue(hits.first?.line.contains("cold run") == true)
        model.exitDemo()
    }

    private func until(_ done: () -> Bool) async {
        for _ in 0..<100 where !done() { try? await Task.sleep(nanoseconds: 50_000_000) }
        XCTAssertTrue(done())
    }
}
