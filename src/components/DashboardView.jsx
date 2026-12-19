import React, { useContext } from 'react';
import { AppContext } from '../context/AppContext';
import { API_BASE_URL } from '../config';
import { Heart, MessageCircle, Send } from 'lucide-react';

export default function DashboardView() {
  const { currentUser, posts, setPosts, createPost, togglePostLike, addPostComment, showToast } = useContext(AppContext);
  const [newPostText, setNewPostText] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [openCommentsPostId, setOpenCommentsPostId] = React.useState(null);
  const [commentText, setCommentText] = React.useState('');

  const handlePostSubmit = async (e) => {
      e.preventDefault();
      if (!newPostText.trim() || isSubmitting) return;
      
      setIsSubmitting(true);
      const success = await createPost(newPostText);
      if (success) {
          setNewPostText('');
      }
      setIsSubmitting(false);
  };

  const handleDeletePost = async (postId) => {
      if (!window.confirm("Are you sure you want to delete this post?")) return;
      try {
          const res = await fetch(`${API_BASE_URL}/api/posts/${postId}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${currentUser.token}` },
              credentials: 'include'
          });
          if (res.ok) {
              setPosts(prev => prev.filter(p => p.id !== postId));
              showToast('Post deleted', 'success');
          } else {
              const err = await res.json().catch(() => ({}));
              showToast(err.message || 'Failed to delete post', 'error');
          }
      } catch(e) {
          console.error(e);
          showToast('Network error deleting post', 'error');
      }
  };

  const handleCommentSubmit = async (e, postId) => {
      e.preventDefault();
      if (!commentText.trim()) return;
      const ok = await addPostComment(postId, commentText);
      if (ok) setCommentText('');
  };

  return (
    <div className="flex flex-col h-full bg-zinc-50 md:pt-0 pt-[53px] pb-[80px] md:pb-0 overflow-y-auto">
      {/* Header Area */}
      <div className="px-6 pt-6 pb-4 bg-white flex-shrink-0 z-10 sticky top-0 md:static border-b border-zinc-200">
        <h2 className="font-black text-zinc-950 text-2xl tracking-tight">Dashboard</h2>
        <p className="text-sm text-zinc-500 font-medium mt-1">
          Welcome back, {currentUser?.name?.split(' ')[0]}! Here's what's happening.
        </p>
      </div>

      <div className="flex-1 max-w-3xl mx-auto w-full p-4 sm:p-6 space-y-6">
        
        {/* Create Post Input */}
        <div className="bg-white rounded-3xl p-5 shadow-sm border border-zinc-200 flex gap-4">
            <img src={currentUser?.avatar} alt="You" className="w-10 h-10 rounded-full border border-zinc-200" />
            <form onSubmit={handlePostSubmit} className="flex-1 flex flex-col items-end gap-3">
                <textarea 
                    value={newPostText}
                    onChange={(e) => setNewPostText(e.target.value)}
                    placeholder="Share an update with your campus..." 
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-2xl px-5 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all resize-none min-h-[80px]"
                ></textarea>
                <button 
                    type="submit" 
                    disabled={isSubmitting || !newPostText.trim()}
                    className="px-6 py-2 bg-emerald-500 hover:bg-emerald-600 disabled:bg-emerald-300 text-white font-bold rounded-xl text-sm shadow-sm transition-all"
                >
                    {isSubmitting ? 'Posting...' : 'Post'}
                </button>
            </form>
        </div>

        {/* Feed */}
        <div className="space-y-5">
            {posts.length === 0 ? (
                <div className="text-center text-zinc-500 py-10">No posts yet. Be the first to share something!</div>
            ) : (
                posts.map(post => (
                    <div key={post.id} className="bg-white rounded-3xl p-6 shadow-sm border border-zinc-200 relative">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-3">
                                <img src={post.avatar} alt={post.author} className="w-10 h-10 rounded-xl bg-zinc-100" />
                                <div>
                                    <h3 className="font-bold text-zinc-950 text-[15px] leading-tight">{post.author}</h3>
                                    <div className="flex items-center gap-2 mt-0.5">
                                        <p className="text-xs text-zinc-500 font-medium">{post.role}</p>
                                        <span className="w-1 h-1 rounded-full bg-zinc-300"></span>
                                        <p className="text-xs text-zinc-400 font-medium">{post.time}</p>
                                    </div>
                                </div>
                            </div>
                            
                            {(currentUser?.role === 'admin' || currentUser?.id === post.authorId) && (
                                <button 
                                    onClick={() => handleDeletePost(post.id)}
                                    className="text-red-400 hover:text-red-600 transition-colors p-1 rounded-full hover:bg-red-50 text-xs font-bold"
                                >
                                    Delete
                                </button>
                            )}
                        </div>

                        <p className="text-[15px] text-zinc-800 leading-relaxed mb-4 whitespace-pre-wrap">
                            {post.content}
                        </p>

                        <div className="flex items-center gap-6 pt-4 border-t border-zinc-100">
                            <button
                                onClick={() => togglePostLike(post.id)}
                                className={`flex items-center gap-2 transition-colors group ${
                                    post.likes?.includes(currentUser?.id)
                                        ? 'text-emerald-600'
                                        : 'text-zinc-500 hover:text-emerald-600'
                                }`}
                            >
                                <Heart className={`w-4 h-4 ${post.likes?.includes(currentUser?.id) ? 'fill-emerald-500 text-emerald-500' : 'group-hover:fill-emerald-100'}`} />
                                <span className="text-xs font-bold">{post.likes?.length || 0}</span>
                            </button>
                            <button
                                onClick={() => setOpenCommentsPostId(openCommentsPostId === post.id ? null : post.id)}
                                className={`flex items-center gap-2 transition-colors group ${
                                    openCommentsPostId === post.id ? 'text-emerald-600' : 'text-zinc-500 hover:text-emerald-600'
                                }`}
                            >
                                <MessageCircle className="w-4 h-4 group-hover:fill-emerald-100" />
                                <span className="text-xs font-bold">{post.comments?.length || 0}</span>
                            </button>
                        </div>

                        {openCommentsPostId === post.id && (
                            <div className="mt-4 pt-4 border-t border-zinc-100 space-y-3">
                                {(post.comments || []).length === 0 ? (
                                    <p className="text-xs text-zinc-400 font-medium">No comments yet. Be the first!</p>
                                ) : (
                                    <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                                        {post.comments.map(c => (
                                            <div key={c.id} className="flex items-start gap-2.5 bg-zinc-50 rounded-2xl p-3">
                                                <img src={c.avatar} alt={c.author} className="w-7 h-7 rounded-full border border-zinc-200 bg-white shrink-0" />
                                                <div className="min-w-0">
                                                    <p className="text-xs font-bold text-zinc-900">{c.author}</p>
                                                    <p className="text-xs text-zinc-700 mt-0.5 break-words">{c.text}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <form onSubmit={(e) => handleCommentSubmit(e, post.id)} className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        value={commentText}
                                        onChange={(e) => setCommentText(e.target.value)}
                                        placeholder="Write a comment..."
                                        className="flex-1 bg-zinc-50 border border-zinc-200 rounded-full px-4 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                                    />
                                    <button
                                        type="submit"
                                        disabled={!commentText.trim()}
                                        className="p-2 rounded-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white transition-colors"
                                    >
                                        <Send className="w-3.5 h-3.5" />
                                    </button>
                                </form>
                            </div>
                        )}
                    </div>
                ))
            )}
        </div>
      </div>
    </div>
  );
}
