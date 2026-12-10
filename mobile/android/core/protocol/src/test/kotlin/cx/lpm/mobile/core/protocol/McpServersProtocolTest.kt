package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.McpAgent
import cx.lpm.mobile.core.model.McpDraft
import cx.lpm.mobile.core.model.asBool
import cx.lpm.mobile.core.model.asString
import cx.lpm.mobile.core.model.stringMap
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

/** The MCP server verbs as the Mac sends and takes them (PROTOCOL.md, MCP servers). */
class McpServersProtocolTest {
    private fun frame(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    @Test
    fun repliesPairWithTheirRequestAndSayWhyTheyFailed() {
        val reply = decodeInbound(
            """{"t":"mcpServers","ok":true,"reqId":7,"servers":{"hasProject":true,"servers":[{"key":"global:a"}]}}"""
        ) as McpServersInbound.Reply
        assertEquals("7", reply.reqId)
        assertEquals(listOf("global:a"), reply.servers?.servers?.map { it.key })
        assertNull(reply.error)
        val form = decodeInbound(
            """{"t":"mcpServer","ok":true,"reqId":"f","form":{"key":"global:a","name":"a","transport":"sse"}}"""
        ) as McpServersInbound.Reply
        assertEquals("a", form.form?.name)
        val failed = decodeInbound(
            """{"t":"mcpServerSave","ok":false,"error":"modified","reqId":"x"}"""
        ) as McpServersInbound.Reply
        assertEquals("modified", failed.error)
        val bare = decodeInbound(
            """{"t":"mcpServerRemove","ok":false,"reqId":"y"}"""
        ) as McpServersInbound.Reply
        assertEquals("Couldn't reach the MCP servers on the Mac.", bare.error)
        assertEquals(
            McpServersInbound.Changed(""),
            decodeInbound("""{"t":"mcpServersChanged","project":""}""")
        )
    }

    @Test
    fun requestsReadAsTheMacTakesThem() {
        val on = frame(Wire.mcpServerEnabled("p", "global:figma", false, McpAgent.Codex, "1"))
        assertEquals("codex", on["agent"].asString())
        assertEquals(false, on["on"].asBool())
        val row = frame(Wire.mcpServerEnabled("p", "k", true, null, "2"))
        assertFalse("agent" in row)
        val save =
            frame(
                Wire.mcpServerSave(
                    "p",
                    McpDraft.new(hasProject = true).copy(name = "x", command = "y").input,
                    "3"
                )
            )
        assertEquals("x", (save["server"] as JsonObject)["name"].asString())
        val remove = frame(Wire.mcpServerRemove("p", "k", mapOf("a" to "v1"), "4"))
        assertEquals(mapOf("a" to "v1"), remove.stringMap("base"))
        assertEquals("k", frame(Wire.mcpServer("p", "k", "5"))["key"].asString())
        assertEquals("mcpServers", frame(Wire.mcpServers("p", "6"))["t"].asString())
    }
}
