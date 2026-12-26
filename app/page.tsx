'use client'
import { useEffect, useMemo, useState } from 'react'
import { db, ensureUser } from '../lib/db'
import { BrandMark } from '../components/BrandMark'

function isoDate(offsetDays: number) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return d.toISOString().slice(0, 10)
}

function daysBetween(start: string, end: string) {
  const diff = (Date.parse(end) - Date.parse(start)) / 864e5
  return Number.isFinite(diff) ? Math.round(diff) + 1 : 0
}

export default function Home() {
  const [rooms, setRooms] = useState<any[]>([])
  const [msg, setMsg] = useState('')
  const [msgKind, setMsgKind] = useState<'info' | 'error'>('info')
  const [busy, setBusy] = useState(false)
  const [keep, setKeep] = useState(30)
  const [startDate, setStartDate] = useState(() => isoDate(7))
  const [endDate, setEndDate] = useState(() => isoDate(21))

  useEffect(() => {
    db.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        const res = await db
          .from('rooms')
          .select('id,title,start_date,end_date,expires_at,locked,slots')
          .order('created_at', { ascending: false })
        setRooms(res.data || [])
      }
    })
  }, [])

  const rangeDays = useMemo(() => daysBetween(startDate, endDate), [startDate, endDate])
  const validRange = rangeDays >= 1 && rangeDays <= 62
  const lockedCount = rooms.filter((r) => Boolean(r.locked)).length
  const totalSlots = rooms.reduce((acc, r) => acc + (r.slots?.length || 0), 0)

  function applyPreset(kind: 'week' | '2weeks' | 'month' | '60d') {
    setStartDate(isoDate(1))
    if (kind === 'week') setEndDate(isoDate(7))
    if (kind === '2weeks') setEndDate(isoDate(14))
    if (kind === 'month') setEndDate(isoDate(30))
    if (kind === '60d') setEndDate(isoDate(60))
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const raw = Object.fromEntries(new FormData(e.currentTarget))
    const name = String(raw.name || '').trim()
    const title = String(raw.title || '').trim()
    const start_date = String(raw.start_date || '')
    const end_date = String(raw.end_date || '')
    const keep_days = Number(raw.keep_days || keep)

    const days = (Date.parse(end_date) - Date.parse(start_date)) / 864e5
    if (days < 0 || days > 61) {
      setMsgKind('error')
      return setMsg('Pick a date window between 1 and 62 days.')
    }
    setBusy(true)
    setMsgKind('info')
    setMsg('Creating room…')
    try {
      await ensureUser()
    } catch (err: any) {
      setBusy(false)
      setMsgKind('error')
      return setMsg(err.message)
    }
    const { data, error } = await db
      .from('rooms')
      .insert({ title, start_date, end_date, keep_days })
      .select()
      .single()
    if (error) {
      setBusy(false)
      setMsgKind('error')
      return setMsg(error.message)
    }
    const joined = await db.from('members').insert({ room_id: data.id, name })
    if (joined.error) {
      setBusy(false)
      setMsgKind('error')
      return setMsg(joined.error.message)
    }
    location.href = '/r/' + data.id
  }

  return (
    <div className="mac-shell">
      <header className="mac-toolbar">
        <div className="mac-toolbar-left">
          <div className="traffic-lights hide-mobile" aria-hidden="true">
            <span className="tl-dot tl-red" />
            <span className="tl-dot tl-amber" />
            <span className="tl-dot tl-green" />
          </div>
          <a href="/" className="brand-link">
            <BrandMark size={21} />
            <span>Stackadate</span>
          </a>
        </div>
        <div className="mac-toolbar-right">
          <span className="chip hide-mobile">
            <span className="pulse-dot" />
            Live sync
          </span>
          <a href="#create" className="btn btn-primary btn-sm">New room</a>
        </div>
      </header>

      <div className="home-layout">
        <aside className="home-sidebar">
          <div>
            <div className="section-kicker">
              <span>Workspace</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <a href="#create" className="side-link active">
                <span>Create room</span>
              </a>
              <a href="#features" className="side-link">
                <span>Overview</span>
              </a>
            </div>
          </div>

          <div style={{ flex: 1 }}>
            <div className="section-kicker">
              <span>Your rooms</span>
              <span className="mono">{rooms.length}</span>
            </div>
            {rooms.length === 0 ? (
              <p style={{ margin: '6px 8px', fontSize: 12.5, color: 'var(--text-2)' }}>
                Rooms you create or join appear here.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {rooms.map((r) => (
                  <a key={r.id} href={'/r/' + r.id} className="side-link">
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.title}</span>
                    {r.locked ? (
                      <span className="chip chip-ok" style={{ height: 18, fontSize: 10 }}>Locked</span>
                    ) : (
                      <span className="tiny-dot" style={{ background: '#3b82f6' }} />
                    )}
                  </a>
                ))}
              </div>
            )}
          </div>
        </aside>

        <main className="home-main">
          <div>
            <h1 style={{ margin: '0 0 8px', fontSize: 'clamp(28px, 3.6vw, 40px)', fontWeight: 650, letterSpacing: '-0.03em', lineHeight: 1.1 }}>
              Find a date everyone can make.
            </h1>
            <p style={{ margin: 0, color: 'var(--text-1)', fontSize: 15, maxWidth: 540 }}>
              Every guest gets a distinct color. Share a link on WhatsApp, see overlapping dates and time-slot dots live, and chat in one place.
            </p>
          </div>

          <div className="home-stats-strip">
            <div>
              <div className="stat-value">{rooms.length}</div>
              <div className="stat-label">Active rooms</div>
            </div>
            <div>
              <div className="stat-value">{lockedCount}</div>
              <div className="stat-label">Locked dates</div>
            </div>
            <div>
              <div className="stat-value">{totalSlots}</div>
              <div className="stat-label">Time slots</div>
            </div>
            <div>
              <div className="stat-value">62d</div>
              <div className="stat-label">Max window</div>
            </div>
          </div>

          <section id="create" className="surface-card">
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 18 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Create a room</h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-2)' }}>No sign-up or password required.</p>
              </div>
              <div className="segmented">
                <button type="button" onClick={() => applyPreset('week')}>7d</button>
                <button type="button" onClick={() => applyPreset('2weeks')}>14d</button>
                <button type="button" onClick={() => applyPreset('month')}>30d</button>
                <button type="button" onClick={() => applyPreset('60d')}>60d</button>
              </div>
            </div>

            <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="form-2col">
                <label className="field">
                  <span className="field-label">Your name</span>
                  <input name="name" required maxLength={30} placeholder="e.g. Vansh" />
                </label>
                <label className="field">
                  <span className="field-label">Occasion name</span>
                  <input name="title" required maxLength={60} placeholder="e.g. CSE Hackathon" />
                </label>
              </div>

              <div className="form-2col">
                <label className="field">
                  <span className="field-label">From</span>
                  <input type="date" name="start_date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">To</span>
                  <input type="date" name="end_date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </label>
              </div>

              <div className="form-2col" style={{ alignItems: 'end' }}>
                <label className="field">
                  <span className="field-label">Keep room for</span>
                  <select name="keep_days" value={keep} onChange={(e) => setKeep(Number(e.target.value))}>
                    {[
                      [10, '10 days'],
                      [15, '15 days'],
                      [30, '30 days'],
                      [90, '3 months'],
                      [180, '6 months'],
                    ].map(([v, t]) => (
                      <option key={v} value={v}>{t}</option>
                    ))}
                  </select>
                </label>
                <div>
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6, fontSize: 12 }}>
                    <span style={{ color: 'var(--text-2)' }}>Window length</span>
                    <span className="mono" style={{ color: validRange ? 'var(--text-0)' : '#f87171' }}>
                      {rangeDays > 0 ? `${rangeDays} / 62 days` : 'Invalid'}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, (rangeDays / 62) * 100))}%` }} />
                  </div>
                </div>
              </div>

              <div className="row" style={{ justifyContent: 'space-between', paddingTop: 12, borderTop: '1px solid var(--hairline)' }}>
                <span style={{ fontSize: 12, color: 'var(--text-2)' }}>
                  Auto-deletes on <strong style={{ color: 'var(--text-1)' }}>{new Date(Date.now() + keep * 864e5).toLocaleDateString('en-GB', { dateStyle: 'medium' })}</strong>.
                </span>
                <button type="submit" className="btn-primary btn-lg" disabled={busy || !validRange}>
                  {busy ? 'Creating…' : 'Create room →'}
                </button>
              </div>

              {msg && (
                <div className={`toast${msgKind === 'error' ? ' err' : ''}`} style={{ margin: 0 }} role="status">
                  <span>{msg}</span>
                </div>
              )}
            </form>
          </section>

          <section id="features" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20 }}>
            {[
              { color: '#3B82F6', title: 'Unique color per person', desc: 'Everyone who joins gets a vivid color so overlapping schedules read instantly.' },
              { color: '#A855F7', title: 'Range lines & slot dots', desc: 'Switch smoothly between continuous date bars and colored availability dots.' },
              { color: '#10B981', title: 'Realtime chat & export', desc: 'Discuss options right beside the calendar, quote time slots, and export .ics.' },
            ].map((item) => (
              <div key={item.title} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span className="tiny-dot" style={{ background: item.color, width: 9, height: 9 }} />
                <div style={{ fontWeight: 600, fontSize: 14 }}>{item.title}</div>
                <div style={{ fontSize: 13, color: 'var(--text-2)' }}>{item.desc}</div>
              </div>
            ))}
          </section>
        </main>
      </div>
    </div>
  )
}
