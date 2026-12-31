package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.McpFormAction
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class WireSessionTest {
    @Test
    fun pairOmitsAnEmptyReplaces() {
        assertFrame(
            """{ "t": "pair", "code": "AB12-CD34", "name": "My Pixel", "phoneId": "p-1" }""",
            Wire.pair("AB12-CD34", "My Pixel", "p-1")
        )
        assertFrame(
            """{ "t": "pair", "code": "AB12-CD34", "name": "My Pixel", "phoneId": "p-1" }""",
            Wire.pair("AB12-CD34", "My Pixel", "p-1", replaces = "")
        )
        assertFrame(
            """{ "t": "pair", "code": "AB12-CD34", "name": "My Pixel", "phoneId": "p-1",
                 "replaces": "d-0" }""",
            Wire.pair("AB12-CD34", "My Pixel", "p-1", replaces = "d-0")
        )
        assertFrame(
            """{ "t": "pairRequest", "name": "My Pixel", "phoneId": "p-1" }""",
            Wire.pairRequest("My Pixel", "p-1", replaces = null)
        )
        assertFrame(
            """{ "t": "pairRequest", "name": "My Pixel", "phoneId": "p-1", "replaces": "d-0" }""",
            Wire.pairRequest("My Pixel", "p-1", "d-0")
        )
    }

    @Test
    fun answerSigninSendsAlwaysAndTheCodeOnlyWhenGiven() {
        assertFrame(
            """{ "t": "answerSignin", "id": "s1", "decision": "self" }""",
            Wire.answerSignin("s1", "self")
        )
        assertFrame(
            """{ "t": "answerSignin", "id": "s1", "decision": "allow", "always": true }""",
            Wire.answerSignin("s1", "allow", always = true)
        )
        assertFrame(
            """{ "t": "answerSignin", "id": "s1", "decision": "code", "code": "482913" }""",
            Wire.answerSignin("s1", "code", code = "482913")
        )
        assertFrame(
            """{ "t": "answerSignin", "id": "s1", "decision": "password", "login": "qa",
                "password": "n3w" }""",
            Wire.answerSignin("s1", "password", login = "qa", password = "n3w")
        )
    }

    @Test
    fun stopSigninsIsABareFrame() {
        assertFrame("""{ "t": "stopSignins" }""", Wire.stopSignins())
    }

    @Test
    fun signInCarriesThePhoneId() {
        assertFrame(
            """{ "t": "auth", "deviceId": "d-1", "token": "tok", "phoneId": "p-1" }""",
            Wire.auth("d-1", "tok", "p-1")
        )
        assertFrame(
            """{ "t": "auth", "deviceId": "d-1", "token": "tok", "phoneId": "p-1", "active": false }""",
            Wire.auth("d-1", "tok", "p-1", away = true)
        )
        assertFrame(
            """{ "t": "relay", "deviceId": "d-1", "token": "tok", "slug": "box", "phoneId": "p-1" }""",
            Wire.relay("d-1", "tok", "box", "p-1")
        )
        assertFrame(
            """{ "t": "unpair", "deviceId": "d-1", "token": "tok", "phoneId": "p-1" }""",
            Wire.unpair("d-1", "tok", "p-1")
        )
        assertFrame("""{ "t": "ping" }""", Wire.ping())
        assertFrame(
            """{ "t": "presence", "active": false, "hold": true }""",
            Wire.presence(active = false)
        )
    }

    @Test
    fun apnsTokenNestsTheToggles() {
        assertFrame(
            """{ "t": "apnsToken", "token": "ab", "env": "production", "key": "a2V5",
                 "notify": { "waiting": true, "done": false, "error": true, "automationStarted": false,
                             "automationDone": true, "automationError": true, "weeklyRecap": false,
                             "ci": true, "disk": false, "generate": true, "signin": true, "share": true } }""",
            Wire.apnsToken(
                token = "ab",
                env = "production",
                key = "a2V5",
                notifyWaiting = true,
                notifyDone = false,
                notifyError = true,
                notifyAutomationStarted = false,
                notifyAutomationDone = true,
                notifyAutomationError = true,
                notifyWeeklyRecap = false,
                notifyCi = true,
                notifyDisk = false
            )
        )
    }

    @Test
    fun pushTokenNamesItsPlatformAndLeavesOutAMissingEnv() {
        assertFrame(
            """{ "t": "pushToken", "platform": "fcm", "token": "f:A-b_1", "key": "a2V5",
                 "notify": { "waiting": true, "done": true, "error": false, "automationStarted": false,
                             "automationDone": true, "automationError": false, "weeklyRecap": true,
                             "ci": false, "disk": true, "generate": true, "signin": true, "share": true } }""",
            Wire.pushToken(
                platform = "fcm",
                token = "f:A-b_1",
                env = null,
                key = "a2V5",
                notifyWaiting = true,
                notifyDone = true,
                notifyError = false,
                notifyAutomationStarted = false,
                notifyAutomationDone = true,
                notifyAutomationError = false,
                notifyWeeklyRecap = true,
                notifyCi = false,
                notifyDisk = true
            )
        )
    }

    @Test
    fun answerAgentCarriesTheAlertsReportAndAReplysText() {
        assertFrame(
            """{ "t": "answerAgent", "project": "api", "terminalId": "t-1",
                 "key": "claude_code_t-1", "ts": 1792089000123, "action": "allow", "reqId": "r-1" }""",
            Wire.answerAgent("api", "t-1", "claude_code_t-1", 1792089000123, "allow", null, "r-1")
        )
        assertFrame(
            """{ "t": "answerAgent", "project": "api", "terminalId": "t-1", "key": "k", "ts": 5,
                 "action": "reply", "text": "Ship it", "reqId": "r-2" }""",
            Wire.answerAgent("api", "t-1", "k", 5, "reply", "Ship it", "r-2")
        )
    }

    @Test
    fun answerAgentNamesTheDialogItAnswersAndADenyHasNoOption() {
        assertFrame(
            """{ "t": "answerAgent", "project": "api", "terminalId": "t-1", "key": "k", "ts": 5,
                 "action": "allow", "dialog": "d-1", "option": "1", "reqId": "r-1" }""",
            Wire.answerAgent("api", "t-1", "k", 5, "allow", null, "r-1", "d-1", "1")
        )
        assertFrame(
            """{ "t": "answerAgent", "project": "api", "terminalId": "t-1", "key": "k", "ts": 5,
                 "action": "deny", "dialog": "d-1", "reqId": "r-2" }""",
            Wire.answerAgent("api", "t-1", "k", 5, "deny", null, "r-2", "d-1")
        )
    }

    @Test
    fun agentDialogAsksForATerminalsDialogAndPicksFromIt() {
        assertFrame(
            """{ "t": "agentDialog", "project": "api", "terminalId": "t-1", "aside": true }""",
            Wire.agentDialog("api", "t-1")
        )
        val dialog = AgentDialog(
            id = "0123456789abcdef",
            question = "Run it?",
            details = emptyList(),
            options = listOf(
                AgentDialogOption("1", "Yes", "", typed = false),
                AgentDialogOption("2", "No", "", typed = false)
            )
        )
        val read = AgentDialogRead("api", "t-1", "claude_code_t-1", 1792089000123, dialog)
        assertFrame(
            """{ "t": "answerAgent", "project": "api", "terminalId": "t-1", "key": "claude_code_t-1",
                 "ts": 1792089000123, "action": "pick", "option": "2", "dialog": "0123456789abcdef",
                 "reqId": "r-3" }""",
            Wire.pickAgentDialog(read, "2", "r-3")
        )
    }

    @Test
    fun theQuestionBeforeAnAgentStartsIsReadAndPickedWithNoReport() {
        assertFrame(
            """{ "t": "agentDialog", "project": "api", "terminalId": "t-1", "start": true,
                 "aside": true }""",
            Wire.agentDialog("api", "t-1", start = true)
        )
        val dialog = AgentDialog(
            id = "0123456789abcdef",
            question = "Accessing workspace:",
            details = listOf("/Users/dev/api"),
            options = listOf(
                AgentDialogOption("1", "No, exit", "", typed = false),
                AgentDialogOption("2", "Yes, I trust this folder", "", typed = false)
            )
        )
        val read = AgentDialogRead("api", "t-1", "", 0, dialog)
        assertFrame(
            """{ "t": "answerAgent", "project": "api", "terminalId": "t-1", "start": true,
                 "action": "pick", "option": "2", "dialog": "0123456789abcdef", "reqId": "r-4" }""",
            Wire.pickAgentDialog(read, "2", "r-4")
        )
        assertFrame(
            """{ "t": "answerAgent", "project": "api", "terminalId": "t-1", "start": true,
                 "action": "input", "option": "2", "dialog": "0123456789abcdef", "text": "x",
                 "reqId": "r-5" }""",
            Wire.writeAgentDialog(read, "2", "x", false, "r-5")
        )
        assertFrame(
            """{ "t": "answerAgent", "project": "api", "terminalId": "t-1", "start": true,
                 "action": "form", "dialog": "0123456789abcdef", "form": { "kind": "cancel" },
                 "reqId": "r-6" }""",
            Wire.actOnAgentDialog(read, AgentFormAction.Cancel, "r-6")
        )
    }

    @Test
    fun agentStatus() {
        assertFrame(
            """{ "t": "agentStatus", "project": "api", "terminalId": "t-1", "reqId": "r-8" }""",
            Wire.agentStatus("api", "t-1", "r-8")
        )
    }

    @Test
    fun stopAgent() {
        assertFrame(
            """{ "t": "stopAgent", "project": "api", "terminalId": "t-1", "prompt": "Fix it",
                 "reqId": "r-9" }""",
            Wire.stopAgent("api", "t-1", "Fix it", "r-9")
        )
    }

    @Test
    fun setAgentMode() {
        assertFrame(
            """{ "t": "setAgentMode", "project": "api", "terminalId": "t-1", "mode": "plan",
                 "reqId": "r-3" }""",
            Wire.setAgentMode("api", "t-1", "plan", "r-3")
        )
    }

    @Test
    fun chatModel() {
        assertFrame(
            """{ "t": "chatModel", "project": "api", "terminalId": "t-1", "reqId": "r-4" }""",
            Wire.chatModel("api", "t-1", "r-4")
        )
        assertFrame(
            """{ "t": "setChatModel", "project": "api", "terminalId": "t-1", "model": "opus",
                 "effort": "", "reqId": "r-5" }""",
            Wire.setChatModel("api", "t-1", "opus", "", "r-5")
        )
    }

    @Test
    fun aRewindSaysStopOnlyWhenItStopsTheTurnFirst() {
        val head = """"t": "rewindAgent", "project": "api", "terminalId": "t-1", "item": "t-1/4",
            "prompt": "Fix it", "skip": 1"""
        assertFrame(
            """{ $head, "restore": "conversation", "reqId": "r-6" }""",
            Wire.rewindAgent("api", "t-1", "t-1/4", "Fix it", 1, code = false, reqId = "r-6")
        )
        assertFrame(
            """{ $head, "restore": "both", "stop": true, "reqId": "r-7" }""",
            Wire.rewindAgent(
                "api",
                "t-1",
                "t-1/4",
                "Fix it",
                1,
                code = true,
                reqId = "r-7",
                stop = true
            )
        )
    }

    @Test
    fun aWrittenAnswerNamesItsBoxAndSaysWhetherItApproves() {
        val dialog = AgentDialog(
            id = "0123456789abcdef",
            question = "Ready to code?",
            details = emptyList(),
            options = listOf(
                AgentDialogOption("1", "Yes", "", typed = false),
                AgentDialogOption(
                    "2",
                    "Tell Claude what to change",
                    "",
                    typed = true,
                    input = true,
                    text = "",
                    approves = true
                )
            )
        )
        val read = AgentDialogRead("api", "t-1", "claude_code_t-1", 1792089000123, dialog)
        val head = """"t": "answerAgent", "project": "api", "terminalId": "t-1",
            "key": "claude_code_t-1", "ts": 1792089000123, "action": "input", "option": "2",
            "dialog": "0123456789abcdef", "text": "Use tabs""""
        assertFrame(
            """{ $head, "reqId": "r-4" }""",
            Wire.writeAgentDialog(read, "2", "Use tabs", approve = false, reqId = "r-4")
        )
        assertFrame(
            """{ $head, "approve": true, "reqId": "r-5" }""",
            Wire.writeAgentDialog(read, "2", "Use tabs", approve = true, reqId = "r-5")
        )
    }

    @Test
    fun aFormActionNamesItsReportDialogAndKind() {
        val dialog = AgentDialog(
            id = "0123456789abcdef",
            question = "Which layout?",
            details = emptyList(),
            options = listOf(
                AgentDialogOption("1", "Grid", "", typed = false),
                AgentDialogOption("2", "List", "", typed = false)
            )
        )
        val read = AgentDialogRead("api", "t-1", "claude_code_t-1", 1792089000123, dialog)
        val head = """"t": "answerAgent", "project": "api", "terminalId": "t-1",
            "key": "claude_code_t-1", "ts": 1792089000123, "action": "form",
            "dialog": "0123456789abcdef""""
        val cases = listOf(
            AgentFormAction.Tab(2) to """{ "kind": "tab", "to": 2 }""",
            AgentFormAction.Step(-1) to """{ "kind": "step", "by": -1 }""",
            AgentFormAction.Move(1) to """{ "kind": "move", "by": 1 }""",
            AgentFormAction.Note("Keep it small") to
                """{ "kind": "note", "text": "Keep it small" }""",
            AgentFormAction.Cancel to """{ "kind": "cancel" }"""
        )
        for ((action, form) in cases) {
            assertFrame(
                """{ $head, "form": $form, "reqId": "r-4" }""",
                Wire.actOnAgentDialog(read, action, "r-4")
            )
        }
    }

    @Test
    fun liveActivityNamesNoTokenFromAnFcmPhone() {
        assertFrame("""{ "t": "liveActivity", "on": true }""", Wire.liveActivity(on = true))
        assertFrame("""{ "t": "liveActivity", "on": false }""", Wire.liveActivity(on = false))
    }

    @Test
    fun macRequests() {
        assertFrame("""{ "t": "machines" }""", Wire.machines())
        assertFrame("""{ "t": "machinePair", "slug": "box" }""", Wire.machinePair("box"))
        assertFrame(
            """{ "t": "machineStep", "slug": "box", "step": "wake" }""",
            Wire.machineStep("box", "wake")
        )
        assertFrame("""{ "t": "stats", "days": 30 }""", Wire.stats(30))
        assertFrame("""{ "t": "limits" }""", Wire.limits())
        assertFrame(
            """{ "t": "ttsSpeak", "reqId": "r", "text": "Hello" }""",
            Wire.ttsSpeak("r", "Hello")
        )
    }

    @Test
    fun updateCheckSendsForceOnlyWhenSet() {
        assertFrame("""{ "t": "updateCheck" }""", Wire.updateCheck())
        assertFrame("""{ "t": "updateCheck", "force": true }""", Wire.updateCheck(force = true))
        assertFrame("""{ "t": "updateInstall" }""", Wire.updateInstall())
        assertFrame("""{ "t": "updateCancel" }""", Wire.updateCancel())
        assertFrame("""{ "t": "updateSchedule" }""", Wire.updateSchedule())
        assertFrame("""{ "t": "updateUnschedule" }""", Wire.updateUnschedule())
    }

    @Test
    fun framesAreCompactAndEscaped() {
        val text = Wire.input("t-1", "echo \"hi\"\n")
        assertFalse(text.contains(": "))
        assertFrame("""{ "t": "in", "id": "t-1", "d": "echo \"hi\"\n" }""", text)
        assertEquals("""{"t":"ping"}""", Wire.ping())
        assertEquals("""{"a":1}""", Wire.json(buildJsonObject { put("a", 1) }))
    }

    @Test
    fun helpers() {
        assertEquals("\u0000HEX:00ff7f80", Wire.hexFrame(byteArrayOf(0, -1, 127, -128)))
        assertEquals("\u0000HEX:", Wire.hexFrame(ByteArray(0)))
        val obj = Json.parseToJsonElement("""{ "label": "", "id": "t-3", "n": 7 }""").jsonObject
        assertEquals("t-3", Wire.label(obj, fallback = "id"))
        assertEquals("7", Wire.reqIdString(obj["n"]))
        assertEquals("", Wire.reqIdString(null))
    }

    @Test
    fun slugify() {
        assertEquals("auth-refactor-v2", Wire.slugify("  Auth Refactor — v2!! "))
        assertEquals("unicode", Wire.slugify("Ünïcødé ✨"))
        assertEquals("smorrebrod-strasse", Wire.slugify("Smørrebrød Straße"))
        assertEquals("zolc-2", Wire.slugify("Żółć ×2"))
        assertEquals("", Wire.slugify("✨ — ✨"))
        assertEquals(64, Wire.slugify("a".repeat(80)).length)
        assertEquals("hello-world", Wire.slugify("--Hello__World--"))
    }

    @Test
    fun mcpFormActionsCarryWhatEachNeeds() {
        val read = AgentDialogRead("storefront", "t-1", "t-1", 7, null)
        fun frame(form: String) =
            """{ "t": "answerAgent", "project": "storefront", "terminalId": "t-1",
            "key": "t-1", "ts": 7, "action": "mcpForm", "dialog": "", "mcpForm": $form, "reqId": "r-1" }"""
        assertFrame(
            frame("""{ "kind": "more", "by": -1 }"""),
            Wire.actOnMcpForm(read, McpFormAction.More(-1), "r-1")
        )
        assertFrame(
            frame("""{ "kind": "choose", "to": 2 }"""),
            Wire.actOnMcpForm(read, McpFormAction.Choose(2), "r-1")
        )
        assertFrame(
            frame("""{ "kind": "accept" }"""),
            Wire.actOnMcpForm(read, McpFormAction.Accept, "r-1")
        )
    }
}
