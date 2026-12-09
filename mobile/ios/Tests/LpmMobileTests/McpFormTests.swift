import XCTest
@testable import LpmMobile

/// An MCP server's form, and the rest of what a prompt is about, as the Mac sends
/// them (PROTOCOL.md, An MCP server's form). Android's McpFormTest.
final class McpFormTests: XCTestCase {
    private let order = AgentDialog([
        "id": "f-1", "question": "Fill in your order details", "details": [], "options": [],
        "mcpForm": [
            "server": "asker", "message": "Fill in your order details", "above": 0, "below": 1,
            "fields": [
                ["label": "Name", "required": true, "value": "Ada", "current": false,
                 "description": "Who the order is for"],
                ["label": "Extras", "required": false, "value": "Card", "current": true, "kind": "list",
                 "many": true, "choices": [["label": "Card", "picked": true, "current": false],
                                           ["label": "Bow", "picked": false, "current": true]]],
            ],
        ] as [String: Any],
    ])!

    func testAFormIsADialogWithNoOptionsToPickFrom() throws {
        let form = try XCTUnwrap(order.mcpForm)
        XCTAssertEqual(form.server, "asker")
        XCTAssertEqual(form.fields.map(\.label), ["Name", "Extras"])
        XCTAssertEqual(form.fields[0].description, "Who the order is for")
        XCTAssertNil(form.fields[0].kind)
        let extras = try XCTUnwrap(form.current)
        XCTAssertEqual(extras.kind, .list)
        XCTAssertEqual(extras.choices, [McpFormChoice(label: "Card", picked: true),
                                        McpFormChoice(label: "Bow", picked: false)])
        XCTAssertTrue(extras.many)
        XCTAssertEqual(form.below, 1)
    }

    func testADialogWithNeitherOptionsNorAFormIsNone() {
        XCTAssertNil(AgentDialog(["id": "x", "question": "?", "details": [], "options": []]))
    }

    func testTheRestOfAPromptsLinesComeAsMore() {
        let prompt = AgentDialog(["id": "p", "question": "Do you want to proceed?", "details": ["Tool use"],
                                  "more": ["Ask the user: What is your favourite colour?"],
                                  "options": [["key": "1", "label": "Yes"], ["key": "2", "label": "No"]]])
        XCTAssertEqual(prompt?.more, ["Ask the user: What is your favourite colour?"])
        XCTAssertEqual(order.more, [])
    }

    func testActionsGoOverTheWireAsTheMacReadsThem() {
        XCTAssertEqual(McpFormAction.toggle(false).wire["to"] as? String, "No")
        XCTAssertEqual(McpFormAction.field(-1).wire["kind"] as? String, "field")
        XCTAssertEqual(McpFormAction.text("Ada").wire["text"] as? String, "Ada")
        XCTAssertTrue(McpFormAction.decline.ends)
        XCTAssertFalse(McpFormAction.open.ends)
        let form = order.mcpForm!
        XCTAssertEqual(McpFormAction.accept.keys(on: form), 5)
        XCTAssertEqual(McpFormAction.field(0).keys(on: form), 3)
    }
}
