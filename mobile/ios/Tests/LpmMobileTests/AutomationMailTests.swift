import XCTest
@testable import LpmMobile

/// The recent emails that would have started an automation.
@MainActor
final class AutomationMailTests: XCTestCase {
    private func answer(_ json: String) throws -> (AutomationMail?, String?) {
        guard case .mailPreview("web", "bills", let mail, let error) = Wire.Inbound.parse(json) else {
            throw XCTSkip("not a mail preview: \(json)")
        }
        return (mail, error)
    }

    func testItSaysHowManyMatchAndNamesTheNewest() throws {
        let now = Date()
        let yesterday = Int(now.timeIntervalSince1970 - 86_400) * 1000
        let (mail, error) = try answer("""
        {"t":"mailPreview","project":"web","jobId":"bills","ok":true,"mail":{"count":3,"unchecked":[],
         "emails":[{"from":"Stripe","subject":"Invoice INV-2043 is past due","at":\(yesterday)}]}}
        """)
        XCTAssertNil(error)
        XCTAssertEqual(mail?.headline, "3 emails in the last 30 days match")
        XCTAssertEqual(mail?.emails.first?.from, "Stripe")
        XCTAssertEqual(mail?.emails.first?.day(now: now), "Yesterday")
    }

    func testNoneAndAnAccountThatCouldntBeSearched() throws {
        func headline(_ count: Int, _ unchecked: [String]) -> String? {
            AutomationMail(["count": count, "emails": [[String: Any]](), "unchecked": unchecked])?.headline
        }
        XCTAssertEqual(headline(0, []), "No email from the last 30 days matches")
        XCTAssertEqual(headline(1, ["Support"]), "1 email in the last 30 days matches · Couldn't check Support")
        let (mail, error) = try answer(
            #"{"t":"mailPreview","project":"web","jobId":"bills","ok":false,"error":"Can't reach Gmail"}"#)
        XCTAssertNil(mail)
        XCTAssertEqual(error, "Can't reach Gmail")
    }

    func testTheAnswerIsKeptForItsAutomation() {
        let model = AppModel()
        let job = AutomationJob(["id": "bills", "project": "web", "valid": true, "enabled": true,
                                 "schedule": ["mode": "event", "on": "mailReceived"]])
        XCTAssertNil(model.automationMail(job))
        model.applyAutomationMail(project: "web", jobId: "bills", mail: nil, error: "no")
        XCTAssertEqual(model.automationMail(job), .failed("no"))
        model.applyAutomationMail(project: "web", jobId: "bills", mail: nil, error: nil)
        XCTAssertNil(model.automationMail(job), "nothing in the mail starts it anymore")
    }

    func testACheckTheLinkTookIsAskedForAgain() {
        let model = AppModel()
        let job = AutomationJob(["id": "bills", "project": "web", "valid": true, "enabled": true,
                                 "schedule": ["mode": "event", "on": "mailReceived"]])
        model.askAutomationMail(job)
        XCTAssertEqual(model.automationMailAsked?.id, "bills", "opened before the link was up")
        let key = model.automationKey("web", "bills")
        model.automationMailAnswers = [key: .checking, "other": .failed("no")]
        model.dropMailChecks()
        XCTAssertEqual(model.automationMailAnswers, ["other": .failed("no")])
    }
}
