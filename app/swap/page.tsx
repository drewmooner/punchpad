'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { Navbar } from '@/components/navbar'
import { SwapComponent } from '@/components/swap-component'

function SwapContent() {
  const searchParams = useSearchParams()
  const tokenAddress = searchParams.get('token') || ''

  return <SwapComponent tokenAddress={tokenAddress} />
}

export default function SwapPage() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Suspense fallback={<div className="text-center py-12 text-white/70">Loading...</div>}>
          <SwapContent />
        </Suspense>
      </main>
    </div>
  )
}
