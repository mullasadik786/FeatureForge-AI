"""Core double-entry ledger engine for ledger-kit."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from decimal import Decimal
from typing import Dict, List


class LedgerError(Exception):
    """Base exception for ledger operations."""


class UnbalancedEntryError(LedgerError):
    """Raised when debits and credits do not balance."""


@dataclass(frozen=True)
class Posting:
    account: str
    amount: Decimal
    entry_type: str  # "debit" or "credit"

    def __post_init__(self) -> None:
        if not self.account or not self.account.strip():
            raise LedgerError("Account name must not be empty.")
        if self.entry_type not in ("debit", "credit"):
            raise LedgerError(f"Invalid entry_type: {self.entry_type}")
        if self.amount <= Decimal("0"):
            raise LedgerError("Posting amount must be positive.")


@dataclass
class JournalEntry:
    entry_id: str
    description: str
    postings: List[Posting]
    currency: str = "USD"
    created_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )


class Ledger:
    """In-memory double-entry accounting ledger."""

    def __init__(self, base_currency: str = "USD") -> None:
        self.base_currency = base_currency
        self._entries: List[JournalEntry] = []

    def record(self, entry: JournalEntry) -> JournalEntry:
        if not entry.postings:
            raise UnbalancedEntryError("Journal entry must contain postings.")
        if entry.currency != self.base_currency:
            raise LedgerError(
                f"Currency mismatch: expected {self.base_currency}, got {entry.currency}"
            )
        debits = sum(
            (p.amount for p in entry.postings if p.entry_type == "debit"),
            Decimal("0"),
        )
        credits = sum(
            (p.amount for p in entry.postings if p.entry_type == "credit"),
            Decimal("0"),
        )
        if debits != credits:
            raise UnbalancedEntryError(
                f"Entry {entry.entry_id} unbalanced: debits={debits}, credits={credits}"
            )
        self._entries.append(entry)
        return entry

    def balance_of(self, account: str) -> Decimal:
        total = Decimal("0")
        for entry in self._entries:
            for posting in entry.postings:
                if posting.account == account:
                    if posting.entry_type == "debit":
                        total += posting.amount
                    else:
                        total -= posting.amount
        return total

    def trial_balance(self) -> Dict[str, Decimal]:
        balances: Dict[str, Decimal] = {}
        for entry in self._entries:
            for posting in entry.postings:
                current = balances.get(posting.account, Decimal("0"))
                delta = posting.amount if posting.entry_type == "debit" else -posting.amount
                balances[posting.account] = current + delta
        return balances

    @property
    def entries(self) -> List[JournalEntry]:
        return list(self._entries)
