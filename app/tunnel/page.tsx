'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { Navbar } from '@/components/navbar'
import { TunnelComponent } from '@/components/tunnel-component'

function TunnelContent() {
  const searchParams = useSearchParams()
  const tokenAddress = searchParams.get('token') || ''

  return <TunnelComponent initialTokenAddress={tokenAddress} />
}

export default function TunnelPage() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold mb-2">
            <span className="text-orange-500" style={{ fontFamily: 'Comic Sans MS, cursive' }}>Punchpad</span>{' '}
            <span className="text-white">Tunnel</span>
          </h1>
          <p className="text-white/70 text-sm">
            Move your tokens across chains
          </p>
        </div>

        <Suspense fallback={<div className="text-center py-12 text-white/70">Loading...</div>}>
          <TunnelContent />
        </Suspense>
      </main>
    </div>
  )
}
