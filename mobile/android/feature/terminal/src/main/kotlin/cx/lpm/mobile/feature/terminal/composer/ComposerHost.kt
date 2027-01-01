package cx.lpm.mobile.feature.terminal.composer

import android.content.ClipboardManager
import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.DuplicateRun
import cx.lpm.mobile.core.model.TerminalViewChoice
import cx.lpm.mobile.core.model.TerminalViewMode
import cx.lpm.mobile.core.navigation.PresentationScope
import cx.lpm.mobile.core.ui.dictation.DictationCancelButton
import cx.lpm.mobile.core.ui.dictation.DictationGhostMic
import cx.lpm.mobile.core.ui.dictation.DictationMicDisc
import cx.lpm.mobile.core.ui.dictation.DictationMicGap
import cx.lpm.mobile.core.ui.dictation.DictationStopButton
import cx.lpm.mobile.core.ui.dictation.DictationStrip
import cx.lpm.mobile.core.ui.dictation.rememberDictationStart
import cx.lpm.mobile.feature.terminal.conversation.ComposerContextRing
import cx.lpm.mobile.feature.terminal.conversation.ConversationTarget
import cx.lpm.mobile.feature.terminal.history.HistoryFilter
import cx.lpm.mobile.feature.terminal.history.HistorySheet
import cx.lpm.mobile.feature.terminal.keys.KeyBarEditorSheet
import cx.lpm.mobile.feature.terminal.keys.KeyBarViewModel

private const val MAX_PHOTOS = 10

/** What differs between a terminal's composer and a reply box. */
internal class ComposerMode(
    val look: ComposerLook,
    /** Where a sent message goes instead of the terminal. */
    val onSend: ((String) -> Unit)? = null,
    val onPreviewFile: ((String) -> Unit)? = null,
    val onHideTerminalKeyboard: () -> Unit = {},
    /** Stops the terminal's agent; set while it works, when Stop has a seat. */
    val onStop: (() -> Unit)? = null,
    /** Told to stop, and it hasn't yet. */
    val stopping: Boolean = false,
    /** The project's Commands screen, from the `/` menu's "Manage commands". */
    val onManageCommands: (() -> Unit)? = null,
    /** The command editor seeded with the field's text, from Send's "Save as command". */
    val onSaveAsCommand: ((String) -> Unit)? = null,
    /** An agent tab's Terminal and Chat, for the key bar to switch; null with only a terminal. */
    val view: TerminalViewChoice? = null,
    /** The key bar offers replies in the chat; off while the agent asks. */
    val replies: Boolean = true,
    val memorySheet: (
        @Composable (
            project: String,
            cli: String,
            onInvocation: (String) -> Unit,
            onDismiss: () -> Unit
        ) -> Unit
    )? = null,
    /** The project's to-dos, over the screen. */
    val todosSheet: (@Composable (onDismiss: () -> Unit) -> Unit)? = null,
    val duplicateSheet: (
        @Composable (
            run: DuplicateRun,
            onDuplicated: (body: String) -> Unit,
            onDismiss: () -> Unit
        ) -> Unit
    )? = null
)

/** A composer with its pickers, sheets and alerts. */
@Composable
internal fun ComposerHost(
    target: ComposerTarget,
    mode: ComposerMode,
    modifier: Modifier = Modifier,
    viewModel: ComposerViewModel = hiltViewModel<ComposerViewModel, ComposerViewModel.Factory>(
        key = "composer:${target.termId}",
        creationCallback = { it.create(target) }
    ),
    keyBarViewModel: KeyBarViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val resending by viewModel.resending.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val haptics = LocalHapticFeedback.current
    val keyboard = LocalSoftwareKeyboardController.current
    val focusManager = LocalFocusManager.current
    val focusRequester = remember { FocusRequester() }
    var showHistory by rememberSaveable { mutableStateOf(false) }
    var historyStart by remember { mutableStateOf<HistoryFilter>(HistoryFilter.All) }
    var showActions by rememberSaveable { mutableStateOf(false) }
    var showMemory by rememberSaveable { mutableStateOf(false) }
    var showTodos by rememberSaveable { mutableStateOf(false) }
    var editingKeys by rememberSaveable { mutableStateOf(false) }
    val keyBar by keyBarViewModel.uiState.collectAsStateWithLifecycle()
    var duplicates by remember { mutableStateOf<FirstCopy?>(null) }
    var focusField by remember { mutableStateOf(false) }
    var full by rememberSaveable { mutableStateOf(false) }
    BackHandler(enabled = full) { full = false }
    LaunchedEffect(Unit) { viewModel.onAppear() }
    val inChat = mode.onSend == null && mode.view?.mode == TerminalViewMode.Conversation
    DisposableEffect(viewModel, inChat) {
        viewModel.chatShown(inChat)
        onDispose { viewModel.chatShown(false) }
    }
    DisposableEffect(viewModel) {
        viewModel.composerShown(true)
        onDispose {
            viewModel.leaveDictation()
            viewModel.composerShown(false)
        }
    }
    val dictate = rememberDictationStart(
        needsMicrophone = viewModel.needsMicrophone,
        onStart = viewModel::startDictation,
        onRefuse = viewModel::refuseDictation
    )
    // What's drawn on the composer's field: a live Send's colors, and "+"'s color.
    val liveGround = if (state.terminalTools) LpmTheme.colors.label else LpmTheme.colors.tint
    val liveGlyph = if (state.terminalTools) LpmTheme.colors.systemBackground else Color.White
    val controlColor = LpmTheme.colors.label
    val focusAsked = state.composer.focusAsked
    val focusAskedBefore = remember { focusAsked }
    LaunchedEffect(focusAsked) { if (focusAsked != focusAskedBefore) focusField = true }
    LaunchedEffect(focusField, showHistory, showMemory) {
        if (focusField && !showHistory && !showMemory) {
            focusRequester.requestFocus()
            focusField = false
        }
    }

    val photos =
        rememberLauncherForActivityResult(
            ActivityResultContracts.PickMultipleVisualMedia(MAX_PHOTOS)
        ) { uris ->
            if (uris.isNotEmpty()) viewModel.addPicked(uris.map { PickedUri(it.toString()) })
        }
    val documents =
        rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
            viewModel.addFiles(uris.map { PickedUri(it.toString()) })
        }
    val camera = rememberCameraCapture(onPhoto = viewModel::addImage)
    val hideKeyboard = {
        keyboard?.hide()
        focusManager.clearFocus()
        mode.onHideTerminalKeyboard()
    }
    val send = {
        if (viewModel.send(
                mode.onSend
            )
        ) {
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            full = false
        }
    }
    val sendStaying = {
        if (viewModel.sendWithoutScrolling()) {
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            full = false
        }
    }
    val sendWhenDone = {
        if (viewModel.sendWhenDone()) {
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            full = false
        }
    }
    val sendVideo = { subject: VideoSubject ->
        if (viewModel.sendVideo(subject, mode.onSend)) {
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            full = false
        }
    }

    val stopBeside = mode.onStop != null && state.stopBesideSend(mode.look.enabled)
    val choosing = state.askChoice != null && state.ask == null
    // The page would hide the ways to send it.
    LaunchedEffect(choosing) { if (choosing) full = false }
    Box(
        modifier.escapePutsAnswerAway(
            state.ask != null || choosing,
            if (choosing) viewModel::cancelAskChoice else viewModel::cancelAsk
        )
    ) {
        TerminalComposer(
            stopBeside = stopBeside,
            full = full,
            onToggleFull = { full = !full },
            view = mode.view,
            gauge = mode.view?.let {
                { ringOnly ->
                    ComposerContextRing(
                        ConversationTarget(target.termId, target.project, target.session),
                        ringOnly
                    )
                }
            },
            state = state,
            input = viewModel.input,
            look = mode.look,
            focusRequester = focusRequester,
            callbacks = ComposerCallbacks(
                onFocusChanged = viewModel::setFocused,
                onSend = send,
                onHideKeyboard = hideKeyboard,
                onKey = viewModel::key,
                onSwitchTab = viewModel::switchTab,
                onCloseTab = viewModel::closeTab,
                onRetryUpload = viewModel::retryUpload,
                onRemoveAttachment = viewModel::removeAttachment,
                onCancelRewrite = viewModel::cancelRewrite,
                onPickSlash = {
                    viewModel.pickSlash(it)
                    focusField = true
                },
                mentions = MentionActions(
                    pickPath = {
                        viewModel.pickPath(it)
                        focusField = true
                    },
                    pickBranch = {
                        viewModel.pickBranch(it)
                        focusField = true
                    },
                    pickPlace = {
                        viewModel.pickPlace(it)
                        focusField = true
                    },
                    pickAgent = {
                        viewModel.pickAgent(it)
                        focusField = true
                    },
                    pickIssue = {
                        viewModel.pickIssue(it)
                        focusField = true
                    },
                    pickNote = {
                        viewModel.pickNote(it)
                        focusField = true
                    },
                    previewFile = mode.onPreviewFile,
                    pickTerminalOutput = {
                        viewModel.pickTerminalOutput()
                        focusField = true
                    },
                    pickServiceLog = viewModel::pickServiceLog
                ),
                onManageCommands = mode.onManageCommands,
                onAnswerOff = viewModel::answerOff,
                onEditWaiting = viewModel::editWaiting,
                onRetryWaiting = viewModel::retryWaiting,
                queued = QueuedPromptActions(
                    onEdit = viewModel::editQueued,
                    onRemove = viewModel::removeQueued,
                    onSendNow = viewModel::sendQueuedNow,
                    onResume = viewModel::resumeQueue
                ),
                onReply = { text: String ->
                    if (viewModel.sendReply(text)) {
                        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    }
                }.takeIf { mode.replies && !state.asksBeforeStart },
                onApproveAsk = {
                    if (viewModel.answerAsk(approve = true)) {
                        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                        full = false
                    }
                },
                onCancelAsk = viewModel::cancelAsk,
                onSendWithAnswer = { answer ->
                    if (viewModel.sendWithAnswer(answer)) {
                        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    }
                },
                onCancelAskChoice = viewModel::cancelAskChoice,
                onBackToMain = viewModel::backToMain,
                onCancelEdit = viewModel::cancelEdit,
                keyBar = KeyBarControls(
                    setup = keyBar,
                    sendsNow = state.sendsNow,
                    ctrlHeld = state.ctrlHeld,
                    onCtrl = viewModel::toggleCtrl,
                    onCommand = viewModel::runCommand,
                    onEditKeys = { editingKeys = true }
                )
            ),
            dictationStrip = { stripModifier ->
                DictationStrip(
                    state = state.dictation,
                    owner = state.dictationOwner,
                    meter = viewModel.dictationMeter,
                    ink = controlColor,
                    onRetry = dictate,
                    onResend = viewModel::resendDictation,
                    modifier = stripModifier
                )
            },
            plusMenu = {
                if (state.stripShown) {
                    DictationCancelButton(
                        state = state.dictation,
                        active = state.takeActive,
                        color = controlColor,
                        onClick = viewModel::cancelDictation
                    )
                } else {
                    ComposerPlusMenu(
                        actions = PlusMenuActions(
                            onRewrite = { showActions = true },
                            onPhotoLibrary = {
                                photos.launch(
                                    PickVisualMediaRequest(
                                        ActivityResultContracts.PickVisualMedia.ImageAndVideo
                                    )
                                )
                            },
                            onTakePhoto = camera,
                            onChooseFiles = { documents.launch(arrayOf("*/*")) },
                            onPasteImage = {
                                context.clipboardImage()?.let { viewModel.addImage(PickedUri(it)) }
                            },
                            onMemory = if (state.memoryAvailable && mode.memorySheet != null) {
                                { showMemory = true }
                            } else {
                                null
                            },
                            onSaveAsCommand = mode.onSaveAsCommand?.takeIf {
                                state.lpmCommands
                            }?.let { save ->
                                { save(viewModel.draftText) }
                            },
                            onNewPrompt = viewModel::newTab,
                            onHistory = {
                                historyStart = HistoryFilter.All
                                showHistory = true
                            },
                            onToggleAnswer = viewModel::toggleAnswer
                        ),
                        canRewrite = state.canRewrite,
                        enabled = mode.look.enabled && !state.composer.transforming,
                        hasText = state.composer.text.isNotBlank(),
                        hasClipboardImage = context::clipboardHasImage,
                        answer = state.answer
                    )
                }
            },
            sendButton = {
                when {
                    state.takeActive -> DictationStopButton(
                        transcribing = state.dictation.isTranscribing,
                        glyph = liveGlyph,
                        onStop = viewModel::stopDictation
                    )

                    mode.onStop != null && state.stopInSendSeat(mode.look.enabled) ->
                        ComposerStopButton(onStop = mode.onStop, stopping = mode.stopping)

                    state.micInSendSeat(mode.look.enabled) -> DictationMicDisc(
                        ground = liveGround,
                        glyph = liveGlyph,
                        onClick = dictate
                    )

                    else -> Row(horizontalArrangement = Arrangement.spacedBy(DictationMicGap)) {
                        if (state.micBesideSend(mode.look.enabled)) {
                            DictationGhostMic(
                                color = controlColor,
                                onClick = dictate,
                                enabled = !state.composer.transforming
                            )
                        }
                        if (mode.onStop != null && stopBeside) {
                            ComposerStopButton(
                                onStop = mode.onStop,
                                stopping = mode.stopping,
                                beside = true
                            )
                        }
                        ComposerSendButton(
                            canSend = mode.look.enabled && state.canSend,
                            menuUseful = mode.look.enabled && state.sendMenuUseful,
                            onSend = send,
                            onSaveDraft = viewModel::saveDraft,
                            onTerminal = state.terminalTools,
                            answer = state.answerKind,
                            videoSubjects = state.videoSubjects.takeIf { state.videoIdle },
                            onVideo = sendVideo,
                            onStay = sendStaying.takeIf {
                                inChat && state.ask == null && state.composer.editing == null
                            },
                            onQueue = sendWhenDone.takeIf {
                                mode.onSend == null && state.queue.canQueue &&
                                    state.ask == null && state.composer.editing == null
                            },
                            // A video or an image is made once, by this tab's agent: it
                            // isn't run in copies.
                            onRunInDuplicates = if (state.terminalTools &&
                                state.answerKind == null &&
                                state.ask == null &&
                                mode.duplicateSheet != null
                            ) {
                                { total -> duplicates = viewModel.firstCopy(total) }
                            } else {
                                null
                            }
                        )
                    }
                }
            }
        )
        ComposerNotices(
            state = state,
            actions = ComposerNoticeActions(
                onDismissWarning = viewModel::dismissWarning,
                onDismissCommandNotice = viewModel::dismissCommandNotice,
                onDismissIssueError = viewModel::dismissIssueError,
                onDismissQueueError = viewModel::dismissQueueError,
                onDismissRewriteError = viewModel::dismissRewriteError,
                onDismissUploadError = viewModel::dismissUploadError,
                onDismissRestore = viewModel::dismissRestore,
                onDismissSlowLink = viewModel::dismissSlowLink,
                onDismissAskProblem = viewModel::dismissAskProblem,
                onDismissStayed = viewModel::dismissStayed,
                onOpenDrafts = {
                    historyStart = HistoryFilter.Drafts
                    showHistory = true
                },
                onRestore = { viewModel.restore(it) },
                onForgetClosed = { viewModel.forgetClosed() },
                onReopenClosed = { viewModel.reopenPrompt() },
                onDismissTodo = { viewModel.dismissTodoNotice() },
                onOpenTodos = { showTodos = true }.takeIf { mode.todosSheet != null }
            ),
            modifier = Modifier.align(Alignment.TopCenter)
        )
        ComposerResendShown(
            state = resending,
            actions = ComposerResendActions(
                onRewind = viewModel::resendRewinding,
                onDismissAsk = viewModel::dismissResendAsk,
                onDismissFailure = viewModel::dismissResendFailure,
                onSent = {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    full = false
                }
            ),
            modifier = Modifier.align(Alignment.TopCenter)
        )
    }

    if (showHistory) {
        PresentationScope {
            HistorySheet(
                session = target.session,
                project = target.project,
                initialFilter = historyStart,
                onLoad = { text, draft ->
                    viewModel.loadFromHistory(text, draft)
                    focusField = true
                },
                onSendNow = { text, draft -> viewModel.sendRaw(text, draft, mode.onSend) },
                onDismiss = { showHistory = false }
            )
        }
    }
    if (showActions) {
        ComposerActionsSheet(
            actions = state.composerActions,
            variants = state::variants,
            onVariantsChange = viewModel::setVariants,
            onRun = viewModel::startRewrite,
            onDismiss = { showActions = false }
        )
    }
    if (state.composer.showVariants) {
        ComposerVariantsSheet(
            variants = state.composer.variants,
            generating = state.composer.transforming,
            onUse = viewModel::applyVariant,
            onCancel = viewModel::cancelRewrite,
            onDismiss = viewModel::variantsDismissed
        )
    }
    if (editingKeys) {
        KeyBarEditorSheet(onDismiss = { editingKeys = false })
    }
    val memory = mode.memorySheet
    if (showMemory && memory != null) {
        memory(
            target.project,
            state.terminalCli,
            {
                viewModel.insertInvocation(it)
                focusField = true
            },
            { showMemory = false }
        )
    }
    if (showTodos) mode.todosSheet?.invoke { showTodos = false }
    val duplicateSheet = mode.duplicateSheet
    duplicates?.let { first ->
        if (duplicateSheet != null) {
            duplicateSheet(
                first.run,
                { viewModel.sendFirstCopy(first, it) },
                { duplicates = null }
            )
        }
    }
}

private fun Context.clipboardHasImage(): Boolean = getSystemService(
    ClipboardManager::class.java
)?.primaryClipDescription?.hasMimeType("image/*") ==
    true

private fun Context.clipboardImage(): String? {
    if (!clipboardHasImage()) return null
    return getSystemService(
        ClipboardManager::class.java
    )?.primaryClip?.getItemAt(0)?.uri?.toString()
}
