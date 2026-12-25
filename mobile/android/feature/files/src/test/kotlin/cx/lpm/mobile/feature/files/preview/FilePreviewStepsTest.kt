package cx.lpm.mobile.feature.files.preview

import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.files.ProjectFilesStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.navigation.FilePreviewKey
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.feature.files.fetch.FileFetch
import cx.lpm.mobile.feature.files.fetch.FileFetches
import cx.lpm.mobile.feature.files.fetch.ScratchSpace
import cx.lpm.mobile.feature.files.fetch.TEST_MIME
import java.nio.file.Files
import java.util.Base64
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class FilePreviewStepsTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val root = Files.createTempDirectory("lpm-previews").toFile()
    private val screens = ViewModelStore()
    private val png =
        byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D)

    private class Mac(val session: TestSession, val socket: FakeSocket)

    private fun TestScope.mac(features: List<String>): Mac {
        val space = ScratchSpace(root, StandardTestDispatcher(testScheduler), backgroundScope)
        val t = TestSession(
            this,
            setOf(
                SessionStore.Factory { FileFetches(it, space, "phone", TEST_MIME::get) },
                SessionStore.Factory(::GitStore),
                SessionStore.Factory(::GitExtrasStore),
                SessionStore.Factory(::ProjectFilesStore)
            )
        )
        val socket = t.connectReady(features = features)
        socket.receive("""{"t":"projects","projects":[{"name":"storefront","running":false}]}""")
        testScheduler.runCurrent()
        return Mac(t, socket)
    }

    private fun TestScope.preview(mac: Mac, path: String, line: Int = 0): FilePreviewViewModel {
        val key = FilePreviewKey("storefront", listOf(path), line = line)
        val factory = viewModelFactory {
            initializer {
                FilePreviewViewModel(
                    key,
                    mac.session.sessions,
                    ThisDevice("Test Phone"),
                    mac.session.prefs,
                    StandardTestDispatcher(testScheduler)
                )
            }
        }
        val vm = ViewModelProvider.create(
            screens,
            factory
        )[key.toString(), FilePreviewViewModel::class]
        keepCollecting(vm.uiState)
        testScheduler.runCurrent()
        return vm
    }

    private fun TestScope.answerChunk(mac: Mac, request: JsonObject) {
        val data = Base64.getEncoder().encodeToString(png)
        mac.socket.receive(
            """{"t":"fileChunk","reqId":"${request.string("reqId")}","ok":true,""" +
                """"path":"/Users/me/dev/storefront/${request.string(
                    "path"
                )}","projectPath":"${request.string("path")}",""" +
                """"size":${png.size},"mtime":1,"offset":0,"data":"$data"}"""
        )
        testScheduler.advanceTimeBy(1_000)
        testScheduler.runCurrent()
    }

    private fun TestScope.answerListing(mac: Mac, dir: String, vararg names: String) {
        val entries = names.joinToString(",") { """{"name":"$it","dir":false,"ignored":false}""" }
        mac.socket.receive(
            """{"t":"listDir","project":"storefront","dir":"$dir","ok":true,""" +
                """"root":"/Users/me/dev/storefront","entries":[$entries]}"""
        )
        testScheduler.runCurrent()
    }

    @Test
    fun `an image steps to the next one in its folder, in place`() = runTest {
        val mac = mac(listOf(LpmClient.LIST_DIR_FEATURE))
        val vm = preview(mac, "shots/2-list.png", line = 12)
        answerChunk(mac, mac.socket.sentOf("fileChunk").single())
        assertEquals(12, vm.uiState.value.line)
        assertEquals("shots", mac.socket.sentOf("listDir").single().string("dir"))
        answerListing(mac, "shots", "1-home.png", "2-list.png", "notes.md", "10-done.png")
        assertEquals(
            ImageSteps(2, 3, "shots/1-home.png", "shots/10-done.png"),
            vm.uiState.value.steps
        )

        vm.step(1)
        testScheduler.runCurrent()
        assertEquals("shots/10-done.png", mac.socket.sentOf("fileChunk").last().string("path"))
        assertEquals("10-done.png", vm.uiState.value.filename)
        assertEquals("the tapped path's line was the first image's", 0, vm.uiState.value.line)
        assertEquals("listed again on the step", 2, mac.socket.sentOf("listDir").size)
        assertEquals("3 / 3", vm.uiState.value.steps?.label)

        answerChunk(mac, mac.socket.sentOf("fileChunk").last())
        assertTrue(vm.uiState.value.phase is FileFetch.Phase.Ready)
        assertNull(vm.uiState.value.steps?.next)
    }

    @Test
    fun `a missing file is found by name where files are listed, and opens in its place`() =
        runTest {
            fun gone(features: List<String>): Pair<Mac, FilePreviewViewModel> {
                val mac = mac(features)
                val vm = preview(mac, "src/a.ts", line = 12)
                val asked = mac.socket.sentOf("fileChunk").single().string("reqId")
                mac.socket.receive(
                    """{"t":"fileChunk","reqId":"$asked","ok":false,"missing":true,""" +
                        """"error":"No such file"}"""
                )
                testScheduler.runCurrent()
                assertTrue(vm.uiState.value.missing)
                return mac to vm
            }
            assertFalse(gone(emptyList()).second.uiState.value.canFind)

            screens.clear()
            val (mac, vm) = gone(listOf(LpmClient.LIST_DIR_FEATURE))
            assertTrue(vm.uiState.value.canFind)
            vm.open("lib/a.ts")
            testScheduler.runCurrent()
            assertEquals("lib/a.ts", mac.socket.sentOf("fileChunk").last().string("path"))
            assertFalse(vm.uiState.value.missing)
            assertEquals(0, vm.uiState.value.line)
        }

    @Test
    fun `a Mac that can't list folders offers no steps`() = runTest {
        val mac = mac(emptyList())
        val vm = preview(mac, "shots/2-list.png")
        answerChunk(mac, mac.socket.sentOf("fileChunk").single())
        assertTrue(mac.socket.sentOf("listDir").isEmpty())
        assertNull(vm.uiState.value.steps)
    }

    @Test
    fun `a file that isn't an image lists nothing`() = runTest {
        val mac = mac(listOf(LpmClient.LIST_DIR_FEATURE))
        preview(mac, "notes.md")
        assertTrue(mac.socket.sentOf("listDir").isEmpty())
    }
}
