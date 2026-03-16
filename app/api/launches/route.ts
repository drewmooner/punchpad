import { NextResponse } from 'next/server'
import { getAllLaunchRecords } from '@/lib/streams/queries'

export async function GET() {
  try {
    const launches = await getAllLaunchRecords()
    return NextResponse.json({ launches })
  } catch (error) {
    console.error('Error fetching launches:', error)
    return NextResponse.json(
      { error: 'Failed to fetch launches' },
      { status: 500 }
    )
  }
}
