package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonNull
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class DemoUsageTest {
    @Test
    fun statsCoverTwoWeeksOfSessions() = runTest {
        val demo = DemoHarness(this)
        val week = demo.exchange(0.6, "stats", "days" to 7).single("stats").sub("stats")

        assertEquals(7, week.int("days"))
        assertEquals(27, week.int("sessions"))
        assertEquals(64_086_054L, week.sub("totals").long("totalTokens"))
        assertEquals(
            listOf("claude" to 18L, "codex" to 9L),
            week.dictList("providers").map { it.string("key") to it.long("sessions") }
        )
        assertEquals(
            listOf("Claude Code", "Codex"),
            week.dictList("providers").map {
                it.string("label")
            }
        )
        val today = week.dictList("daily").last()
        assertEquals("2026-10-15", today.string("date"))
        assertEquals(5_726_919L, today.long("totalTokens"))
        assertEquals(12, week.dictList("recentSessions").size)

        val all = demo.exchange(0.6, "stats", "days" to 0).single("stats").sub("stats")
        assertEquals(54, all.int("sessions"))
        assertEquals(14, all.dictList("daily").size)
        assertEquals(
            listOf("claude" to 36L, "codex" to 18L),
            all.dictList("sources").map { it.string("provider") to it.long("files") }
        )
    }

    @Test
    fun limitsUpdateOnAScriptedTimer() = runTest {
        val demo = DemoHarness(this)
        val frames = demo.exchange(6.0, "limits")

        assertEquals(
            listOf(500L to "limits", 6000L to "limits-changed"),
            frames.map {
                it.at to it.t
            }
        )
        val first = frames[0].frame
        assertEquals(true, first.bool("ok"))
        val main = first.sub("limits").sub("claude:default")
        assertEquals(62L, main.sub("fiveHour").long("usedPercent"))
        assertEquals((BASE_MS + 500) / 1000 + 3 * 3600, main.sub("fiveHour").long("resetsAt"))
        assertEquals(BASE_MS + 500 - 90_000, main.long("updatedAt"))
        assertFalse(first.sub("limits").sub("codex").containsKey("accountId"))
        val team = first.sub("limits").sub("codex:team")
        assertEquals("team", team.string("accountId"))
        assertEquals(23L, team.sub("weekly").long("usedPercent"))

        val changed = frames[1].frame
        assertFalse(changed.containsKey("ok"))
        assertEquals(
            71L,
            changed.sub("limits").sub("claude:default").sub("fiveHour").long("usedPercent")
        )
        assertEquals(98L, changed.sub("limits").sub("codex").sub("weekly").long("usedPercent"))
    }

    @Test
    fun aDeletedMessageComesBackInItsPlace() = runTest {
        val demo = DemoHarness(this)
        val before = demo.request("historyQuery", "project" to "storefront").single("historyQuery")
        val third = before.dictList("items")[2]
        val reply = demo.request("historyDelete", "id" to third["id"]).single("historyDelete")
        assertEquals(third - "sends", reply["deleted"])
        val gone = demo.request("historyDelete", "id" to third["id"]).single("historyDelete")
        assertEquals(JsonNull, gone["deleted"])
        demo.request("historyRestore", "message" to reply["deleted"])
        assertEquals(
            before,
            demo.request("historyQuery", "project" to "storefront").single("historyQuery")
        )
    }

    @Test
    fun aDraftStaysOneMessage() = runTest {
        val demo = DemoHarness(this)
        fun latest() = demo.request("historyQuery").single("historyQuery").dictList("items").first()
        val draft = latest()
        assertEquals("draft", draft["kind"])
        demo.advance(1.0)
        demo.send("historySaveDraft", "message" to "One", "draft" to draft["id"])
        assertEquals(draft["id"] to "One", latest().let { it["id"] to it["text"] })
        demo.send(
            "historyAdd",
            "project" to "storefront",
            "text" to "Two",
            "draft" to draft["id"]
        )
        assertEquals(draft["id"] to "sent", latest().let { it["id"] to it["kind"] })
        assertEquals("Two", latest()["text"])
        demo.advance(1.0)
        demo.send(
            "historyAdd",
            "project" to "storefront",
            "text" to "Again",
            "draft" to draft["id"]
        )
        assertFalse("sent already, it's a message of its own", latest()["id"] == draft["id"])
    }

    @Test
    fun historyListsAPromptSentTwiceOnce() = runTest {
        val demo = DemoHarness(this)
        val first = demo.request("historyQuery").single("historyQuery")
        val items = first.dictList("items")

        assertEquals(38, items.size)
        assertEquals(false, first.bool("hasMore"))
        assertEquals(listOf(1, 2), listOf(items.first(), items.last()).map { it.int("sends") })
        assertEquals(
            "Investigate the flaky checkout e2e — start with the payment mock timeouts",
            items[0].string("text")
        )
        assertEquals("draft", items[0].string("kind"))
        val last = items[34]
        val rest = demo.request(
            "historyQuery",
            "before" to mapOf("at" to last.long("at"), "seq" to last.long("seq"))
        ).single("historyQuery")
        assertEquals(items.drop(35), rest.dictList("items"))
    }

    @Test
    fun claudeAccountsPoolTheMainLoginAndWork() = runTest {
        val demo = DemoHarness(this)
        val accounts = demo.exchange(0.2, "claudeAccounts").single("claudeAccounts")

        assertEquals(
            listOf("default", "work", "personal", "client", "laptop"),
            accounts.dictList("accounts").map { it.string("id") }
        )
        assertEquals(
            listOf(true, true, false, false, false),
            accounts.dictList("accounts").map { it.bool("confirmed") }
        )
        val pools = accounts.sub("switching").dictList("pools")
        assertEquals(listOf("default", "work"), pools[0].strings("members"))
        assertEquals(
            "mobile-app" to "work",
            pools[1].string("project") to pools[1].string("current")
        )
    }

    @Test
    fun codexAccountsAreTheMainLoginAndTeam() = runTest {
        val demo = DemoHarness(this)
        val accounts = demo.exchange(0.2, "codexAccounts").single("codexAccounts")
            .dictList("accounts")

        assertEquals(listOf("default", "team"), accounts.map { it.string("id") })
        assertEquals(listOf(null, "Team"), accounts.map { it.string("label") })
        assertEquals(listOf("Pro", "Business"), accounts.map { it.string("plan") })
    }

    @Test
    fun aProjectsCodexAccountIsKeptAsItsYamlWould() = runTest {
        val demo = DemoHarness(this)
        demo.exchange(3.0, "duplicate", "name" to "storefront", "count" to 1)
        fun choice(project: String, account: String?): Any? {
            demo.request("setCodexAccount", "project" to project, "account" to account)
            val listed = demo.request("projects").single("projects").dictList("projects")
                .single { it.string("name") == project }
            return if ("codexAccount" in listed) listed["codexAccount"] else "absent"
        }

        assertEquals("team", choice("storefront", "team"))
        // With no parent to say otherwise, the main login takes no key.
        assertEquals("absent", choice("storefront", ""))
        assertEquals("", choice("storefront-2", ""))
        assertEquals("absent", choice("storefront-2", null))
        assertEquals(
            false,
            demo.request("setCodexAccount", "project" to "nope", "account" to "team")
                .single("setCodexAccount").bool("ok")
        )
    }
}
