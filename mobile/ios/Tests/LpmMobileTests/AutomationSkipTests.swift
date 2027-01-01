import XCTest
@testable import LpmMobile

/// One run left out while its automation stays on.
@MainActor
final class AutomationSkipTests: XCTestCase {
    private let tomorrow: Int = {
        let calendar = Calendar.current
        let day = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: Date()))!
        return Int(calendar.date(bySettingHour: 2, minute: 0, second: 0, of: day)!.timeIntervalSince1970)
    }()

    private func job(_ fields: [String: Any] = [:]) -> AutomationJob {
        let base: [String: Any] = [
            "id": "bump", "project": "web", "valid": true, "enabled": true,
            "schedule": ["mode": "calendar", "atMinutes": 120], "nextFireAt": tomorrow,
        ]
        return AutomationJob(base.merging(fields) { $1 })
    }

    func testTheRowNamesTheRunLeftOutBesideTheOneAfterIt() throws {
        XCTAssertFalse(automationStatusText(job()).contains("Skips"))
        XCTAssertEqual(try XCTUnwrap(AutomationNextRun(job(), known: [])).skipTime(), "Tomorrow 02:00")

        let skipped = job(["skips": tomorrow, "nextFireAt": tomorrow + 86400])
        XCTAssertTrue(automationStatusText(skipped).contains(" · Skips tomorrow 02:00 · "))
        XCTAssertEqual(try XCTUnwrap(AutomationNextRun(skipped, known: [])).skipTime(), "Tomorrow 02:00")
        XCTAssertNil(AutomationNextRun(job(["skips": 1_000]), known: [])?.skips, "its time has gone by")
    }

    func testTheMacIsToldWhichRun() {
        let sent = Wire.skipJobRun(project: "web", jobId: "bump", skip: true, seen: 1_700)
        XCTAssertTrue(sent.contains("\"seen\":1700"))
        XCTAssertFalse(Wire.skipJobRun(project: "web", jobId: "bump", skip: false, seen: nil).contains("seen"))
        guard case .automationMutation(_, "bump", "no") = Wire.Inbound.parse(
            #"{"t":"skipJobRun","ok":false,"project":"web","jobId":"bump","error":"no"}"#) else {
            return XCTFail("not an automation's reply")
        }
    }

    func testItIsOfferedOnlyWhereARunComesByItself() async throws {
        let model = AppModel()
        model.enterDemo()
        defer { model.exitDemo() }
        await until { model.automations.contains { $0.nextFireAt != nil && $0.enabled } }
        XCTAssertNotNil(model.automationSkip(job()))
        XCTAssertNil(model.automationSkip(job(["enabled": false])))
        XCTAssertNil(model.automationSkip(job(["schedule": ["mode": "manual"], "nextFireAt": NSNull()])))
        XCTAssertNil(model.automationSkip(job(["paused": [String: Any]()])))
        XCTAssertNil(model.automationSkip(job(["holds": [["project": "web", "copy": "web-2"]]])))

        let on = try XCTUnwrap(model.automations.first { model.automationSkip($0) != nil })
        let at = try XCTUnwrap(on.nextFireAt)
        model.skipAutomationRun(on, skip: true)
        await until { model.automations.first { $0.id == on.id }?.skips == at }
        let skipped = try XCTUnwrap(model.automations.first { $0.id == on.id })
        XCTAssertGreaterThan(try XCTUnwrap(skipped.nextFireAt), at)
        XCTAssertTrue(skipped.enabled)
        model.skipAutomationRun(skipped, skip: false)
        await until { model.automations.first { $0.id == on.id }?.nextFireAt == at }
    }

    private func until(_ done: () -> Bool) async {
        for _ in 0..<100 where !done() { try? await Task.sleep(for: .milliseconds(50)) }
        XCTAssertTrue(done())
    }
}
