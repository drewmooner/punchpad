'use client'

import { Navbar } from '@/components/navbar'

export default function OthersPage() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-orange-500 mb-2">
            Others
          </h1>
          <p className="text-orange-500/70">
            Additional features and resources
          </p>
        </div>

        <div className="bg-black border border-orange-500/30 rounded-lg p-6">
          <p className="text-orange-500/70">
            More features coming soon...
          </p>
        </div>
      </main>
    </div>
  )
}
