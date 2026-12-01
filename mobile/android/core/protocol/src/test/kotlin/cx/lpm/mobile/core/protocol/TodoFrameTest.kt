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

        val refused = decodeInbound(
            """{"t":"todos","rev":3,"ok":false,"error":"That to-do is gone.","items":[]}"""
        )
        assertEquals("That to-do is gone.", (refused as TodoList).error)
    }

    @Test
    fun writesEachRequest() {
        assertEquals(
            """{"t":"todoRun","id":"a","agent":"codex","where":"copy"}""",
            Wire.todoRun("a", "codex", "copy")
        )
        assertEquals("""{"t":"todoMove","id":"a","after":"b"}""", Wire.todoMove("a", null, "b"))
    }
}
