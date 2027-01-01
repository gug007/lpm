package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.model.GitDiffResult
import cx.lpm.mobile.core.protocol.AnswerVideosReply
import cx.lpm.mobile.core.protocol.AnswersReply
import cx.lpm.mobile.core.protocol.BranchDiffsReply
import cx.lpm.mobile.core.protocol.BranchFilesReply
import cx.lpm.mobile.core.protocol.CheckLogReply
import cx.lpm.mobile.core.protocol.ConversationDetailReply
import cx.lpm.mobile.core.protocol.ConversationImageReply
import cx.lpm.mobile.core.protocol.ConversationPageReply
import cx.lpm.mobile.core.protocol.ConversationPinsReply
import cx.lpm.mobile.core.protocol.ConversationPush
import cx.lpm.mobile.core.protocol.CopyWorkReply
import cx.lpm.mobile.core.protocol.EnvSecretReply
import cx.lpm.mobile.core.protocol.FilePartsReply
import cx.lpm.mobile.core.protocol.FileWriteReply
import cx.lpm.mobile.core.protocol.Inbound
import cx.lpm.mobile.core.protocol.IssueStartReply
import cx.lpm.mobile.core.protocol.LpmCommandsInbound
import cx.lpm.mobile.core.protocol.McpServersInbound
import cx.lpm.mobile.core.protocol.MergedCopiesReply
import cx.lpm.mobile.core.protocol.PrDiscussionReply
import cx.lpm.mobile.core.protocol.PrReply
import cx.lpm.mobile.core.protocol.PrWaitingReply
import cx.lpm.mobile.core.protocol.QueuedList
import cx.lpm.mobile.core.protocol.RepoIssueReply
import cx.lpm.mobile.core.protocol.RepoIssuesReply
import cx.lpm.mobile.core.protocol.ReviewThreadChange
import cx.lpm.mobile.core.protocol.ReviewThreadsReply
import cx.lpm.mobile.core.protocol.RunAfterArmReply
import cx.lpm.mobile.core.protocol.RunAfterList
import cx.lpm.mobile.core.protocol.RunAfterOptionsReply
import cx.lpm.mobile.core.protocol.SecretScanReply
import cx.lpm.mobile.core.protocol.StartCheckReply
import cx.lpm.mobile.core.protocol.StartFixReply
import cx.lpm.mobile.core.protocol.TabShareInbound
import cx.lpm.mobile.core.protocol.TakeBackReply
import cx.lpm.mobile.core.protocol.TalkPlanReply
import cx.lpm.mobile.core.protocol.TalkRunReply
import cx.lpm.mobile.core.protocol.TellWhenAnswer
import cx.lpm.mobile.core.protocol.TellWhenDone
import cx.lpm.mobile.core.protocol.TellWhenList
import cx.lpm.mobile.core.protocol.TerminalRunFrame
import cx.lpm.mobile.core.protocol.TodoList
import cx.lpm.mobile.core.protocol.TodoResultReply
import cx.lpm.mobile.core.protocol.TurnDiffsReply
import cx.lpm.mobile.core.protocol.TurnFilesReply
import cx.lpm.mobile.core.protocol.UndoTurnPlanReply
import cx.lpm.mobile.core.protocol.UndoTurnRedoReply
import cx.lpm.mobile.core.protocol.UndoTurnReply
import cx.lpm.mobile.core.protocol.UndoTurnsReply

/**
 * Hands a reply or push to its callback. The frames that drive the connection
 * itself (pairing, `ready`, `bye`, `error`, terminal streams, `pong`) are handled
 * by [LpmClient] before this runs.
 */
internal fun LpmClientCallbacks.route(frame: Inbound) {
    when (frame) {
        is Inbound.Projects -> {
            onProjects?.invoke(frame.projects)
            onWorkStatusPalette?.invoke(frame.workStatuses, frame.workStatusOrder)
            onAutoPullMode?.invoke(frame.autoPullMode)
            onSeenAgentsShown?.invoke(frame.seenAgentsShown)
            onKeepFinishedAgents?.invoke(frame.keepFinishedAgents)
            onVideoQuality?.invoke(frame.videoQuality)
        }

        is Inbound.Sidebar -> onSidebar?.invoke(frame.order, frame.groups, frame.pins)

        Inbound.SidebarChanged -> onSidebarChanged?.invoke()

        is Inbound.Stats -> onStats?.invoke(frame.stats, frame.error)

        is Inbound.Limits -> onLimits?.invoke(frame.snapshot, frame.error)

        is Inbound.WeeklyRecap ->
            onWeeklyRecap?.invoke(frame.week, frame.period, frame.recap, frame.error)

        is Inbound.LimitsChanged -> onLimitsChanged?.invoke(frame.snapshot)

        is Inbound.LimitReminders -> onLimitReminders?.invoke(frame.reminders, frame.error)

        is Inbound.ReadUsage -> onReadUsage?.invoke(frame.account, frame.error)

        is Inbound.GenerateRequests -> onGenerateRequests?.invoke(frame.requests)

        is Inbound.AnswerGenerate -> onAnswerGenerate?.invoke(frame.id, frame.error)

        is Inbound.SignInRequests -> onSignInRequests?.invoke(frame.requests)

        is Inbound.AnswerSignIn -> onAnswerSignIn?.invoke(frame.id, frame.error)

        is Inbound.StopSignins -> onStopSignins?.invoke(frame.changed, frame.error)

        is Inbound.Wake -> onWake?.invoke(frame.ok)

        is Inbound.TtsSpeak -> onSpeech?.invoke(frame.reqId, frame.audio, frame.error)

        is Inbound.Terminals -> onTerminals?.invoke(frame.project, frame.terminals)

        is Inbound.Slash -> onSlash?.invoke(frame.id, frame.commands)

        is Inbound.Upload -> onUpload?.invoke(frame.id, frame.reqId, frame.path)

        is Inbound.UploadStep -> onUploadStep?.invoke(frame.step)

        is Inbound.Dictation -> onDictation?.invoke(frame.event)

        is Inbound.Mentions -> onMentions?.invoke(frame.project, frame.entries, frame.computers)

        is Inbound.History -> onHistory?.invoke(frame.project, frame.rows)

        is Inbound.Status ->
            onStatus?.invoke(frame.project, frame.entries, frame.seen, frame.scheduled)

        is Inbound.Jobs -> onJobs?.invoke(
            frame.jobs,
            frame.machines,
            frame.defaultAgent,
            frame.missingAgents,
            frame.error
        )

        is Inbound.JobHistory ->
            onJobHistory?.invoke(frame.project, frame.jobId, frame.entries, frame.error)

        is Inbound.JobLiveOutput ->
            onJobLiveOutput?.invoke(frame.project, frame.jobId, frame.live, frame.error)

        is Inbound.MailPreview ->
            onMailPreview?.invoke(frame.project, frame.jobId, frame.mail, frame.error)

        is Inbound.AutomationsPause -> onAutomationsPause?.invoke(frame.error)

        is Inbound.AutomationMutation ->
            onAutomationMutation?.invoke(frame.project, frame.jobId, frame.error)

        is Inbound.AutomationFollowup ->
            onAutomationFollowup?.invoke(frame.project, frame.jobId, frame.error)

        is Inbound.AutomationAnswer ->
            onAutomationAnswer?.invoke(frame.project, frame.jobId, frame.error)

        is Inbound.JobConfig -> onJobConfig?.invoke(
            frame.project,
            frame.jobId,
            frame.job,
            frame.error
        )

        is Inbound.JobSaved -> onJobSaved?.invoke(frame.id, frame.error)

        is Inbound.JobDeleted -> onJobDeleted?.invoke(frame.id, frame.error)

        Inbound.JobsChanged -> onJobsChanged?.invoke()

        is Inbound.Control -> onControl?.invoke(frame.id, frame.owner)

        is Inbound.Size -> onSize?.invoke(frame.id, frame.cols, frame.rows)

        // A duplicate reply lands only after the desktop finished the clone and
        // rewrote its config, so a re-request is guaranteed to reflect it.
        is Inbound.DuplicateDefaults ->
            onDuplicateDefaults?.invoke(
                frame.excludeUncommitted,
                frame.reinstallDeps,
                frame.pullLatest
            )

        is Inbound.DuplicateProgress -> onDuplicateProgress?.invoke(
            frame.done,
            frame.total,
            frame.name
        )

        is Inbound.Duplicate -> onDuplicateDone?.invoke(frame)

        is Inbound.Remove -> {
            val error = frame.error
            if (error != null) onActionError?.invoke(error) else onProjectsChanged?.invoke()
            frame.warning?.let { onRemoveWarning?.invoke(it) }
        }

        is Inbound.ServiceOp -> {
            val error = frame.error
            if (error != null) onActionError?.invoke(error) else onProjectsChanged?.invoke()
        }

        is Inbound.StartReply -> onStartReply?.invoke(frame.project, frame.error)

        is Inbound.ToggleReply -> onToggleReply?.invoke(frame.project, frame.service, frame.error)

        is Inbound.RestartReply -> {
            onRestartReply?.invoke(frame.project, frame.service, frame.error)
            if (frame.error == null) onProjectsChanged?.invoke()
        }

        is Inbound.RenameProject -> onRenameProject?.invoke(frame.project, frame.error)

        is Inbound.SetProjectAbout -> onSetProjectAbout?.invoke(frame.project, frame.error)

        is Inbound.SetCopyPorts -> onSetCopyPorts?.invoke(frame.project, frame.error)

        is Inbound.CopyScriptsReply ->
            onCopyScripts?.invoke(frame.project, frame.scripts, frame.error)

        is Inbound.LinkIcon -> onLinkIcon?.invoke(frame.url, frame.icon)

        is Inbound.File -> onFile?.invoke(frame.project, frame.path, frame.text)

        is Inbound.SetWorkStatus -> onSetWorkStatus?.invoke(frame.project, frame.error)

        is Inbound.SetAutoPull -> onSetAutoPull?.invoke(frame.project, frame.error)

        is Inbound.ClaudeAccounts -> onClaudeAccounts?.invoke(frame.accounts)

        is Inbound.SetClaudeAccount -> onSetClaudeAccount?.invoke(frame.project, frame.error)

        is Inbound.CodexAccounts -> onCodexAccounts?.invoke(frame.accounts)

        is Inbound.SetCodexAccount -> onSetCodexAccount?.invoke(frame.project, frame.error)

        is Inbound.SidebarMutation -> onSidebarMutation?.invoke(
            frame.order,
            frame.groups,
            frame.pins,
            frame.error
        )

        is Inbound.FileChunk -> onFileChunk?.invoke(frame.chunk)

        is Inbound.ActionFailed -> onActionFailed?.invoke(frame.project, frame.error)

        is Inbound.RevealTerminalFailed -> onActionError?.invoke(frame.error)

        is Inbound.LimitWayFailed -> onActionError?.invoke(frame.error)

        is Inbound.OpenTab -> onOpenTab?.invoke(frame.project, frame.id)

        is Inbound.AgentOptions -> onAgentOptions?.invoke(frame.agents)

        is Inbound.AgentSessions -> onAgentSessions?.invoke(frame.page)

        is Inbound.ChatSearch -> onChatSearch?.invoke(frame.page)

        is Inbound.ListDir -> onListDir?.invoke(frame.contents)

        is Inbound.LocatePath -> onLocatePath?.invoke(frame.located)

        Inbound.ProjectsChanged -> onProjectsChanged?.invoke()

        is Inbound.StatusChanged -> onStatusChanged?.invoke(frame.project)

        else -> routeGitAndMore(frame)
    }
}

private fun LpmClientCallbacks.routeGitAndMore(frame: Inbound) {
    when (frame) {
        is Inbound.Git -> onGit?.invoke(frame.project, frame.snapshot, frame.error)

        is Inbound.GitDiff -> {
            val result = if (frame.error == null) {
                GitDiffResult(frame.diff, frame.binary, frame.truncated)
            } else {
                null
            }
            onGitDiff?.invoke(frame.project, frame.path, result, frame.error)
        }

        is Inbound.GitDiffs -> onGitDiffs?.invoke(frame.project, frame.entries, frame.error)

        is Inbound.GitCommit -> onGitCommit?.invoke(frame.project, frame.error, frame.hook)

        is Inbound.GitPush -> onGitPush?.invoke(frame.project, frame.error)

        is Inbound.GitGenMessage -> onGitGenMessage?.invoke(
            frame.project,
            frame.message,
            frame.error,
            frame.limit,
            frame.retried
        )

        is Inbound.GitGenPr -> onGitGenPr?.invoke(
            frame.project,
            frame.title,
            frame.body,
            frame.error,
            frame.limit,
            frame.retried
        )

        is Inbound.GitCreatePr -> onGitCreatePr?.invoke(frame.project, frame.url, frame.error)

        is Inbound.GitPull -> onGitPull?.invoke(frame.project, frame.error)

        is Inbound.GitFetch -> onGitFetch?.invoke(frame.project, frame.error)

        is Inbound.GitAutoPullUndo -> onGitAutoPullUndo?.invoke(frame.project, frame.error)

        is Inbound.GitBranches ->
            onGitBranches?.invoke(frame.project, frame.current, frame.branches, frame.error)

        is Inbound.GitCheckout -> onGitCheckout?.invoke(frame.project, frame.error)

        is Inbound.GitCreateBranch -> onGitCreateBranch?.invoke(frame.project, frame.error)

        is Inbound.GitDiscardAll -> onGitDiscardAll?.invoke(frame.project, frame.undo, frame.error)

        is Inbound.GitRestoreDiscarded -> onGitRestoreDiscarded?.invoke(frame.project, frame.error)

        is Inbound.GitDiscardFiles ->
            onGitDiscardFiles?.invoke(frame.project, frame.paths, frame.undo, frame.error)

        is AnswersReply -> onAnswers?.invoke(frame)

        is Inbound.GitConflict -> onGitConflict?.invoke(frame.project, frame.verb, frame.error)

        is Inbound.GitMergeStep -> onGitMergeRun?.invoke(frame.run)

        is Inbound.GitChanged -> onGitChanged?.invoke(frame.project)

        is Inbound.GitBranchPulls -> onGitBranchPulls?.invoke(frame.project, frame.pulls)

        is Inbound.GitHistorySearch ->
            onGitHistorySearch?.invoke(frame.project, frame.query, frame.page, frame.error)

        is Inbound.GitHistory ->
            onGitHistory?.invoke(frame.project, frame.skip, frame.page, frame.error)

        is Inbound.GitChecks -> onGitChecks?.invoke(frame.project, frame.checks, frame.error)

        is Inbound.GitCommitChecks -> onGitCommitChecks?.invoke(frame.project, frame.states)

        is Inbound.GitChecksRerun -> onGitChecksRerun?.invoke(frame.project, frame.error)

        is Inbound.CiFixLoop -> onCiFixLoop?.invoke(frame.project, frame.loop, frame.error)

        is Inbound.GitMergePr ->
            onGitMergePr?.invoke(frame.project, frame.number, frame.deletedBranch, frame.error)

        is Inbound.GitMergeWhenReady ->
            onGitMergeWhenReady?.invoke(frame.project, frame.cancel, frame.error)

        is Inbound.GitMergeWatch -> frame.watch?.let { onGitMergeWatch?.invoke(frame.project, it) }

        is Inbound.GitCommitFiles ->
            onGitCommitFiles?.invoke(frame.project, frame.hash, frame.files, frame.error)

        is Inbound.GitCommitPatch ->
            onGitCommitPatch?.invoke(
                frame.project,
                frame.hash,
                frame.path,
                frame.result,
                frame.error
            )

        is Inbound.GitAuto -> onGitAuto?.invoke(frame.project, frame.run, frame.error)

        is Inbound.GitAutoSwitchBase ->
            onGitAutoSwitchBase?.invoke(frame.project, frame.base, frame.error, frame.pullError)

        is Inbound.UpdateCheck -> onUpdateCheck?.invoke(frame.check)

        is Inbound.UpdateProgress -> onUpdateProgress?.invoke(frame.step)

        is Inbound.UpdateInstall -> onUpdateInstall?.invoke(frame.cancelled, frame.error)

        is Inbound.UpdateCancel -> onUpdateCancel?.invoke(frame.stopping)

        is Inbound.UpdateScheduled -> onUpdateScheduled?.invoke(frame.scheduled)

        is Inbound.UpdateSchedule -> onUpdateSchedule?.invoke(frame.scheduled, frame.error)

        is Inbound.UpdateUnschedule -> onUpdateUnschedule?.invoke(frame.cancelled)

        is Inbound.KeepAwake -> frame.state?.let { onKeepAwake?.invoke(it) }

        is Inbound.KeepAwakeSet -> onKeepAwakeSet?.invoke(frame.state, frame.error)

        is Inbound.Disk -> onDisk?.invoke(frame.state)

        is Inbound.DiskClean -> onDiskClean?.invoke(frame.state, frame.error)

        is Inbound.Power -> onPower?.invoke(frame.state)

        is Inbound.PowerSet -> onPowerSet?.invoke(frame.action, frame.state, frame.error)

        is Inbound.LaunchLpm -> onLaunchLpm?.invoke(frame.error)

        is Inbound.ApnsToken -> onApnsToken?.invoke(frame.ok)

        is Inbound.PushToken -> onPushToken?.invoke(frame.ok)

        is Inbound.AnswerAgent ->
            if (onAgentDialogAnswer?.invoke(frame.reqId, frame.error) != true) {
                onAnswerAgent?.invoke(frame.reqId, frame.error)
            }

        is Inbound.RewindAgent -> onRewindAgent?.invoke(frame)

        is StartCheckReply -> onStartCheck?.invoke(frame)

        is StartFixReply -> onStartFix?.invoke(frame)

        is Inbound.StopAgent -> onStopAgent?.invoke(frame.reqId, frame.back)

        is TakeBackReply -> onTakeBack?.invoke(frame)

        is Inbound.AgentMode -> onAgentMode?.invoke(frame)

        is Inbound.ChatModelReply -> onChatModel?.invoke(frame)

        is UndoTurnsReply -> onUndoTurns?.invoke(frame)

        is UndoTurnPlanReply -> onUndoTurnPlan?.invoke(frame)

        is UndoTurnReply -> onUndoTurn?.invoke(frame)

        is UndoTurnRedoReply -> onUndoTurnRedo?.invoke(frame)

        is Inbound.AgentStatus -> onAgentStatus?.invoke(frame.reqId, frame.reply)

        is Inbound.AgentDialog -> onAgentDialog?.invoke(frame.read)

        is Inbound.LiveActivity -> onLiveActivity?.invoke(frame.ok)

        is Inbound.ComposerActions -> onComposerActions?.invoke(frame.actions)

        is Inbound.TransformVariant ->
            onTransformVariant?.invoke(frame.reqId, frame.idx, frame.text, frame.error)

        is Inbound.TransformDone -> onTransformDone?.invoke(frame.reqId, frame.ok)

        is Inbound.ComposerDraft ->
            onComposerDraft?.invoke(
                frame.id,
                frame.text,
                frame.rev,
                frame.origin,
                false,
                frame.todo
            )

        is Inbound.Services ->
            onServices?.invoke(frame.project, frame.running, frame.services, frame.error)

        is Inbound.ServiceLogs ->
            onServiceLogs?.invoke(frame.project, frame.paneIndex, frame.text, frame.error)

        is Inbound.ActionBgOutput -> onActionBgOutput?.invoke(frame.runId, frame.snapshot)

        is Inbound.ActionPopup -> onActionPopup?.invoke(frame.reply)

        is Inbound.ActionBgStartFailed -> onActionBgStartFailed?.invoke(frame.runId, frame.error)

        is Inbound.BackgroundRuns -> onBackgroundRuns?.invoke(frame.project, frame.runs)

        is Inbound.HistoryQuery -> onHistoryQuery?.invoke(frame.items, frame.hasMore)

        is Inbound.HistorySaveDraft -> onHistorySaveDraft?.invoke(frame.ok)

        is Inbound.HistoryToggleFavorite ->
            onHistoryToggleFavorite?.invoke(frame.id, frame.favorite, frame.error)

        is Inbound.HistoryMutated -> onHistoryMutated?.invoke(frame.ok, frame.error)

        is Inbound.HistoryDeleted -> onHistoryDeleted?.invoke(frame.message, frame.error)

        is Inbound.HistoryRestored -> onHistoryRestored?.invoke(frame.error)

        is Inbound.HistoryFolders -> onHistoryFolders?.invoke(frame.folders)

        is Inbound.HistoryCreateFolder -> onHistoryCreateFolder?.invoke(frame.folder, frame.error)

        is Inbound.ListDirs -> onListDirs?.invoke(frame.listing, frame.error)

        is Inbound.MakeDir -> onMakeDir?.invoke(frame.listing, frame.error)

        is Inbound.ListSshHosts -> onListSshHosts?.invoke(frame.hosts, frame.error)

        is Inbound.CheckSshProject -> onCheckSshProject?.invoke(frame.reqId, frame.answer)

        is Inbound.Machines -> onMachines?.invoke(frame.machines)

        is Inbound.MachinePair -> onMachinePair?.invoke(frame.slug, frame.offer, frame.error)

        is Inbound.CreateProject -> onCreateProject?.invoke(frame.name, frame.error)

        is Inbound.CreateSshProject -> onCreateSshProject?.invoke(frame.name, frame.error)

        is Inbound.CloneProject -> onCloneProject?.invoke(frame.name, frame.error)

        else -> routeConfigAndNotes(frame)
    }
}

private fun LpmClientCallbacks.routeConfigAndNotes(frame: Inbound) {
    when (frame) {
        is Inbound.ReadConfig ->
            onReadConfig?.invoke(
                frame.project,
                frame.layer,
                frame.content,
                frame.available,
                frame.shared,
                frame.error
            )

        is Inbound.SaveConfig -> onSaveConfig?.invoke(
            frame.project,
            frame.layer,
            frame.name,
            frame.error
        )

        is Inbound.ServiceBody ->
            onServiceBody?.invoke(frame.project, frame.key, frame.body, frame.source, frame.error)

        is Inbound.ActionBody -> onActionBody?.invoke(
            frame.project,
            frame.key,
            frame.body,
            frame.section,
            frame.source,
            frame.error
        )

        is Inbound.SaveService -> onSaveService?.invoke(frame.project, frame.key, frame.error)

        is Inbound.DeleteService -> onDeleteService?.invoke(frame.project, frame.key, frame.error)

        is Inbound.SaveProfile -> onSaveProfile?.invoke(frame.project, frame.name, frame.error)

        is Inbound.DeleteProfile -> onDeleteProfile?.invoke(frame.project, frame.name, frame.error)

        is Inbound.SaveAction -> onSaveAction?.invoke(frame.project, frame.key, frame.error)

        is Inbound.DeleteAction -> onDeleteAction?.invoke(frame.project, frame.key, frame.error)

        is Inbound.Memory -> onMemory?.invoke(frame.project, frame.list, frame.error)

        is Inbound.MemorySession ->
            onMemorySession?.invoke(frame.project, frame.name, frame.session, frame.error)

        is Inbound.MemorySave -> onMemorySave?.invoke(frame.project, frame.name, frame.error)

        is Inbound.MemoryDelete -> onMemoryDelete?.invoke(frame.project, frame.name, frame.error)

        is Inbound.MemoryChanged -> onMemoryChanged?.invoke(frame.project)

        is Inbound.MemorySearch ->
            onMemorySearch?.invoke(frame.project, frame.query, frame.hits, frame.error)

        is LpmCommandsInbound -> onLpmCommands?.invoke(frame)

        is McpServersInbound -> onMcpServers?.invoke(frame)

        is TabShareInbound -> onTabShares?.invoke(frame)

        is PrReply, is PrWaitingReply -> onPrReview?.invoke(frame)

        is Inbound.NotesChats -> onNotesChats?.invoke(frame.project, frame.chats, frame.error)

        is Inbound.NotesCreateChat -> onNotesCreateChat?.invoke(
            frame.project,
            frame.chat,
            frame.error
        )

        is Inbound.NotesRenameChat ->
            onNotesRenameChat?.invoke(frame.project, frame.chatId, frame.error)

        is Inbound.NotesPinChat ->
            onNotesPinChat?.invoke(frame.project, frame.chatId, frame.pinned, frame.error)

        is Inbound.NotesDeleteChat ->
            onNotesDeleteChat?.invoke(frame.project, frame.chatId, frame.error)

        is Inbound.NotesMessages -> onNotesMessages?.invoke(
            frame.project,
            frame.chatId,
            frame.beforeId,
            frame.messages,
            frame.error
        )

        is Inbound.NotesAddMessage ->
            onNotesAddMessage?.invoke(frame.project, frame.chatId, frame.message, frame.error)

        is Inbound.NotesEditMessage -> onNotesEditMessage?.invoke(
            frame.project,
            frame.id,
            frame.error
        )

        is Inbound.NotesDeleteMessage ->
            onNotesDeleteMessage?.invoke(frame.project, frame.id, frame.error)

        is Inbound.NotesSearch ->
            onNotesSearch?.invoke(frame.project, frame.query, frame.hits, frame.error)

        is Inbound.NotesMentions -> onNotesMentions?.invoke(frame.reqId, frame.notes)

        is Inbound.NotesSearchOthers ->
            onNotesSearchOthers?.invoke(frame.project, frame.query, frame.hits)

        is Inbound.NotesAttachment ->
            onNotesAttachment?.invoke(frame.project, frame.hash, frame.data, frame.error)

        is SecretScanReply, is FilePartsReply, is BranchFilesReply, is BranchDiffsReply,
        is TurnFilesReply, is TurnDiffsReply, is PrDiscussionReply,
        is ReviewThreadsReply, is ReviewThreadChange, is RepoIssuesReply, is RepoIssueReply,
        is IssueStartReply, is CheckLogReply, is FileWriteReply ->
            onGitExtras?.invoke(frame)

        is EnvSecretReply -> onEnvSecret?.invoke(frame)

        is ConversationPush -> onConversation?.invoke(frame.update)

        is ConversationPageReply -> onConversationPage?.invoke(frame)

        is ConversationPinsReply -> onConversationPins?.invoke(frame)

        is AnswerVideosReply -> onAnswerVideos?.invoke(frame)

        is ConversationDetailReply -> onConversationDetail?.invoke(frame)

        is ConversationImageReply -> onConversationImage?.invoke(frame)

        is TalkPlanReply -> onTalkPlan?.invoke(frame)

        is TalkRunReply -> onTalkRun?.invoke(frame)

        is RunAfterList -> onRunAfter?.invoke(frame)

        is RunAfterOptionsReply -> onRunAfterOptions?.invoke(frame)

        is RunAfterArmReply -> onRunAfterArm?.invoke(frame)

        is TerminalRunFrame -> onTerminalRun?.invoke(frame)

        is TellWhenList -> onTellWhens?.invoke(frame)

        is TellWhenAnswer -> onTellWhen?.invoke(frame)

        is TellWhenDone -> onTellWhenDone?.invoke(frame)

        is TodoList -> onTodos?.invoke(frame)

        is TodoResultReply -> onTodoResult?.invoke(frame.result)

        is MergedCopiesReply -> onMergedCopies?.invoke(frame)

        is CopyWorkReply -> onCopyWork?.invoke(frame)

        is QueuedList -> {
            // A kept prompt that's refused stays kept, not put back in the field.
            onQueued?.invoke(if (frame.reqId == null) frame else frame.copy(refused = null))
            if (frame.reqId != null) onPromptAnswer?.invoke(frame)
        }

        // The connection frames, which LpmClient handled before routing.
        else -> Unit
    }
}
