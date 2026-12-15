/**
 * CustomerDetailPage — View & manage individual customer profile & ledger:
 * - Primary Tab: Customer Ledger (Khate Utara) with English/Marathi PDF export & WhatsApp send
 * - Secondary Tab: Profile Details, Marketing Opt-Out, & Call Notes
 * - Edit & Delete actions
 */

import { useState, useEffect, useCallback, type FormEvent } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/providers/AuthProvider';
import { useBusiness } from '@/app/providers/BusinessProvider';
import {
  getCustomerDetails,
  addCustomerNote,
  updateCustomerPreferences,
  deleteCustomer,
  type CustomerWithMeta,
} from './api/customerService';
import {
  fetchKhateUtara,
  type KhateUtaraStatement,
} from '@/features/account-statements/api/statementService';
import {
  Button,
  Input,
  LoadingSpinner,
  EmptyState,
  ConfirmDialog,
  useToast,
} from '@/components/ui';
import { CustomerFormDialog } from './CustomerFormDialog';
import { formatPaise } from '@/lib/money';
import { formatDate } from '@/lib/dates';
import {
  FIRM_EN,
  generateMahalaxmiStatementPdf,
  downloadPdfFile,
  sharePdfOnWhatsApp,
  type KhateUtaraDocumentSnapshot,
} from '@/lib/pdf';

type DetailTab = 'ledger' | 'profile';

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { activeBusiness } = useBusiness();
  const { addToast } = useToast();

  const [customer, setCustomer] = useState<CustomerWithMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('ledger');

  // Edit / Delete
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Ledger state
  const todayStr = new Date().toISOString().split('T')[0]!;
  const ninetyDaysAgo = new Date(Date.now() - 90 * 86400000).toISOString().split('T')[0]!;
  const [fromDate, setFromDate] = useState(ninetyDaysAgo);
  const [toDate, setToDate] = useState(todayStr);
  const [statement, setStatement] = useState<KhateUtaraStatement | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerError, setLedgerError] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  // New Note Form
  const [noteContent, setNoteContent] = useState('');
  const [promiseDate, setPromiseDate] = useState('');
  const [submittingNote, setSubmittingNote] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const { data, error: err } = await getCustomerDetails(id);
    if (err || !data) {
      setError(err ?? 'Failed to load customer');
    } else {
      setCustomer(data);
    }
    setLoading(false);
  }, [id]);

  const loadLedger = useCallback(async () => {
    if (!activeBusiness || !id) return;
    setLedgerLoading(true);
    setLedgerError(null);
    const { statement: stmt, error: err } = await fetchKhateUtara(
      activeBusiness.id,
      id,
      fromDate,
      toDate,
    );
    if (err) {
      setLedgerError(err);
      setStatement(null);
    } else {
      setStatement(stmt);
    }
    setLedgerLoading(false);
  }, [activeBusiness, id, fromDate, toDate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (activeTab === 'ledger') {
      void loadLedger();
    }
  }, [activeTab, loadLedger]);

  const handleToggleOptOut = async () => {
    if (!customer) return;
    const currentStatus = customer.preferences?.opted_out_marketing ?? false;
    const { preferences, error: prefErr } = await updateCustomerPreferences(customer.id, {
      optedOutMarketing: !currentStatus,
    });
    if (!prefErr && preferences) {
      setCustomer((prev) => (prev ? { ...prev, preferences } : null));
    }
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!customer || !user || !noteContent.trim()) return;

    setSubmittingNote(true);
    const { note, error: noteErr } = await addCustomerNote(customer.id, user.id, {
      content: noteContent,
      promiseToPayDate: promiseDate || null,
    });

    if (!noteErr && note) {
      setNoteContent('');
      setPromiseDate('');
      await loadData();
    }
    setSubmittingNote(false);
  };

  const handleDeleteCustomer = async () => {
    if (!customer) return;
    setDeleting(true);
    const { error: delErr } = await deleteCustomer(customer.id);
    setDeleting(false);
    if (delErr) {
      addToast({ type: 'error', message: delErr });
    } else {
      addToast({ type: 'success', message: `Deleted ${customer.name}` });
      navigate('/customers', { replace: true });
    }
  };

  const buildStatementSnapshot = (
    lang: 'en' | 'mr',
  ): KhateUtaraDocumentSnapshot | null => {
    if (!customer || !statement) return null;
    return {
      firm: {
        name: FIRM_EN.name,
        tagline: FIRM_EN.tagline,
        phone: '+91 8767301752',
        address: FIRM_EN.address,
      },
      customer: {
        id: customer.id,
        name: customer.name,
        display_phone: customer.display_phone,
        area: customer.area,
      },
      period: {
        from_date: statement.fromDate,
        to_date: statement.toDate,
        generated_date: new Date().toISOString().split('T')[0]!,
      },
      language: lang,
      opening_balance_paise: statement.openingBalancePaise,
      entries: statement.entries.map((e) => ({
        date: e.entryDate,
        voucher_number: e.referenceNumber || '',
        particulars:
          e.entryType === 'payment'
            ? lang === 'mr'
              ? 'पेमेंट जमा'
              : 'Payment Received'
            : e.notes || e.entryType,
        debit_paise: e.debitPaise,
        credit_paise: e.creditPaise,
        running_balance_paise: e.runningBalancePaise,
      })),
      total_debit_paise: statement.totalDebitPaise,
      total_credit_paise: statement.totalCreditPaise,
      closing_balance_paise: statement.closingBalancePaise,
      notice: 'Customer Account Statement',
      generated_at: new Date().toISOString(),
    };
  };

  const handleExportPdf = async (lang: 'en' | 'mr') => {
    const snap = buildStatementSnapshot(lang);
    if (!snap) return;
    setPdfBusy(true);
    try {
      const { bytes } = await generateMahalaxmiStatementPdf(snap, lang);
      const safeName = customer!.name.replace(/[^a-zA-Z0-9_-]/g, '_');
      downloadPdfFile(bytes, `Khate_Utara_${safeName}_${lang.toUpperCase()}.pdf`);
    } finally {
      setPdfBusy(false);
    }
  };

  const handleWhatsAppLedger = async (lang: 'en' | 'mr') => {
    const snap = buildStatementSnapshot(lang);
    if (!snap || !customer || !statement) return;
    setPdfBusy(true);
    try {
      const { bytes } = await generateMahalaxmiStatementPdf(snap, lang);
      const safeName = customer.name.replace(/[^a-zA-Z0-9_-]/g, '_');
      const msg =
        lang === 'mr'
          ? `नमस्कार ${customer.name} जी,\nश्री महालक्ष्मी ॲग्रो एजन्सीज कडून आपला खाते उतारा (${formatDate(statement.fromDate)} ते ${formatDate(statement.toDate)}):\n• सुरुवातीची बाकी: ${formatPaise(statement.openingBalancePaise)}\n• एकूण खरेदी: ${formatPaise(statement.totalDebitPaise)}\n• एकूण जमा: ${formatPaise(statement.totalCreditPaise)}\n• *अखेरची एकूण बाकी: ${formatPaise(statement.closingBalancePaise)}*\n\nकृपया सोबत जोडलेली PDF तपासावी. धन्यवाद!`
          : `Namaste ${customer.name},\nAccount Statement from Shri Mahalaxmi Agro Agencies (${formatDate(statement.fromDate)} to ${formatDate(statement.toDate)}):\n• Opening Balance: ${formatPaise(statement.openingBalancePaise)}\n• Total Purchases: ${formatPaise(statement.totalDebitPaise)}\n• Payments Received: ${formatPaise(statement.totalCreditPaise)}\n• *Closing Balance Due: ${formatPaise(statement.closingBalancePaise)}*\n\nPlease find the attached PDF statement. Thank you!`;
      await sharePdfOnWhatsApp({
        phone: customer.display_phone,
        message: msg,
        pdfBytes: bytes,
        filename: `Khate_Utara_${safeName}_${lang.toUpperCase()}.pdf`,
      });
    } finally {
      setPdfBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  if (error || !customer) {
    return (
      <div className="space-y-4">
        <Button variant="secondary" onClick={() => navigate('/customers')}>
          ← {t('common.back')}
        </Button>
        <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-700">
          {error ?? 'Customer not found'}
        </div>
      </div>
    );
  }

  const isOptedOut = customer.preferences?.opted_out_marketing ?? false;

  return (
    <div className="space-y-6">
      {/* Header with Navigation & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" onClick={() => navigate('/customers')}>
          ← {t('common.back')}
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">{activeBusiness?.name}</span>
          <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
            ✏️ {t('common.edit')}
          </Button>
          <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
            🗑️ {t('common.delete')}
          </Button>
        </div>
      </div>

      {/* Main Profile Summary Header */}
      <div className="rounded-card border border-slate-200 bg-white p-6 shadow-card">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {customer.name}
              </h1>
              {isOptedOut && (
                <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
                  🚫 {t('customers.optedOut')}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm font-medium text-slate-600">
              📞 {customer.display_phone} {customer.area ? `· 📍 ${customer.area}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={activeTab === 'ledger' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setActiveTab('ledger')}
            >
              📑 Customer Ledger (खाते उतारा)
            </Button>
            <Button
              variant={activeTab === 'profile' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setActiveTab('profile')}
            >
              👤 Profile & Call Notes
            </Button>
          </div>
        </div>
      </div>

      {activeTab === 'ledger' ? (
        <div className="space-y-4">
          {/* Date Filter & Export Actions */}
          <div className="flex flex-col gap-4 rounded-card border border-slate-200 bg-white p-5 shadow-card lg:flex-row lg:items-end lg:justify-between">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="From Date"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
              <Input
                label="To Date"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>

            {statement && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pdfBusy}
                  onClick={() => void handleExportPdf('en')}
                >
                  📄 PDF (English)
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pdfBusy}
                  onClick={() => void handleExportPdf('mr')}
                >
                  📄 PDF (मराठी)
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={pdfBusy}
                  className="bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => void handleWhatsAppLedger('mr')}
                >
                  💬 WhatsApp (मराठी + PDF)
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={pdfBusy}
                  onClick={() => void handleWhatsAppLedger('en')}
                >
                  💬 WhatsApp (EN + PDF)
                </Button>
              </div>
            )}
          </div>

          {ledgerError && (
            <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {ledgerError}
            </div>
          )}

          {ledgerLoading ? (
            <div className="flex h-40 items-center justify-center rounded-card border border-slate-200 bg-white">
              <LoadingSpinner />
            </div>
          ) : statement ? (
            <>
              {/* Account Summary Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-card border border-slate-200 bg-white p-4 shadow-card">
                  <span className="text-xs font-semibold uppercase text-slate-400">
                    Opening Balance
                  </span>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {formatPaise(statement.openingBalancePaise)}
                  </p>
                </div>
                <div className="rounded-card border border-slate-200 bg-white p-4 shadow-card">
                  <span className="text-xs font-semibold uppercase text-slate-400">
                    Total Purchases
                  </span>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {formatPaise(statement.totalDebitPaise)}
                  </p>
                </div>
                <div className="rounded-card border border-slate-200 bg-white p-4 shadow-card">
                  <span className="text-xs font-semibold uppercase text-slate-400">
                    Payments Received
                  </span>
                  <p className="mt-1 text-lg font-bold text-emerald-700">
                    {formatPaise(statement.totalCreditPaise)}
                  </p>
                </div>
                <div className="rounded-card border border-amber-200 bg-amber-50 p-4 shadow-card">
                  <span className="text-xs font-semibold uppercase text-amber-700">
                    Closing Balance Due
                  </span>
                  <p className="mt-1 text-lg font-bold text-amber-900">
                    {formatPaise(statement.closingBalancePaise)}
                  </p>
                </div>
              </div>

              {/* Ledger Table */}
              <div className="overflow-x-auto rounded-card border border-slate-200 bg-white shadow-card">
                <table className="w-full text-left text-sm text-slate-700">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Particulars / Ref</th>
                      <th className="px-4 py-3 text-right">Bill Amount</th>
                      <th className="px-4 py-3 text-right">Payment</th>
                      <th className="px-4 py-3 text-right">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr className="bg-slate-50/50 text-xs text-slate-500">
                      <td className="px-4 py-2.5">{formatDate(statement.fromDate)}</td>
                      <td className="px-4 py-2.5 font-medium">Opening Balance</td>
                      <td className="px-4 py-2.5 text-right">—</td>
                      <td className="px-4 py-2.5 text-right">—</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-800">
                        {formatPaise(statement.openingBalancePaise)}
                      </td>
                    </tr>
                    {statement.entries.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">{formatDate(entry.entryDate)}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {entry.referenceNumber
                            ? `${entry.entryType === 'payment' ? 'Payment' : 'Bill'}: ${entry.referenceNumber}`
                            : entry.notes || entry.entryType}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {entry.debitPaise > 0 ? formatPaise(entry.debitPaise) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-emerald-700">
                          {entry.creditPaise > 0 ? formatPaise(entry.creditPaise) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900">
                          {formatPaise(entry.runningBalancePaise)}
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                      <td className="px-4 py-3" colSpan={2}>
                        Total
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatPaise(statement.totalDebitPaise)}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-700">
                        {formatPaise(statement.totalCreditPaise)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatPaise(statement.closingBalancePaise)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <EmptyState
              icon="📑"
              title="No ledger entries yet"
              description="Bills and payments for this customer will appear here."
            />
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Profile Metadata Card */}
          <div className="rounded-card border border-slate-200 bg-white p-6 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Customer Profile</h2>
              <Button
                variant={isOptedOut ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => void handleToggleOptOut()}
              >
                {isOptedOut ? 'Remove Marketing Opt-Out' : 'Set Marketing Opt-Out'}
              </Button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-3">
              <div>
                <span className="text-xs font-semibold uppercase text-slate-400">
                  {t('customers.dob')}
                </span>
                <p className="mt-0.5 font-medium text-slate-800">
                  {customer.date_of_birth ?? '—'}
                </p>
              </div>
              <div>
                <span className="text-xs font-semibold uppercase text-slate-400">
                  {t('customers.area')}
                </span>
                <p className="mt-0.5 font-medium text-slate-800">
                  {customer.area ?? '—'}
                </p>
              </div>
              <div>
                <span className="text-xs font-semibold uppercase text-slate-400">
                  {t('customers.channel')}
                </span>
                <p className="mt-0.5 font-medium uppercase text-slate-800">
                  {customer.preferences?.preferred_channel ?? 'whatsapp'}
                </p>
              </div>
            </div>

            {customer.notes && (
              <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                <strong>Notes:</strong> {customer.notes}
              </div>
            )}
          </div>

          {/* Call Notes & Promise to Pay Follow-ups */}
          <div className="space-y-6 rounded-card border border-slate-200 bg-white p-6 shadow-card">
            <h2 className="text-lg font-bold text-slate-900">
              {t('customers.callNotes')}
            </h2>

            <form
              onSubmit={(e) => void handleAddNote(e)}
              className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4"
            >
              <h3 className="text-sm font-semibold text-slate-800">
                {t('customers.addNote')}
              </h3>
              <div>
                <textarea
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Record call discussion, customer commitments or inquiries…"
                  rows={3}
                  required
                  disabled={submittingNote}
                  className="w-full rounded-lg border border-slate-300 p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                />
              </div>
              <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
                <Input
                  label={t('customers.promiseToPay')}
                  type="date"
                  value={promiseDate}
                  onChange={(e) => setPromiseDate(e.target.value)}
                  disabled={submittingNote}
                />
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" loading={submittingNote}>
                    {t('common.save')}
                  </Button>
                </div>
              </div>
            </form>

            {customer.latestNote ? (
              <div className="rounded-lg border border-slate-200 p-4">
                <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    {new Date(customer.latestNote.call_date).toLocaleDateString()}
                  </span>
                  {customer.latestNote.promise_to_pay_date && (
                    <span className="rounded bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                      ⏰ Promised payment: {customer.latestNote.promise_to_pay_date}
                    </span>
                  )}
                </div>
                <p className="whitespace-pre-wrap text-sm text-slate-800">
                  {customer.latestNote.content}
                </p>
              </div>
            ) : (
              <EmptyState
                icon="📝"
                title="No call notes recorded"
                description="Log interactions and promise dates to track follow-up commitments."
              />
            )}
          </div>
        </div>
      )}

      {activeBusiness && (
        <CustomerFormDialog
          open={editOpen}
          onClose={() => setEditOpen(false)}
          businessId={activeBusiness.id}
          customer={customer}
          onSaved={() => void loadData()}
        />
      )}

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void handleDeleteCustomer()}
        title="Delete Customer"
        description={`Delete "${customer.name}"? If they have existing bills or ledger history, they will be archived cleanly.`}
        confirmLabel={t('common.delete')}
        destructive
        loading={deleting}
      />
    </div>
  );
}

export default CustomerDetailPage;
