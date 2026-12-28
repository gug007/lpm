package cx.lpm.mobile.core.watch

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

/** What the phone and the watch send each other, read back as it was sent. */
class WatchWireTest {
    private val item = WatchItem(
        id = "srv|api|claude_code_t-1",
        kind = WatchKind.Permission,
        title = "API",
        from = "Claude",
        headline = "Do you want to proceed?",
        details = listOf("Bash command", "npm test", "Run the tests"),
        code = 1,
        date = 1_700_000_000_000,
        buttons = listOf(
            WatchButton(
                "input:3",
                "Tell Claude…",
                written = true,
                placeholder = "What to do instead…",
                suggestions = WatchSuggestions.instead
            ),
            WatchButton("allow", "Allow"),
            WatchButton("deny", "Deny", destructive = true)
        )
    )

    @Test
    fun everyRequestReadsBackAsSent() {
        listOf(
            WatchRequest.Items,
            WatchRequest.Answer("tag", "reply", "Run the tests"),
            WatchRequest.Answer("tag", "allow"),
            WatchRequest.Answer("tag", "allow", asked = WatchQuestion("d1", 42)),
            WatchRequest.TalkPlan("start claude in api"),
            WatchRequest.TalkRun("plan-1"),
            WatchRequest.TalkPick("plan-1", "billing")
        ).forEach { assertEquals(it, WatchWire.request(WatchWire.encode(it))) }
    }

    @Test
    fun aRequestNamesItsKind() {
        assertEquals("""{"t":"list"}""", WatchWire.encode(WatchRequest.Items).decodeToString())
    }

    @Test
    fun aReplyAndAGlanceReadBackAsSent() {
        val plan = WatchPlan(
            id = "p",
            title = "3 steps",
            icon = "sparkle",
            steps = listOf(WatchStep("plus.square.on.square", "Which project?", missing = true)),
            prompt = "fix the tests",
            canRun = false,
            button = "Approve",
            pick = WatchPick("Project", listOf(WatchOption("api", "API")))
        )
        val reply = WatchReply(items = listOf(item), plan = plan, error = "x")
        assertEquals(reply, WatchWire.reply(WatchWire.encode(reply)))
        val answered =
            WatchReply(answer = WatchAnswer("1 running.", listOf("storefront: web, api.")))
        assertEquals(answered, WatchWire.reply(WatchWire.encode(answered)))
        val glance = WatchGlance(listOf(item), updated = 5)
        assertEquals(glance, WatchWire.glance(WatchWire.encode(glance)))
    }

    @Test
    fun theDemoAndAPhoneWithoutAMacReadBackAsSent() {
        val reply = WatchReply(items = listOf(item.copy(demo = true)), noMac = true)
        assertEquals(reply, WatchWire.reply(WatchWire.encode(reply)))
        val glance = WatchGlance(emptyList(), updated = 5, noMac = true)
        assertEquals(glance, WatchWire.glance(WatchWire.encode(glance)))
    }

    @Test
    fun anItemFromAnOlderPhoneIsARealMacs() {
        val old = WatchWire.encode(WatchReply(items = listOf(item))).decodeToString()
        assertFalse("demo" in old)
        assertFalse(WatchWire.reply(old.encodeToByteArray())!!.items!!.single().demo)
    }

    @Test
    fun anItemCarriesTheQuestionItAsksAndAnOlderAppLeavesItOut() {
        val asking = item.copy(asked = WatchQuestion("d1", 42))
        val sent = WatchWire.encode(WatchReply(items = listOf(asking)))
        assertEquals(asking, WatchWire.reply(sent)!!.items!!.single())
        val old = WatchWire.encode(WatchReply(items = listOf(item)))
        assertNull(WatchWire.reply(old)!!.items!!.single().asked)
        val press = """{"t":"answer","item":"tag","action":"allow"}""".encodeToByteArray()
        assertEquals(WatchRequest.Answer("tag", "allow"), WatchWire.request(press))
    }

    @Test
    fun whatANewerAppAddsIsLeftOut() {
        val newer = """{"t":"list","since":3}""".encodeToByteArray()
        assertEquals(WatchRequest.Items, WatchWire.request(newer))
        val reply = """{"items":[],"badge":"new"}""".encodeToByteArray()
        assertEquals(WatchReply(items = emptyList()), WatchWire.reply(reply))
    }

    @Test
    fun aRequestThisAppDoesntKnowIsNoRequest() {
        assertNull(WatchWire.request("""{"t":"shout"}""".encodeToByteArray()))
        assertNull(WatchWire.request("not json".encodeToByteArray()))
        assertNull(WatchWire.reply(byteArrayOf()))
    }

    @Test
    fun aPermissionPromptPairsDenyAndAllow() {
        val (deny, allow) = item.pair!!
        assertEquals("deny", deny.id)
        assertEquals("allow", allow.id)
    }

    @Test
    fun dontAskAgainLeavesDenyBesideAllow() {
        val always = item.copy(
            buttons = item.buttons + WatchButton("always", "Allow all edits during this session")
        )
        val (deny, allow) = always.pair!!
        assertEquals("deny", deny.id)
        assertEquals("allow", allow.id)
    }

    @Test
    fun onlyAPermissionPromptWithDenyAndAllowPairsThem() {
        assertNull(item.copy(kind = WatchKind.Question).pair)
        assertNull(item.copy(buttons = item.buttons.drop(2)).pair)
        val twoPlain = item.buttons.drop(1).map { it.copy(destructive = false) }
        assertNull(item.copy(buttons = twoPlain).pair)
    }
}
