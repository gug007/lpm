import XCTest
@testable import LpmMobile

/// The command shown under "Run X?", filled in as the Mac fills in the one it runs.
final class ActionCommandTests: XCTestCase {
    func testAnswersAreQuotedForWhereTheySit() {
        let cases: [(String, [String: String], String)] = [
            ("./deploy.sh --env {{env}}", ["env": "staging"], "./deploy.sh --env staging"),
            ("git tag {{tag}}", ["tag": "v1 final"], "git tag 'v1 final'"),
            ("echo {{msg}}", ["msg": "it's"], "echo 'it'\\''s'"),
            ("run {{flag}}", ["flag": ""], "run ''"),
            ("sh -c {{frag|raw}}", ["frag": "a | b"], "sh -c a | b"),
            ("echo \"hi {{who}}\"", ["who": "Ana Smith"], "echo \"hi \"'Ana Smith'\"\""),
            ("echo \"[{{x}}]\"", ["x": ""], "echo \"[]\""),
            ("echo 'hi {{x}}!'", ["x": "it's me"], "echo 'hi it'\\''s me!'"),
            ("echo \"$(printf %s {{x}})\" {{y}}", ["x": "a b", "y": "c d"], "echo \"$(printf %s 'a b')\" 'c d'"),
            ("echo `echo {{x}}`", ["x": "a`b"], "echo `echo 'a\\`b'`"),
            ("echo \\\"{{x}}", ["x": "a b"], "echo \\\"'a b'"),
            ("echo {{other}} {{x}}", ["x": "y"], "echo {{other}} y"),
        ]
        for (cmd, values, expected) in cases {
            XCTAssertEqual(ActionCommand.filled(cmd, values), expected)
        }
    }

    func testSecretAnswersShowAsDots() {
        let action = Action(["name": "deploy", "cmd": "deploy --env {{env}} --token {{token}}\n",
                             "inputs": [["key": "env"], ["key": "token", "type": "password"]]])
        XCTAssertEqual(ActionCommand.shown(action, ["env": "production", "token": "s3cret value"]),
                       "deploy --env production --token ••••••")
        XCTAssertEqual(ActionCommand.shown(Action(["name": "page"]), [:]), "")
    }

    func testAFormShowsAnswersAndTheQuestionsStillOpen() {
        let action = Action(["name": "deploy", "cmd": "deploy --env {{env}} --note \"{{note}}\" `id {{who}}` {{token}}\n",
                             "inputs": [["key": "env", "label": "Environment"], ["key": "note", "label": "Note"],
                                        ["key": "who"], ["key": "token", "label": "Token", "type": "password"]]])
        let shown = { (values: [String: String]) in ActionCommand.parts(action, values) }
        XCTAssertEqual(shown(["env": "staging", "token": "s3cret"]), [
            .init(text: "deploy --env ", from: .command), .init(text: "staging", from: .answer),
            .init(text: " --note \"", from: .command), .init(text: "Note", from: .question),
            .init(text: "\" `id ", from: .command), .init(text: action.inputs[2].label.isEmpty ? "who" : action.inputs[2].label, from: .question),
            .init(text: "` ", from: .command), .init(text: "••••••", from: .answer),
        ])
        XCTAssertEqual(shown(["note": "a b"])[3], .init(text: "\"'a b'\"", from: .answer))
        XCTAssertEqual(ActionCommand.parts(Action(["name": "page"]), [:]), [])
    }
}
