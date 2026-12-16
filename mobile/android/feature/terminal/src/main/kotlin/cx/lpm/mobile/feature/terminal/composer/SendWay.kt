package cx.lpm.mobile.feature.terminal.composer

/**
 * How a prompt goes out: now, now with the chat left where it's being read, or once the
 * agent at work is done.
 */
internal enum class SendWay { Now, Staying, WhenDone }
