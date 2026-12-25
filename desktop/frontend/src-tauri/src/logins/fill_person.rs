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
    SignInMyself,
    Gone,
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
}
