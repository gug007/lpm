package cx.lpm.mobile.feature.git.review

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.feature.git.ReviewStores
import cx.lpm.mobile.feature.git.settle
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** Committing only some of a file's changes, from the changes page to a hook's panel. */
class CommitPartsViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private fun diff(tax: String = "+new tax") =
        "@@ -1,3 +1,3 @@\n-old total\n+new total\n a\n-old tax\n$tax"

    private fun FakeSocket.reply(t: String, fields: String) =
        receive("""{"t":"$t","project":"storefront",$fields}""")

    private fun FakeSocket.changed(stamp: String, diff: String) {
        reply(
            "git",
            """"ok":true,"isRepo":true,"branch":"main","detached":false,"files":[""" +
                """{"path":"a.ts","status":"modified","stamp":"1"},""" +
                """{"path":"billing.ts","status":"modified","stamp":"$stamp"}]"""
        )
        reply("gitDiff", """"ok":true,"path":"billing.ts","diff":${JsonPrimitive(diff)}""")
    }

    /** Answers the last look at `billing.ts`, now at [stamp] with [diff]. */
    private fun FakeSocket.answerParts(stamp: String, diff: String) {
        val id = sentOf("gitFileParts").last().getValue("reqId").jsonPrimitive.content
        reply(
            "gitFileParts",
            """"path":"billing.ts","reqId":"$id","ok":true,"file":{"stamp":"$stamp",""" +
                """"diff":${JsonPrimitive(diff)},"parts":2,"modeChanged":false}"""
        )
    }

    private fun FakeSocket.stopped(changed: String = "") = reply(
        "gitCommit",
        """"ok":false,"error":"stopped","hookFailure":{"hook":"pre-commit","summary":null,""" +
            """"output":"error","changed":[$changed]}"""
    )

    private fun JsonObject.parts() = this["parts"]?.toString()

    private class Live(
        val t: TestSession,
        val socket: FakeSocket,
        val vm: GitReviewViewModel,
        val page: MutableStateFlow<FileChangesState>
    )

    private fun TestScope.review(features: List<String>): Live {
        val t = TestSession(this, ReviewStores)
        val socket = t.connectReady(features = features)
        val vm = GitReviewViewModel(
            GitReviewKey("storefront"),
            t.sessions,
            t.prefs,
            StandardTestDispatcher(testScheduler)
        )
        keepCollecting(vm.uiState)
        vm.appear()
        t.settle()
        socket.changed("1", diff())
        t.settle(0)
        return Live(t, socket, vm, MutableStateFlow(FileChangesState.Loading))
    }

    /** A Mac that takes picks, with only the first change of `billing.ts` ticked. */
    private fun TestScope.picked(): Live {
        val live = review(listOf(LpmClient.GIT_COMMIT_PARTS_FEATURE))
        backgroundScope.launch {
            live.vm.picking.changes("billing.ts").collect { live.page.value = it }
        }
        live.t.settle(0)
        live.socket.answerParts("s1", diff())
        live.t.settle(0)
        val page = live.page.value as FileChangesState.Changes
        live.vm.picking.toggle("billing.ts", page.file, 1)
        live.vm.setMessage("fix: total")
        live.t.settle(0)
        return live
    }

    private fun Live.billing() = vm.uiState.value.commitFiles.first { it.file.name == "billing.ts" }

    @Test
    fun `a file with two changes opens, and a ticked one goes in without the other`() = runTest {
        val live = picked()
        val file = live.billing()
        assertTrue(file.opens)
        assertTrue(file.selected)
        assertFalse(file.whole)
        assertEquals("1 of 2 changes", file.pick?.leftText)
        assertEquals(1 to 1, file.added to file.removed)
        assertEquals(listOf("billing.ts"), live.vm.uiState.value.draft?.inPart)

        live.vm.commit()
        val sent = live.socket.sentOf("gitCommit").single()
        assertEquals("""["a.ts"]""", sent["files"].toString())
        assertEquals("""[{"path":"billing.ts","stamp":"s1","parts":[0]}]""", sent.parts())
    }

    @Test
    fun `an older Mac's files only go in whole`() = runTest {
        val live = review(emptyList())
        assertFalse(live.billing().opens)
        live.vm.setMessage("fix: total")
        live.vm.commit()
        assertNull(live.socket.sentOf("gitCommit").single()["parts"])
    }

    @Test
    fun `an edit under the ticks is said`() = runTest {
        val live = picked()
        live.vm.picking.toggle(
            "billing.ts",
            (live.page.value as FileChangesState.Changes).file,
            0
        )
        live.vm.picking.toggle(
            "billing.ts",
            (live.page.value as FileChangesState.Changes).file,
            1
        )
        live.socket.changed("2", diff("+new tax;"))
        live.t.settle(0)
        live.socket.sentOf("gitFileParts").takeLast(2).forEach {
            val id = it.getValue("reqId").jsonPrimitive.content
            live.socket.reply(
                "gitFileParts",
                """"path":"billing.ts","reqId":"$id","ok":true,"file":{"stamp":"s2",""" +
                    """"diff":${JsonPrimitive(diff("+new tax;"))},"parts":2}"""
            )
        }
        live.t.settle(0)
        assertEquals(listOf("billing.ts"), live.vm.uiState.value.moved)
        assertFalse(live.billing().selected)
    }

    @Test
    fun `try again waits for the file a hook rewrote, and sends the same changes`() = runTest {
        val live = picked()
        live.vm.commit()
        val before = live.socket.sentOf("gitFileParts").size
        live.socket.stopped(""""billing.ts"""")
        live.t.settle(0)
        assertNotNull(live.vm.uiState.value.hook)
        assertEquals(before + 1, live.socket.sentOf("gitFileParts").size)

        live.vm.hook.retry()
        live.t.settle(0)
        assertEquals("not before the file is read", 1, live.socket.sentOf("gitCommit").size)
        live.socket.answerParts(
            "s2",
            diff().replace("+new total", "+new  total")
        )
        live.t.settle(0)
        val again = live.socket.sentOf("gitCommit")
        assertEquals(2, again.size)
        assertEquals(again[0]["files"], again[1]["files"])
        assertEquals("""[{"path":"billing.ts","stamp":"s2","parts":[0]}]""", again[1].parts())
    }

    @Test
    fun `without its ticks the stopped commit goes back to the form`() = runTest {
        val live = picked()
        live.vm.commit()
        live.socket.stopped()
        live.t.settle(0)
        live.vm.hook.commitWithoutHooks()
        live.socket.answerParts("s2", diff().replace("+new total", "+other"))
        live.t.settle(0)
        assertEquals(1, live.socket.sentOf("gitCommit").size)
        assertNull(live.vm.uiState.value.hook)
        assertEquals(listOf("billing.ts"), live.vm.uiState.value.moved)
        assertEquals("fix: total", live.vm.uiState.value.message)
    }

    @Test
    fun `the fix prompt says the rest is for later`() = runTest {
        val live = picked()
        live.vm.commit()
        live.socket.stopped()
        live.t.settle(0)
        val prompt = live.vm.hook.prompt().orEmpty()
        assertTrue(prompt, prompt.endsWith("the rest are for later:\n- billing.ts"))
    }
}
