"""Invoice reconciliation helpers for ledger-kit."""

from decimal import Decimal
from typing import Iterable, Tuple

from ledger_kit.core import JournalEntry, Ledger, Posting


def reconcile_invoice(
    ledger: Ledger,
    invoice_id: str,
    receivable_account: str,
    revenue_account: str,
    amount: Decimal,
) -> JournalEntry:
    """Record a balanced receivable/revenue journal entry for an invoice."""
    entry = JournalEntry(
        entry_id=f"INV-{invoice_id}",
        description=f"Invoice reconciliation for {invoice_id}",
        currency=ledger.base_currency,
        postings=[
            Posting(account=receivable_account, amount=amount, entry_type="debit"),
            Posting(account=revenue_account, amount=amount, entry_type="credit"),
        ],
    )
    return ledger.record(entry)


def summarize_totals(amounts: Iterable[Decimal]) -> Tuple[Decimal, int]:
    """Return total decimal sum and item count."""
    items = list(amounts)
    return sum(items, Decimal("0")), len(items)
