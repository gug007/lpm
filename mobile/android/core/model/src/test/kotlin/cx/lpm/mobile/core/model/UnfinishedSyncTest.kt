package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class UnfinishedSyncTest {
    private fun project(rest: String) =
        Project.parse(Json.parseToJsonElement("""{"name":"web"$rest}""").jsonObject)

    private fun sync(json: String) = project(""","unfinishedSync":$json""").unfinishedSync

    @Test
    fun `a copy still on its way is read with where from and why it stopped`() {
        assertEquals(
            UnfinishedSync("Mac Studio", UnfinishedSync.State.Stopped, "Not enough disk space."),
            sync("""{"from":"Mac Studio","state":"stopped","why":"Not enough disk space."}""")
        )
        assertTrue(sync("""{"from":"Mac Studio","state":"waiting"}""")!!.isHeldUp)
        assertFalse(sync("""{"from":"Mac Studio","state":"arriving"}""")!!.isHeldUp)
        assertEquals(
            UnfinishedSync.State.Arriving,
            sync("""{"from":"Mac Studio","state":"later"}""")?.state
        )
    }

    @Test
    fun `a whole project and an older Mac have none`() {
        assertNull(project("").unfinishedSync)
        assertNull(sync("{}"))
    }

    @Test
    fun `an SSH project's server is read, and is missing from an older Mac`() {
        assertEquals("staging", project(""","isRemote":true,"sshHost":"staging"""").sshHost)
        assertNull(project(""","isRemote":true""").sshHost)
    }
}
