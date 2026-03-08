"use client"

import React, { useState } from 'react';
import { Save, Image } from 'lucide-react';

const AdminDashboard = () => {
  const [post, setPost] = useState({
    title: '',
    content: '',
    excerpt: '',
    tags: '',
    published: false
  });

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    const formData = {
      ...post,
      slug: post.title.toLowerCase().replace(/\s+/g, '-'),
      tags: post.tags.split(',').map(tag => tag.trim()),
    };

    try {
      const response = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      
      if (!response.ok) throw new Error('Failed to create post');
      
      // Reset form
      setPost({
        title: '',
        content: '',
        excerpt: '',
        tags: '',
        published: false
      });
    } catch (error) {
      console.error('Error creating post:', error);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <h1 className="text-3xl font-bold mb-8">Create New Post</h1>
        
        <form onSubmit={handleSubmit} className="space-y-6 bg-white p-6 rounded-lg shadow">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Title
            </label>
            <input
              type="text"
              value={post.title}
              onChange={(e) => setPost({ ...post, title: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
              required
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Excerpt
            </label>
            <textarea
              value={post.excerpt}
              onChange={(e) => setPost({ ...post, excerpt: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
              rows={2}
              required
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Content
            </label>
            <textarea
              value={post.content}
              onChange={(e) => setPost({ ...post, content: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
              rows={10}
              required
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Tags (comma-separated)
            </label>
            <input
              type="text"
              value={post.tags}
              onChange={(e) => setPost({ ...post, tags: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
          
          <div className="flex items-center space-x-4">
            <button
              type="button"
              className="px-4 py-2 border border-gray-300 rounded-md flex items-center space-x-2"
            >
              <Image className="w-4 h-4" />
              <span>Add Cover Image</span>
            </button>
            
            <label className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={post.published}
                onChange={(e) => setPost({ ...post, published: e.target.checked })}
                className="rounded border-gray-300"
              />
              <span className="text-sm text-gray-700">Publish immediately</span>
            </label>
          </div>
          
          <button
            type="submit"
            className="w-full flex items-center justify-center space-x-2 px-4 py-2 bg-purple-500 text-white rounded-md hover:bg-purple-700"
          >
            <Save className="w-4 h-4" />
            <span>Save Post</span>
          </button>
        </form>
      </div>
    </div>
  );
};

export default AdminDashboard;
