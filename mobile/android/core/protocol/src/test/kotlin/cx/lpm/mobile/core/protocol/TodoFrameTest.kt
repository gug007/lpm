package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.Todo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TodoFrameTest {
    @Test
    fun readsTheListAndItsRefusal() {
        val item = listOf(
            """"id":"a","project":"storefront","text":"Fix it\nNow","status":"review"""",
            """"agent":"codex","tab":"storefront|t-2","createdAt":5,"updatedAt":6""",
            """"runAt":7,"doneAt":0,"rank":2"""
        ).joinToString(",")
        val list = decodeInbound(
            """{"t":"todos","rev":3,"ok":true,"items":[{$item},{"project":"x"}]}"""
        ) as TodoList
        assertEquals(3, list.rev)
        assertNull(list.error)
        val todo = list.items.single()
        assertEquals(Todo.Status.Review, todo.status)
        assertEquals("Fix it", todo.title)
        assertEquals("Now", todo.detail)
        assertEquals("storefront" to "t-2", todo.tabRef)
        assertEquals(2, todo.rank)
        assertEquals("", todo.nextOn)
        assertEquals("", todo.cameUp)

        val refused = decodeInbound(
            """{"t":"todos","rev":3,"ok":false,"error":"That to-do is gone.","items":[]}"""
        )
        assertEquals("That to-do is gone.", (refused as TodoList).error)
    }

    @Test
    fun readsTheDayOneWaitsForAndTheDayItCameUp() {
        val list = decodeInbound(
            """{"t":"todos","rev":1,"items":[{"id":"a","nextOn":"2026-12-29","cameUp":""},""" +
                """{"id":"b","nextOn":"","cameUp":"2026-12-11"}]}"""
        ) as TodoList
        assertEquals(listOf("2026-12-29", ""), list.items.map { it.nextOn })
        assertEquals(listOf("", "2026-12-11"), list.items.map { it.cameUp })
    }

    @Test
    fun writesEachRequest() {
        assertEquals(
            """{"t":"todoRun","id":"a","agent":"codex","where":"copy"}""",
            Wire.todoRun("a", "codex", "copy")
        )
        assertEquals("""{"t":"todoMove","id":"a","after":"b"}""", Wire.todoMove("a", null, "b"))
    }

    @Test
    fun namesTheOpenTabATodoGoesTo() {
        assertEquals(
            """{"t":"todoRun","id":"a","where":"tab","tab":"shop-2","send":false}""",
            Wire.todoRunOpenTab("a", "shop-2", send = false)
        )
    }

    @Test
    fun namesADayOnlyWhenItsGiven() {
        assertEquals(
            """{"t":"todoAdd","project":"web","text":"x"}""",
            Wire.todoAdd("web", "x")
        )
        assertEquals(
            """{"t":"todoAdd","project":"web","text":"x","nextOn":"2026-12-29"}""",
            Wire.todoAdd("web", "x", nextOn = "2026-12-29")
        )
        assertEquals(
            """{"t":"todoUpdate","id":"a","status":"done"}""",
            Wire.todoUpdate("a", status = "done")
        )
        assertEquals(
            """{"t":"todoUpdate","id":"a","nextOn":""}""",
            Wire.todoUpdate("a", nextOn = "")
        )
        assertEquals(
            """{"t":"todoUpdate","id":"todo-4","project":"blog"}""",
            Wire.todoUpdate("todo-4", project = "blog")
        )
    }
}
