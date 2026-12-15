import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { StaticDataTable } from '@/components/data-table'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatNumber } from '@/lib/format'

type Row = { id: string; cells: (string | number)[]; actions?: ReactNode }
export function exportRows(rows: (string | number)[][], excel: boolean) {
  const cell = (v: string | number) => {
    let value = String(v)
    if (typeof v === 'string' && /^[\s]*[+\-=@]/.test(value))
      value = "'" + value
    if (excel)
      return (
        '<Cell><Data ss:Type="String">' +
        value
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;') +
        '</Data></Cell>'
      )
    return '"' + value.replaceAll('"', '""') + '"'
  }
  const csv = rows.map((row) => row.map(cell).join(excel ? '' : ','))
  const content = excel
    ? '<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="RIVER"><Table><Row>' +
      csv.join('</Row><Row>') +
      '</Row></Table></Worksheet></Workbook>'
    : '\uFEFF' + csv.join('\r\n')
  const url = URL.createObjectURL(
    new Blob([content], {
      type: excel ? 'application/vnd.ms-excel' : 'text/csv;charset=utf-8',
    })
  )
  const a = document.createElement('a')
  a.href = url
  a.download = excel ? 'river.xml' : 'river.csv'
  a.click()
  URL.revokeObjectURL(url)
}
export function Grid(props: {
  columns: string[]
  rows: Row[]
  title: string
  exportable?: boolean
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState({ column: -1, direction: 1 })
  const visible = props.rows.filter((row) =>
    (row.id + ' ' + row.cells.join(' '))
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  )
  if (sort.column >= 0)
    visible.sort(
      (a, b) =>
        sort.direction *
        String(a.cells[sort.column]).localeCompare(
          String(b.cells[sort.column]),
          undefined,
          { numeric: true }
        )
    )
  const last = Math.max(0, Math.ceil(visible.length / 15) - 1)
  const start = Math.min(page, last) * 15
  const columns = props.columns.map((label, i) => ({
    id: String(i),
    header: (
      <Button
        size='sm'
        variant='ghost'
        onClick={() =>
          setSort({
            column: i,
            direction: sort.column === i ? -sort.direction : 1,
          })
        }
      >
        {t(label)}
        {sort.column === i && (sort.direction === 1 ? ' ↑' : ' ↓')}
      </Button>
    ),
    cell: (row: Row) => (
      <span className='block max-w-72 text-wrap break-words tabular-nums'>
        {row.cells[i]}
      </span>
    ),
  }))
  if (props.rows.some((r) => r.actions))
    columns.push({
      id: 'actions',
      header: <span>{t('Actions')}</span>,
      cell: (row: Row) => (
        <div className='flex max-w-sm flex-wrap gap-1 print:hidden'>
          {row.actions}
        </div>
      ),
    })
  const download = (excel: boolean) =>
    exportRows(
      [props.columns.map((label) => t(label)), ...visible.map((r) => r.cells)],
      excel
    )
  return (
    <section className='min-w-0 space-y-3'>
      <div className='flex flex-wrap items-center gap-2'>
        <h2 className='mr-auto font-semibold'>
          {t(props.title)} · {formatNumber(visible.length)}
        </h2>
        <Input
          className='w-44 print:hidden'
          type='search'
          aria-label={t('Search') + ' ' + t(props.title)}
          placeholder={t('Search')}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(0)
          }}
        />
        {props.exportable && (
          <>
            <Button size='sm' variant='outline' onClick={() => download(false)}>
              CSV
            </Button>
            <Button size='sm' variant='outline' onClick={() => download(true)}>
              Excel
            </Button>
          </>
        )}
      </div>
      <StaticDataTable
        data={visible.slice(start, start + 15)}
        columns={columns}
        getRowKey={(r) => r.id}
        emptyContent={<EmptyState title={t('No records')} />}
      />
      {last > 0 && (
        <div className='flex items-center justify-end gap-2'>
          <Button
            size='sm'
            variant='outline'
            disabled={!start}
            onClick={() => setPage(start / 15 - 1)}
          >
            {t('Previous')}
          </Button>
          {formatNumber(start / 15 + 1)} / {formatNumber(last + 1)}
          <Button
            size='sm'
            variant='outline'
            disabled={start / 15 >= last}
            onClick={() => setPage(start / 15 + 1)}
          >
            {t('Next')}
          </Button>
        </div>
      )}
    </section>
  )
}
