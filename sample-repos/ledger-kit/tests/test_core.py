import unittest
from decimal import Decimal

from ledger_kit import (
    JournalEntry,
    Ledger,
    LedgerError,
    Posting,
    UnbalancedEntryError,
    reconcile_invoice,
    summarize_totals,
)


class TestLedgerCore(unittest.TestCase):
    def test_balanced_entry_updates_balances(self) -> None:
        ledger = Ledger(base_currency="USD")
        entry = JournalEntry(
            entry_id="JE-001",
            description="Initial funding",
            postings=[
                Posting(account="assets:cash", amount=Decimal("500.00"), entry_type="debit"),
                Posting(account="equity:owner", amount=Decimal("500.00"), entry_type="credit"),
            ],
        )
        ledger.record(entry)
        self.assertEqual(ledger.balance_of("assets:cash"), Decimal("500.00"))
        self.assertEqual(ledger.balance_of("equity:owner"), Decimal("-500.00"))

    def test_unbalanced_entry_raises(self) -> None:
        ledger = Ledger()
        entry = JournalEntry(
            entry_id="JE-002",
            description="Broken entry",
            postings=[
                Posting(account="assets:cash", amount=Decimal("100.00"), entry_type="debit"),
                Posting(account="equity:owner", amount=Decimal("90.00"), entry_type="credit"),
            ],
        )
        with self.assertRaises(UnbalancedEntryError):
            ledger.record(entry)

    def test_currency_mismatch_raises(self) -> None:
        ledger = Ledger(base_currency="USD")
        entry = JournalEntry(
            entry_id="JE-003",
            description="Euro entry",
            currency="EUR",
            postings=[
                Posting(account="assets:cash", amount=Decimal("50.00"), entry_type="debit"),
                Posting(account="revenue:sales", amount=Decimal("50.00"), entry_type="credit"),
            ],
        )
        with self.assertRaises(LedgerError):
            ledger.record(entry)

    def test_reconcile_invoice_and_trial_balance(self) -> None:
        ledger = Ledger()
        reconcile_invoice(
            ledger,
            invoice_id="1001",
            receivable_account="assets:ar",
            revenue_account="revenue:consulting",
            amount=Decimal("250.00"),
        )
        trial = ledger.trial_balance()
        self.assertEqual(sum(trial.values()), Decimal("0"))
        total, count = summarize_totals([Decimal("10.00"), Decimal("15.50")])
        self.assertEqual(total, Decimal("25.50"))
        self.assertEqual(count, 2)


if __name__ == "__main__":
    unittest.main()
