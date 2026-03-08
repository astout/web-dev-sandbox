import { NextResponse } from 'next/server';
import { listBlogPosts, createBlogPost } from '@/lib/dynamodb';
import { getSession } from '@/lib/auth';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limit = parseInt(searchParams.get('limit') || '10');
  const lastKey = searchParams.get('lastKey') || undefined;

  const result = await listBlogPosts(limit, lastKey);
  return NextResponse.json(result);
}

export async function POST(request: Request) {
  const session = await getSession();
  
  // Only allow authenticated admin users to create posts
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const post = await createBlogPost(body);
  return NextResponse.json(post);
}
