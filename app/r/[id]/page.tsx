'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { db, ensureUser } from '../../../lib/db'
import { BrandMark } from '../../../components/BrandMark'

// Frames X Dark Color Palette — vivid distinct hue per joining member
const MEMBER_PALETTE = [
  { hex: '#3B82F6', soft: 'rgba(59, 130, 246, 0.16)', text: '#93C5FD', name: 'Blue' },
  { hex: '#10B981', soft: 'rgba(16, 185, 129, 0.16)', text: '#6EE7B7', name: 'Emerald' },
  { hex: '#8B5CF6', soft: 'rgba(139, 92, 246, 0.16)', text: '#C4B5FD', name: 'Violet' },
  { hex: '#D946EF', soft: 'rgba(217, 70, 239, 0.16)', text: '#F0ABFC', name: 'Fuchsia' },
  { hex: '#06B6D4', soft: 'rgba(6, 182, 212, 0.16)', text: '#67E8F9', name: 'Cyan' },
  { hex: '#F59E0B', soft: 'rgba(245, 158, 11, 0.16)', text: '#FCD34D', name: 'Amber' },
  { hex: '#6366F1', soft: 'rgba(99, 102, 241, 0.16)', text: '#A5B4FC', name: 'Indigo' },
  { hex: '#14B8A6', soft: 'rgba(20, 184, 166, 0.16)', text: '#5EEAD4', name: 'Teal' },
  { hex: '#A855F7', soft: 'rgba(168, 85, 247, 0.16)', text: '#D8B4FE', name: 'Purple' },
  { hex: '#22C55E', soft: 'rgba(34, 197, 94, 0.16)', text: '#86EFAC', name: 'Green' },
]

const palette = (i: number) => MEMBER_PALETTE[Math.max(0, i) % MEMBER_PALETTE.length]
const toggle = (a: string[], v: string) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v])
const initials = (name: string) => (name || '?').trim().slice(0, 2).toUpperCase()

function fmtShort(d: string) {
  return new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

function fmtDow(d: string) {
  return new Date(d + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short' })
}

function fmtMonth(d: string) {
  return new Date(d + 'T00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

function downloadIcs(title: string, dateStr: string) {
  const clean = dateStr.replaceAll('-', '')
  const nextDate = new Date(Date.parse(dateStr) + 864e5).toISOString().slice(0, 10).replaceAll('-', '')
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Stackadate//EN',
    'BEGIN:VEVENT',
    `SUMMARY:${title.replace(/[\r\n]/g, ' ')}`,
    `DTSTART;VALUE=DATE:${clean}`,
    `DTEND;VALUE=DATE:${nextDate}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'event'}.ics`
  a.click()
  URL.revokeObjectURL(url)
}

function parseQuote(body: string) {
  const m = body.match(/^\[\[slot:(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})\]\]\s*(.*)$/)
  if (!m) return { quote: null as string | null, text: body }
  return { quote: m[1], text: m[2] }
}

export default function Room() {
  const id = useParams().id as string
  const [s, set] = useState<any>(null)
  const [view, setView] = useState<'lines' | 'dots'>('lines')
  const [layout, setLayout] = useState<'month' | 'focus'>('month')
  const [focusOffset, setFocusOffset] = useState(0)
  const [isMobile, setIsMobile] = useState(false)
  const [pick, setPick] = useState('')
  const [only, setOnly] = useState('')
  const [quoteSlot, setQuoteSlot] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [copiedLink, setCopiedLink] = useState(false)
  const [copiedKey, setCopiedKey] = useState(false)
  const [saving, setSaving] = useState(false)
  const [mobileTab, setMobileTab] = useState<'cal' | 'slots' | 'chat'>('cal')
  const [isPainting, setIsPainting] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)
  const paintModeRef = useRef<'add' | 'remove' | null>(null)
  const paintVisitedRef = useRef<Set<string>>(new Set())
  const handledByPointerRef = useRef(false)
  const sRef = useRef<any>(null)
  const myDaysRef = useRef<string[] | null>(null)
  const mySlotsRef = useRef<string[] | null>(null)
  const confirmedDaysRef = useRef<string[]>([])
  const confirmedSlotsRef = useRef<string[]>([])
  const dirtyDaysRef = useRef(false)
  const dirtySlotsRef = useRef(false)
  const flushingRef = useRef(false)
  const loadSeqRef = useRef(0)
  const writeRevRef = useRef(0)

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 680px)')
    const sync = () => setIsMobile(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current
    const { data: auth } = await db.auth.getSession()
    const uid = auth.session?.user.id
    const [room, members, messages, title, key] = await Promise.all([
      db.from('rooms').select().eq('id', id).maybeSingle(),
      db.from('members').select().eq('room_id', id).order('joined_at'),
      db.from('messages').select().eq('room_id', id).order('id'),
      db.rpc('room_title', { r: id }),
      uid ? db.from('keys').select('key').eq('room_id', id).eq('user_id', uid).maybeSingle() : Promise.resolve({ data: null }),
    ])
    if (seq !== loadSeqRef.current) return
    const nextMembers = (members.data || []).map((m: any) => {
      if (m.user_id !== uid) return m
      confirmedDaysRef.current = m.days || []
      confirmedSlotsRef.current = m.slots || []
      const daysVal = dirtyDaysRef.current && myDaysRef.current ? myDaysRef.current : m.days || []
      const slotsVal = dirtySlotsRef.current && mySlotsRef.current ? mySlotsRef.current : m.slots || []
      if (!dirtyDaysRef.current) myDaysRef.current = m.days || []
      if (!dirtySlotsRef.current) mySlotsRef.current = m.slots || []
      return { ...m, days: daysVal, slots: slotsVal }
    })
    const nextState = {
      uid,
      room: room.data,
      members: nextMembers,
      messages: messages.data || [],
      title: title.data,
      key: key.data?.key,
    }
    sRef.current = nextState
    set(nextState)
  }, [id])

  useEffect(() => {
    let channel: any
    let gone = false
    ;(async () => {
      try {
        await ensureUser()
      } catch (e: any) {
        return setError(e.message)
      }
      const k = new URLSearchParams(location.hash.slice(1)).get('key')
      if (k) {
        history.replaceState(null, '', location.pathname)
        const { error: claimErr } = await db.rpc('claim', { k })
        if (claimErr) setError(claimErr.message)
      }
      await load()
      if (gone) return
      channel = db.channel('room-' + id)
      for (const table of ['rooms', 'members', 'messages']) {
        channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table, filter: (table === 'rooms' ? 'id' : 'room_id') + '=eq.' + id },
          load
        )
      }
      channel.subscribe()
    })()
    return () => {
      gone = true
      if (channel) db.removeChannel(channel)
    }
  }, [id, load])

  useEffect(() => {
    const endPaint = () => {
      paintModeRef.current = null
      paintVisitedRef.current.clear()
      setIsPainting(false)
    }
    window.addEventListener('pointerup', endPaint)
    window.addEventListener('pointercancel', endPaint)
    return () => {
      window.removeEventListener('pointerup', endPaint)
      window.removeEventListener('pointercancel', endPaint)
    }
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [s?.messages?.length])

  function flash(which: 'link' | 'key') {
    if (which === 'link') {
      setCopiedLink(true)
      window.setTimeout(() => setCopiedLink(false), 2200)
    } else {
      setCopiedKey(true)
      window.setTimeout(() => setCopiedKey(false), 2200)
    }
  }

  async function run(q: PromiseLike<any>) {
    setSaving(true)
    const { error: err } = await q
    setSaving(false)
    setError(err ? err.message : '')
    await load()
  }

  function sendForm(e: React.FormEvent<HTMLFormElement>, fn: (v: string) => PromiseLike<any>) {
    e.preventDefault()
    const input = e.currentTarget.elements.namedItem('v') as HTMLInputElement
    const v = input?.value.trim()
    if (v) {
      run(fn(v))
      e.currentTarget.reset()
    }
  }

  const days = useMemo(() => {
    if (!s?.room) return [] as string[]
    const list: string[] = []
    for (let t = Date.parse(s.room.start_date); t <= Date.parse(s.room.end_date); t += 864e5) {
      list.push(new Date(t).toISOString().slice(0, 10))
    }
    return list
  }, [s?.room?.start_date, s?.room?.end_date])

  const windowSize = isMobile ? 3 : 7
  const maxOffset = Math.max(0, days.length - windowSize)
  const offset = Math.min(Math.max(0, focusOffset), maxOffset)
  const focusDays = days.slice(offset, offset + windowSize)

  if (!s) {
    return (
      <div className="mac-shell" style={{ alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <BrandMark size={30} />
        <span style={{ fontSize: 13, color: 'var(--text-1)' }}>{error || 'Opening room…'}</span>
      </div>
    )
  }

  const me = s.members.find((m: any) => m.user_id === s.uid)

  // JOIN SCREEN
  if (!me) {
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
              <BrandMark size={20} />
              <span>Stackadate</span>
            </a>
          </div>
          <span className="chip chip-accent">Invitation</span>
        </header>

        <main className="join-screen">
          {s.title ? (
            <div className="join-card">
              <div>
                <span className="chip chip-accent" style={{ marginBottom: 10 }}>You&apos;re invited</span>
                <h1 style={{ margin: 0, fontSize: 24, fontWeight: 650, letterSpacing: '-0.025em' }}>{s.title}</h1>
                <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-2)' }}>
                  Enter your name to get your own color and mark when you&apos;re free.
                </p>
              </div>
              <form
                onSubmit={(e) => sendForm(e, (name) => db.from('members').insert({ room_id: id, name }))}
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <label className="field">
                  <span className="field-label">Display name</span>
                  <input name="v" required maxLength={30} placeholder="e.g. Mira" autoFocus />
                </label>
                <button type="submit" className="btn-primary btn-lg btn-block">Join room →</button>
                {error && <div className="toast err" style={{ margin: 0 }} role="alert">{error}</div>}
              </form>
            </div>
          ) : (
            <div className="join-card" style={{ textAlign: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Room unavailable</h2>
              <p style={{ margin: 0, color: 'var(--text-2)' }}>This room doesn&apos;t exist or has expired.</p>
              <a href="/" className="btn btn-primary">Create a new room</a>
            </div>
          )}
        </main>
      </div>
    )
  }

  const { room, members, messages } = s
  const owner = room.owner === s.uid
  const myIndex = members.findIndex((m: any) => m.user_id === s.uid)
  const myColor = palette(myIndex)
  const today = new Date().toLocaleDateString('en-CA')
  const futureDays = days.filter((d) => d >= today)
  const count = (d: string) =>
    members.filter((m: any) => m.days.includes(d) || m.slots.some((sl: string) => sl.startsWith(d))).length
  const top = Math.max(0, ...futureDays.map(count))
  const best = top ? futureDays.filter((d) => count(d) === top) : []
  const day = pick || best[0] || days[0]
  const daySlots = room.slots.filter((x: string) => x.startsWith(day)).sort()
  const consensusPct = members.length ? Math.round((top / members.length) * 100) : 0
  const daysLeft = Math.max(0, Math.ceil((Date.parse(room.expires_at) - Date.now()) / 864e5))
  const retentionPct = Math.min(100, Math.max(0, (daysLeft / (room.keep_days || 30)) * 100))

  // Top-3 ranked future dates with at least 1 vote
  const topThree = futureDays
    .map((d) => ({ d, c: count(d) }))
    .filter((item) => item.c > 0)
    .sort((a, b) => b.c - a.c || a.d.localeCompare(b.d))
    .slice(0, 3)

  const leadingEmptyCount = days.length ? (new Date(days[0]).getUTCDay() + 6) % 7 : 0
  const totalMonthCells = leadingEmptyCount + days.length
  const totalMonthRows = Math.ceil(totalMonthCells / 7)

  async function flushMemberUpdates() {
    if (flushingRef.current) return
    flushingRef.current = true
    setSaving(true)
    try {
      while (dirtyDaysRef.current || dirtySlotsRef.current) {
        const uid = sRef.current?.uid
        if (!uid) break
        const rev = writeRevRef.current
        const patch: any = {}
        const sendingDays = dirtyDaysRef.current
        const sendingSlots = dirtySlotsRef.current
        if (sendingDays) patch.days = myDaysRef.current ?? []
        if (sendingSlots) patch.slots = mySlotsRef.current ?? []

        const { error: err } = await db.from('members').update(patch).eq('room_id', id).eq('user_id', uid)
        if (err) {
          setError(err.message)
          if (rev === writeRevRef.current) {
            // Roll back to last confirmed server state only if no newer tap arrived
            dirtyDaysRef.current = false
            dirtySlotsRef.current = false
            myDaysRef.current = confirmedDaysRef.current
            mySlotsRef.current = confirmedSlotsRef.current
            set((prev: any) => {
              if (!prev) return prev
              const rolled = {
                ...prev,
                members: prev.members.map((m: any) =>
                  m.user_id === uid
                    ? { ...m, days: confirmedDaysRef.current, slots: confirmedSlotsRef.current }
                    : m
                ),
              }
              sRef.current = rolled
              return rolled
            })
          }
          break
        }

        setError('')
        if (sendingDays) confirmedDaysRef.current = patch.days
        if (sendingSlots) confirmedSlotsRef.current = patch.slots
        // Only clear dirty flags if no newer tap happened while this request was in flight
        if (rev === writeRevRef.current) {
          if (sendingDays) dirtyDaysRef.current = false
          if (sendingSlots) dirtySlotsRef.current = false
        }
      }
    } finally {
      flushingRef.current = false
      setSaving(false)
    }
  }

  function applyLocalMemberPatch(kind: 'days' | 'slots', compute: (current: string[]) => string[]) {
    const uid = sRef.current?.uid
    if (!uid) return
    const currentMember = sRef.current?.members?.find((m: any) => m.user_id === uid)
    const base =
      kind === 'days'
        ? myDaysRef.current ?? currentMember?.days ?? []
        : mySlotsRef.current ?? currentMember?.slots ?? []
    const next = compute(base)
    if (kind === 'days') {
      myDaysRef.current = next
      dirtyDaysRef.current = true
    } else {
      mySlotsRef.current = next
      dirtySlotsRef.current = true
    }
    writeRevRef.current += 1
    set((prev: any) => {
      if (!prev) return prev
      const updated = {
        ...prev,
        members: prev.members.map((m: any) =>
          m.user_id === uid ? { ...m, [kind]: next } : m
        ),
      }
      sRef.current = updated
      return updated
    })
    void flushMemberUpdates()
  }

  const updateDayToggle = (d: string) => applyLocalMemberPatch('days', (cur) => toggle(cur, d))
  const updateDays = (compute: (cur: string[]) => string[]) => applyLocalMemberPatch('days', compute)
  const updateSlotToggle = (slot: string) => applyLocalMemberPatch('slots', (cur) => toggle(cur, slot))

  const applyPaintDay = (d: string) => {
    const mode = paintModeRef.current
    if (!mode || d < today || paintVisitedRef.current.has(d)) return
    paintVisitedRef.current.add(d)
    setPick(d)
    applyLocalMemberPatch('days', (cur) => {
      if (mode === 'add') return cur.includes(d) ? cur : [...cur, d]
      return cur.filter((x) => x !== d)
    })
  }
  const voters = (slot: string) => members.filter((m: any) => m.slots.includes(slot))

  const copy = async (text: string, which: 'link' | 'key') => {
    try {
      await navigator.clipboard.writeText(text)
      flash(which)
    } catch {
      prompt('Copy this link:', text)
    }
  }

  // Who is available on a given date (either selected the day OR voted a time slot on that day)
  const membersOnDay = (d: string) =>
    members
      .map((m: any, i: number) => ({ m, i }))
      .filter(({ m }: { m: any }) => {
        if (only && only !== m.user_id) return false
        const hasDay = m.days.includes(d)
        const hasSlot = m.slots.some((sl: string) => sl.startsWith(d))
        return hasDay || hasSlot
      })

  const renderDayCell = (d: string, isFocus: boolean, cellIdx: number) => {
    const col = (new Date(d).getUTCDay() + 6) % 7
    const near = (n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
    const daySlotList = room.slots.filter((x: string) => x.startsWith(d))
    const dotMembers = membersOnDay(d)
    const hasMySlot = me.slots.some((sl: string) => sl.startsWith(d))
    const isMineDay = me.days.includes(d)
    const isMine = isMineDay || hasMySlot
    const freeEntries = members.map((m: any, i: number) => ({
      m,
      i,
      hasDay: m.days.includes(d),
      hasSlot: m.slots.some((sl: string) => sl.startsWith(d)),
    }))
    const freeList = freeEntries.filter((e: any) => e.hasDay || e.hasSlot)
    const missingList = freeEntries.filter((e: any) => !e.hasDay && !e.hasSlot)
    const c = freeList.length
    const ratio = members.length ? c / members.length : 0
    const isLocked = room.locked === d
    const isTop = !isLocked && best.includes(d) && top >= 2
    const isActive = d === day

    // Subtle heat-tint intensity background (proportional to votes / members)
    let heatBg: string | undefined
    if (!isLocked && c > 0 && d >= today) {
      const alpha = members.length >= 2 ? 0.03 + ratio * 0.12 : 0.06
      heatBg = `linear-gradient(180deg, rgba(16, 185, 129, ${alpha.toFixed(3)}) 0%, rgba(16, 185, 129, ${(alpha * 0.25).toFixed(3)}) 100%)`
    }

    // Popover placement so it never clips off top/left/right edges
    const gridPos = isFocus ? cellIdx : leadingEmptyCount + cellIdx
    const rowIdx = Math.floor(gridPos / (isFocus ? windowSize : 7))
    const colIdx = gridPos % (isFocus ? windowSize : 7)
    const maxCol = (isFocus ? windowSize : 7) - 1
    const popVert = rowIdx === 0 || (isFocus && totalMonthRows > 0) ? 'below' : 'above'
    const popHoriz = colIdx === 0 ? ' align-left' : colIdx === maxCol ? ' align-right' : ''

    return (
      <button
        key={d}
        type="button"
        disabled={d < today}
        aria-label={`${fmtShort(d)}, ${c} of ${members.length} free`}
        aria-pressed={view === 'lines' ? isMine : isActive}
        className={`cal-day${isTop && view === 'lines' ? ' is-top' : ''}${isLocked ? ' is-locked' : ''}${isActive ? ' active-day' : ''}${isPainting ? ' is-painting' : ''}`}
        style={heatBg && !isActive ? { background: heatBg } : undefined}
        onPointerDown={(e) => {
          if (e.button !== 0 || d < today) return
          if (view === 'lines' && e.pointerType === 'mouse') {
            handledByPointerRef.current = true
            paintModeRef.current = isMineDay ? 'remove' : 'add'
            paintVisitedRef.current.clear()
            setIsPainting(true)
            applyPaintDay(d)
          }
        }}
        onPointerEnter={() => {
          if (view === 'lines' && paintModeRef.current) {
            applyPaintDay(d)
          }
        }}
        onClick={() => {
          if (handledByPointerRef.current) {
            handledByPointerRef.current = false
            return
          }
          setPick(d)
          if (view === 'lines') updateDayToggle(d)
        }}
      >
        <div className="day-top">
          <span
            className={`day-num${isMine && view === 'lines' ? ' mine' : ''}${d === today ? ' today' : ''}`}
            style={
              isMine && view === 'lines'
                ? { background: myColor.hex, color: '#09090b' }
                : undefined
            }
          >
            {isFocus ? Number(d.slice(8)) : d === days[0] || d.endsWith('-01') ? fmtShort(d) : Number(d.slice(8))}
          </span>
          {c > 0 && (
            <span className={`day-meta${isTop ? ' hot' : ''}`}>
              {isLocked ? 'LOCKED' : `${c}/${members.length}`}
            </span>
          )}
        </div>

        {view === 'lines' ? (
          <div className="ribbon-stack">
            {daySlotList.length > 0 && (
              <span className="slot-pill-mini" style={{ marginBottom: 1 }}>
                {daySlotList.length} slot{daySlotList.length === 1 ? '' : 's'}
              </span>
            )}
            {members.slice(0, 5).map((m: any, i: number) => {
              if (only && only !== m.user_id) return null
              const hasFullDay = m.days.includes(d)
              const hasSlotOnDay = m.slots.some((sl: string) => sl.startsWith(d))
              if (!hasFullDay && !hasSlotOnDay) return null
              const hasMemberOn = (dd: string) =>
                m.days.includes(dd) || m.slots.some((sl: string) => sl.startsWith(dd))
              const prev = col > 0 && hasMemberOn(near(-1))
              const next = col < 6 && hasMemberOn(near(1))
              return (
                <span key={m.user_id} className="ribbon-track">
                  <span
                    className="ribbon-seg"
                    style={{
                      background: hasFullDay ? palette(i).hex : 'transparent',
                      border: hasFullDay ? 'none' : `1.5px solid ${palette(i).hex}`,
                      left: prev ? (isFocus ? -12 : -7) : 0,
                      right: next ? (isFocus ? -12 : -7) : 0,
                      borderTopLeftRadius: prev ? 0 : 999,
                      borderBottomLeftRadius: prev ? 0 : 999,
                      borderTopRightRadius: next ? 0 : 999,
                      borderBottomRightRadius: next ? 0 : 999,
                      boxShadow: `0 0 8px ${palette(i).soft}`,
                    }}
                  />
                </span>
              )
            })}
          </div>
        ) : (
          <div className="dots-area">
            {dotMembers.length > 0 && (
              <div className="dots-row">
                {dotMembers.map(({ m, i }: { m: any; i: number }) => (
                  <span
                    key={m.user_id}
                    className="person-dot"
                    title={`${m.name} (${palette(i).name})`}
                    style={{
                      background: palette(i).hex,
                      boxShadow: `0 0 0 2px ${palette(i).soft}, 0 0 8px ${palette(i).soft}`,
                    }}
                  />
                ))}
              </div>
            )}
            {daySlotList.length > 0 && (
              <span className="slot-pill-mini">
                {daySlotList.length} slot{daySlotList.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
        )}

        {/* Hover Popover */}
        {(c > 0 || daySlotList.length > 0) && (
          <div className={`day-popover ${popVert}${popHoriz}`} role="tooltip">
            <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <strong style={{ fontSize: 12, color: 'var(--text-0)' }}>{fmtDow(d)}, {fmtShort(d)}</strong>
              <span className="mono" style={{ fontSize: 10.5, color: isTop ? '#6ee7b7' : 'var(--text-2)' }}>
                {c}/{members.length} free
              </span>
            </div>
            {freeList.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-2)' }}>
                  Available
                </span>
                {freeList.map(({ m, i, hasDay }: any) => (
                  <div key={m.user_id} className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                    <span className="tiny-dot" style={{ background: palette(i).hex }} />
                    <span style={{ fontSize: 11.5, color: 'var(--text-0)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {m.name}{!hasDay ? ' (slot)' : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {missingList.length > 0 && (
              <div style={{ fontSize: 11, color: 'var(--text-2)', borderTop: '1px solid var(--hairline)', paddingTop: 4 }}>
                Pending: {missingList.map(({ m }: any) => m.name).join(', ')}
              </div>
            )}
          </div>
        )}
      </button>
    )
  }

  return (
    <div className="mac-shell room-shell">
      {/* macOS TOOLBAR */}
      <header className="mac-toolbar">
        <div className="mac-toolbar-left">
          <div className="traffic-lights hide-mobile" aria-hidden="true">
            <span className="tl-dot tl-red" />
            <span className="tl-dot tl-amber" />
            <span className="tl-dot tl-green" />
          </div>
          <a href="/" className="brand-link">
            <BrandMark size={20} />
            <span className="hide-mobile" style={{ color: 'var(--text-2)', fontWeight: 400 }}>/</span>
          </a>
          <span style={{ fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {room.title}
          </span>
          {room.locked ? (
            <span className="chip chip-ok hide-mobile">Locked · {fmtShort(room.locked)}</span>
          ) : (
            <span className="chip hide-mobile">
              <span className="pulse-dot" />
              {saving ? 'Saving…' : 'Live'}
            </span>
          )}
        </div>

        <div className="mac-toolbar-right">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => copy(`${location.origin}/r/${id}`, 'link')}
          >
            {copiedLink ? 'Copied ✓' : 'Copy link'}
          </button>
          {s.key && (
            <button
              type="button"
              className="btn-sm btn-ghost"
              title="Private link to recover your identity on another browser"
              onClick={() => copy(`${location.origin}/r/${id}#key=${s.key}`, 'key')}
            >
              {copiedKey ? 'Copied ✓' : 'Key'}
            </button>
          )}
        </div>
      </header>

      {/* 3-PANE WORKSPACE */}
      <div className="room-layout">
        {/* LEFT INSPECTOR */}
        <aside className={`room-inspector${mobileTab !== 'cal' ? ' mobile-hide-tab' : ''}`}>
          <div>
            <div className="section-kicker">
              <span>People</span>
              <span className="mono">{members.length}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <button
                type="button"
                className={`member-row${only === '' ? ' active' : ''}`}
                onClick={() => setOnly('')}
              >
                <span style={{ fontSize: 12.5, fontWeight: 550 }}>Everyone</span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-2)' }}>{members.length}</span>
              </button>
              {members.map((m: any, i: number) => {
                const c = palette(i)
                return (
                  <button
                    key={m.user_id}
                    type="button"
                    className={`member-row${only === m.user_id ? ' active' : ''}`}
                    onClick={() => setOnly(only === m.user_id ? '' : m.user_id)}
                  >
                    <div className="row" style={{ gap: 8, minWidth: 0, flexWrap: 'nowrap' }}>
                      <span className="member-avatar" style={{ background: c.hex }}>{initials(m.name)}</span>
                      <span style={{ fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {m.name}
                        {m.user_id === s.uid && <span style={{ color: 'var(--text-2)' }}> (you)</span>}
                      </span>
                    </div>
                    <span className="mono" style={{ fontSize: 11, color: c.text }}>{m.days.length}d</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <div className="section-kicker"><span>Quick select</span></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <button
                type="button"
                className="member-row"
                onClick={() => {
                  const weekends = futureDays.filter((d) => {
                    const dow = new Date(d).getUTCDay()
                    return dow === 0 || dow === 6
                  })
                  updateDays((cur) => Array.from(new Set([...cur, ...weekends])))
                }}
              >
                <span style={{ fontSize: 12.5 }}>Add weekends</span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-2)' }}>S/S</span>
              </button>
              <button
                type="button"
                className="member-row"
                onClick={() => updateDays(() => [])}
              >
                <span style={{ fontSize: 12.5 }}>Clear my dates</span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-2)' }}>×</span>
              </button>
              {best.length > 0 && (
                <button
                  type="button"
                  className="member-row"
                  onClick={() => {
                    setPick(best[0])
                    const idx = days.indexOf(best[0])
                    if (idx >= 0) setFocusOffset(Math.max(0, idx))
                  }}
                >
                  <span style={{ fontSize: 12.5 }}>Jump to top date</span>
                  <span className="mono" style={{ fontSize: 11, color: '#6ee7b7' }}>{fmtShort(best[0])}</span>
                </button>
              )}
              {room.locked && (
                <button
                  type="button"
                  className="btn-accent btn-sm btn-block"
                  style={{ marginTop: 8 }}
                  onClick={() => downloadIcs(room.title, room.locked)}
                >
                  Add to calendar (.ics)
                </button>
              )}
            </div>
          </div>

          {/* Top-3 Best Dates Ranked Strip */}
          <div>
            <div className="section-kicker">
              <span>Top dates</span>
              <span className="mono">{topThree.length}</span>
            </div>
            {topThree.length === 0 ? (
              <p style={{ margin: '4px 8px', fontSize: 12, color: 'var(--text-2)' }}>
                No votes yet.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {topThree.map(({ d, c }, idx) => {
                  const isLocked = room.locked === d
                  return (
                    <div key={d} className="top-date-row">
                      <button
                        type="button"
                        className="top-date-btn"
                        onClick={() => {
                          setPick(d)
                          const pos = days.indexOf(d)
                          if (pos >= 0) setFocusOffset(Math.max(0, pos))
                        }}
                      >
                        <span className="row" style={{ gap: 6, flexWrap: 'nowrap', minWidth: 0 }}>
                          <span className="rank-num">#{idx + 1}</span>
                          <span style={{ color: isLocked ? '#93c5fd' : 'var(--text-0)', fontWeight: idx === 0 ? 600 : 500, whiteSpace: 'nowrap' }}>
                            {fmtDow(d)} {fmtShort(d)}
                          </span>
                        </span>
                        <span className="mono" style={{ fontSize: 11, color: idx === 0 ? '#6ee7b7' : 'var(--text-2)' }}>
                          {isLocked ? '🔒' : `${c}/${members.length}`}
                        </span>
                      </button>
                      {owner && (
                        <button
                          type="button"
                          className="slot-del-btn"
                          title={isLocked ? 'Unlock date' : `Lock ${fmtShort(d)}`}
                          onClick={() => run(db.from('rooms').update({ locked: isLocked ? null : d }).eq('id', id))}
                          style={{ fontSize: 11 }}
                        >
                          {isLocked ? '×' : 'L'}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div style={{ marginTop: 'auto', padding: '14px 8px 0', borderTop: '1px solid var(--hairline)' }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6, fontSize: 11 }}>
              <span style={{ color: 'var(--text-2)' }}>Auto-deletes in</span>
              <span className="mono" style={{ color: 'var(--text-1)' }}>{daysLeft}d</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${retentionPct}%` }} />
            </div>
          </div>
        </aside>

        {/* CENTER CALENDAR STAGE */}
        <main className={`room-center${mobileTab !== 'cal' ? ' mobile-hide-tab' : ''}`}>
          {error && (
            <div className="toast err" role="alert">
              <span>{error}</span>
              <button type="button" className="btn-sm btn-ghost" onClick={() => setError('')}>Dismiss</button>
            </div>
          )}

          {/* Flat Inline Metrics Strip (no nested boxes!) */}
          <div className="room-metrics">
            <div className="row" style={{ gap: 22 }}>
              <div className="metric-inline">
                <strong>{consensusPct}%</strong>
                <span>overlap ({top}/{members.length})</span>
              </div>
              <div className="metric-inline">
                <strong>{room.locked ? fmtShort(room.locked) : best.length ? fmtShort(best[0]) : '—'}</strong>
                <span>{room.locked ? 'confirmed' : best.length > 1 ? `top (+${best.length - 1} tied)` : 'top date'}</span>
              </div>
              <div className="metric-inline hide-mobile">
                <strong>{me.days.length}d</strong>
                <span>your dates</span>
              </div>
              <div className="metric-inline hide-mobile">
                <strong>{room.slots.length}</strong>
                <span>time slots</span>
              </div>
            </div>
            {owner && best.length > 0 && (
              <button
                type="button"
                className={room.locked ? 'btn-sm' : 'btn-sm btn-accent'}
                onClick={() =>
                  run(
                    db
                      .from('rooms')
                      .update({ locked: room.locked ? null : day && best.includes(day) ? day : best[0] })
                      .eq('id', id)
                  )
                }
              >
                {room.locked ? 'Unlock date' : `Lock ${fmtShort(day && best.includes(day) ? day : best[0])}`}
              </button>
            )}
          </div>

          {/* Calendar Controls */}
          <div className="cal-toolbar">
            <div className="row" style={{ gap: 8 }}>
              {layout === 'focus' && (
                <button
                  type="button"
                  className="btn-sm btn-ghost"
                  disabled={offset === 0}
                  onClick={() => setFocusOffset(Math.max(0, offset - windowSize))}
                >
                  ‹
                </button>
              )}
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, letterSpacing: '-0.02em' }}>
                {fmtMonth((layout === 'focus' ? focusDays[0] : days[0]) || room.start_date)}
              </h2>
              {layout === 'focus' && (
                <button
                  type="button"
                  className="btn-sm btn-ghost"
                  disabled={offset >= maxOffset}
                  onClick={() => setFocusOffset(Math.min(maxOffset, offset + windowSize))}
                >
                  ›
                </button>
              )}
            </div>

            <div className="row" style={{ gap: 8 }}>
              <div className="segmented" role="tablist" aria-label="Display mode">
                <button type="button" role="tab" aria-selected={view === 'lines'} className={view === 'lines' ? 'active' : ''} onClick={() => setView('lines')}>
                  Range Lines
                </button>
                <button type="button" role="tab" aria-selected={view === 'dots'} className={view === 'dots' ? 'active' : ''} onClick={() => setView('dots')}>
                  Slot Dots
                </button>
              </div>
              <div className="segmented" role="tablist" aria-label="Layout">
                <button type="button" role="tab" aria-selected={layout === 'month'} className={layout === 'month' ? 'active' : ''} onClick={() => setLayout('month')}>
                  Month
                </button>
                <button type="button" role="tab" aria-selected={layout === 'focus'} className={layout === 'focus' ? 'active' : ''} onClick={() => setLayout('focus')}>
                  Focus
                </button>
              </div>
            </div>
          </div>

          {/* SEAMLESS HAIRLINE CALENDAR */}
          {layout === 'month' ? (
            <>
              <div className="cal-dow-bar">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                  <div key={d} className="cal-dow-cell">{d}</div>
                ))}
              </div>
              <div className="cal-matrix">
                {Array.from({ length: leadingEmptyCount }, (_, i) => (
                  <div key={'e' + i} className="cal-empty" />
                ))}
                {days.map((d, idx) => renderDayCell(d, false, idx))}
              </div>
            </>
          ) : (
            <>
              <div className="cal-dow-bar" style={{ gridTemplateColumns: `repeat(${windowSize}, minmax(0, 1fr))` }}>
                {focusDays.map((d) => (
                  <div key={d} className="cal-dow-cell">{fmtDow(d)}</div>
                ))}
              </div>
              <div className="cal-focus-matrix">
                {focusDays.map((d, idx) => renderDayCell(d, true, idx))}
              </div>
            </>
          )}

          {/* Member Color Legend */}
          <div className="cal-legend">
            <span>
              {view === 'lines'
                ? 'Click or drag across dates to paint your availability.'
                : 'Dots show everyone free on that date or slot.'}
            </span>
            <div className="row" style={{ gap: 10 }}>
              {members.slice(0, 6).map((m: any, i: number) => (
                <button
                  key={m.user_id}
                  type="button"
                  className="btn-ghost btn-sm"
                  style={{ height: 24, padding: '0 6px', fontSize: 11.5 }}
                  onClick={() => setOnly(only === m.user_id ? '' : m.user_id)}
                >
                  <span className="tiny-dot" style={{ background: palette(i).hex }} />
                  <span style={{ color: only === m.user_id ? 'var(--text-0)' : 'var(--text-1)' }}>{m.name}</span>
                </button>
              ))}
            </div>
          </div>
        </main>

        {/* RIGHT DOCK: TIME SLOTS + DISCUSSION */}
        <aside className={`room-dock${mobileTab === 'cal' ? ' mobile-hide-tab' : ''}`}>
          <section className={`dock-section${mobileTab === 'chat' ? ' mobile-hide-tab' : ''}`}>
            <div className="dock-header">
              <h3 className="dock-title">{fmtShort(day)} · Time slots</h3>
              <span className="chip mono">{fmtDow(day)}</span>
            </div>

            {daySlots.length === 0 ? (
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-2)' }}>
                No time slots added for {fmtShort(day)} yet.
              </p>
            ) : (
              <div className="dock-slots-scroll">
                {daySlots.map((x: string) => {
                  const slotVoters = voters(x)
                  const picked = me.slots.includes(x)
                  const pct = members.length ? Math.round((slotVoters.length / members.length) * 100) : 0
                  return (
                    <div key={x} className={`slot-item${picked ? ' picked' : ''}`}>
                      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', gap: 5 }}>
                        <button
                          type="button"
                          className="btn-sm"
                          style={{
                            flex: 1,
                            justifyContent: 'space-between',
                            background: picked ? myColor.soft : 'transparent',
                            borderColor: picked ? myColor.hex : 'var(--hairline-strong)',
                          }}
                          onClick={() => updateSlotToggle(x)}
                        >
                          <span className="mono" style={{ color: picked ? myColor.text : 'var(--text-0)' }}>
                            {picked ? '✓ ' : ''}{x.slice(11)}
                          </span>
                          <span className="mono" style={{ fontSize: 11, color: 'var(--text-1)' }}>
                            {slotVoters.length}/{members.length}
                          </span>
                        </button>
                        <button type="button" className="btn-sm btn-ghost" style={{ padding: '0 7px' }} onClick={() => setQuoteSlot(x)}>
                          Quote
                        </button>
                        {owner && (
                          <button
                            type="button"
                            className="slot-del-btn"
                            title={`Delete ${x.slice(11)} slot`}
                            aria-label={`Delete ${x.slice(11)} slot`}
                            onClick={() => {
                              if (quoteSlot === x) setQuoteSlot(null)
                              run(
                                db
                                  .from('rooms')
                                  .update({ slots: room.slots.filter((sl: string) => sl !== x) })
                                  .eq('id', id)
                              )
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${pct}%`, background: myColor.hex }} />
                      </div>
                      {slotVoters.length > 0 && (
                        <div className="row" style={{ gap: 6 }}>
                          {slotVoters.map((m: any) => {
                            const mi = members.findIndex((mm: any) => mm.user_id === m.user_id)
                            return (
                              <span key={m.user_id} className="row" style={{ gap: 4, fontSize: 11, color: 'var(--text-1)' }}>
                                <span className="tiny-dot" style={{ background: palette(mi).hex }} />
                                {m.name}
                              </span>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {owner && (
              <form
                className="row"
                style={{ flexWrap: 'nowrap', flexShrink: 0 }}
                onSubmit={(e) =>
                  sendForm(e, (v) =>
                    db.from('rooms').update({ slots: Array.from(new Set([...room.slots, day + 'T' + v])) }).eq('id', id)
                  )
                }
              >
                <input type="time" name="v" aria-label="Slot time" required style={{ flex: 1, height: 32 }} />
                <button type="submit" className="btn-sm btn-primary">+ Add</button>
              </form>
            )}
          </section>

          <section className={`dock-section grow${mobileTab === 'slots' ? ' mobile-hide-tab' : ''}`}>
            <div className="dock-header">
              <h3 className="dock-title">Discussion</h3>
              <span className="chip mono">{messages.length}</span>
            </div>

            <div className="chat-stream" aria-live="polite">
              {messages.length === 0 && (
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-2)' }}>
                  Ask a question or quote a time slot to kick things off.
                </p>
              )}
              {messages.map((m: any) => {
                const i = members.findIndex((x: any) => x.user_id === m.user_id)
                const c = palette(i)
                const parsed = parseQuote(m.body)
                return (
                  <div key={m.id} className="chat-entry">
                    <span className="member-avatar" style={{ background: c.hex, marginTop: 2 }}>
                      {initials(members[i]?.name || '?')}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: c.text, marginBottom: 2 }}>
                        {members[i]?.name || 'Guest'}
                      </div>
                      {parsed.quote && (
                        <button
                          type="button"
                          className="quote-chip"
                          onClick={() => {
                            setPick(parsed.quote!.slice(0, 10))
                            setView('dots')
                          }}
                        >
                          {fmtShort(parsed.quote.slice(0, 10))} · {parsed.quote.slice(11)}
                        </button>
                      )}
                      <div style={{ fontSize: 13, color: 'var(--text-0)', wordBreak: 'break-word' }}>{parsed.text}</div>
                    </div>
                  </div>
                )
              })}
              <div ref={chatEndRef} />
            </div>

            {quoteSlot && (
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="chip chip-accent mono">
                  Quoting {fmtShort(quoteSlot.slice(0, 10))} {quoteSlot.slice(11)}
                </span>
                <button type="button" className="btn-sm btn-ghost" onClick={() => setQuoteSlot(null)}>×</button>
              </div>
            )}

            <form
              className="row"
              style={{ flexWrap: 'nowrap', marginTop: 'auto' }}
              onSubmit={(e) => {
                const prefix = quoteSlot ? `[[slot:${quoteSlot}]] ` : ''
                sendForm(e, (body) => db.from('messages').insert({ room_id: id, body: prefix + body }))
                setQuoteSlot(null)
              }}
            >
              <input
                name="v"
                maxLength={quoteSlot ? 470 : 500}
                aria-label="Message"
                placeholder="Write a message…"
                style={{ flex: 1, height: 34 }}
              />
              <button type="submit" className="btn-sm btn-primary">Send</button>
            </form>
          </section>
        </aside>
      </div>

      {/* MOBILE STICKY BOTTOM TAB BAR */}
      <nav className="mobile-tabbar" aria-label="Room sections">
        <button
          type="button"
          className={`mobile-tab-btn${mobileTab === 'cal' ? ' active' : ''}`}
          onClick={() => setMobileTab('cal')}
        >
          Calendar
        </button>
        <button
          type="button"
          className={`mobile-tab-btn${mobileTab === 'slots' ? ' active' : ''}`}
          onClick={() => setMobileTab('slots')}
        >
          Slots{daySlots.length > 0 ? ` (${daySlots.length})` : ''}
        </button>
        <button
          type="button"
          className={`mobile-tab-btn${mobileTab === 'chat' ? ' active' : ''}`}
          onClick={() => setMobileTab('chat')}
        >
          Chat{messages.length > 0 ? ` (${messages.length})` : ''}
        </button>
      </nav>
    </div>
  )
}
