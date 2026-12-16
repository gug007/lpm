package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationItem.Kind
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The desktop's `rows.test.ts`, case for case. */
class ConversationTurnsTest {
    private val zone = ZoneId.of("America/New_York")
    private val today = LocalDate.of(2026, 12, 2)
    private val now = today.atTime(12, 0).atZone(zone).toInstant().toEpochMilli()

    private fun at(minutes: Int) = now + minutes * 60_000L

    private fun prompt(id: String, minutes: Int? = null) =
        ConversationItem(id, Kind.Prompt(id, 0), minutes?.let(::at))

    private fun text(id: String, minutes: Int? = null) =
        ConversationItem(id, Kind.Text(id), minutes?.let(::at))

    private fun notice(id: String) = ConversationItem(id, Kind.Notice("Interrupted"))

    private fun tool(
        id: String,
        what: String,
        path: String = "",
        minutes: Int? = null,
        todos: List<ConversationTodo>? = null,
        agent: ConversationAgentRun? = null
    ) = ConversationItem(
        id,
        Kind.Tool(
            ConversationTool(
                what, "Read", "", false, path, null, null, "",
                ConversationTool.State.Done, todos, agent
            )
        ),
        minutes?.let(::at)
    )

    private fun edit(id: String, minutes: Int, added: Int = 1) = ConversationItem(
        id,
        Kind.Tool(
            ConversationTool(
                "edit", "Edited", "", false, "$id.ts", added, null, "",
                ConversationTool.State.Done
            )
        ),
        at(minutes)
    )

    private fun rows(
        items: List<ConversationItem>,
        live: Boolean = false,
        splitAt: String? = null
    ) = ConversationRow.rows(items, live, zone, today, splitAt)

    private fun ids(items: List<ConversationItem>, live: Boolean = false) =
        rows(items, live).map { it.id }

    @Test
    fun `a turn the reader stayed in folds only once they're back at the end`() {
        val going = listOf(prompt("p"), tool("r", "read"), tool("s", "search"), text("a"))
        val next = going + prompt("p2")
        assertEquals(
            ids(going, live = true) + "p2",
            ConversationRow.rows(next, live = true, zone, today, unfolded = setOf("p"))
                .map { it.id }
        )
        assertEquals(listOf("p", "work:p", "a", "p2"), ids(next, live = true))
    }

    @Test
    fun `folds a run of reads and searches, and leaves one on its own`() {
        val items = listOf(
            prompt("p"),
            tool("r1", "read"),
            tool("s1", "search"),
            text("t"),
            tool("r2", "read")
        )
        assertEquals(listOf("p", "steps:r1", "t", "steps:r2"), ids(items, live = true))
        val all = rows(items, live = true)
        assertEquals(listOf("lookups:r1"), (all[1] as ConversationRow.Steps).steps.map { it.id })
        assertEquals(listOf("r2"), (all[3] as ConversationRow.Steps).steps.map { it.id })
    }

    @Test
    fun `keeps a thought between reads in their run, and out of the turn's count`() {
        val items = listOf(
            prompt("p"),
            tool("k0", "think"),
            tool("r1", "read"),
            tool("k1", "think"),
            tool("r2", "read"),
            tool("e1", "edit")
        )
        val card = rows(items, live = true)[1] as ConversationRow.Steps
        assertEquals(listOf("k0", "lookups:r1", "e1"), card.steps.map { it.id })
        val lookups = card.steps[1] as ConversationStep.Lookups
        assertEquals(listOf("r1", "k1", "r2"), lookups.items.map { it.id })
        val one = ConversationStep.Lookups(listOf(tool("r1", "read"), tool("k1", "think")))
        assertEquals(1 to 0, one.reads to one.searches)
        val lone = listOf(prompt("p"), tool("r1", "read"), tool("k1", "think"), tool("e1", "edit"))
        assertEquals(
            listOf("r1", "k1", "e1"),
            (rows(lone, live = true)[1] as ConversationRow.Steps).steps.map { it.id }
        )
        val done = rows(items + text("t", 0))
        assertEquals(listOf("read 2"), (done[1] as ConversationRow.Work).work.parts.map { it.text })
        val words =
            listOf(prompt("p"), tool("k0", "think"), text("a"), tool("k1", "think"), text("b"))
        assertEquals(false, ids(words).contains("work:p"))
    }

    @Test
    fun `puts neighbouring steps on one card, a subagent on its own`() {
        val items = listOf(
            prompt("p"),
            tool("e1", "edit"),
            tool("x1", "run"),
            tool("r1", "read"),
            tool("r2", "read"),
            tool("a1", "other", agent = ConversationAgentRun(kind = "Explore")),
            tool("e2", "edit")
        )
        val rows = rows(items, live = true)
        assertEquals(listOf("p", "steps:e1", "a1", "steps:e2"), rows.map { it.id })
        assertEquals(
            listOf("e1", "x1", "lookups:r1"),
            (rows[1] as ConversationRow.Steps).steps.map { it.id }
        )
        assertEquals("Explore", (rows[2] as ConversationRow.Agent).run.kind)
    }

    @Test
    fun `breaks a run where the reader's new entries start`() {
        val items = listOf(
            prompt("p"),
            tool("e1", "edit"),
            tool("e2", "edit"),
            tool("e3", "edit")
        )
        assertEquals(
            listOf("p", "steps:e1", "steps:e2"),
            rows(items, live = true, splitAt = "e2").map { it.id }
        )
    }

    @Test
    fun `folds a finished turn's work up to its answer, and leaves the live one open`() {
        val items = listOf(
            prompt("p", 0),
            text("t0", 1),
            tool("e1", "edit", path = "a.ts", minutes = 2),
            tool("x1", "run", minutes = 3),
            text("t", 4)
        )
        assertEquals(listOf("p", "t0", "steps:e1", "t"), ids(items, live = true))
        val rows = rows(items)
        assertEquals(listOf("p", "work:p", "t"), rows.map { it.id })
        val work = (rows[1] as ConversationRow.Work).work
        assertEquals("p", work.turn)
        assertEquals(240.0, work.worked)
        assertEquals(listOf("edited 1", "ran 1"), work.parts.map { it.text })
        assertEquals(listOf("t0", "steps:e1"), work.rows.map { it.id })
    }

    @Test
    fun `counts the steps a finished turn left failed, and those put right`() {
        fun run(id: String, subject: String, state: ConversationTool.State) = ConversationItem(
            id,
            Kind.Tool(ConversationTool("run", "Ran", subject, true, "", null, null, "", state))
        )
        val failed = ConversationTool.State.Failed
        val items = listOf(
            prompt("p"),
            run("x1", "npm test", failed),
            run("x2", "npm run lint", failed),
            run("x3", "npm test", ConversationTool.State.Done),
            text("t")
        )
        val work = (rows(items)[1] as ConversationRow.Work).work
        assertEquals("1 failed", work.failures.failedLabel)
        assertEquals("1 retried", work.failures.fixedLabel)
        assertEquals(false, work.failures.stuck)
        assertEquals(false, work.allFailed)
        val none = rows(
            listOf(
                prompt("p"),
                run("x1", "npm test", failed),
                run("x2", "npm run lint", failed),
                text("t")
            )
        )[1] as ConversationRow.Work
        assertEquals(true, none.work.allFailed)
        assertEquals(true, none.work.failures.stuck)
    }

    @Test
    fun `is stuck on a failure only while no step after it worked`() {
        fun call(
            id: String,
            subject: String,
            state: ConversationTool.State,
            what: String = "run",
            todos: List<ConversationTodo>? = null
        ) = ConversationItem(
            id,
            Kind.Tool(
                ConversationTool(what, "Ran", subject, true, "", null, null, "", state, todos)
            )
        )
        fun stuck(vararg turn: ConversationItem) =
            ConversationFailures.of(markFailures(turn.toList()).mapNotNull { it.tool }).stuck
        val done = ConversationTool.State.Done
        val failed = call("x1", "npm test", ConversationTool.State.Failed)
        val worked = call("x2", "ls", done)
        assertEquals(true, stuck(failed))
        assertEquals(false, stuck(failed, worked))
        assertEquals(true, stuck(worked, failed))
        val lint = call("x3", "npm run lint", ConversationTool.State.Failed)
        assertEquals(true, stuck(failed, worked, lint))
        assertEquals(true, stuck(failed, call("k", "", done, what = "think")))
        assertEquals(true, stuck(failed, call("d", "", done, "other", todos = emptyList())))
        assertEquals(true, stuck(failed, call("x4", "ls", ConversationTool.State.Running)))
    }

    @Test
    fun `marks a failed call a later run of the same step put right as retried, live or not`() {
        fun run(id: String, subject: String, state: ConversationTool.State) = ConversationItem(
            id,
            Kind.Tool(ConversationTool("run", "Ran", subject, true, "", null, null, "", state))
        )
        fun retried(rows: List<ConversationRow>): Map<String, Boolean> = rows.flatMap { row ->
            when (row) {
                is ConversationRow.Steps -> row.steps

                is ConversationRow.Work -> row.work.rows.filterIsInstance<ConversationRow.Steps>()
                    .flatMap { it.steps }

                else -> emptyList()
            }
        }.flatMap { it.items }.associate { it.id to (it.tool?.retried == true) }
        val failed = ConversationTool.State.Failed
        val done = ConversationTool.State.Done
        val items = listOf(
            prompt("p"),
            run("x1", "npm test", failed),
            run("x2", "npm run lint", failed),
            run("x3", "npm test", done)
        )
        assertEquals(
            mapOf("x1" to true, "x2" to false, "x3" to false),
            retried(rows(items, live = true))
        )
        // Only a later run in the same turn puts a failure right.
        val later = listOf(
            prompt("p"),
            run("x1", "npm test", failed),
            text("t"),
            prompt("q"),
            run("x2", "npm test", done)
        )
        assertEquals(false, retried(rows(later))["x1"])
        // A call stays failed; only how it draws changes.
        val marked = markFailures(items)
        assertEquals(failed, marked[1].tool?.state)
        assertEquals(true, marked[1].tool?.retried)
        assertEquals(false, marked[1].tool?.gotPast)
        assertEquals(true, marked[2].tool?.gotPast)
        assertTrue(marked[3] === items[3])
    }

    @Test
    fun `keeps a reply written in pieces out of the fold, as one entry`() {
        val items = listOf(
            prompt("p"),
            text("t0"),
            tool("e1", "edit"),
            tool("x1", "run"),
            text("t1"),
            text("t2")
        )
        val rows = rows(items)
        assertEquals(listOf("p", "work:p", "t2"), rows.map { it.id })
        assertEquals(
            listOf("t0", "steps:e1"),
            (rows[1] as ConversationRow.Work).work.rows.map {
                it.id
            }
        )
        assertEquals(ConversationRow.Reply(items[5], listOf(items[4])), rows[2])
        assertEquals("t1\n\nt2", (rows[2] as ConversationRow.Reply).text)
        assertTrue(rows[2].holds("t1"))
        assertEquals(listOf("p", "t0", "steps:e1", "t1", "t2"), ids(items, live = true))
    }

    @Test
    fun `marks a finished turn's last words as its reply, and the live turn's none`() {
        val items = listOf(
            prompt("p1"),
            text("t0"),
            tool("e1", "edit"),
            text("t1"),
            prompt("p2"),
            text("t2")
        )
        fun replies(live: Boolean) =
            rows(items, live).filterIsInstance<ConversationRow.Reply>().map { it.id }
        assertEquals(listOf("t1"), replies(live = true))
        assertEquals(listOf("t1", "t2"), replies(live = false))
    }

    @Test
    fun `folds up to the last step when a turn ended without words, and not a lone step`() {
        val ended = listOf(prompt("p"), tool("e1", "edit"), tool("e2", "edit"), notice("n"))
        assertEquals(listOf("p", "work:p", "n"), ids(ended))
        assertEquals(
            listOf("p", "steps:e1", "t"),
            ids(listOf(prompt("p"), tool("e1", "edit"), text("t")))
        )
    }

    @Test
    fun `says what a turn came to on its reply's line, and under a turn with no reply`() {
        val rows = rows(listOf(prompt("p", 0), edit("a", 2), text("t", 3)))
        assertFalse("turnEnd:p" in rows.map { it.id })
        val meta = (rows.last() as ConversationRow.Reply).meta
        assertEquals(180.0, meta?.worked)
        assertEquals(listOf("a.ts"), meta?.changes?.files?.map { it.path })
        assertEquals(false, meta?.workLine)
        val folded = rows(listOf(prompt("p", 0), edit("a", 2), edit("b", 2), text("t", 3)))
        assertEquals(true, (folded.last() as ConversationRow.Reply).meta?.workLine)
        val silent = rows(listOf(prompt("p", 0), edit("a", 2), edit("b", 2)))
        val end = (silent.last() as ConversationRow.TurnEnd).end
        assertEquals("p", end.turn)
        assertNull(end.worked)
        assertEquals(2, end.changes?.files?.size)
    }

    @Test
    fun `doesn't time a turn by the start of a step that ran on into the next`() {
        val items = listOf(
            prompt("p1", 0),
            text("t", 1),
            tool("a", "run", minutes = 2),
            prompt("p2", 4),
            text("t2", 5)
        )
        val replies = rows(items).filterIsInstance<ConversationRow.Reply>()
        assertEquals(listOf(null, 60.0), replies.map { it.meta?.worked })
        val ran =
            rows(listOf(prompt("p1", 0), tool("e", "edit"), tool("x", "run"), prompt("p2", 4)))
        assertNull((ran[1] as ConversationRow.Work).work.worked)
    }

    @Test
    fun `recaps a stopped turn's to-dos, edits and what was next at the stop`() {
        val list = listOf(
            ConversationTodo("Read it", ConversationTodo.State.Done),
            ConversationTodo("Lock it", ConversationTodo.State.Active),
            ConversationTodo("Test it", ConversationTodo.State.Pending)
        )
        val stop = notice("n")
        val items = listOf(
            prompt("p", 0),
            tool("d", "other", todos = list),
            edit("a", 1, added = 2),
            text("t", 2),
            stop
        )
        val rows = rows(items)
        val recap = (rows.last() as ConversationRow.Stopped).recap
        assertEquals("p", recap.prompt?.id)
        assertEquals(ConversationStopRecap.Todos(1, 3), recap.todos)
        assertEquals("Lock it", recap.next)
        assertEquals(listOf("a.ts"), recap.changes?.files?.map { it.path })
        val reply = rows.first { it.id == "t" } as ConversationRow.Reply
        assertNull(reply.meta?.changes)
        assertFalse("turnEnd:p" in rows.map { it.id })
        val plain = rows(listOf(prompt("p", 0), tool("r", "run"), stop))
        assertEquals("n", plain.last().id)
        assertFalse(plain.last() is ConversationRow.Stopped)
    }

    @Test
    fun `pins the live turn's newest to-do list, and leaves a finished turn its last`() {
        fun todos(n: Int) = listOf(ConversationTodo("step $n", ConversationTodo.State.Active))
        val items = listOf(
            prompt("p"),
            tool("d1", "other", todos = todos(1)),
            tool("e1", "edit"),
            tool("d2", "other", todos = todos(2)),
            tool("e2", "edit")
        )
        assertEquals(listOf("p", "steps:e1"), ids(items, live = true))
        assertEquals(todos(2), ConversationRow.livePlan(items))
        assertNull(ConversationRow.livePlan(items + prompt("p2")))
        val done = rows(items + text("t"))
        val work = (done[1] as ConversationRow.Work).work
        assertEquals(listOf("steps:e1", "d2", "steps:e2"), work.rows.map { it.id })
        assertEquals(todos(2), (work.rows[1] as ConversationRow.Plan).todos)
        assertEquals(emptyList<String>(), work.parts.map { it.text })
    }

    @Test
    fun `draws no plan once the agent emptied its to-do list`() {
        val items = listOf(
            prompt("p"),
            tool(
                "d1",
                "other",
                todos = listOf(ConversationTodo("Fix", ConversationTodo.State.Done))
            ),
            tool("e1", "edit"),
            tool("d2", "other", todos = emptyList()),
            tool("e2", "edit")
        )
        assertNull(ConversationRow.livePlan(items))
        val work = (rows(items + text("t"))[1] as ConversationRow.Work).work
        assertEquals(listOf("steps:e1"), work.rows.map { it.id })
        assertEquals(
            listOf("edits:e1"),
            (work.rows[0] as ConversationRow.Steps).steps.map { it.id }
        )
    }

    @Test
    fun `marks a prompt over an hour after what came before, unless the day changed`() {
        val items = listOf(prompt("p1", 0), text("t1", 1), prompt("p2", 125), text("t2", 126))
        val rows = rows(items, live = true)
        assertEquals(listOf("p1", "t1", "gap:p2", "p2", "t2"), rows.map { it.id })
        assertEquals(2, (rows[2] as ConversationRow.Gap).hours)
        assertFalse(
            "gap:p2" in ids(listOf(prompt("p1", 0), text("t1", 30), prompt("p2", 80)), live = true)
        )
        // Overnight is a new day, not a gap.
        assertEquals(
            listOf("p1", "t1", "day:p2", "p2"),
            ids(listOf(prompt("p1", 0), text("t1", 1), prompt("p2", 24 * 60)), live = true)
        )
    }

    @Test
    fun `ends the last turn only once the agent stopped, and not one a prompt was sent into`() {
        val items = listOf(
            prompt("p1", 0),
            tool("r1", "run", minutes = 3),
            prompt("p2", 4),
            tool("r2", "run", minutes = 5)
        )
        assertEquals(
            listOf("p1", "steps:r1", "p2", "steps:r2"),
            ids(items, live = true)
        )
        assertEquals(
            ConversationRow.TurnEnd(ConversationTurnEnd("p2", 60.0, null)),
            rows(items).last()
        )
    }

    @Test
    fun `a stopped turn says its time only at the stop`() {
        val stop = ConversationItem("n", Kind.Notice("Interrupted"), at(2))
        val items = listOf(prompt("p", 0), tool("r", "run", minutes = 1), stop)
        assertTrue(rows(items).none { it is ConversationRow.TurnEnd })
        assertEquals(mapOf("n" to 120), ConversationNotices.stoppedAfter(items))
    }

    @Test
    fun `adds a day divider where the date changes, and the first only when it isn't today`() {
        assertEquals(listOf("p", "t"), ids(listOf(prompt("p", 0), text("t", 1)), live = true))
        assertEquals(
            listOf("day:p", "p", "day:t", "t"),
            ids(listOf(prompt("p", -24 * 60), text("t", 1)), live = true)
        )
    }

    @Test
    fun `says how long after a gap came the next prompt`() {
        assertEquals("An hour later", ConversationRow.Gap(1, "p").label)
        assertEquals("3 hours later", ConversationRow.Gap(3, "p").label)
    }

    @Test
    fun `finds an entry folded into a turn's work`() {
        val rows = rows(
            listOf(prompt("p", 0), tool("r1", "read"), tool("e1", "edit"), text("t", 2))
        )
        assertEquals("work:p", rows.first { it.holds("r1") }.id)
        assertEquals("t", rows.first { it.holds("t") }.id)
    }

    @Test
    fun `a to-do list and a subagent's run read leniently`() {
        val o = Json.parseToJsonElement(
            """{"id":"c","kind":"tool","what":"other","verb":"Updated","state":"done",
                "todos":[{"text":"Plan","state":"done"},{"text":"Build","state":"active"},
                         {"text":"Ship","state":"later"},{"state":"pending"}],
                "agent":{"kind":"Explore","took":185.5,"steps":31,"report":"**Found** it"}}"""
        ).jsonObject
        val tool = checkNotNull(ConversationItem.parse(o)?.tool)
        assertEquals(
            listOf(
                ConversationTodo("Plan", ConversationTodo.State.Done),
                ConversationTodo("Build", ConversationTodo.State.Active),
                ConversationTodo("Ship", ConversationTodo.State.Pending),
                ConversationTodo("", ConversationTodo.State.Pending)
            ),
            tool.todos
        )
        assertEquals(ConversationAgentRun("Explore", 185.5, 31, "**Found** it"), tool.agent)
        val bare = Json.parseToJsonElement(
            """{"id":"d","kind":"tool","what":"other","agent":{}}"""
        ).jsonObject
        assertEquals(ConversationAgentRun(), ConversationItem.parse(bare)?.tool?.agent)
        assertTrue(ConversationItem.parse(bare)?.tool?.todos == null)
    }

    @Test
    fun `starts a turn where teammates' messages wake the agent, which keeps its stats`() {
        val woke = checkNotNull(
            ConversationItem.parse(
                Json.parseToJsonElement(
                    """{"id":"w","kind":"teammate","at":${at(4)},
                        "turn":{"model":"claude-opus-5-5"},
                        "messages":[{"from":"ios-port","color":"blue","state":"finished",
                                     "text":"Tests pass."}]}"""
                ).jsonObject
            )
        )
        val items = listOf(
            prompt("p1", 0),
            tool("e1", "edit"),
            tool("x0", "run"),
            text("t1", 3),
            woke,
            tool("x1", "run"),
            tool("x2", "run"),
            text("t2", 5)
        )
        assertEquals(listOf("p1", "work:p1", "t1", "w", "steps:x1", "t2"), ids(items, live = true))
        val done = rows(items)
        assertTrue("work:w" in done.map { it.id })
        val reply = done.first { it.id == "t2" } as ConversationRow.Reply
        assertEquals("claude-opus-5-5", reply.meta?.turn?.model)
        assertNull(ConversationRow.livePlan(items + tool("d", "other", todos = emptyList())))
        val todos = listOf(ConversationTodo("Ship", ConversationTodo.State.Active))
        val plan = tool("d", "other", todos = todos)
        assertNull(ConversationRow.livePlan(listOf(prompt("p"), plan, woke)))
        assertNull(ConversationPreview.edit(listOf(prompt("p"), tool("e", "edit", "a.ts"), woke)))
        val stopped = ConversationItem("n", Kind.Notice("Interrupted"), at(5))
        assertEquals(
            mapOf("n" to 60),
            ConversationNotices.stoppedAfter(listOf(prompt("p", 0), woke, stopped))
        )
        assertNull(
            ConversationItem.parse(
                Json.parseToJsonElement(
                    """{"id":"e","kind":"teammate","messages":[]}"""
                ).jsonObject
            )
        )
        val odd = ConversationItem.parse(
            Json.parseToJsonElement(
                """{"id":"u","kind":"teammate",
                    "messages":[{"from":"","state":"later","color":"teal"}]}"""
            ).jsonObject
        )?.kind as ConversationItem.Kind.Teammate
        assertEquals("Teammate", odd.messages[0].name)
        assertEquals(ConversationTeammateMessage.State.Message, odd.messages[0].state)
        assertEquals("blue", odd.messages[0].tint)
    }

    @Test
    fun `starts a turn where finished background work wakes the agent, after the answer before`() {
        val back = checkNotNull(
            ConversationItem.parse(
                Json.parseToJsonElement(
                    """{"id":"b","kind":"notice","notice":"background",
                        "text":"Background command finished","at":${at(4)},
                        "turn":{"model":"claude-opus-5-5"}}"""
                ).jsonObject
            )
        )
        assertEquals(ConversationNoticeKind.Background, (back.kind as Kind.Notice).notice)
        val items = listOf(
            prompt("p1", 0),
            text("started", 1),
            prompt("p2", 2),
            text("four", 3),
            back,
            tool("x1", "run"),
            tool("x2", "run"),
            text("t2", 5)
        )
        val done = rows(items)
        assertEquals(listOf("p1", "started", "p2", "four", "b", "work:b", "t2"), done.map { it.id })
        val replies = done.filterIsInstance<ConversationRow.Reply>()
        assertEquals(listOf("started", "four", "t2"), replies.map { it.id })
        assertEquals(
            listOf(null, null, "claude-opus-5-5"),
            replies.map { it.meta?.turn?.model }
        )
        assertEquals("b", ids(items.take(5), live = true).last())
    }

    @Test
    fun `the session ends on its last turn's reply`() {
        val turn = listOf(prompt("p1", 0), text("t1", 1))
        assertEquals("t1", ConversationRow.lastReply(rows(turn)))
        assertNull(ConversationRow.lastReply(rows(turn + prompt("p2", 2))))
        assertNull(ConversationRow.lastReply(rows(turn + prompt("p2", 2) + edit("e1", 3))))
        assertEquals("t1", ConversationRow.lastReply(rows(turn + notice("n"))))
        assertNull(ConversationRow.lastReply(emptyList()))
    }

    @Test
    fun `an entry coming in keeps the rows it didn't change`() {
        val drawn = ConversationDrawnRows()
        val before = listOf(prompt("p1", 0), text("t1", 1), prompt("p2", 2), tool("e1", "edit"))
        val first = drawn.keep(rows(before, live = true))
        val next = drawn.keep(rows(before + tool("e2", "edit"), live = true))
        assertTrue(first[0] === next[0])
        assertTrue(first[1] === next[1])
        assertFalse(first.last() === next.last())
        assertEquals(rows(before + tool("e2", "edit"), live = true), next)
    }
}
