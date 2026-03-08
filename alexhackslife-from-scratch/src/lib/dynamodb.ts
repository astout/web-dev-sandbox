import { BlogPost } from '@/types/blog';
import { DynamoDB } from 'aws-sdk';

const dynamodb = new DynamoDB.DocumentClient({
  region: process.env.AWS_REGION,
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
});

export const getBlogPost = async (slug: string): Promise<BlogPost | null> => {
  const params = {
    TableName: process.env.DYNAMO_TABLE_NAME!,
    KeyConditionExpression: 'slug = :slug',
    ExpressionAttributeValues: {
      ':slug': slug,
    },
  };

  try {
    const result = await dynamodb.query(params).promise();
    return result.Items?.[0] as BlogPost || null;
  } catch (error) {
    console.error('Error fetching blog post:', error);
    return null;
  }
};

export const listBlogPosts = async (limit = 10, lastKey?: string): Promise<{
  posts: BlogPost[];
  lastEvaluatedKey?: string;
}> => {
  const params = {
    TableName: process.env.DYNAMO_TABLE_NAME!,
    Limit: limit,
    ...(lastKey && { ExclusiveStartKey: { slug: lastKey } }),
  };

  try {
    const result = await dynamodb.scan(params).promise();
    return {
      posts: (result.Items || []) as BlogPost[],
      lastEvaluatedKey: result.LastEvaluatedKey?.slug,
    };
  } catch (error) {
    console.error('Error listing blog posts:', error);
    return { posts: [] };
  }
};

export const createBlogPost = async (post: Omit<BlogPost, 'id'>): Promise<BlogPost> => {
  const timestamp = new Date().toISOString();
  const newPost: BlogPost = {
    ...post,
    id: `post_${timestamp}`,
    publishedAt: timestamp,
    updatedAt: timestamp,
  };

  const params = {
    TableName: process.env.DYNAMO_TABLE_NAME!,
    Item: newPost,
  };

  try {
    await dynamodb.put(params).promise();
    return newPost;
  } catch (error) {
    console.error('Error creating blog post:', error);
    throw error;
  }
};