import { ImageResponse } from 'next/og'

export const alt = 'Stackadate — Free Group Scheduling & Date Voting'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          background: 'radial-gradient(ellipse 70% 60% at 80% 15%, rgba(59,130,246,0.22), transparent 65%), #0A0A0C',
          color: '#F4F4F6',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: '#141418',
              border: '2px solid #2E2E34',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 6,
              padding: 11,
            }}
          >
            <div style={{ height: 6, borderRadius: 99, background: '#3B82F6', width: '100%' }} />
            <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
              <div style={{ height: 6, borderRadius: 99, background: '#A855F7', width: '70%' }} />
              <div style={{ height: 6, width: 6, borderRadius: 99, background: '#22D3EE' }} />
            </div>
            <div style={{ height: 6, borderRadius: 99, background: '#10B981', width: '82%' }} />
          </div>
          <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.02em' }}>Stackadate</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 900 }}>
          <div style={{ fontSize: 66, fontWeight: 700, lineHeight: 1.05, letterSpacing: '-0.03em' }}>
            Find a date everyone can make.
          </div>
          <div style={{ fontSize: 28, color: '#B4B4C0', lineHeight: 1.35 }}>
            Free group scheduling with live overlap bars, time-slot voting, and room chat. Zero accounts needed.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 14 }}>
          {[
            { label: 'Unique color per guest', color: '#3B82F6' },
            { label: 'Live time slots', color: '#A855F7' },
            { label: 'Instant room chat', color: '#10B981' },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 18px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(255,255,255,0.05)',
                fontSize: 20,
                color: '#E4E4E7',
              }}
            >
              <div style={{ width: 10, height: 10, borderRadius: 99, background: item.color }} />
              {item.label}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size }
  )
}
