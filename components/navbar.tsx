'use client'

import { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { Search } from 'lucide-react'

export function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const pathname = usePathname()

  return (
    <>
      <nav className="bg-black border-b border-gray-500/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            {/* Left side: Hamburger + Logo + Text */}
            <div className="flex items-center gap-4">
              {/* Fancy Hamburger Button */}
              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="relative w-10 h-10 flex flex-col justify-center items-center gap-1.5 group"
                aria-label="Menu"
              >
                <span
                  className={`block w-6 h-0.5 bg-orange-500 transition-all duration-300 ${
                    isMenuOpen ? 'rotate-45 translate-y-2' : ''
                  }`}
                />
                <span
                  className={`block w-6 h-0.5 bg-orange-500 transition-all duration-300 ${
                    isMenuOpen ? 'opacity-0' : ''
                  }`}
                />
                <span
                  className={`block w-6 h-0.5 bg-orange-500 transition-all duration-300 ${
                    isMenuOpen ? '-rotate-45 -translate-y-2' : ''
                  }`}
                />
              </button>

              {/* Logo */}
              <Link href="/" className="flex items-center gap-3">
                <Image
                  src="/logo.png"
                  alt="Punchpad Logo"
                  width={40}
                  height={40}
                  className="object-contain"
                />
                <span className="text-2xl font-bold text-orange-500">Punchpad</span>
              </Link>
            </div>

            {/* Right side: Search + Star + Connect */}
            <div className="flex items-center gap-4">
              {/* Search Bar */}
              <div className="hidden md:flex items-center relative mr-8 group">
                <input
                  type="text"
                  placeholder="Search tokens..."
                  className="w-80 px-4 py-2 bg-black border border-gray-500/30 rounded-lg text-white placeholder-gray-500/50 focus:outline-none focus:border-orange-500 focus:text-orange-500"
                />
                <Search className="absolute right-3 w-5 h-5 text-gray-500 group-focus-within:text-orange-500" />
              </div>

              {/* Star Icon */}
              <button className="hidden md:flex items-center justify-center w-10 h-10 rounded-lg border border-gray-500/30 hover:bg-orange-500/10 transition-colors">
                <svg
                  className="w-5 h-5 text-white"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
                  />
                </svg>
              </button>

              {/* Connect Button styled as LOG IN */}
              <div className="[&_button]:bg-orange-500 [&_button]:text-black [&_button]:font-bold [&_button]:px-6 [&_button]:py-2 [&_button]:rounded-lg [&_button]:hover:bg-orange-600 [&_button]:focus:text-orange-500 [&_button]:transition-colors">
                <ConnectButton.Custom>
                  {({ account, chain, openConnectModal, mounted }) => {
                    const ready = mounted
                    const connected = ready && account && chain

                    return (
                      <div>
                        {(() => {
                          if (!connected) {
                            return (
                              <button onClick={openConnectModal} type="button" className="focus:text-orange-500">
                                LOG IN
                              </button>
                            )
                          }

                          return (
                            <ConnectButton />
                          )
                        })()}
                      </div>
                    )
                  }}
                </ConnectButton.Custom>
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Navigation Boxes */}
      <div className="bg-black border-b border-gray-500/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center h-12">
            <Link
              href="/"
              className={`flex-1 h-full flex items-center justify-center border-r border-gray-500/20 hover:bg-orange-500/10 transition-colors ${
                pathname === '/' ? 'bg-orange-500/10' : ''
              }`}
            >
              <span className={`font-semibold ${pathname === '/' ? 'text-orange-500' : 'text-white'}`}>Dashboard</span>
            </Link>
            <span className="text-gray-500/30">-</span>
            <Link
              href="/launch"
              className={`flex-1 h-full flex items-center justify-center border-r border-gray-500/20 hover:bg-orange-500/10 transition-colors ${
                pathname === '/launch' ? 'bg-orange-500/10' : ''
              }`}
            >
              <span className={`font-semibold ${pathname === '/launch' ? 'text-orange-500' : 'text-white'}`}>Launchpad</span>
            </Link>
            <span className="text-gray-500/30">-</span>
            <Link
              href="/swap"
              className={`flex-1 h-full flex items-center justify-center border-r border-gray-500/20 hover:bg-orange-500/10 transition-colors ${
                pathname === '/swap' ? 'bg-orange-500/10' : ''
              }`}
            >
              <span className={`font-semibold ${pathname === '/swap' ? 'text-orange-500' : 'text-white'}`}>Swap</span>
            </Link>
            <span className="text-gray-500/30">-</span>
            <Link
              href="/tunnel"
              className={`flex-1 h-full flex items-center justify-center border-r border-gray-500/20 hover:bg-orange-500/10 transition-colors ${
                pathname === '/tunnel' ? 'bg-orange-500/10' : ''
              }`}
            >
              <span className={`font-semibold ${pathname === '/tunnel' ? 'text-orange-500' : 'text-white'}`}>Tunnel</span>
            </Link>
            <span className="text-gray-500/30">-</span>
            <Link
              href="/others"
              className={`flex-1 h-full flex items-center justify-center hover:bg-orange-500/10 transition-colors ${
                pathname === '/others' ? 'bg-orange-500/10' : ''
              }`}
            >
              <span className={`font-semibold ${pathname === '/others' ? 'text-orange-500' : 'text-white'}`}>Others</span>
            </Link>
          </div>
        </div>
      </div>
    </>
  )
}
