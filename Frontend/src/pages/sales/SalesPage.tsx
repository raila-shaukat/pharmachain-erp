import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Minus, Plus, Printer, Search, ShoppingCart, Trash2, Undo2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { Pagination } from '../../components/common/Pagination';
import { StatusAlert } from '../../components/common/StatusAlert';
import { useAuth } from '../../context/AuthContext';
import { extractApiError } from '../../services/api';
import { pharmacyService } from '../../services/pharmacyService';
import type { Customer, Medicine, SaleRecord, StockItem } from '../../types/api';
import { formatCurrency, formatDateTime, formatNumber } from '../../utils/formatters';

interface CartLine {
  medicine: Medicine;
  quantity: number;
  availableStock: number;
}

interface CompletedInvoice {
  saleId: number;
  dateIso: string;
  customerName: string;
  cashierName: string;
  branchLabel: string;
  items: Array<{
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  totalAmount: number;
}

const PAGE_SIZE = 10;

export const SalesPage: React.FC = () => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const [tab, setTab] = useState<'pos' | 'history'>(isSuperAdmin ? 'history' : 'pos');
  const canVoid = user?.role === 'SUPER_ADMIN' || user?.role === 'BRANCH_ADMIN';
  const [voiding, setVoiding] = useState<SaleRecord | null>(null);
  const [voidBusy, setVoidBusy] = useState(false);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [stock, setStock] = useState<StockItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [medSearch, setMedSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [submittingSale, setSubmittingSale] = useState(false);

  const [invoice, setInvoice] = useState<CompletedInvoice | null>(null);
  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);

  const [historySearch, setHistorySearch] = useState('');
  const [historyPage, setHistoryPage] = useState(1);

  const loadPosData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [medList, stockList, custList, saleList] = await Promise.all([
        pharmacyService.getMedicines(),
        pharmacyService.getStock(),
        pharmacyService.getCustomers(),
        pharmacyService.getSales(),
      ]);

      const scopedStock =
        !isSuperAdmin && user?.branch_id
          ? stockList.filter((s) => Number(s.branch_id) === Number(user.branch_id))
          : stockList;

      const scopedSales =
        !isSuperAdmin && user?.branch_id
          ? saleList.filter((s) => Number(s.branch_id) === Number(user.branch_id))
          : saleList;

      setMedicines(medList);
      setStock(scopedStock);
      setCustomers(custList);
      setSales(scopedSales);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load POS catalog and stock.'));
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, user?.branch_id]);

  useEffect(() => {
    loadPosData();
  }, [loadPosData]);

  const availableByMedicine = useMemo(() => {
    const map = new Map<number, number>();
    const today = new Date().toISOString().slice(0, 10);
    stock.forEach((s) => {
      // Expired batches cannot be sold.
      if (s.expiry_date && String(s.expiry_date).slice(0, 10) < today) return;
      const mId = Number(s.medicine_id);
      map.set(mId, (map.get(mId) || 0) + Number(s.quantity || 0));
    });
    return map;
  }, [stock]);

  const customerMap = useMemo(() => {
    const map = new Map<number, string>();
    customers.forEach((c) => map.set(Number(c.id), c.name));
    return map;
  }, [customers]);

  const filteredMedicines = useMemo(() => {
    const q = medSearch.trim().toLowerCase();
    return medicines.filter(
      (m) =>
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        String(m.id).includes(q)
    );
  }, [medicines, medSearch]);

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, line) => sum + line.quantity * Number(line.medicine.unit_price), 0),
    [cart]
  );

  const addToCart = (med: Medicine) => {
    const available = availableByMedicine.get(Number(med.id)) || 0;
    if (available <= 0) {
      setError(`Insufficient stock: ${med.name} has 0 units available.`);
      return;
    }

    setError(null);
    setCart((prev) => {
      const existing = prev.find((c) => Number(c.medicine.id) === Number(med.id));
      if (existing) {
        if (existing.quantity + 1 > available) {
          setError(`Cannot exceed available stock (${available} units) for ${med.name}.`);
          return prev;
        }
        return prev.map((c) =>
          Number(c.medicine.id) === Number(med.id)
            ? { ...c, quantity: c.quantity + 1, availableStock: available }
            : c
        );
      }
      return [...prev, { medicine: med, quantity: 1, availableStock: available }];
    });
  };

  const updateCartQuantity = (medicineId: number, nextQty: number) => {
    setError(null);
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((c) => Number(c.medicine.id) !== Number(medicineId)));
      return;
    }
    setCart((prev) =>
      prev.map((c) => {
        if (Number(c.medicine.id) !== Number(medicineId)) return c;
        const maxAvail = availableByMedicine.get(Number(medicineId)) ?? c.availableStock;
        if (nextQty > maxAvail) {
          setError(`Requested quantity exceeds available stock (${maxAvail}) for ${c.medicine.name}.`);
          return { ...c, quantity: maxAvail };
        }
        return { ...c, quantity: nextQty };
      })
    );
  };

  const removeFromCart = (medicineId: number) => {
    setCart((prev) => prev.filter((c) => Number(c.medicine.id) !== Number(medicineId)));
  };

  const handleCompleteSale = async () => {
    setError(null);
    setSuccessMessage(null);

    if (cart.length === 0) {
      setError('Add at least one medicine to the cart before completing a sale.');
      return;
    }
    for (const line of cart) {
      const avail = availableByMedicine.get(Number(line.medicine.id)) || 0;
      if (line.quantity > avail) {
        setError(`Insufficient stock for ${line.medicine.name}. Available: ${avail}.`);
        return;
      }
    }

    setSubmittingSale(true);
    try {
      const res = await pharmacyService.createSale({
        ...(selectedCustomerId ? { customer_id: Number(selectedCustomerId) } : {}),
        items: cart.map((line) => ({
          medicine_id: Number(line.medicine.id),
          quantity: line.quantity,
          unit_price: Number(line.medicine.unit_price),
        })),
      });

      const custName = selectedCustomerId
        ? customerMap.get(Number(selectedCustomerId)) || `Customer #${selectedCustomerId}`
        : 'Walk-in customer';
      const completed: CompletedInvoice = {
        saleId: res.sale_id,
        dateIso: new Date().toISOString(),
        customerName: custName,
        cashierName: user?.name || 'Pharmacy Staff',
        branchLabel: user?.branch_id ? `Branch #${user.branch_id}` : 'Central',
        items: cart.map((line) => ({
          name: line.medicine.name,
          quantity: line.quantity,
          unitPrice: Number(line.medicine.unit_price),
          lineTotal: line.quantity * Number(line.medicine.unit_price),
        })),
        totalAmount: Number(res.total_amount ?? cartSubtotal),
      };

      setInvoice(completed);
      setCart([]);
      setSuccessMessage(`Sale #${res.sale_id} completed (${formatCurrency(completed.totalAmount)}).`);
      await loadPosData();
    } catch (err) {
      setError(extractApiError(err, 'Failed to complete sale.'));
    } finally {
      setSubmittingSale(false);
    }
  };

  const handleVoid = async () => {
    if (!voiding) return;
    setVoidBusy(true);
    try {
      await pharmacyService.deleteSale(voiding.id);
      setSuccessMessage(`Sale #${voiding.id} cancelled and the medicines were returned to stock.`);
      setVoiding(null);
      setSelectedSale(null);
      await loadPosData();
    } catch (err) {
      setError(extractApiError(err, 'Failed to cancel the sale.'));
      setVoiding(null);
    } finally {
      setVoidBusy(false);
    }
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return sales.filter((s) => {
      const custName = (s.customer_name || customerMap.get(Number(s.customer_id)) || '').toLowerCase();
      return !q || String(s.id).includes(q) || custName.includes(q);
    });
  }, [sales, historySearch, customerMap]);

  const paginatedHistory = useMemo(() => {
    const start = (historyPage - 1) * PAGE_SIZE;
    return filteredHistory.slice(start, start + PAGE_SIZE);
  }, [filteredHistory, historyPage]);

  useEffect(() => {
    setHistoryPage(1);
  }, [historySearch]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Sales & Billing</h1>
          <p className="mt-1 text-sm text-slate-500">
            Sell medicines, check live stock and print receipts for your customers.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          {!isSuperAdmin && (
          <button
            type="button"
            onClick={() => setTab('pos')}
            className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
              tab === 'pos' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Billing Counter
          </button>
          )}
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
              tab === 'history' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sales History ({sales.length})
          </button>
        </div>
      </div>

      {successMessage && (
        <div className="print:hidden">
          <StatusAlert variant="success" message={successMessage} />
        </div>
      )}
      {error && (
        <div className="print:hidden">
          <StatusAlert variant="error" title="POS Alert" message={error} onRetry={loadPosData} />
        </div>
      )}

      {tab === 'pos' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 print:hidden">
          <div className="rounded-xl border border-slate-200 bg-white lg:col-span-7">
            <div className="border-b border-slate-200 p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={medSearch}
                  onChange={(e) => setMedSearch(e.target.value)}
                  placeholder="Search medicine by name or category..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            {loading ? (
              <div className="p-6 space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-12 animate-pulse rounded bg-slate-100" />
                ))}
              </div>
            ) : filteredMedicines.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No medicines found"
                  description="No catalog medicines match your search term."
                />
              </div>
            ) : (
              <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100">
                {filteredMedicines.map((med) => {
                  const avail = availableByMedicine.get(Number(med.id)) || 0;
                  const outOfStock = avail <= 0;
                  return (
                    <div
                      key={med.id}
                      className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">{med.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          <span>{med.category}</span>
                          <span aria-hidden="true"> · </span>
                          <span className={outOfStock ? 'font-semibold text-red-700' : 'text-emerald-700'}>
                            {formatNumber(avail)} in stock
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(med.unit_price)}
                        </span>
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => addToCart(med)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 transition-colors"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-5">
            <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-emerald-700" />
                <h2 className="text-base font-semibold text-slate-900">Current Invoice Cart</h2>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {cart.length} item{cart.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="border-b border-slate-100 px-5 py-3">
              <label htmlFor="pos-customer" className="mb-1 block text-xs font-medium text-slate-600">
                Customer
              </label>
              <select
                id="pos-customer"
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Walk-in customer (no record)</option>
                {customers.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 divide-y divide-slate-100 px-5 py-2 overflow-y-auto max-h-[320px]">
              {cart.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  Select medicines from the left list to start billing.
                </p>
              ) : (
                cart.map((line) => (
                  <div key={line.medicine.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {line.medicine.name}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {formatCurrency(line.medicine.unit_price)} × {line.quantity}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(line.medicine.id, line.quantity - 1)}
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={line.availableStock}
                        value={line.quantity}
                        onChange={(e) =>
                          updateCartQuantity(line.medicine.id, Number(e.target.value || 1))
                        }
                        aria-label="Item quantity"
                        className="w-12 rounded border border-slate-300 py-1 text-center font-mono text-xs tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(line.medicine.id, line.quantity + 1)}
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(line.medicine.id)}
                        className="rounded p-1 text-slate-400 hover:text-red-700"
                        aria-label="Remove from cart"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-slate-200 bg-slate-50/70 p-5 space-y-3 rounded-b-xl">
              <div className="flex justify-between text-sm text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatCurrency(cartSubtotal)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900">
                <span>Total Payable</span>
                <span className="font-mono text-emerald-700 tabular-nums">
                  {formatCurrency(cartSubtotal)}
                </span>
              </div>
              <button
                type="button"
                disabled={submittingSale || cart.length === 0}
                onClick={handleCompleteSale}
                className="w-full rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
              >
                {submittingSale ? 'Processing Sale...' : 'Complete Sale & Generate Invoice'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white print:hidden">
          <div className="border-b border-slate-200 p-4">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search invoice ID or customer..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          {paginatedHistory.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No sales history found"
                description="Completed invoices will appear in this ledger."
              />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                      <th className="px-4 py-3">Invoice ID</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Branch</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-right">Total Amount</th>
                      <th className="px-4 py-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedHistory.map((sale) => (
                      <tr key={sale.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                          #{sale.id}
                        </td>
                        <td className="px-4 py-3 text-slate-800">
                          {sale.customer_name ||
                            (sale.customer_id ? customerMap.get(Number(sale.customer_id)) : null) ||
                            'Walk-in customer'}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{sale.branch_name || `Branch #${sale.branch_id}`}</td>
                        <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                          {formatDateTime(sale.sale_date || sale.created_at)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                          {formatCurrency(sale.total_amount)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedSale(sale)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View</span>
                          </button>
                          {canVoid && (
                            <button
                              type="button"
                              onClick={() => setVoiding(sale)}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              <Undo2 className="h-3.5 w-3.5" />
                              <span>Cancel sale</span>
                            </button>
                          )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={historyPage}
                pageSize={PAGE_SIZE}
                totalItems={filteredHistory.length}
                onPageChange={setHistoryPage}
              />
            </>
          )}
        </div>
      )}

      {invoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 print:static print:bg-white print:p-0">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 print:border-0 print:shadow-none">
            <div className="border-b border-slate-200 pb-4 text-center">
              <h2 className="text-lg font-bold text-slate-900">PharmaChain Enterprise</h2>
              <p className="text-xs text-slate-500">{invoice.branchLabel} · Official Sales Invoice</p>
            </div>

            <dl className="mt-4 space-y-1 text-xs text-slate-600">
              <div className="flex justify-between">
                <dt>Invoice No</dt>
                <dd className="font-mono font-semibold text-slate-900">#{invoice.saleId}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Date</dt>
                <dd className="tabular-nums">{formatDateTime(invoice.dateIso)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Customer</dt>
                <dd className="font-medium text-slate-900">{invoice.customerName}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Cashier</dt>
                <dd>{invoice.cashierName}</dd>
              </div>
            </dl>

            <table className="mt-4 w-full border-t border-b border-slate-200 text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2 text-left">Item</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoice.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-2 text-slate-900">{item.name}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{item.quantity}</td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {formatCurrency(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-4 flex justify-between text-sm font-bold text-slate-900">
              <span>Total Paid</span>
              <span className="font-mono text-emerald-700 tabular-nums">
                {formatCurrency(invoice.totalAmount)}
              </span>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 print:hidden">
              <button
                type="button"
                onClick={() => setInvoice(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
              >
                <Printer className="h-4 w-4" />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(selectedSale)}
        title={selectedSale ? `Sale Invoice #${selectedSale.id}` : 'Sale Details'}
        onClose={() => setSelectedSale(null)}
      >
        {selectedSale && (
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Invoice ID</dt>
              <dd className="font-mono font-medium text-slate-900">#{selectedSale.id}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Customer</dt>
              <dd className="text-slate-900">
                {selectedSale.customer_name ||
                  (selectedSale.customer_id ? customerMap.get(Number(selectedSale.customer_id)) : null) ||
                  'Walk-in customer'}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Branch</dt>
              <dd className="text-slate-900">Branch #{selectedSale.branch_id}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Timestamp</dt>
              <dd className="text-slate-700 tabular-nums">
                {formatDateTime(selectedSale.sale_date || selectedSale.created_at)}
              </dd>
            </div>
            {selectedSale.items && selectedSale.items.length > 0 && (
              <div className="py-2.5">
                <dt className="mb-1.5 text-slate-500">Medicines sold</dt>
                <dd>
                  <ul className="space-y-1 text-xs text-slate-700">
                    {selectedSale.items.map((it, i) => (
                      <li key={i} className="flex justify-between">
                        <span>{it.medicine_name || `Medicine #${it.medicine_id}`} × {it.quantity}</span>
                        <span className="font-mono tabular-nums">{formatCurrency(it.subtotal)}</span>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Total Amount</dt>
              <dd className="font-mono font-semibold text-emerald-700">
                {formatCurrency(selectedSale.total_amount)}
              </dd>
            </div>
          </dl>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(voiding)}
        title="Cancel this sale?"
        message={`Sale #${voiding?.id ?? ''} will be deleted and its medicines returned to stock. Use this only to correct a mistake.`}
        confirmLabel="Cancel sale"
        confirmTone="danger"
        loading={voidBusy}
        onConfirm={handleVoid}
        onCancel={() => setVoiding(null)}
      />
    </div>
  );
};
