package cx.lpm.mobile.core.data.push

import cx.lpm.mobile.core.model.string
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PushMessageTest {
    private val key = ByteArray(32) { it.toByte() }

    // Sealed the way the desktop's `seal_push` does: nonce(12) || ciphertext || tag(16).
    private val sealed =
        "AAECAwQFBgcICQoLPCClfreTp2nEJbWxk5oKG67npRjSCy0TUgKG8T9TIsF1f9yZybN99gCGU8/49UdSizoU" +
            "wTu0xrYdrQhKbIyHi5ZOqRSn8wpDaDXYCYr7LNIa/qwQGwo9CZHfsu4MlcvgopY4ioZ76lnyfUvWLVcNXc4C" +
            "EMaKq0T2BJt196CSQz+ZfiK1wLa/JnvDcoNquyW2X5qEFxkz5zmuZdlb2LmMl7GtvHaFnrkawlmp1+6i+62T" +
            "Ww2STb+EafTuMRHeUNo="

    private fun json(text: String) = Json.parseToJsonElement(text) as JsonObject

    @Test
    fun opensWhatTheMacSealed() {
        val payload = PushCrypto.open(sealed, key)
        assertEquals("storefront", payload?.string("project"))
        assertEquals("Waiting", payload?.string("status"))
    }

    @Test
    fun anythingElseIsDropped() {
        assertNull(PushCrypto.open(sealed, ByteArray(32)))
        assertNull(PushCrypto.open(sealed, ByteArray(16)))
        assertNull(PushCrypto.open("not base64!", key))
        assertNull(PushCrypto.open("AAECAw==", key))
        assertNull(PushCrypto.open(sealed.replaceRange(30, 31, "A"), key))
    }

    @Test
    fun anAgentAlertReadsLikeIos() {
        val alert = PushAlert.parse(PushCrypto.open(sealed, key)!!)!!
        assertEquals("Storefront", alert.title)
        assertEquals("Claude — Agent is waiting for you", alert.body)
        assertEquals(PushKind.Waiting, alert.kind)
        assertEquals("srv-1", alert.serverId)
        assertEquals("terminal", alert.target)
        assertEquals("t-1", alert.terminalId)
        assertEquals("claude:t-1", alert.statusKey)

        val bare = PushAlert.parse(json("""{"project":"api","status":"Done"}"""))!!
        assertEquals("api", bare.title)
        assertEquals("Agent finished", bare.body)
        assertEquals(PushKind.Done, bare.kind)
        assertNull(bare.serverId)
        assertEquals(
            PushKind.Error,
            PushAlert.parse(json("""{"project":"a","status":"Error"}"""))?.kind
        )
        assertNull(PushAlert.parse(json("""{"project":"","status":"Done"}""")))
    }

    @Test
    fun aFinishCarriesItsAnswerAndTheFilesItChanged() {
        val done = PushAlert.parse(
            json(
                """{"project":"api","status":"Done","summary":"Ship it?",""" +
                    """"answer":"Done.\n\n- **a.ts** fixed\n\nShip it?",""" +
                    """"changes":{"files":4,"added":52,"removed":5},""" +
                    """"files":[{"path":"lib/a.ts","added":40,"removed":3},{"path":""},""" +
                    """{"path":"README.md","added":2}]}"""
            )
        )!!
        assertEquals("Agent finished · 4 files, +52 −5", done.body)
        assertEquals("Ship it?", done.summary)
        assertEquals("Done.\n\n- **a.ts** fixed\n\nShip it?", done.answer)
        assertEquals(
            listOf(PushChangedFile("lib/a.ts", 40, 3), PushChangedFile("README.md", 2, 0)),
            done.files
        )
        assertEquals(4, done.changedFiles)
        assertEquals("a.ts", done.files[0].name)
        assertEquals("lib", done.files[0].directory)
        assertEquals("", done.files[1].directory)

        val older = PushAlert.parse(json("""{"project":"api","status":"Done","answer":" "}"""))!!
        assertNull(older.answer)
        assertEquals(emptyList<PushChangedFile>(), older.files)
        assertEquals(0, older.changedFiles)
    }

    @Test
    fun aLongPauseReadsLikeIos() {
        val paused = PushAlert.parse(
            json(
                """{"serverId":"srv-1","project":"api","projectLabel":"API",""" +
                    """"target":"terminal","terminal":"Claude","terminalId":"t-1",""" +
                    """"key":"claude_code_t-1","ts":1792089000123,"status":"Paused",""" +
                    """"summary":"Paused 15m, waiting on: Run the test suite · Watch the build"}"""
            )
        )!!
        assertEquals("API", paused.title)
        assertEquals("Claude — Agent is paused", paused.body)
        assertEquals(
            "Paused 15m, waiting on: Run the test suite · Watch the build",
            paused.summary
        )
        assertEquals(PushKind.Done, paused.kind)
        assertEquals("Paused", paused.status)
        assertEquals(emptyList<AgentAnswerAction>(), paused.actions)
    }

    @Test
    fun anAutomationAlertFallsInTheKindOfItsOutcome() {
        fun kind(status: String) = PushAlert.parse(
            json(
                """{"project":"api","target":"automation","terminal":"Nightly","status":"$status"}"""
            )
        )?.kind
        assertEquals(PushKind.AutomationStarted, kind("Automation started"))
        assertEquals(
            PushKind.AutomationStarted,
            kind("Automation found work — open lpm to start it")
        )
        assertEquals(PushKind.AutomationDone, kind("Automation finished · 3 fixed"))
        assertEquals(PushKind.AutomationError, kind("Automation failed"))
        assertEquals(PushKind.AutomationError, kind("Automation timed out"))
        assertEquals(
            "Nightly — Automation finished · 3 fixed",
            PushAlert.parse(
                json(
                    """{"project":"api","target":"automation","terminal":"Nightly",""" +
                        """"status":"Automation finished · 3 fixed"}"""
                )
            )?.body
        )
    }

    private fun answerable(actions: String, extra: String = """"ts":1792089000123,""") =
        PushAlert.parse(
            json(
                """{"serverId":"srv-1","project":"api","target":"terminal","terminal":"Claude",""" +
                    """"terminalId":"t-1","status":"Waiting","key":"claude_code_t-1",$extra""" +
                    """"actions":$actions}"""
            )
        )!!

    @Test
    fun theOfferedActionsPickTheButtons() {
        val permission = answerable("""["allow","deny"]""")
        assertEquals(listOf(AgentAnswerAction.Allow, AgentAnswerAction.Deny), permission.actions)
        assertEquals(1792089000123, permission.ts)
        assertEquals(listOf(AgentAnswerAction.Reply), answerable("""["reply"]""").actions)
        // Allow alone isn't a permission prompt's pair; unknown answers are skipped.
        assertEquals(emptyList<AgentAnswerAction>(), answerable("""["allow"]""").actions)
        assertEquals(
            listOf(AgentAnswerAction.Reply),
            answerable("""["approve","reply"]""").actions
        )
        assertEquals(emptyList<AgentAnswerAction>(), answerable("[]").actions)
        assertEquals(emptyList<AgentAnswerAction>(), answerable("""[1,"reply"]""").actions)
        assertEquals(emptyList<AgentAnswerAction>(), answerable("null").actions)
    }

    @Test
    fun anAlertWithoutItsReportOffersNothing() {
        // The Mac checks the report (key, terminal, ts) before typing anything in.
        assertEquals(
            emptyList<AgentAnswerAction>(),
            answerable("""["reply"]""", extra = "").actions
        )
        val automation = PushAlert.parse(
            json(
                """{"project":"api","target":"automation","automationId":"j1","terminalId":"t",""" +
                    """"key":"k","ts":1,"status":"Automation finished","actions":["reply"]}"""
            )
        )
        assertEquals(emptyList<AgentAnswerAction>(), automation?.actions)
        val noTerminal = PushAlert.parse(
            json("""{"project":"api","key":"k","ts":1,"status":"Done","actions":["reply"]}""")
        )
        assertEquals(emptyList<AgentAnswerAction>(), noTerminal?.actions)
    }

    @Test
    fun anAnswerNamesTheAlertsOwnReport() {
        val alert = answerable("""["allow","deny"]""")
        assertEquals(
            AgentAnswer(
                serverId = "srv-1",
                project = "api",
                terminalId = "t-1",
                key = "claude_code_t-1",
                ts = 1792089000123,
                action = AgentAnswerAction.Deny
            ),
            alert.answer(AgentAnswerAction.Deny)
        )
        assertNull(alert.answer(AgentAnswerAction.Reply, "hi"))
        assertEquals(
            "Ship it",
            answerable("""["reply"]""").answer(AgentAnswerAction.Reply, "Ship it")?.text
        )
    }

    @Test
    fun aPermissionPromptShowsWhatAllowApproves() {
        val alert = PushAlert.parse(
            json(
                """{"project":"api","terminal":"Claude","terminalId":"t-1","key":"k","ts":5,""" +
                    """"status":"Waiting","actions":["allow","deny"],"dialog":{"id":"abc",""" +
                    """"question":"Do you want to proceed?","details":["Bash command",""" +
                    """"npm run db:migrate"],"allow":"Yes","allowKey":"1"}}"""
            )
        )!!
        assertEquals("Claude — Do you want to proceed?", alert.body)
        assertEquals("Bash command\nnpm run db:migrate", alert.dialog?.text)
        val allow = alert.answer(AgentAnswerAction.Allow)
        assertEquals("abc", allow?.dialog)
        assertEquals("1", allow?.option)
        val deny = alert.answer(AgentAnswerAction.Deny)
        assertEquals("abc", deny?.dialog)
        assertNull(deny?.option)
        assertEquals(
            "Allow picks “Yes, allow all edits”",
            alert.dialog?.copy(details = emptyList(), allow = "Yes, allow all edits")?.text
        )
    }

    private fun prompt(actions: String, always: String) = PushAlert.parse(
        json(
            """{"project":"api","terminal":"Claude","terminalId":"t-1","key":"k","ts":5,""" +
                """"status":"Waiting","actions":$actions,"dialog":{"id":"abc",""" +
                """"question":"Do you want to proceed?","details":["npm test"],""" +
                """"allow":"Yes","allowKey":"1","inputKey":"3","input":"Tell Claude"$always}}"""
        )
    )!!

    @Test
    fun aPermissionPromptThatCanStopAskingOffersDontAskAgainLast() {
        val always = ""","always":{"key":"2",""" +
            """"label":"Don't ask again for commands that start with `npm test`"}"""
        val alert = prompt("""["allow","deny"]""", always)
        assertEquals(
            listOf(AgentAnswerAction.Allow, AgentAnswerAction.Deny, AgentAnswerAction.Always),
            alert.actions
        )
        assertEquals(
            PushDialog.Always("2", "Don't ask again for commands that start with `npm test`"),
            alert.dialog?.always
        )
        assertEquals(
            listOf(
                AgentAnswerAction.Input,
                AgentAnswerAction.Allow,
                AgentAnswerAction.Deny,
                AgentAnswerAction.Always
            ),
            prompt("""["allow","deny","input"]""", always).actions
        )

        val dontAsk = alert.answer(AgentAnswerAction.Always, option = "2")!!
        assertEquals(AgentAnswerAction.Always, dontAsk.action)
        assertEquals("abc", dontAsk.dialog)
        assertEquals("2", dontAsk.option)
        assertEquals("1", alert.answer(AgentAnswerAction.Allow)?.option)
        assertNull(alert.answer(AgentAnswerAction.Deny)?.option)
    }

    @Test
    fun dontAskAgainNeedsAllowAndDenyAndItsKey() {
        val always = ""","always":{"key":"2","label":"Allow all edits during this session"}"""
        assertEquals(emptyList<AgentAnswerAction>(), prompt("""["allow"]""", always).actions)
        // The Mac names it in the dialog, never in `actions`.
        assertEquals(
            listOf(AgentAnswerAction.Allow, AgentAnswerAction.Deny),
            prompt("""["allow","deny","always"]""", "").actions
        )
        val noKey = prompt("""["allow","deny"]""", ""","always":{"label":"Don't ask again"}""")
        assertEquals(listOf(AgentAnswerAction.Allow, AgentAnswerAction.Deny), noKey.actions)
        assertNull(noKey.dialog?.always)
        assertNull(noKey.answer(AgentAnswerAction.Always))
        val older = prompt("""["allow","deny"]""", "")
        assertNull(older.answer(AgentAnswerAction.Always))
        // Without the button's name there's no button.
        assertNull(prompt("""["allow","deny"]""", ""","always":{"key":"2"}""").dialog?.always)
    }

    private val question =
        """{"project":"api","terminal":"Claude","terminalId":"t-1","key":"k","ts":5,""" +
            """"status":"Waiting","actions":["pick","input"],"dialog":{"id":"abc",""" +
            """"question":"Which database?","details":["Runs every five minutes."],""" +
            """"choices":[{"key":"1","label":"Postgres","description":"The main app database"},""" +
            """{"key":"2","label":"SQLite"},{"key":"","label":"No key"}],""" +
            """"inputKey":"3","input":"Type something."}}"""

    @Test
    fun aQuestionShowsItsChoicesAndAnswersThem() {
        val alert = PushAlert.parse(json(question))!!
        assertEquals("Claude — Which database?", alert.body)
        assertNull(alert.dialog)
        assertEquals(listOf(AgentAnswerAction.Pick, AgentAnswerAction.Input), alert.actions)
        assertEquals(
            "Runs every five minutes.\nPostgres: The main app database\nSQLite",
            alert.choices?.text
        )
        assertEquals("Type something…", alert.choices?.inputTitle)

        val pick = alert.answer(AgentAnswerAction.Pick, option = "2")
        assertEquals("abc", pick?.dialog)
        assertEquals("2", pick?.option)
        assertNull(alert.answer(AgentAnswerAction.Pick))
        val written = alert.answer(AgentAnswerAction.Input, "Use MySQL", "3")
        assertEquals("Use MySQL", written?.text)
        assertEquals("3", written?.option)
        assertNull(alert.answer(AgentAnswerAction.Allow))
    }

    @Test
    fun aQuestionWithoutItsTextBoxOrChoicesOffersLess() {
        val noBox = PushAlert.parse(json(question.replace(""""inputKey":"3",""", "")))!!
        assertEquals(listOf(AgentAnswerAction.Pick), noBox.actions)
        val noChoices = PushAlert.parse(
            json(question.replace(Regex(""""choices":\[.*?\],"""), ""))
        )!!
        assertEquals(emptyList<AgentAnswerAction>(), noChoices.actions)
        assertEquals("Claude — Agent is waiting for you", noChoices.body)
    }

    @Test
    fun aPermissionPromptsNoTakesWhatToDoInstead() {
        val alert = PushAlert.parse(
            json(
                """{"project":"api","terminal":"Claude","terminalId":"t-1","key":"k","ts":5,""" +
                    """"status":"Waiting","actions":["allow","deny","input"],""" +
                    """"dialog":{"id":"abc",""" +
                    """"question":"Do you want to proceed?","details":["rm -rf build"],""" +
                    """"allow":"Yes","allowKey":"1","inputKey":"2","input":"Tell Claude"}}"""
            )
        )!!
        assertEquals(
            listOf(AgentAnswerAction.Input, AgentAnswerAction.Allow, AgentAnswerAction.Deny),
            alert.actions
        )
        assertEquals("Tell Claude…", alert.dialog?.inputTitle)
        val instead = alert.answer(AgentAnswerAction.Input, "Use the clean script", "2")
        assertEquals("abc", instead?.dialog)
        assertEquals("2", instead?.option)
        assertEquals("Use the clean script", instead?.text)

        val plain = PushAlert.parse(
            json(
                """{"project":"api","terminal":"Claude","terminalId":"t-1","key":"k","ts":5,""" +
                    """"status":"Waiting","actions":["allow","deny","input"],""" +
                    """"dialog":{"id":"abc",""" +
                    """"allow":"Yes","allowKey":"1"}}"""
            )
        )!!
        assertEquals(listOf(AgentAnswerAction.Allow, AgentAnswerAction.Deny), plain.actions)
    }

    private val automationAsk =
        """{"serverId":"srv-1","project":"api","target":"automation","terminal":"Nightly",""" +
            """"automationId":"nightly","status":"Waiting for your answer · Which branch?",""" +
            """"key":"automation:nightly","actions":["answerJob"],"ask":{"id":"a1",""" +
            """"question":"q1","type":"choice","text":"Which branch?",""" +
            """"options":["main","release/2.4"],"other":true}}"""

    @Test
    fun anAutomationsQuestionIsAnsweredFromItsAlert() {
        val alert = PushAlert.parse(json(automationAsk))!!
        assertEquals("Nightly — Waiting for your answer", alert.body)
        val ask = alert.ask!!
        assertEquals(
            listOf(PushAsk.Press.Pick(0), PushAsk.Press.Pick(1), PushAsk.Press.Words),
            ask.presses
        )
        assertEquals(json("""{"q1":["release/2.4"]}"""), ask.answers(PushAsk.Press.Pick(1)))
        assertEquals(json("""{"q1":["hotfix"]}"""), ask.answers(PushAsk.Press.Words, " hotfix "))
        assertNull(ask.answers(PushAsk.Press.Pick(2)))
        assertNull(ask.answers(PushAsk.Press.Yes))
        assertNull(ask.answers(PushAsk.Press.Words, "  "))

        val confirm = PushAsk.parse(
            json("""{"id":"a1","question":"go","type":"confirm","yes":"Ship it"}""")
        )!!
        assertEquals("Ship it", confirm.yes)
        assertEquals(json("""{"go":false}"""), confirm.answers(PushAsk.Press.No))
        assertEquals(PushAsk.Press.Pick(3), PushAsk.Press.of(PushAsk.Press.Pick(3).wire))

        val older = PushAlert.parse(
            json(automationAsk.replace(""""actions":["answerJob"],""", ""))
        )!!
        assertNull(older.ask)
        assertEquals("Nightly — Waiting for your answer · Which branch?", older.body)
    }

    @Test
    fun aWithdrawalNamesEntriesAndItsMac() {
        val clear = PushClear.parse(
            json(
                """{"serverId":"srv-1","clear":[{"project":"api","key":"k1"},""" +
                    """{"project":"web"},{"project":"web","key":"k2"}]}"""
            )
        )
        assertEquals("srv-1", clear?.serverId)
        assertEquals(
            setOf(StatusIdentity("api", "k1"), StatusIdentity("web", "k2")),
            clear?.entries
        )
        assertNull(PushClear.parse(json("""{"clear":[]}""")))
        assertNull(PushClear.parse(json("""{"project":"api"}""")))
    }
}
