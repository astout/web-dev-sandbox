import { NextResponse } from 'next/server';
import { getBlogPost } from '@/lib/dynamodb';

export async function GET(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const post = await getBlogPost(params.slug);
  
  if (!post) {
    return NextResponse.json({ error: 'Post not found' }, { status: 404 });
  }
  
  return NextResponse.json(post);
}
