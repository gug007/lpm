package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.ConversationAgentRun
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationKept
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.ConversationPin
import cx.lpm.mobile.core.model.ConversationTodo
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.ConversationTurnStats
import cx.lpm.mobile.core.model.ConversationUsage
import cx.lpm.mobile.core.model.RecentAnswer
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ConversationFrameTest {
    @Test
    fun requests() {
        assertFrame(
            """{"t":"conversationWatch","id":"p-1","project":"api"}""",
            Wire.conversationWatch("p-1", "api")
        )
        assertFrame(
            """{"t":"conversationUnwatch","id":"p-1"}""",
            Wire.conversationUnwatch("p-1")
        )
        val kept = ConversationKept("a", "c", listOf("va", "vb"))
        assertFrame(
            """{"t":"conversationKept","id":"p-1","from":"a","before":"c","marks":["va","vb"]}""",
            Wire.conversationKept("p-1", kept)
        )
        assertFrame(
            """{"t":"conversationPage","id":"p-1","project":"api","before":"e-9","reqId":"r"}""",
            Wire.conversationPage("p-1", "api", "e-9", "r")
        )
        assertFrame(
            """{"t":"conversationPage","id":"p-1","project":"api","before":"e-9","until":"e-1","reqId":"r"}""",
            Wire.conversationPage("p-1", "api", "e-9", "r", until = "e-1")
        )
        assertFrame(
            """{"t":"conversationPin","id":"p-1","project":"api","item":"e-9","at":1764676800123,"text":"Done.","reqId":"r"}""",
            Wire.conversationPin("p-1", "api", "e-9", 1_764_676_800_123, "Done.", "r")
        )
        assertFrame(
            """{"t":"conversationUnpin","id":"p-1","project":"api","item":"e-9","reqId":"r"}""",
            Wire.conversationUnpin("p-1", "api", "e-9", "r")
        )
        assertFrame(
            """{"t":"conversationDetail","id":"p-1","project":"api","item":"e-9","reqId":"r"}""",
            Wire.conversationDetail("p-1", "api", "e-9", "r")
        )
        assertFrame(
            """{"t":"conversationImage","id":"p-1","project":"api","item":"e-9","index":1,"reqId":"r"}""",
            Wire.conversationImage("p-1", "api", "e-9", 1, "r")
        )
    }

    @Test
    fun pinsComeWithAPushAndAnswerAChange() {
        val pins = """"pins":[{"id":"a","at":1764676800123,"label":"Done","preview":"All of it"}]"""
        val pin = ConversationPin("a", 1_764_676_800_123, "Done", "All of it")
        assertEquals(
            listOf(pin),
            decode<ConversationPush>(
                """{"t":"conversation","id":"p-1","ok":true,$pins}"""
            ).update.pins
        )
        assertNull(
            decode<ConversationPush>("""{"t":"conversation","id":"p-1","ok":true}""").update.pins
        )
        assertEquals(
            ConversationPinsReply("r", listOf(pin), null),
            decode<ConversationPinsReply>("""{"t":"conversationPin","ok":true,$pins,"reqId":"r"}""")
        )
        assertEquals(
            ConversationPinsReply("r", null, "No"),
            decode<ConversationPinsReply>(
                """{"t":"conversationUnpin","ok":false,"error":"No","reqId":"r"}"""
            )
        )
    }

    @Test
    fun aPushCarriesEveryKindOfEntry() {
        val update = decode<ConversationPush>(
            """{"t":"conversation","id":"p-1","project":"api","ok":true,"reset":true,"more":true,
                "items":[
                  {"id":"a","kind":"prompt","text":"Fix it","images":2,"at":1764676800123},
                  {"id":"b","kind":"text","text":"**Done**"},
                  {"id":"c","kind":"tool","what":"edit","verb":"Edited","subject":"a.ts",
                   "code":true,"path":"/p/a.ts","added":4,"removed":1,"note":"n","state":"failed"},
                  {"id":"d","kind":"notice","text":"Interrupted"},
                  {"id":"e","kind":"somethingNew"},
                  {"kind":"text","text":"no id"}]}"""
        ).update
        assertTrue(update.reset)
        assertTrue(update.more)
        assertNull(update.error)
        assertEquals(
            listOf(
                ConversationItem("a", Kind.Prompt("Fix it", 2), at = 1_764_676_800_123),
                ConversationItem("b", Kind.Text("**Done**")),
                ConversationItem(
                    "c",
                    Kind.Tool(
                        ConversationTool(
                            "edit", "Edited", "a.ts", true, "/p/a.ts", 4, 1, "n",
                            ConversationTool.State.Failed
                        )
                    )
                ),
                ConversationItem("d", Kind.Notice("Interrupted"))
            ),
            update.items
        )
    }

    @Test
    fun aCallCarriesItsToDoListOrItsSubagent() {
        val items = decode<ConversationPush>(
            """{"t":"conversation","id":"p-1","ok":true,"items":[
                {"id":"d","kind":"tool","what":"other","verb":"Updated","subject":"the plan",
                 "state":"done","todos":[{"text":"Read","state":"done"},
                 {"text":"Fix","state":"active"},{"text":"Ship","state":"soon"}]},
                {"id":"a","kind":"tool","what":"other","verb":"Ran","subject":"Find the bug",
                 "state":"running","agent":{"kind":"Explore"}},
                {"id":"b","kind":"tool","what":"other","verb":"Ran","subject":"Review",
                 "state":"done","agent":{"took":185,"steps":31,"report":"All **good**"}}]}"""
        ).update.items
        assertEquals(
            listOf(
                ConversationTodo("Read", ConversationTodo.State.Done),
                ConversationTodo("Fix", ConversationTodo.State.Active),
                ConversationTodo("Ship", ConversationTodo.State.Pending)
            ),
            items[0].tool?.todos
        )
        assertEquals(ConversationAgentRun(kind = "Explore"), items[1].tool?.agent)
        assertEquals(
            ConversationAgentRun(took = 185.0, steps = 31, report = "All **good**"),
            items[2].tool?.agent
        )
        assertNull(items[1].tool?.todos)
    }

    @Test
    fun aPromptCarriesItsTurnAndAFrameTheContextsFill() {
        val update = decode<ConversationPush>(
            """{"t":"conversation","id":"p-1","project":"api","ok":true,"reset":true,
                "items":[{"id":"a","kind":"prompt","text":"Fix it","turn":{
                  "model":"claude-fable-5-2","effort":"high","fast":true,"tokens":{
                  "inputTokens":1201000,"cachedInputTokens":1200000,"cacheCreationInputTokens":0,
                  "cacheCreation1hInputTokens":0,"cacheReadInputTokens":1200000,
                  "outputTokens":18400,"reasoningTokens":0,"totalTokens":1219400}}},
                  {"id":"b","kind":"prompt","text":"Again"}],
                "usage":{"used":61234,"window":200000,"left":70,"cost":0.42}}"""
        ).update
        val turn = update.items[0].turn
        assertEquals("claude-fable-5-2", turn?.model)
        assertEquals("high", turn?.effort)
        assertEquals(true, turn?.fast)
        assertEquals(18_400L, turn?.tokens?.outputTokens)
        assertEquals(1_200_000L, turn?.tokens?.cacheReadInputTokens)
        assertNull(update.items[1].turn)
        assertEquals(ConversationUsage(61_234, 200_000, 70, 0.42), update.usage)
        val alone = decode<ConversationPush>(
            """{"t":"conversation","id":"p-1","ok":true,"reset":false,"items":[],
                "usage":{"used":258400,"window":258400,"left":0}}"""
        ).update
        assertEquals(ConversationUsage(258_400, 258_400, 0), alone.usage)
        assertTrue(alone.items.isEmpty())
        val bare = decode<ConversationPush>(
            """{"t":"conversation","id":"p-1","ok":true,"reset":false,"items":[
                {"id":"a","kind":"prompt","text":"x","turn":{}}]}"""
        ).update
        assertNull(bare.usage)
        assertEquals(ConversationTurnStats(), bare.items[0].turn)
    }

    @Test
    fun aFailureSaysWhy() {
        val failed = decode<ConversationPush>(
            """{"t":"conversation","id":"p-1","ok":false,"error":"No project"}"""
        ).update
        assertEquals("No project", failed.error)
        val page = decode<ConversationPageReply>(
            """{"t":"conversationPage","id":"p-1","ok":false,"reqId":"r"}"""
        )
        assertNull(page.page)
    }

    @Test
    fun repliesArePairedByTheirRequest() {
        val page = decode<ConversationPageReply>(
            """{"t":"conversationPage","ok":true,"items":[{"id":"a","kind":"notice","text":"x"}],
                "more":true,"reqId":"r-1"}"""
        )
        assertEquals("r-1", page.reqId)
        assertEquals(listOf("a"), page.page?.items?.map { it.id })
        assertEquals(true, page.page?.more)
        val detail = decode<ConversationDetailReply>(
            """{"t":"conversationDetail","ok":true,"item":"a","reqId":"r-2","parts":[
                {"label":"Command","style":"code","text":"npm test"},{"style":"diff","text":"+a"}]}"""
        )
        assertEquals("r-2", detail.reqId)
        assertEquals(
            listOf(
                ConversationPart("Command", ConversationPart.Style.Code, "npm test"),
                ConversationPart("", ConversationPart.Style.Diff, "+a")
            ),
            detail.parts
        )
    }

    @Test
    fun anAttachedImageComesAsBytes() {
        val image = decode<ConversationImageReply>(
            """{"t":"conversationImage","reqId":"r-3","ok":true,"mime":"image/png","data":"iVBORw=="}"""
        )
        assertEquals("r-3", image.reqId)
        assertEquals(listOf(0x89, 0x50, 0x4E, 0x47), image.data?.map { it.toInt() and 0xFF })
        assertNull(image.error)
        val refused = decode<ConversationImageReply>(
            """{"t":"conversationImage","reqId":"r-4","ok":false,"error":"Gone"}"""
        )
        assertNull(refused.data)
        assertEquals("Gone", refused.error)
        val unreadable = decode<ConversationImageReply>(
            """{"t":"conversationImage","reqId":"r-5","ok":true,"data":"not base64!"}"""
        )
        assertEquals("Couldn't load the image.", unreadable.error)
    }

    @Test
    fun aVideoOfAnAnswerIsAskedForByItsEntry() {
        assertEquals(
            Json.parseToJsonElement(
                """{"t":"answerVideo","id":"t","project":"web","item":"a","depth":"idea","reqId":"1"}"""
            ),
            Json.parseToJsonElement(Wire.answerVideo("t", "web", "a", "idea", null, "1"))
        )
        assertEquals(
            Json.parseToJsonElement(
                """{"t":"answerVideo","id":"t","project":"web","item":"a","depth":"idea",
                    "quality":"low","reqId":"1"}"""
            ),
            Json.parseToJsonElement(Wire.answerVideo("t", "web", "a", "idea", "low", "1"))
        )
        assertEquals(
            Json.parseToJsonElement(
                """{"t":"answerVideoRemake","id":"t","project":"web","video":"v",
                    "quality":"high","reqId":"3"}"""
            ),
            Json.parseToJsonElement(Wire.answerVideoRemake("t", "web", "v", "high", "3"))
        )
        assertEquals(
            Json.parseToJsonElement(
                """{"t":"answerVideoRemove","id":"t","video":"v","reqId":"2"}"""
            ),
            Json.parseToJsonElement(Wire.answerVideoRemove("t", "v", "2"))
        )
        val made = decode<AnswerVideosReply>(
            """{"t":"answerVideo","ok":true,"reqId":"1","videos":[
                {"id":"v","item":"a","depth":"idea","stage":"making","step":0}]}"""
        )
        assertEquals("1", made.reqId)
        assertEquals(listOf("a"), made.videos?.map { it.item })
        assertNull(made.error)
        val refused = decode<AnswerVideosReply>(
            """{"t":"answerVideoRemove","ok":false,"reqId":"2"}"""
        )
        assertNull(refused.videos)
        assertEquals("Couldn't make the video.", refused.error)
    }

    @Test
    fun anAnswerCarriesThePicturesAndVideosItNames() {
        val reply = decode<AnswersReply>(
            """{"t":"answers","id":"p-1","ok":true,"reqId":"r-6","answers":[
                {"text":"Made it.\n\n/m/x/x.mp4","at":20,"media":[
                  {"path":"/m/x/x.mp4","kind":"video","made":true,"width":1920,"height":1080,
                   "duration":42.5,"poster":"/m/x/x.jpg"},
                  {"path":"/p/a.png","kind":"image","width":6,"height":8},
                  {"path":"/p/a.pdf","kind":"document"}]},
                {"text":"Older.","at":null}]}"""
        )
        assertEquals("r-6", reply.reqId)
        assertEquals(
            listOf(RecentAnswer("Made it.\n\n/m/x/x.mp4", 20), RecentAnswer("Older.")),
            reply.answers
        )
        assertEquals("Made it.\n\n/m/x/x.mp4", reply.newest)

        val refused = decode<AnswersReply>("""{"t":"answers","ok":false,"reqId":"r-7"}""")
        assertNull(refused.answers)
        assertNull(refused.newest)
        val none = decode<AnswersReply>("""{"t":"answers","ok":true,"answers":[],"reqId":"r-8"}""")
        assertEquals(emptyList<RecentAnswer>(), none.answers)
        assertNull(none.newest)
    }
}
