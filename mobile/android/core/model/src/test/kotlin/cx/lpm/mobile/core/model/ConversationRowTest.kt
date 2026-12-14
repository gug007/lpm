package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationItem.Kind
import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ConversationRowTest {
    private fun call(
        id: String,
        what: String,
        state: ConversationTool.State = ConversationTool.State.Done,
        at: Long? = null
    ) = ConversationItem(
        id,
        Kind.Tool(ConversationTool(what, "Did", id, true, "", null, null, "", state)),
        at
    )

    private fun text(id: String, at: Long? = null) = ConversationItem(id, Kind.Text(id), at)

    private fun prompt(id: String, at: Long? = null) = ConversationItem(id, Kind.Prompt(id, 0), at)

    private fun edit(
        id: String,
        path: String,
        added: Int?,
        removed: Int?,
        state: ConversationTool.State = ConversationTool.State.Done
    ) = ConversationItem(
        id,
        Kind.Tool(
            ConversationTool(
                "edit", "Edited",
                path.substringAfterLast(
                    '/'
                ),
                true, path, added, removed, "", state
            )
        )
    )

    private val zone = ZoneId.of("America/New_York")
    private val today = LocalDate.of(2026, 12, 2)

    // Noon on a day of the reader's zone, plus seconds.
    private fun noon(day: LocalDate, seconds: Long = 0) =
        day.atTime(12, 0).atZone(zone).toInstant().toEpochMilli() + seconds * 1000

    private fun rows(items: List<ConversationItem>, live: Boolean = false) =
        ConversationRow.rows(items, live, zone, today)

    @Test
    fun `a run of reads and searches is one row`() {
        val rows = rows(
            listOf(
                text("a"),
                call("r1", "read"),
                call("s1", "search"),
                call("r2", "read"),
                call("e1", "edit"),
                call("r3", "read"),
                text("b")
            )
        )
        assertEquals(listOf("a", "steps:r1", "b"), rows.map { it.id })
        val steps = (rows[1] as ConversationRow.Steps).steps
        assertEquals(listOf("lookups:r1", "e1", "r3"), steps.map { it.id })
        val run = steps[0] as ConversationStep.Lookups
        assertEquals(2, run.reads)
        assertEquals(1, run.searches)
        assertNull(run.running)
    }

    @Test
    fun `commands run one after another fold once over, the running one on its own line`() {
        val failed = ConversationTool.State.Failed
        val running = ConversationTool.State.Running
        val items = listOf(
            prompt("p"),
            call("x1", "run"),
            call("x2", "run", failed),
            call("k1", "think"),
            call("x3", "run"),
            call("x4", "run", running)
        )
        val steps = (rows(items, live = true)[1] as ConversationRow.Steps).steps
        assertEquals(listOf("commands:x1", "x4"), steps.map { it.id })
        val run = steps[0] as ConversationStep.Commands
        assertEquals(listOf("x1", "x2", "k1", "x3"), run.items.map { it.id })
        assertEquals(3, run.ran)
        val lone =
            rows(
                listOf(prompt("p"), call("x1", "run"), call("k1", "think"), call("r1", "read")),
                true
            )
        assertEquals(
            listOf("x1", "k1", "r1"),
            (lone[1] as ConversationRow.Steps).steps.map {
                it.id
            }
        )
        val split = ConversationRow.rows(
            listOf(prompt("p")) + listOf("x1", "x2", "x3", "x4").map { call(it, "run") },
            live = true,
            zone = zone,
            today = today,
            splitAt = "x3"
        )
        assertEquals(
            listOf(listOf("commands:x1"), listOf("commands:x3")),
            split.drop(1).map { row -> (row as ConversationRow.Steps).steps.map { it.id } }
        )
    }

    @Test
    fun `a run going on says what its last call is at`() {
        val row = rows(
            listOf(
                call("r1", "read", ConversationTool.State.Failed),
                call("r2", "read", ConversationTool.State.Running)
            )
        ).single() as ConversationRow.Steps
        val run = row.steps.single() as ConversationStep.Lookups
        assertEquals("r2", run.running?.subject)
    }

    @Test
    fun `a finished turn's reply says how long it took and the files it changed`() {
        val rows = rows(
            listOf(
                prompt("p1", noon(today)),
                edit("e1", "app/page.tsx", 9, 3),
                edit("e2", "lib/pay.ts", null, null),
                edit("e3", "app/page.tsx", 1, 0),
                edit("e4", "README.md", 2, 2, ConversationTool.State.Failed),
                text("t1", noon(today, 134)),
                prompt("p2", noon(today, 200)),
                text("t2", noon(today, 230))
            )
        )
        assertEquals(listOf("p1", "work:p1", "t1", "p2", "t2"), rows.map { it.id })
        assertEquals(134.0, (rows[1] as ConversationRow.Work).work.worked)
        val first = checkNotNull((rows[2] as ConversationRow.Reply).meta)
        assertEquals(134.0, first.worked)
        val changes = checkNotNull(first.changes)
        assertEquals(listOf("page.tsx", "pay.ts"), changes.files.map { it.name })
        assertEquals(
            ConversationChanges.File("app/page.tsx", "page.tsx", 10, 3),
            changes.files[0].copy(edits = emptyList())
        )
        assertEquals(
            ConversationChanges.File("lib/pay.ts", "pay.ts", 0, 0),
            changes.files[1].copy(edits = emptyList())
        )
        assertEquals(
            listOf(listOf("e1", "e3"), listOf("e2")),
            changes.files.map { file ->
                file.edits.map { it.id }
            }
        )
        assertEquals(10 to 3, changes.added to changes.removed)
        val second = checkNotNull((rows[4] as ConversationRow.Reply).meta)
        assertNull(second.changes)
        assertEquals(30.0, second.worked)
    }

    @Test
    fun `a finished turn with no reply ends on how long it took and the files it changed`() {
        val rows = rows(
            listOf(
                prompt("p", noon(today)),
                edit("e1", "app/page.tsx", 9, 3),
                edit("e2", "lib/pay.ts", null, null),
                call("r", "run", at = noon(today, 40))
            )
        )
        assertEquals(listOf("p", "work:p", "turnEnd:p"), rows.map { it.id })
        // The work line says how long it took.
        assertEquals(40.0, (rows[1] as ConversationRow.Work).work.worked)
        val end = (rows.last() as ConversationRow.TurnEnd).end
        assertNull(end.worked)
        assertEquals(listOf("page.tsx", "pay.ts"), end.changes?.files?.map { it.name })
        // One edit's line already says it all, and the work line how long it took.
        val one = rows(
            listOf(
                prompt("p", noon(today)),
                edit("e", "a.ts", 1, 1),
                call("r", "run", at = noon(today, 9))
            )
        )
        assertEquals(listOf("p", "work:p"), one.map { it.id })
    }

    @Test
    fun `the last turn ends only once the agent stops`() {
        val items = listOf(prompt("p", noon(today)), call("r", "run", at = noon(today, 5)))
        assertEquals(listOf("p", "steps:r"), rows(items, live = true).map { it.id })
        assertEquals(listOf("p", "steps:r", "turnEnd:p"), rows(items).map { it.id })
    }

    @Test
    fun `a turn with nothing to tell has no end`() {
        // No times, one edit; and a moment's work under a second.
        assertEquals(
            listOf("p", "steps:e"),
            rows(listOf(prompt("p"), edit("e", "a.ts", 1, 1))).map { it.id }
        )
        assertEquals(
            listOf("p", "t"),
            rows(listOf(prompt("p", noon(today)), text("t", noon(today) + 400))).map { it.id }
        )
        // Entries before the first prompt aren't a turn.
        assertEquals(
            listOf("t", "steps:e1"),
            rows(listOf(text("t"), edit("e1", "a.ts", 1, 1), edit("e2", "b.ts", 1, 1)))
                .map { it.id }
        )
    }

    @Test
    fun `a day starts where the day changes, and above the first entry unless it's today`() {
        val yesterday = today.minusDays(1)
        val rows = rows(
            listOf(
                prompt("p1", noon(yesterday)),
                call("r1", "read", at = noon(yesterday, 1)),
                call("r2", "read", at = noon(yesterday, 2)),
                text("t1", noon(today)),
                text("t2")
            ),
            live = true
        )
        assertEquals(listOf("day:p1", "p1", "steps:r1", "day:t1", "t1", "t2"), rows.map { it.id })
        assertEquals(yesterday, (rows[0] as ConversationRow.Day).day)
        assertEquals(
            listOf("t"),
            rows(listOf(text("t", noon(today))), live = true).map { it.id }
        )
    }

    @Test
    fun `answers name the files the steps touched`() {
        val links = ConversationFileLinks(
            listOf(
                edit("e1", "/p/app/checkout/page.tsx", 1, 1),
                edit("e2", "/p/app/cart/page.tsx", 1, 1),
                edit("e3", "/p/lib/payments.ts", 1, 1)
            )
        )
        assertEquals("/p/lib/payments.ts", links.path("payments.ts"))
        assertEquals("/p/lib/payments.ts", links.path("lib/payments.ts:42"))
        assertEquals("/p/lib/payments.ts", links.path("./lib/payments.ts:4:2"))
        assertEquals("/p/lib/payments.ts", links.path("/p/lib/payments.ts"))
        assertEquals("/p/app/checkout/page.tsx", links.path("checkout/page.tsx"))
        // Two files share the name, so it opens neither.
        assertNull(links.path("page.tsx"))
        assertNull(links.path("other.ts"))
    }

    @Test
    fun `answers name any path in a folder, as the terminal does`() {
        val links = ConversationFileLinks(emptyList())
        assertEquals(
            "/Users/me/stories/krepysh_hy.mp3",
            links.path("/Users/me/stories/krepysh_hy.mp3")
        )
        assertEquals("~/notes/todo.md", links.path("~/notes/todo.md:12"))
        assertEquals("src/app/page.tsx", links.path("src/app/page.tsx#L4C2"))
        assertEquals("./a.ts", links.path("./a.ts"))
        assertEquals("/Users/me/app/a.ts", links.path("file:///Users/me/app/a.ts"))
        // A bare name needs a step that touched it, and a page is the browser's.
        assertNull(links.path("a.ts"))
        assertNull(links.path("https://example.com/a.ts"))
        assertNull(links.path("/usr/bin/env node a.js"))
    }

    @Test
    fun `a code block's lines name paths, but not inside a web address`() {
        val code = "! git commit -F /private/tmp/s/pr200-commit.txt\n" +
            "curl https://example.com/a/b.json -o out/b.json"
        assertEquals(
            listOf("/private/tmp/s/pr200-commit.txt", "out/b.json"),
            ConversationFileLinks.writtenInCode(code).map { code.substring(it) }
        )
    }

    @Test
    fun `the view is the conversation unless the terminal was picked`() {
        assertEquals(TerminalViewMode.Conversation, TerminalViewMode.of(null))
        assertEquals(TerminalViewMode.Conversation, TerminalViewMode.of("other"))
        assertEquals(TerminalViewMode.Terminal, TerminalViewMode.of("terminal"))
    }

    @Test
    fun `a conversation looks like the app unless it's set light or dark`() {
        assertEquals(AppearanceMode.System, AppearanceMode.of(null))
        assertEquals(AppearanceMode.Light, AppearanceMode.of("light"))
        assertTrue(AppearanceMode.System.isDark(systemDark = true))
        assertTrue(AppearanceMode.Dark.isDark(systemDark = false))
    }
}
