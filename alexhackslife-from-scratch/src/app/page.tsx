import Link from 'next/link'

export default function Home() {
  return (
    <main className="min-h-screen p-24">
      <h1 className="text-4xl font-bold mb-8">Welcome to My Blog</h1>
      <Link 
        href="/admin" 
        className="text-blue-600 hover:text-blue-800"
      >
        Go to Admin Dashboard
      </Link>
    </main>
  )
}
