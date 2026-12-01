import { useMemo, useRef, useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useStore } from '../data/store'
import { firstName, formatDate, formatMoney, monthKey, todayKey } from '../utils/format'
import { resolveCategory } from '../utils/resolveCategory'
import { Card } from '../components/Card'
import { CategoryIcon } from '../components/CategoryIcon'

const UNCATEGORIZED_KEY = 'uncategorized'
const categoryKey = (id: string | null) => id ?? UNCATEGORIZED_KEY

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

function monthsOfYear(year: string): { key: string; label: string }[] {
  return MONTH_NAMES.map((name, i) => ({
    key: `${year}-${String(i + 1).padStart(2, '0')}`,
    label: name.slice(0, 3),
  }))
}

function downloadCsv(rows: string[][], filename: string) {
  const csv = rows.map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function Reports() {
  const { transactions, categories, profile } = useStore()
  const currentYear = String(new Date().getFullYear())
  const chartCardRef = useRef<HTMLDivElement>(null)
  const [isExportingPdf, setIsExportingPdf] = useState(false)
  const userFirstName = firstName(profile?.name)
  const exportBrand = userFirstName ? `${userFirstName}'s Budget Planner Plus` : 'Budget Planner Plus'

  const years = useMemo(() => {
    const set = new Set(transactions.map((t) => monthKey(t.date).slice(0, 4)))
    set.add(currentYear)
    return Array.from(set).sort((a, b) => b.localeCompare(a))
  }, [transactions, currentYear])

  const [yearFilter, setYearFilter] = useState(currentYear)
  const [monthFilter, setMonthFilter] = useState('all')

  const months = monthsOfYear(yearFilter)

  // Scoped to the selected year, and the selected month if one is picked —
  // drives the summary sections (top categories/merchants, CSV export).
  const periodTransactions = useMemo(() => {
    let rows = transactions.filter((t) => monthKey(t.date).slice(0, 4) === yearFilter)
    if (monthFilter !== 'all') rows = rows.filter((t) => monthKey(t.date).slice(5, 7) === monthFilter)
    return rows
  }, [transactions, yearFilter, monthFilter])

  const topCategories = useMemo(() => {
    const totals = new Map<string, number>()
    for (const t of periodTransactions) {
      const key = categoryKey(t.categoryId)
      totals.set(key, (totals.get(key) ?? 0) + t.amount)
    }
    return [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id]) => id)
  }, [periodTransactions])

  const byIdCat = (key: string) => resolveCategory(categories, key === UNCATEGORIZED_KEY ? null : key)

  // A standalone lookup, independent of the year/month filter above: "how much have I spent
  // on X" is almost always asked about this year to date, so it defaults there and — unlike
  // the chart's top-5 cap — covers every category, searched by name rather than browsed.
  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.name.localeCompare(b.name)),
    [categories],
  )
  const [searchCategoryId, setSearchCategoryId] = useState('')
  const [searchYear, setSearchYear] = useState(currentYear)
  const isSearchYearToDate = searchYear === currentYear
  const todayStr = todayKey()

  const searchResults = useMemo(() => {
    if (!searchCategoryId) return null
    return transactions
      .filter((t) => monthKey(t.date).slice(0, 4) === searchYear)
      .filter((t) => categoryKey(t.categoryId) === searchCategoryId)
      .filter((t) => !isSearchYearToDate || t.date.slice(0, 10) <= todayStr)
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [transactions, searchYear, searchCategoryId, isSearchYearToDate, todayStr])

  const searchTotal = searchResults?.reduce((sum, t) => sum + t.amount, 0) ?? 0

  // Always plots all 12 months of the selected year, regardless of the month
  // filter, so the chart stays a full-year trend even when a month is picked.
  const chartData = months.map(({ key, label }) => {
    const row: Record<string, number | string> = { label }
    for (const catKey of topCategories) {
      const total = transactions
        .filter((t) => categoryKey(t.categoryId) === catKey && monthKey(t.date) === key)
        .reduce((sum, t) => sum + t.amount, 0)
      row[catKey] = Math.round(total * 100) / 100
    }
    return row
  })

  const topMerchants = useMemo(() => {
    const totals = new Map<string, { total: number; count: number }>()
    for (const t of periodTransactions) {
      const entry = totals.get(t.merchant) ?? { total: 0, count: 0 }
      entry.total += t.amount
      entry.count += 1
      totals.set(t.merchant, entry)
    }
    return [...totals.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 8)
  }, [periodTransactions])

  // Every category present in the period, unlike the chart's top-5 cap —
  // this feeds the PDF's category breakdown table.
  const categoryBreakdown = useMemo(() => {
    const totals = new Map<string, number>()
    for (const t of periodTransactions) {
      const key = categoryKey(t.categoryId)
      totals.set(key, (totals.get(key) ?? 0) + t.amount)
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1])
  }, [periodTransactions])

  const periodLabel =
    monthFilter === 'all' ? yearFilter : `${MONTH_NAMES[Number(monthFilter) - 1]} ${yearFilter}`

  const exportCsv = () => {
    const rows = [
      [exportBrand],
      [`Spending report — ${periodLabel}`],
      [],
      ['Date', 'Merchant', 'Category', 'Amount', 'Payment Method', 'Notes'],
      ...periodTransactions.map((t) => [
        t.date.slice(0, 10),
        t.merchant,
        resolveCategory(categories, t.categoryId).name,
        t.amount.toFixed(2),
        t.paymentMethod ?? '',
        t.notes ?? '',
      ]),
    ]
    const suffix = monthFilter === 'all' ? yearFilter : `${yearFilter}-${monthFilter}`
    downloadCsv(rows, `BudgetPlannerPlus_transactions_${suffix}.csv`)
  }

  // A printable one-pager: the actual rendered category chart (captured as an
  // image, since it's an SVG chart) plus a top-merchants table, bundled as a
  // real PDF file rather than the CSV's plain row dump.
  const exportPdf = async () => {
    if (!chartCardRef.current) return
    setIsExportingPdf(true)
    try {
      const [{ jsPDF }, { default: html2canvas }, { autoTable }] = await Promise.all([
        import('jspdf'),
        import('html2canvas'),
        import('jspdf-autotable'),
      ])

      const canvas = await html2canvas(chartCardRef.current, { scale: 2, backgroundColor: '#ffffff' })
      const chartImage = canvas.toDataURL('image/png')

      const doc = new jsPDF({ unit: 'pt', format: 'letter' })
      const pageWidth = doc.internal.pageSize.getWidth()
      const margin = 40

      doc.setFontSize(18)
      doc.text(exportBrand, margin, 48)
      doc.setFontSize(12)
      doc.setTextColor(110)
      doc.text(`Spending report — ${periodLabel}`, margin, 68)

      const totalSpent = periodTransactions.reduce((sum, t) => sum + t.amount, 0)
      doc.setFontSize(11)
      doc.setTextColor(20)
      doc.text(
        `Total spent: ${formatMoney(totalSpent)}  •  ${periodTransactions.length} transaction${periodTransactions.length === 1 ? '' : 's'}`,
        margin,
        88,
      )

      const imgWidth = pageWidth - margin * 2
      const imgHeight = (canvas.height / canvas.width) * imgWidth
      const chartTop = 106
      doc.addImage(chartImage, 'PNG', margin, chartTop, imgWidth, imgHeight)

      autoTable(doc, {
        startY: chartTop + imgHeight + 24,
        margin: { left: margin, right: margin },
        head: [['Merchant', 'Transactions', 'Total']],
        body: topMerchants.map(([merchant, { total, count }]) => [merchant, String(count), formatMoney(total)]),
        headStyles: { fillColor: [31, 41, 55] },
        styles: { fontSize: 10 },
        columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
        // columnStyles.halign only reaches body cells in this autoTable version —
        // header cells stay left-positioned, so force it per cell regardless of section.
        didParseCell: (data) => {
          if (data.column.index === 1 || data.column.index === 2) data.cell.styles.halign = 'right'
        },
      })

      const afterMerchantsY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
      autoTable(doc, {
        startY: afterMerchantsY + 24,
        margin: { left: margin, right: margin },
        head: [['Category', 'Total', '% of spend']],
        body: categoryBreakdown.map(([catKey, total]) => [
          byIdCat(catKey).name,
          formatMoney(total),
          totalSpent > 0 ? `${Math.round((total / totalSpent) * 100)}%` : '0%',
        ]),
        headStyles: { fillColor: [31, 41, 55] },
        styles: { fontSize: 10 },
        columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
        didParseCell: (data) => {
          if (data.column.index === 1 || data.column.index === 2) data.cell.styles.halign = 'right'
        },
      })

      const suffix = monthFilter === 'all' ? yearFilter : `${yearFilter}-${monthFilter}`
      doc.save(`BudgetPlannerPlus_report_${suffix}.pdf`)
    } catch (err) {
      console.error('PDF export failed', err)
      window.alert(`Could not export the PDF: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setIsExportingPdf(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] text-[var(--ink)]">Reports</h1>
          <p className="text-[13px] text-[var(--text-soft)]">Category trends and top merchants</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value)
              setMonthFilter('all')
            }}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--text)]"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--text)]"
          >
            <option value="all">All months</option>
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={String(i + 1).padStart(2, '0')}>
                {name}
              </option>
            ))}
          </select>
          <button
            onClick={exportCsv}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-[13px] font-medium text-[var(--text)] hover:bg-[var(--paper)]"
          >
            <Download size={15} /> Export CSV
          </button>
          <button
            onClick={exportPdf}
            disabled={isExportingPdf}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3.5 py-2 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-60"
          >
            <FileText size={15} /> {isExportingPdf ? 'Preparing PDF…' : 'Export PDF report'}
          </button>
        </div>
      </div>

      <Card title="Category search">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-[12px] text-[var(--text-soft)]">Category</label>
            <select
              value={searchCategoryId}
              onChange={(e) => setSearchCategoryId(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--text)]"
            >
              <option value="">Select a category…</option>
              {sortedCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value={UNCATEGORIZED_KEY}>Uncategorized</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[12px] text-[var(--text-soft)]">Year</label>
            <select
              value={searchYear}
              onChange={(e) => setSearchYear(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--text)]"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {searchCategoryId && searchResults && (
          <div className="mt-4 border-t border-[var(--border-soft)] pt-4">
            <p className="text-[13px] text-[var(--text-soft)]">
              {byIdCat(searchCategoryId).name} {isSearchYearToDate ? 'so far in' : 'in'} {searchYear}
            </p>
            <p className="font-display text-[28px] text-[var(--ink)]">{formatMoney(searchTotal)}</p>
            <p className="mb-2 text-[12px] text-[var(--text-soft)]">
              {searchResults.length} transaction{searchResults.length === 1 ? '' : 's'}
            </p>
            <ul className="max-h-64 divide-y divide-[var(--border-soft)] overflow-y-auto">
              {searchResults.map((t) => (
                <li key={t.id} className="flex items-center justify-between py-2 text-[13px]">
                  <div>
                    <p className="font-medium text-[var(--ink)]">{t.merchant}</p>
                    <p className="text-[12px] text-[var(--text-soft)]">{formatDate(t.date)}</p>
                  </div>
                  <span className="font-mono font-medium text-[var(--ink)]">{formatMoney(t.amount)}</span>
                </li>
              ))}
              {searchResults.length === 0 && (
                <li className="py-4 text-center text-[13px] text-[var(--text-soft)]">No transactions found.</li>
              )}
            </ul>
          </div>
        )}
      </Card>

      <Card ref={chartCardRef} title={`Top categories, ${periodLabel}`}>
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-soft)" vertical={false} />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--text-soft)' }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--text-soft)' }} width={40} />
              <Tooltip
                formatter={(value, name) => [formatMoney(Number(value)), byIdCat(String(name)).name]}
                contentStyle={{ borderRadius: 8, border: '1px solid var(--border)', fontSize: 12 }}
              />
              <Legend formatter={(value: string) => byIdCat(value).name} wrapperStyle={{ fontSize: 12 }} />
              {monthFilter !== 'all' && (
                <ReferenceArea
                  x1={months[Number(monthFilter) - 1].label}
                  x2={months[Number(monthFilter) - 1].label}
                  fill="var(--primary)"
                  fillOpacity={0.1}
                  stroke="var(--primary)"
                  strokeOpacity={0.35}
                />
              )}
              {topCategories.map((catKey) => (
                <Bar key={catKey} dataKey={catKey} stackId="a" fill={byIdCat(catKey).color} radius={[3, 3, 0, 0]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title={`Top merchants, ${periodLabel}`}>
        <ul className="divide-y divide-[var(--border-soft)]">
          {topMerchants.map(([merchant, { total, count }]) => (
            <li key={merchant} className="flex items-center justify-between py-2.5 text-[13px]">
              <div>
                <p className="font-medium text-[var(--ink)]">{merchant}</p>
                <p className="text-[12px] text-[var(--text-soft)]">
                  {count} transaction{count === 1 ? '' : 's'}
                </p>
              </div>
              <span className="font-mono font-medium text-[var(--ink)]">{formatMoney(total)}</span>
            </li>
          ))}
          {topMerchants.length === 0 && (
            <li className="py-6 text-center text-[13px] text-[var(--text-soft)]">
              No transactions for {periodLabel}.
            </li>
          )}
        </ul>
      </Card>

      <Card title="Categories tracked">
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px]"
              style={{ background: `${c.color}14`, color: c.color }}
            >
              <CategoryIcon name={c.icon} size={12} />
              {c.name}
            </span>
          ))}
        </div>
      </Card>
    </div>
  )
}
