use soroban_sdk::{
    auth::InvokerContractAuthEntry, contracterror, contracttype, Address, Bytes, BytesN, Map,
    String, Symbol, Val, Vec,
};

/// Why the wallet said no. Every one of these undoes the whole transaction.
/// Numbers start at 701 because an app's own error passes through unchanged, and coins use 1 to 13.
#[contracterror]
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum No {
    NotSetUp = 701,
    TooLate = 702,
    TooLong = 703,
    DifferentEnding = 704,
    UnknownApp = 705,
    NotAllowedThere = 706,
    CodeChanged = 707,
    ControllerChanged = 708,
    BadEnding = 709,
    CannotRead = 710,
    OnlyEndings = 711,
    BadPasskeyAnswer = 712,
    WrongSite = 713,
    BadChange = 714,
    BadName = 715,
    NameTaken = 716,
    MustWait = 717,
    NothingWaiting = 718,
    TooMuchOut = 719,
    OldRules = 720,
    AlreadyPaid = 721,
    /// A wallet with two owners was answered by only one of them, or by the same one twice.
    NeedBoth = 722,
}

/// One call the wallet will make, and the nested calls it permits underneath.
#[contracttype]
#[derive(Clone)]
pub struct Step {
    pub to: Address,
    pub f: Symbol,
    pub args: Vec<Val>,
    pub may: Vec<InvokerContractAuthEntry>,
}

/// `who` must receive at least `amount` of `coin`.
#[contracttype]
#[derive(Clone)]
pub struct Get {
    pub coin: Address,
    pub who: Address,
    pub amount: i128,
}

/// Two limits for one coin. With only `least`, money that lands after the yes could be taken.
#[contracttype]
#[derive(Clone)]
pub struct Keep {
    pub least: i128,
    pub most_out: i128,
}

/// The lowest a saving may end at, or the highest a debt may end at, inside one app,
/// and the most it may change by.
#[contracttype]
#[derive(Clone)]
pub struct Line {
    pub app: Address,
    pub id: u32,
    pub debt: bool,
    pub amount: i128,
    pub by: i128,
}

/// What the owner approves. Anything not mentioned must not get worse.
#[contracttype]
#[derive(Clone)]
pub struct End {
    /// A fresh random payment number. The same one is never paid twice.
    pub id: BytesN<32>,
    /// The rules number the owner approved under. See `Wallet::rules`.
    pub rules: u32,
    pub coins: Map<Address, Keep>,
    pub gets: Vec<Get>,
    pub lines: Vec<Line>,
    pub until: u64,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Reader {
    pub at: Address,
    pub code: Bytes,
}

/// What the wallet remembers about an app it was introduced to.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct App {
    pub can: Vec<Symbol>,
    pub coin: bool,
    pub decimals: u32,
    pub code: Bytes,
    /// Empty, or the one contract that reads the owner's savings there.
    /// (The SDK cannot store an `Option` of a custom type.)
    pub reader: Vec<Reader>,
}

/// An app as the owner proposes it. The wallet reads the code fingerprints itself.
#[contracttype]
#[derive(Clone)]
pub struct NewApp {
    pub at: Address,
    pub name: String,
    pub can: Vec<Symbol>,
    pub coin: bool,
    pub decimals: u32,
    pub reader: Option<Address>,
}

#[contracttype]
#[derive(Clone)]
pub struct NewName {
    pub who: Address,
    pub name: String,
}

#[contracttype]
#[derive(Clone)]
pub enum Change {
    AddApp(NewApp),
    RemoveApp(Address),
    AddName(NewName),
    RemoveName(Address),
}

/// A change that is still waiting. For a new app, `app` holds what the wallet saw
/// when it was proposed.
#[contracttype]
#[derive(Clone)]
pub struct Waiting {
    pub change: Change,
    pub app: Vec<App>,
    pub ready: u64,
}

#[contracttype]
#[derive(Clone)]
pub struct Recovery {
    /// The owner's key that is replaced. With two owners, the other key stays.
    pub lost: BytesN<65>,
    pub key: BytesN<65>,
    pub ready: u64,
}

/// What a phone's passkey gives back.
#[contracttype]
#[derive(Clone)]
pub struct Passkey {
    pub authenticator_data: Bytes,
    pub client_data: Bytes,
    pub signature: BytesN<64>,
    /// Given by the second owner, and not by the first.
    pub partner: bool,
}

#[contracttype]
#[derive(Clone)]
pub struct Setup {
    pub site: BytesN<32>,
    pub origin: Bytes,
    pub recovery: Address,
    pub change_wait: u64,
    pub recovery_wait: u64,
}

#[contracttype]
pub enum Key {
    Owner,
    /// The second owner of a shared wallet, if there is one.
    Partner,
    Setup,
    App(Address),
    Name(Address),
    /// A name in lower case, so that two addresses can never share one.
    Taken(Bytes),
    /// Goes up whenever the owner's key, an app or a name changes.
    Rules,
    /// A payment number that has been used.
    Paid(BytesN<32>),
    Changes,
    NextChange,
    Recovery,
}
