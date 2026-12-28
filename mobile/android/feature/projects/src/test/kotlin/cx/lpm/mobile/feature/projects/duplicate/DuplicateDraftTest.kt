package cx.lpm.mobile.feature.projects.duplicate

import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.DuplicateRun
import cx.lpm.mobile.core.model.RunMode
import cx.lpm.mobile.feature.projects.project
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Test

class DuplicateDraftTest {
    private val deploy = Action.parse(
        Json.parseToJsonElement(
            """{"name":"deploy","label":"Deploy","type":"terminal"}"""
        ).jsonObject
    )

    @Test
    fun `a fresh sheet keeps only the desktop's git toggles`() {
        val defaults =
            DuplicateOptions(
                count = 3,
                excludeUncommitted = true,
                pullLatest = false,
                reinstallDeps = true
            )
        val seed = duplicateSeed(project("web"), defaults)
        assertEquals(
            DuplicateOptions(excludeUncommitted = true, pullLatest = false, reinstallDeps = true),
            seed
        )
    }

    @Test
    fun `the composer's prompt comes with its copies, which run what its terminal does`() {
        val web = project("web", actions = listOf(deploy))
        val started = duplicateSeed(
            web,
            DuplicateOptions(),
            DuplicateRun("fix it", copies = 99, action = "deploy", agent = "claude")
        )
        assertEquals(RunMode.Action, started.runMode)
        assertEquals("deploy", started.actionName)
        assertEquals("fix it", started.prompt)
        assertEquals(MAX_COPIES, started.count)
        assertEquals(MAX_COPIES, started.labels.size)
        val typed = duplicateSeed(web, DuplicateOptions(), DuplicateRun("fix it", agent = "claude"))
        assertEquals(RunMode.Command, typed.runMode)
        assertEquals("claude", typed.command)
    }

    @Test
    fun `labels follow the count and keep what was typed`() {
        val three = DuplicateOptions(labels = listOf("a")).withCount(3)
        assertEquals(listOf("a", "", ""), three.labels)
        assertEquals(listOf("a"), three.withCount(1).labels)
        assertEquals(listOf("", "", ""), three.abouts)
        val about = three.withAbout(1, "Ticket https://x.io/1")
        assertEquals(listOf("", "Ticket https://x.io/1", ""), about.abouts)
        assertEquals(listOf("", "Ticket https://x.io/1"), about.withCount(2).abouts)
    }

    @Test
    fun `run modes offer Action only with something to run`() {
        assertEquals(listOf(RunMode.None, RunMode.Command), project("web").duplicateRunModes())
        val web = project("web", actions = listOf(deploy))
        assertEquals(RunMode.entries, web.duplicateRunModes())
        assertEquals("deploy", DuplicateOptions().withRunMode(RunMode.Action, web).actionName)
    }

    @Test
    fun `the shared task starts the first of one each, and a single copy has one`() {
        val shared = DuplicateOptions(prompt = "Shared").withCount(2)
        val each = shared.withPromptEach(true)
        assertEquals(listOf("Shared", ""), each.prompts)
        val typed = each.withPrompt(0, "Mine").withPrompt(1, "Fix the login")
        assertEquals(
            "what was typed stays",
            typed,
            typed.withPromptEach(false).withPromptEach(true)
        )
        assertEquals("Shared", typed.withPromptEach(false).prompt)
        assertEquals(false, typed.withCount(1).promptEach)
        assertEquals(listOf("Mine", "Fix the login", ""), typed.withCount(3).prompts)
    }
}
