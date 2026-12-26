import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Scheduling Room',
  description: 'Mark your availability, vote on time slots, and chat in real time on Stackadate.',
  robots: {
    index: false,
    follow: false,
  },
}

export default function RoomLayout({ children }: { children: React.ReactNode }) {
  return children
}
