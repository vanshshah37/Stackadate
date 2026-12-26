export const SITE_NAME = 'Stackadate'
export const SITE_DESCRIPTION =
  'Free group scheduling and date voting. Create a room in seconds, share one link, stack everyone’s availability in real time, vote on time slots, and chat without accounts.'

const rawUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'https://stackadate.vercel.app')

export const SITE_URL = rawUrl.replace(/\/+$/, '')
