package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonNull
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class DemoServerTest {
    @Test
    fun answersEveryVerbTheIosDemoAnswers() = runTest {
        val demo = DemoHarness(this)

        assertEquals(iosVerbs.size, demo.server.verbs.size)
        assertEquals(iosVerbs, demo.server.verbs)
    }

    @Test
    fun answersClaudesStatusForTheTab() = runTest {
        val demo = DemoHarness(this)
        val reply = demo.exchange(
            1.0,
            "agentStatus",
            "project" to "storefront",
            "terminalId" to "t-1",
            "reqId" to "r-1"
        ).single("agentStatus")
        assertEquals(true, reply["ok"])
        assertEquals("r-1", reply["reqId"])
        val rows = reply.dictList("groups").first().dictList("rows")
        assertEquals(mapOf("label" to "cwd", "value" to "~/Projects/storefront"), rows[2])
    }

    @Test
    fun acksPushRegistrationsAndAnswers() = runTest {
        val demo = DemoHarness(this)
        assertEquals(
            mapOf("t" to "liveActivity", "ok" to true),
            demo.request("liveActivity", "on" to true).single("liveActivity")
        )
        assertEquals(
            mapOf("t" to "answerAgent", "ok" to true, "reqId" to "r-1"),
            demo.request(
                "answerAgent",
                "project" to "storefront",
                "action" to "allow",
                "reqId" to "r-1"
            ).single("answerAgent")
        )
        assertEquals(
            mapOf("t" to "answerAgent", "ok" to true),
            demo.request("answerAgent", "action" to "deny").single("answerAgent")
        )
    }

    @Test
    fun aFormAnswerWithNothingWaitingSaysSo() = runTest {
        val demo = DemoHarness(this)
        assertEquals(
            mapOf(
                "t" to "answerAgent",
                "ok" to false,
                "error" to "This prompt was already answered.",
                "reqId" to "r-2"
            ),
            demo.exchange(
                0.3,
                "answerAgent",
                "project" to "storefront",
                "terminalId" to "demo-storefront-claude",
                "key" to "claude_code_demo-storefront-claude",
                "ts" to 1,
                "action" to "form",
                "dialog" to "demo-badge-form-0-000",
                "form" to mapOf("kind" to "cancel"),
                "reqId" to "r-2"
            ).single("answerAgent")
        )
    }

    @Test
    fun updatingTheBranchLeavesAFolderWithChangesAlone() = runTest {
        val demo = DemoHarness(this)
        val request = arrayOf("project" to "storefront", "number" to 42)
        val first = demo.exchange(1.2, "prUpdateBranch", *request).single("prUpdateBranch")
        assertEquals(false, first["upToDate"])
        assertEquals("changes", first["pulled"])
        val again = demo.exchange(1.2, "prUpdateBranch", *request).single("prUpdateBranch")
        assertEquals(true, again["upToDate"])
        assertNull(again.string("pulled"))
    }

    @Test
    fun ignoresUnknownVerbsAndMalformedFrames() = runTest {
        val demo = DemoHarness(this)
        demo.server.receive("""{"t":"nope"}""")
        demo.server.receive("not json")
        demo.server.receive("""["projects"]""")
        demo.server.receive("""{"t":42}""")
        demo.advance(60.0)

        assertTrue(demo.pushed.isEmpty())
    }

    @Test
    fun jsonBridgeCastsLikeSwift() {
        val frame = parseDict(
            """{"i":5,"w":5.0,"f":5.5,"b":true,"n":null,"s":["a","b"],"m":[1,"a"]}"""
        )!!

        assertEquals(5, frame.int("i"))
        assertEquals(5, frame.int("w"))
        assertEquals(null, frame.int("f"))
        assertEquals(1, frame.int("b"))
        assertEquals(null, frame.bool("i"))
        assertEquals(true, parseDict("""{"one":1}""")!!.bool("one"))
        assertEquals(JsonNull, frame["n"])
        assertEquals(null, frame.string("n"))
        assertEquals(listOf("a", "b"), frame.strings("s"))
        assertEquals(null, frame.strings("m"))
        assertEquals(5L, frame["f"].numberValue())
        assertEquals(
            """{"a":62,"b":0.5,"c":null,"d":[true]}""",
            encodeJson(
                mapOf(
                    "a" to 62.0,
                    "b" to 0.5,
                    "c" to null,
                    "d" to listOf(true)
                )
            )
        )
    }

    private val iosVerbs = setOf(
        "projects", "sidebar", "status", "clearStatus", "archiveStatus", "markStatusSeen",
        "markStatusUnread", "duplicateDefaults", "setCopyPorts", "copyScripts", "setCopyScripts",
        "allowCopyScripts", "copySetupOutput", "stopCopySetup", "copyMerge", "copyMergeInto",
        "start", "stop",
        "startCheck", "startFix",
        "toggleService", "restartService", "stopService", "stopRestarting", "services",
        "fileChunk", "serviceLogs",
        "serviceLogsWatch",
        "serviceLogsUnwatch", "conversationWatch", "conversationUnwatch", "conversationPage",
        "conversationImage", "takeBack", "undoFilePlan", "undoFile",
        "undoTurns", "undoTurnPlan", "undoTurn", "undoTurnRedo",
        "mcpServers", "mcpServer", "mcpServerSave", "mcpServerRemove", "mcpServerEnabled",
        "conversationDetail", "conversationPin", "conversationUnpin", "answerVideo",
        "answerVideoRemake", "answerVideoRemove",
        "rewindAgent", "setAgentMode", "chatModel", "setChatModel", "answers", "agentStatus",
        "renameProject",
        "setProjectAbout",
        "linkIcon", "readFile",
        "setWorkStatus", "remove", "duplicate",
        "createProject", "createSshProject", "cloneProject", "listDirs", "makeDir", "listSshHosts",
        "checkSshProject",
        "sidebarCreateFolder", "sidebarRenameFolder", "sidebarDeleteFolder", "sidebarMoveProject",
        "runAction", "runActionBackground", "actionBgOutput", "cancelActionBackground",
        "backgroundRuns", "actionPopup", "actionApp", "terminals", "sub", "unsub", "claim", "in",
        "resize",
        "newTerminal",
        "closeTerminal", "renameTerminal", "pinTerminal", "reorderTerminals", "restartTerminal",
        "forkTerminal", "forkTerminalCopy", "titleTerminal", "closeOtherTerminals",
        "continueInAgent",
        "keepTerminal", "revealTerminal",
        "switchTerminalAccount", "dismissLimitStop", "continueWithModel", "continueAtReset",
        "slash", "mentions",
        "upload", "composerActions", "composerDraft", "transform", "history", "historyAdd", "git",
        "gitDiff", "gitDiffs", "gitCommit", "gitPush", "gitPull", "gitFetch", "gitBranches",
        "gitCheckout", "gitCreateBranch", "gitDiscardAll", "gitRestoreDiscarded", "gitGenMessage",
        "gitGenPr",
        "gitCreatePr", "gitWatch", "gitUnwatch", "gitAuto", "gitAutoState", "gitAutoCancel",
        "gitAutoSwitchBase", "setAutoPull", "gitAutoPullUndo", "claudeAccounts", "setClaudeAccount",
        "codexAccounts", "setCodexAccount",
        "ttsSpeak", "stats", "historyQuery", "historySaveDraft", "historyToggleFavorite",
        "historySetFolder", "historyDelete", "historyRestore", "historyFolders",
        "historyRenameFolder",
        "historyCreateFolder",
        "historyDeleteFolder", "jobs", "jobHistory", "markJobSeen", "markAllJobsSeen",
        "jobLiveOutput", "runJob", "stopJob", "takeOverJob", "setJobEnabled", "jobConfig",
        "continueJobRun", "pauseJobs", "resumeJobs", "skipJobRun", "mailPreview",
        "saveJob",
        "deleteJob",
        "sendJobFollowup", "answerJobQuestion", "dismissJobQuestion",
        "readConfig", "saveConfig", "serviceBody", "saveService",
        "deleteService", "saveProfile", "deleteProfile", "actionBody", "saveAction", "deleteAction",
        "apnsToken", "liveActivity", "answerAgent", "memory", "memorySession", "memorySave",
        "memoryDelete", "memorySearch", "notesChats", "notesCreateChat", "notesRenameChat",
        "notesPinChat",
        "notesDeleteChat",
        "notesMessages", "notesAddMessage", "notesEditMessage", "notesDeleteMessage", "notesSearch",
        "notesSearchOthers",
        "notesMentions",
        "notesAttachment", "limits", "uploadBegin", "uploadChunk", "uploadDone", "uploadAbort",
        "machines", "machineStep",
        "weeklyRecap", "limitReminders", "setLimitReminder", "clearLimitReminder", "readUsage",
        "moveTerminal", "sidebarPin",
        "disk", "diskClean",
        "keepAwake", "keepAwakeSet", "power", "lockScreen", "sleepNow", "sleepWhenIdle",
        "stopSignins",
        "gitHistory", "gitHistorySearch", "gitBranchPulls",
        "gitCommitFiles", "gitCommitPatch", "gitChecks", "gitChecksRerun",
        "gitMergePr", "gitCommitChecks", "ciFixLoop", "gitMergePrWhenReady", "gitMergePrCancel",
        "lpmCommands", "lpmCommandSave", "lpmCommandDelete", "lpmCommandFolder", "lpmCommandExpand",
        "lpmCommandOtherFolder", "lpmCommandConvert", "lpmSkillShare", "lpmSkillUpdates",
        "lpmSkillChanges", "lpmSkillUpdate", "agentDialog", "gitDiscardFiles",
        "gitMergeResolve",
        "gitMergeStop", "gitMergeAbort",
        "gitMergeContinue", "gitConflictTake", "gitConflictResolved",
        "gitFileParts",
        "gitTurnFiles", "gitTurnDiffs",
        "envSecrets", "envSecretSave", "onePasswordItems", "onePasswordFields",
        "gitScanSecrets", "gitBranchFiles", "gitBranchDiffs", "gitPrDiscussion", "gitCheckLog",
        "gitReviewThreads", "gitReviewReply", "gitReviewResolve",
        "prReviewRequests", "prReview", "prFiles", "prSubmitReview", "prReviewers",
        "prSetReviewers", "prUpdateBranch",
        "gitIssues", "gitIssue", "startFromIssue", "mergedCopies",
        "tabShares", "shareTab", "shareEdit",
        "writeFile", "agentOptions", "agentSessions", "chatSearch", "resumeSession", "listDir",
        "locatePath",
        "talkPlan", "talkRun",
        "runAfterList", "runAfterOptions", "runAfterArm", "runAfterCancel",
        "tellWhen", "tellWhenCancel", "tellWhenList",
        "todos", "todoAdd", "todoUpdate", "todoMove", "todoRemove", "todoResult", "todoRun",
        "queued", "queuePrompt", "queuedSendNow", "queuedRemove", "queuedResume"
    )
}
