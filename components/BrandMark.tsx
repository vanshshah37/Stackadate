import React from 'react'

export function BrandMark({ size = 22, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="20" height="20" rx="6" fill="#141417" stroke="#2E2E34" strokeWidth="1.25" />
      <rect x="5.5" y="6.25" width="13" height="2.6" rx="1.3" fill="#3B82F6" />
      <rect x="5.5" y="10.7" width="9.5" height="2.6" rx="1.3" fill="#A855F7" />
      <circle cx="17.2" cy="12" r="1.4" fill="#22D3EE" />
      <rect x="5.5" y="15.15" width="11" height="2.6" rx="1.3" fill="#10B981" />
    </svg>
  )
}
