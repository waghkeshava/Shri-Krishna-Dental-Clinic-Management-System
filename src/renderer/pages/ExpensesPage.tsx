import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Receipt, Search, Wallet } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  Expense,
  ExpenseCategory,
  ExpenseInput,
  getLocalTodayISO,
  PAYMENT_MODES,
} from '@shared/types';
import { ClinicSettings } from '@shared/types';
import { Modal } from '../components/Modal';
import { StatCard } from '../components/StatCard';
import { formatDate, formatMoney, rupeesToPaise } from '../utils/format';
import { useToast } from '../components/Toast';

const createEmptyExpense = (): ExpenseInput => ({
  category: 'Maintenance',
  description: '',
  payee: '',
  expenseDate: getLocalTodayISO(),
  amountPaise: 0,
  paymentMode: 'Cash',
  referenceNumber: '',
  notes: '',
});

interface ExpensesPageProps {
  settings: ClinicSettings | null;
}

export const ExpensesPage: React.FC<ExpensesPageProps> = ({ settings }) => {
  const toast = useToast();
  const today = getLocalTodayISO();
  const [startDate, setStartDate] = useState(`${today.slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState(today);
  const [category, setCategory] = useState<ExpenseCategory | 'All'>('All');
  const [search, setSearch] = useState('');
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [form, setForm] = useState<ExpenseInput>(createEmptyExpense);
  const [amountRupees, setAmountRupees] = useState('');
  const [saving, setSaving] = useState(false);

  const loadExpenses = useCallback(async () => {
    try {
      const entries = await window.clinicApi.expenses.list({
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        category,
        search: search || undefined,
      });
      setExpenses(entries);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load expenses.');
    }
  }, [startDate, endDate, category, search, toast]);

  useEffect(() => {
    const timer = window.setTimeout(loadExpenses, 120);
    return () => window.clearTimeout(timer);
  }, [loadExpenses]);

  const totalPaise = useMemo(
    () => expenses.reduce((sum, expense) => sum + expense.amountPaise, 0),
    [expenses]
  );
  const staffTotalPaise = useMemo(
    () =>
      expenses
        .filter((expense) => expense.category === 'Assistant Wages' || expense.category === 'Sweeper Wages')
        .reduce((sum, expense) => sum + expense.amountPaise, 0),
    [expenses]
  );
  const categoryRequiresPayee =
    form.category === 'Assistant Wages' || form.category === 'Sweeper Wages';

  const openNewExpense = () => {
    setEditingExpense(null);
    setForm(createEmptyExpense());
    setAmountRupees('');
    setModalOpen(true);
  };

  const openEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setForm({
      category: expense.category,
      description: expense.description,
      payee: expense.payee,
      expenseDate: expense.expenseDate,
      amountPaise: expense.amountPaise,
      paymentMode: expense.paymentMode,
      referenceNumber: expense.referenceNumber,
      notes: expense.notes,
    });
    setAmountRupees((expense.amountPaise / 100).toFixed(2));
    setModalOpen(true);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const input = { ...form, amountPaise: rupeesToPaise(amountRupees) };
      if (editingExpense) {
        await window.clinicApi.expenses.update(editingExpense.id, input);
        toast.success('Expense updated.');
      } else {
        await window.clinicApi.expenses.create(input);
        toast.success('Expense recorded.');
      }
      setModalOpen(false);
      setEditingExpense(null);
      await loadExpenses();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save expense.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Clinic Expenses</h2>
          <p className="text-sm text-slate-500 mt-1">
            Track maintenance, materials, tools, and assistant or sweeper payments.
          </p>
        </div>
        <button
          onClick={openNewExpense}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold shadow-sm hover:bg-teal-700"
        >
          <Plus className="h-4 w-4" /> Add Expense
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <StatCard
          title="Expenses in Filtered Results"
          value={formatMoney(totalPaise, settings)}
          subtitle={`${expenses.length} record(s)`}
          icon={Wallet}
          tone="rose"
        />
        <StatCard
          title="Staff Payments in Filtered Results"
          value={formatMoney(staffTotalPaise, settings)}
          subtitle="Assistant and sweeper wages"
          icon={Receipt}
          tone="amber"
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search description, payee, reference..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-teal-500"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-[11px] font-semibold text-slate-500">
            From Date
            <input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="mt-1 w-full px-2.5 py-1.5 text-sm font-normal text-slate-800 border border-slate-200 rounded-xl"
            />
          </label>
          <label className="text-[11px] font-semibold text-slate-500">
            To Date
            <input
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              className="mt-1 w-full px-2.5 py-1.5 text-sm font-normal text-slate-800 border border-slate-200 rounded-xl"
            />
          </label>
          <label className="text-[11px] font-semibold text-slate-500">
            Expense Category
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as ExpenseCategory | 'All')}
              className="mt-1 w-full px-2.5 py-1.5 text-sm font-normal text-slate-800 border border-slate-200 rounded-xl bg-white"
            >
              <option value="All">All categories</option>
              {EXPENSE_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/60 text-xs font-bold uppercase tracking-wider text-slate-600">
          Expense Ledger ({expenses.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider">
                <th className="text-left px-4 py-3 font-semibold">Date / ID</th>
                <th className="text-left px-4 py-3 font-semibold">Category</th>
                <th className="text-left px-4 py-3 font-semibold">Description</th>
                <th className="text-left px-4 py-3 font-semibold">Paid To</th>
                <th className="text-left px-4 py-3 font-semibold">Mode</th>
                <th className="text-right px-4 py-3 font-semibold">Amount</th>
                <th className="text-right px-4 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No expenses found for the selected filters.
                  </td>
                </tr>
              ) : (
                expenses.map((expense) => (
                  <tr key={expense.id} className="hover:bg-teal-50/30">
                    <td className="px-4 py-3">
                      <div className="text-xs text-slate-600">{formatDate(expense.expenseDate, settings)}</div>
                      <div className="font-mono text-[11px] text-slate-400">{expense.expenseCode}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex px-2 py-1 rounded-lg bg-amber-50 text-amber-800 text-xs font-semibold">
                        {expense.category}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{expense.description}</div>
                      {expense.notes && <div className="text-xs text-slate-500 mt-0.5">{expense.notes}</div>}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{expense.payee || '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{expense.paymentMode}</td>
                    <td className="px-4 py-3 text-right font-bold text-rose-700">
                      {formatMoney(expense.amountPaise, settings)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openEditExpense(expense)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
                        aria-label={`Edit ${expense.expenseCode}`}
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        title={editingExpense ? 'Edit Expense' : 'Add Clinic Expense'}
        subtitle="Record a payment made by the clinic."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-semibold text-slate-600">
              Expense Date
              <input
                type="date"
                required
                value={form.expenseDate}
                onChange={(event) => setForm((current) => ({ ...current, expenseDate: event.target.value }))}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Category
              <select
                value={form.category}
                onChange={(event) =>
                  setForm((current) => ({ ...current, category: event.target.value as ExpenseCategory }))
                }
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
              >
                {EXPENSE_CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-xs font-semibold text-slate-600">
            Item / Reason
            <input
              type="text"
              required
              maxLength={240}
              value={form.description}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              placeholder="e.g. AC repair, gloves, dental tools"
              className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-semibold text-slate-600">
              Paid To {categoryRequiresPayee ? '(required)' : '(optional)'}
              <input
                type="text"
                required={categoryRequiresPayee}
                maxLength={160}
                value={form.payee || ''}
                onChange={(event) => setForm((current) => ({ ...current, payee: event.target.value }))}
                placeholder="Vendor or staff member name"
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Amount ({settings?.currencySymbol || '₹'})
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amountRupees}
                onChange={(event) => setAmountRupees(event.target.value)}
                placeholder="0.00"
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-semibold text-slate-600">
              Payment Mode
              <select
                value={form.paymentMode}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    paymentMode: event.target.value as ExpenseInput['paymentMode'],
                  }))
                }
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
              >
                {PAYMENT_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Reference Number (optional)
              <input
                type="text"
                maxLength={120}
                value={form.referenceNumber || ''}
                onChange={(event) => setForm((current) => ({ ...current, referenceNumber: event.target.value }))}
                className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </label>
          </div>
          <label className="block text-xs font-semibold text-slate-600">
            Notes (optional)
            <textarea
              rows={2}
              maxLength={1000}
              value={form.notes || ''}
              onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
              className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-xl text-sm resize-y"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingExpense ? 'Save Changes' : 'Record Expense'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
