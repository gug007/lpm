package cx.lpm.mobile.core.protocol

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class InboundCoverageTest {
    // Every `t` iOS's Wire.Inbound.parse switches on.
    private val iosTypes = setOf(
        "paired", "pairPending", "pairDenied", "ready", "bye", "error", "projects", "sidebar",
        "ttsSpeak", "stats", "limits", "terminals", "slash", "mentions", "history", "upload",
        "uploadBegin", "uploadChunk", "uploadDone", "status", "jobs", "jobHistory", "jobLiveOutput",
        "runJob", "stopJob", "takeOverJob", "continueJobRun", "pauseJobs", "resumeJobs",
        "setJobEnabled", "skipJobRun", "mailPreview", "sendJobFollowup", "answerJobQuestion",
        "dismissJobQuestion", "jobConfig", "saveJob",
        "deleteJob", "jobs-changed", "limits-changed", "seed", "control", "size", "o",
        "exit",
        "duplicateProgress", "duplicate", "duplicateDefaults", "remove", "renameProject",
        "setProjectAbout", "setCopyPorts", "copyScripts", "setCopyScripts",
        "allowCopyScripts", "linkIcon", "setWorkStatus", "setAutoPull", "file",
        "claudeAccounts",
        "setClaudeAccount", "codexAccounts", "setCodexAccount", "sidebarCreateFolder",
        "sidebarRenameFolder", "sidebarDeleteFolder", "sidebarMoveProject", "fileChunk",
        "runAction", "newTerminal", "projects-changed", "status-changed", "git", "gitDiff",
        "gitDiffs", "gitCommit", "gitPush", "gitGenMessage", "gitGenPr", "gitCreatePr", "gitPull",
        "gitFetch", "gitAutoPullUndo", "gitBranches", "gitCheckout", "gitCreateBranch",
        "gitDiscardAll", "gitRestoreDiscarded", "git-changed", "gitAuto", "gitAutoSwitchBase",
        "apnsToken",
        "composerActions", "transform", "transformDone", "composerDraft", "services", "serviceLogs",
        "actionBgOutput", "runActionBackground", "backgroundRuns", "historyQuery",
        "historySaveDraft", "historyToggleFavorite", "historySetFolder", "historyDelete",
        "historyRestore",
        "historyRenameFolder", "historyDeleteFolder", "historyFolders", "historyCreateFolder",
        "listDirs", "makeDir", "listSshHosts", "checkSshProject",
        "machines", "machinePair", "createProject", "createSshProject", "cloneProject",
        "readConfig", "saveConfig", "serviceBody", "actionBody", "saveService", "deleteService",
        "saveProfile", "deleteProfile", "saveAction", "deleteAction", "memory", "memorySession",
        "memorySave", "memoryDelete", "memorySearch", "memory-changed", "notesChats",
        "notesCreateChat",
        "notesRenameChat", "notesPinChat", "notesDeleteChat", "notesMessages", "notesAddMessage",
        "notesEditMessage", "notesDeleteMessage", "notesSearch", "notesSearchOthers",
        "notesMentions", "notesAttachment", "updateCheck",
        "updateProgress", "updateInstall", "updateCancel", "updateScheduled", "updateSchedule",
        "updateUnschedule", "pong", "start", "toggleService", "restartService",
        "stopRestarting",
        "stopService", "resumeSession", "revealTerminal", "openTab",
        "continueWithModel", "continueAtReset",
        "agentOptions", "agentSessions", "chatSearch", "listDir",
        "locatePath",
        "answerAgent", "rewindAgent", "stopAgent", "setAgentMode", "agentStatus",
        "chatModel", "setChatModel",
        "startCheck", "startFix",
        "liveActivity", "weeklyRecap", "limitReminders", "readUsage", "wake", "sidebar-changed",
        "sidebarPin",
        "gitHistory", "gitHistorySearch", "gitBranchPulls",
        "gitChecks", "gitChecksRerun", "gitMergePr", "gitCommitChecks",
        "gitMergePrWhenReady", "gitMergePrCancel", "gitMergeWatch",
        "gitCommitFiles", "gitCommitPatch", "ciFixLoop",
        "disk", "diskClean",
        "keepAwake", "keepAwakeSet", "power", "lockScreen", "sleepNow", "sleepWhenIdle",
        "launchLpm",
        "lpmCommands", "lpmCommandSave", "lpmCommandDelete", "lpmCommandFolder",
        "lpmCommandExpand", "lpmCommandOtherFolder", "lpmCommandConvert",
        "lpmSkillShare", "lpmSkillUpdates", "lpmSkillChanges", "lpmSkillUpdate",
        "lpmCommandsChanged", "dictation", "gitDiscardFiles", "agentDialog", "actionPopup",
        "actionApp",
        "gitScanSecrets", "gitFileParts", "gitBranchFiles", "gitBranchDiffs", "gitPrDiscussion",
        "gitCheckLog",
        "gitTurnFiles", "gitTurnDiffs", "envSecrets", "envSecretSave", "onePasswordItems",
        "onePasswordFields",
        "gitReviewThreads", "gitReviewReply", "gitReviewResolve",
        "gitIssues", "gitIssue", "startFromIssue", "writeFile", "generateRequests",
        "answerGenerate",
        "signinRequests", "answerSignin", "stopSignins",
        "conversation", "conversationPage", "conversationDetail", "conversationImage",
        "conversationPin", "conversationUnpin", "answerVideo", "answerVideoRemake",
        "answerVideoRemove",
        "gitMergeResolve", "gitMergeStop",
        "gitMergeAbort",
        "gitMergeContinue", "gitConflictTake", "gitConflictResolved", "gitMergeRun", "answers",
        "talkPlan", "talkRun", "runAfter", "runAfterOptions", "runAfterArm",
        "terminalRun", "tellWhens", "tellWhen", "tellWhenDone",
        "todos", "todoResult", "queued", "mergedCopies",
        "undoTurns", "undoTurnPlan", "undoTurn", "undoTurnRedo",
        "undoFilePlan", "undoFile", "takeBack",
        "mcpServers", "mcpServer", "mcpServerSave", "mcpServerRemove", "mcpServerEnabled",
        "mcpServersChanged", "tabShares", "shareTab", "shareEdit", "shareTyped",
        "prReviewRequests", "prReview", "prFiles", "prSubmitReview", "prReviewers",
        "prSetReviewers", "prUpdateBranch",
        "copySetupOutput", "copySetupMore", "stopCopySetup", "copyMerge", "copyMergeInto"
    )

    // Replies only Android asks for: iOS registers for push with `apnsToken`.
    private val androidOnlyTypes = setOf("pushToken")

    @Test
    fun decodesExactlyTheTypesIosDoesPlusAndroidsOwn() {
        assertEquals(310, iosTypes.size)
        assertEquals(iosTypes + androidOnlyTypes, inboundParsers.keys)
    }

    @Test
    fun noDomainTableShadowsAnother() {
        val tables = listOf(
            sessionParsers,
            projectParsers,
            configParsers,
            terminalParsers,
            composerParsers,
            automationParsers,
            gitParsers,
            gitExtrasParsers,
            envSecretParsers,
            memoryNotesParsers,
            serviceParsers,
            commandParsers,
            conversationParsers,
            talkParsers,
            runAfterParsers,
            tellWhenParsers,
            todoParsers,
            queuedParsers,
            mergedCopiesParsers,
            mcpParsers,
            startCheckParsers,
            tabShareParsers,
            prReviewParsers,
            copyWorkParsers
        )
        assertEquals(inboundParsers.size, tables.sumOf { it.size })
    }

    @Test
    fun everyTypeDecodesFromAFailedOrBareFrame() {
        for (t in iosTypes + androidOnlyTypes) {
            assertNotNull(t, Inbound.parse("""{ "t": "$t", "ok": false }"""))
        }
    }

    @Test
    fun unknownOrBrokenFramesAreNull() {
        assertNull(Inbound.parse("""{ "t": "unpaired" }"""))
        assertNull(Inbound.parse("""{ "t": "folder", "ok": true }"""))
        assertNull(Inbound.parse("""{ "t": 3 }"""))
        assertNull(Inbound.parse("""{ "id": "x" }"""))
        assertNull(Inbound.parse("""["t", "pong"]"""))
        assertNull(Inbound.parse("""not json"""))
        assertNull(Inbound.parse(""))
        assertNull(Inbound.parse("""{ "t": "pong" """))
    }

    @Test
    fun unknownFieldsAreIgnored() {
        assertEquals(
            Inbound.Pong,
            Inbound.parse("""{ "t": "pong", "extra": { "nested": [1, 2] } }""")
        )
    }
}
