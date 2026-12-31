// What lpm needs from the person while it types a login in, and how a sign-in
// can end short of one.
use zeroize::Zeroizing;

/// The person's answer when the site asks for a code lpm can't make.
pub enum CodeAnswer {
    Code(Zeroizing<String>),
    SignInMyself,
    Gone,
    /// The site refused the last one, and there's no other to give it.
    NoOther,
}

pub enum Failure {
    /// Why lpm couldn't, in words for the card.
    Reason(String),
    /// Its 1Password item isn't to be had right now, in a whole sentence.
    Vault(String),
    /// This site didn't take the saved password.
    WrongPassword(String),
    /// This site turns the agent browser away, whatever lpm types there.
    TurnedAway(String),
    SignInMyself,
    Gone,
}

impl Failure {
    /// Why lpm couldn't, None when the person ended it.
    pub fn why(self) -> Option<String> {
        Some(match self {
            Failure::Reason(why) | Failure::Vault(why) => why,
            Failure::WrongPassword(_) => {
                "the site didn't take the password; it may have changed".into()
            }
            Failure::TurnedAway(site) => format!(
                "{site} turns away automated browsers like the agent browser. Switch the project \
                 to My Chrome to sign in with your own Chrome"
            ),
            Failure::SignInMyself | Failure::Gone => return None,
        })
    }
}

pub trait Person {
    /// A code `site` asks for that lpm can't make, after `refused` it didn't
    /// take.
    fn code(&mut self, site: &str, refused: usize) -> CodeAnswer;
    /// The site waits for them to approve the sign-in: a prompt on their
    /// phone, a security key. Err hands the sign-in to them, or stops it.
    fn approve(&mut self) -> Result<(), Failure>;
    /// Asked while lpm waits on that approval: Err once they've stopped it.
    fn still_waiting(&mut self) -> Result<(), Failure>;
    /// What lpm does next can sign agents in, so it's too late to cancel from
    /// here on: Err when they cancelled first.
    fn commit(&mut self) -> Result<(), Failure> {
        Ok(())
    }
    /// They picked another account than the one the browser may still be signed
    /// in with.
    fn another_account(&self) -> bool {
        false
    }
}
