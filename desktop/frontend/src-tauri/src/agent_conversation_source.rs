//! Where a conversation is read from. Claude Code and Codex append to a file;
//! OpenCode changes the rows of a database. Whoever shows one reads either the
//! same way.
use crate::agent_conversation::{Item, Polled, Tail, Transcript};
use crate::agent_conversation_opencode_rows::Rows;
use crate::agent_conversation_turn::Context;
use crate::agent_session_titles::AgentProvider;
use std::io;

/// A conversation being read, kept current by `poll`, which costs next to
/// nothing while there's nothing new.
pub(crate) trait Source: Send {
    fn items(&self) -> &[Item];
    fn context(&self) -> Option<Context>;
    /// Whether the conversation goes back further than `items`.
    fn partial(&self) -> bool;
    fn poll(&mut self) -> Polled;
}

/// A transcript being read.
pub(crate) struct Reader {
    transcript: Transcript,
    source: Box<dyn Source>,
}

impl Reader {
    /// Holding at least `want` entries, or all there are.
    pub(crate) fn open(transcript: Transcript, want: usize) -> io::Result<Self> {
        let source: Box<dyn Source> = match transcript.provider {
            AgentProvider::Claude | AgentProvider::Codex => {
                Box::new(Tail::open(transcript.clone(), want)?)
            }
            AgentProvider::OpenCode => Box::new(Rows::open(&transcript.path, want)?),
        };
        Ok(Self { transcript, source })
    }

    pub(crate) fn open_whole(transcript: Transcript) -> io::Result<Self> {
        let source: Box<dyn Source> = match transcript.provider {
            AgentProvider::Claude | AgentProvider::Codex => {
                Box::new(Tail::open_whole(transcript.clone())?)
            }
            AgentProvider::OpenCode => Box::new(Rows::open_whole(&transcript.path)?),
        };
        Ok(Self { transcript, source })
    }

    pub(crate) fn items(&self) -> &[Item] {
        self.source.items()
    }

    pub(crate) fn transcript(&self) -> &Transcript {
        &self.transcript
    }

    pub(crate) fn context(&self) -> Option<Context> {
        self.source.context()
    }

    pub(crate) fn partial(&self) -> bool {
        self.source.partial()
    }

    pub(crate) fn poll(&mut self) -> Polled {
        self.source.poll()
    }
}
