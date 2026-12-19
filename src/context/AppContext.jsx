import React, { createContext, useState, useCallback, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { encryptMessage, decryptMessage } from '../utils/encryption';
import { API_BASE_URL, COLLEGE_EMAIL_REGEX } from '../config';

export const AppContext = createContext();

export function AppProvider({ children }) {
  const [localUser, setCurrentUser] = useLocalStorage('cp_user', null);
  
  const currentUser = React.useMemo(() => {
    if (!localUser) return null;
    if (localUser.role === 'admin' && !localUser.isDummy) {
      return { ...localUser, username: 'TEAMMANAGEMENT', anonUsername: 'TEAMMANAGEMENT' };
    }
    return localUser;
  }, [localUser]);

  const [students, setStudents] = useState([]);
  const [societies, setSocieties] = useState([]);
  const [globalMessages, setGlobalMessages] = useState([]);
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Pre-warm Render backend immediately on app open to minimize cold-start delay
    fetch(`${API_BASE_URL}/ping`, { method: 'GET' }).catch(() => {});

    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);
  const [privateMessages, setPrivateMessages] = useState([]);
  const [groups, setGroups] = useState([]);
  const [groupMessages, setGroupMessages] = useState([]);
  const [posts, setPosts] = useState([]);
  
  const socketRef = useRef(null);
  const [onlineUsersCount, setOnlineUsersCount] = useState(0);

  // Anti-Misuse State (Rate Limiting)
  const [globalMessageHistory, setGlobalMessageHistory] = useLocalStorage('cp_global_msg_hist', []);
  const [connectionHistory, setConnectionHistory] = useLocalStorage('cp_conn_hist', []);

  const [activeTab, setActiveTab] = useState('dashboard');
  const [toast, setToast] = useState(null);

  const [societyAnnouncements, setSocietyAnnouncements] = useState([]);

  const [notifications, setNotifications] = useState([]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const unreadPrivateCount = privateMessages.filter(
    m => String(m.senderId) !== String(currentUser?.id) && !m.read
  ).length;

  const isLiveSession = Boolean(currentUser?.token && !currentUser?.isDummy);

  const authHeaders = useCallback((extra = {}) => ({
    ...extra,
    Authorization: `Bearer ${currentUser?.token}`
  }), [currentUser?.token]);

  const uploadImage = useCallback(async (file) => {
    if (!isLiveSession) {
      showToast('Image upload is disabled in sandbox mode.', 'error');
      return null;
    }
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch(`${API_BASE_URL}/api/upload`, {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
        body: formData
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.message || 'Image upload failed.', 'error');
        return null;
      }
      const data = await res.json();
      return data.url;
    } catch (err) {
      console.error('Upload error:', err);
      showToast('Network error while uploading image.', 'error');
      return null;
    }
  }, [isLiveSession, authHeaders, showToast]);

  const fetchStudents = useCallback(async () => {
    if (!isLiveSession) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/users`, {
        headers: authHeaders(),
        credentials: 'include'
      });
      if (res.ok) setStudents(await res.json());
    } catch (e) {
      console.error('Error fetching students', e);
    }
  }, [isLiveSession, authHeaders]);

  const fetchNotifications = useCallback(async () => {
    if (!isLiveSession) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/notifications`, {
        headers: authHeaders(),
        credentials: 'include'
      });
      if (res.ok) setNotifications(await res.json());
    } catch (e) {
      console.error('Error fetching notifications', e);
    }
  }, [isLiveSession, authHeaders]);

  const fetchGlobalMessages = useCallback(async () => {
    if (!isLiveSession) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/chat/global`, {
        headers: authHeaders(),
        credentials: 'include'
      });
      if (res.ok) setGlobalMessages(await res.json());
    } catch (e) {
      console.error('Error fetching chat', e);
    }
  }, [isLiveSession, authHeaders]);

  const fetchPrivateMessages = useCallback(async () => {
    if (!isLiveSession) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/private-chat`, {
        headers: authHeaders(),
        credentials: 'include'
      });
      if (res.ok) {
        const rawMsgs = await res.json();
        setPrivateMessages(rawMsgs.map((msg) => {
          const senderId = String(msg.senderId?._id || msg.senderId);
          const receiverId = String(msg.receiverId?._id || msg.receiverId);
          return { ...msg, text: decryptMessage(msg.text, senderId, receiverId) };
        }));
      }
    } catch (e) {
      console.error('Error fetching private messages', e);
    }
  }, [isLiveSession, authHeaders]);

  const fetchGroups = useCallback(async () => {
    if (!isLiveSession) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/groups`, {
        headers: authHeaders(),
        credentials: 'include'
      });
      if (res.ok) {
        const data = await res.json();
        setGroups(data);
        if (socketRef.current) {
          data.forEach(g => socketRef.current.emit('join_group_room', g._id));
        }
      }
    } catch (e) {
      console.error('Error fetching groups', e);
    }
  }, [isLiveSession, authHeaders]);

  const fetchGroupMessages = useCallback(async (groupId) => {
    if (!isLiveSession || !groupId) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/groups/${groupId}/messages`, {
        headers: authHeaders(),
        credentials: 'include'
      });
      if (res.ok) {
        const msgs = await res.json();
        setGroupMessages(prev => {
          const filtered = prev.filter(m => String(m.groupId) !== String(groupId));
          return [...filtered, ...msgs];
        });
      }
    } catch (e) {
      console.error('Error fetching group messages', e);
    }
  }, [isLiveSession, authHeaders]);

  const createGroup = async (name, members) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/groups`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            Authorization: `Bearer ${currentUser.token}` 
        },
        body: JSON.stringify({ name, members })
      });
      if (res.ok) {
        const newGroup = await res.json();
        setGroups(prev => [newGroup, ...prev]);
        showToast('Group created successfully!', 'success');
        
        // Notify socket to join room
        if (socketRef.current) {
            socketRef.current.emit('join_group_room', newGroup._id);
        }
        return true;
      }
      return false;
    } catch (e) {
      console.error('Error creating group', e);
      return false;
    }
  };

  const sendGroupMessage = (groupId, text, attachment = null, replyToId = null) => {
    if (socketRef.current) {
      socketRef.current.emit('send_group_message', { groupId, text, attachment, replyToId });
    }
  };

  const editGroupMessage = (id, newText) => {
    if (!socketRef.current) return;
    socketRef.current.emit('edit_group_message', { messageId: id, newText: newText.trim() });
  };

  const deleteGroupMessage = (id) => {
    if (!socketRef.current) return;
    socketRef.current.emit('delete_group_message', id);
  };

  const leaveGroup = async (groupId) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/groups/${groupId}/leave`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentUser.token}` }
      });
      if (res.ok) {
        setGroups(prev => prev.filter(g => g._id !== groupId));
        showToast('Left group successfully', 'success');
        return true;
      }
      return false;
    } catch (e) {
      console.error('Error leaving group', e);
      return false;
    }
  };

  const deleteGroup = async (groupId) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/groups/${groupId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${currentUser.token}` }
      });
      if (res.ok) {
        setGroups(prev => prev.filter(g => g._id !== groupId));
        showToast('Group deleted successfully', 'success');
        return true;
      }
      return false;
    } catch (e) {
      console.error('Error deleting group', e);
      return false;
    }
  };

  const fetchSocieties = useCallback(async () => {
    if (!isLiveSession) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/societies`, {
        headers: authHeaders(),
        credentials: 'include'
      });
      if (res.ok) setSocieties(await res.json());
    } catch (e) {
      console.error('Error fetching societies', e);
    }
  }, [isLiveSession, authHeaders]);

  const fetchAnnouncements = useCallback(async () => {
    if (!isLiveSession) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/societies/announcements`, {
        headers: authHeaders(),
        credentials: 'include'
      });
      if (res.ok) setSocietyAnnouncements(await res.json());
    } catch (e) {
      console.error('Error fetching announcements', e);
    }
  }, [isLiveSession, authHeaders]);

  const fetchPosts = useCallback(async () => {
    if (!isLiveSession) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/posts`, {
        headers: authHeaders(),
        credentials: 'include'
      });
      if (res.ok) setPosts(await res.json());
    } catch (e) {
      console.error('Error fetching posts', e);
    }
  }, [isLiveSession, authHeaders]);

  const createAnnouncement = async (societyId, title, text, isPinned = false) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/societies/${societyId}/announcements`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            Authorization: `Bearer ${currentUser.token}` 
        },
        body: JSON.stringify({ title, text, isPinned })
      });
      if (res.ok) {
        const newAnn = await res.json();
        setSocietyAnnouncements(prev => [newAnn, ...prev]);
        showToast('Announcement posted successfully!', 'success');
        return true;
      } else {
        const err = await res.json();
        showToast(err.message || 'Failed to post announcement', 'error');
        return false;
      }
    } catch (e) {
      console.error('Error creating announcement', e);
      showToast('Network error', 'error');
      return false;
    }
  };

  const createSociety = async (name, description, icon) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/societies`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            Authorization: `Bearer ${currentUser.token}` 
        },
        body: JSON.stringify({ name, description, icon })
      });
      if (res.ok) {
        const newSoc = await res.json();
        setSocieties(prev => [...prev, newSoc]);
        showToast('Society created successfully!', 'success');
        return true;
      } else {
        const err = await res.json();
        showToast(err.message || 'Failed to create society', 'error');
        return false;
      }
    } catch (e) {
      console.error('Error creating society', e);
      showToast('Network error', 'error');
      return false;
    }
  };

  const createPost = async (content) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/posts`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            Authorization: `Bearer ${currentUser.token}` 
        },
        body: JSON.stringify({ content })
      });
      if (res.ok) {
        const newPost = await res.json();
        setPosts(prev => [newPost, ...prev]);
        showToast('Post created successfully!', 'success');
        return true;
      }
      showToast('Failed to create post', 'error');
      return false;
    } catch (e) {
      console.error('Error creating post', e);
      showToast('Network error', 'error');
      return false;
    }
  };

  const togglePostLike = async (postId) => {
    if (!isLiveSession) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/posts/${postId}/like`, {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include'
      });
      if (res.ok) {
        const data = await res.json();
        setPosts(prev => prev.map(p => p.id === postId ? { ...p, likes: data.likes } : p));
      } else {
        showToast('Failed to update like', 'error');
      }
    } catch (e) {
      console.error('Error toggling like', e);
      showToast('Network error', 'error');
    }
  };

  const addPostComment = async (postId, text) => {
    if (!isLiveSession || !text.trim()) return false;
    try {
      const res = await fetch(`${API_BASE_URL}/api/posts/${postId}/comment`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({ text: text.trim() })
      });
      if (res.ok) {
        const newComment = await res.json();
        setPosts(prev => prev.map(p => p.id === postId ? { ...p, comments: [...(p.comments || []), newComment] } : p));
        return true;
      }
      showToast('Failed to post comment', 'error');
      return false;
    } catch (e) {
      console.error('Error adding comment', e);
      showToast('Network error', 'error');
      return false;
    }
  };

  useEffect(() => {
    if (!isLiveSession) return;

    fetchStudents();
    fetchNotifications();
    fetchGlobalMessages();
    fetchPrivateMessages();
    fetchSocieties();
    fetchAnnouncements();
    fetchPosts();
    fetchGroups();

    socketRef.current = io(API_BASE_URL, {
      auth: { token: currentUser.token },
      withCredentials: true,
      transports: ['websocket', 'polling']
    });

    socketRef.current.on('receive_global_message', (msg) => {
      setGlobalMessages(prev => [...prev, msg]);
    });

    socketRef.current.on('update_global_message', (data) => {
      setGlobalMessages(prev => prev.map(msg => 
        msg.id === data.messageId 
          ? { ...msg, text: data.newText, isEdited: data.isEdited }
          : msg
      ));
    });

    socketRef.current.on('message_deleted', (messageId) => {
      setGlobalMessages(prev => prev.filter(msg => msg.id !== messageId));
    });

    socketRef.current.on('update_reactions', (data) => {
      setGlobalMessages(prev => prev.map(msg => 
        msg.id === data.messageId 
          ? { ...msg, reactions: data.reactions }
          : msg
      ));
    });

    socketRef.current.on('online_users_update', (count) => {
      setOnlineUsersCount(count);
    });

    socketRef.current.on('user_status_change', (data) => {
      setStudents(prev => prev.map(std => 
        std.id === data.userId ? { ...std, isOnline: data.isOnline } : std
      ));
    });

    // Private message listeners
    socketRef.current.on('receive_private_message', (msg) => {
      setPrivateMessages(prev => {
        const senderId = String(msg.senderId?._id || msg.senderId);
        const receiverId = String(msg.receiverId?._id || msg.receiverId);
        const decryptedMsg = { ...msg, text: decryptMessage(msg.text, senderId, receiverId) };
        return [...prev, decryptedMsg];
      });
    });

    socketRef.current.on('update_private_message', (data) => {
      setPrivateMessages(prev => prev.map(msg => {
        if (msg.id === data.messageId) {
          const senderId = String(msg.senderId?._id || msg.senderId);
          const receiverId = String(msg.receiverId?._id || msg.receiverId);
          return { ...msg, text: decryptMessage(data.newText, senderId, receiverId), isEdited: data.isEdited };
        }
        return msg;
      }));
    });

    socketRef.current.on('private_message_deleted', (messageId) => {
      setPrivateMessages(prev => prev.filter(msg => msg.id !== messageId));
    });

    socketRef.current.on('private_messages_read', (readerId) => {
      setPrivateMessages(prev => prev.map(msg => 
        msg.conversationId === readerId && !msg.read
          ? { ...msg, read: true }
          : msg
      ));
    });

    // Group message listeners
    socketRef.current.on('receive_group_message', (msg) => {
      setGroupMessages(prev => [...prev, msg]);
    });

    socketRef.current.on('update_group_message', (data) => {
      setGroupMessages(prev => prev.map(msg =>
        msg.id === data.messageId
          ? { ...msg, text: data.newText, isEdited: data.isEdited }
          : msg
      ));
    });

    socketRef.current.on('group_message_deleted', (data) => {
      setGroupMessages(prev => prev.filter(msg => msg.id !== data.messageId));
    });

    return () => {
      if (socketRef.current) socketRef.current.disconnect();
      socketRef.current = null;
    };
  }, [
    isLiveSession,
    currentUser?.token,
    fetchStudents,
    fetchNotifications,
    fetchGlobalMessages,
    fetchPrivateMessages,
    fetchSocieties,
    fetchAnnouncements,
    fetchPosts,
    fetchGroups
  ]);

  const requestOtp = async (email, type = 'register') => {
    try {
      const normalized = email.trim().toLowerCase();
      if (!COLLEGE_EMAIL_REGEX.test(normalized)) {
        showToast('Please use your @indoreinstitute.com email.', 'error');
        return false;
      }

      const response = await fetch(`${API_BASE_URL}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: normalized, type }),
      });

      const data = await response.json();
      if (!response.ok) {
        showToast(data.message || 'Failed to send OTP', 'error');
        return false;
      }

      showToast('OTP sent successfully to your email', 'success');
      return true;
    } catch (error) {
      console.error('Error sending OTP:', error);
      showToast('Server error. Please try again later.', 'error');
      return false;
    }
  };

  const handleRegister = async (name, email, password, otp) => {
    try {
      const normalized = email.trim().toLowerCase();
      if (!COLLEGE_EMAIL_REGEX.test(normalized)) {
        showToast('Please use your @indoreinstitute.com email.', 'error');
        return false;
      }

      const collegeId = normalized.split('@')[0].toUpperCase();
      const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: name.trim(), email: normalized, collegeId, password, otp: otp.trim() }),
      });
      const data = await response.json();
      
      if (!response.ok) {
        showToast(data.message || 'Registration failed', 'error');
        return false;
      }
      
      setCurrentUser({ ...data, id: data._id });
      showToast(`Welcome ${data.name}! 🎉`, 'success');
      return true;
    } catch (error) {
      console.error(error);
      showToast('Network error. Is the backend running?', 'error');
      return false;
    }
  };

  const handleResetPassword = async (email, otp, newPassword) => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: email.trim().toLowerCase(), otp: otp.trim(), newPassword }),
      });
      const data = await response.json();
      
      if (!response.ok) {
        showToast(data.message || 'Password reset failed', 'error');
        return false;
      }
      
      showToast('Password reset successfully! Please sign in.', 'success');
      return true;
    } catch (error) {
      console.error(error);
      showToast('Network error. Is the backend running?', 'error');
      return false;
    }
  };

  const handleLogin = async (emailOrId, password) => {
    if (!emailOrId.trim() || !password.trim()) {
      showToast('Please enter your email or college ID and password.', 'error');
      return false;
    }
    
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ emailOrId: emailOrId.trim(), password }),
      });
      const data = await response.json();
      
      if (!response.ok) {
        showToast(data.message || 'Login failed', 'error');
        return false;
      }
      
      setCurrentUser({ ...data, id: data._id });
      setActiveTab('dashboard');
      showToast(`Welcome back, ${data.name}! 👋`, 'success');
      return true;
    } catch (error) {
      console.error(error);
      showToast('Network error. Is the backend running?', 'error');
      return false;
    }
  };

  const handleLogout = async () => {
    try {
      if (isLiveSession) {
        await fetch(`${API_BASE_URL}/api/auth/logout`, {
          method: 'POST',
          credentials: 'include'
        });
      }
    } catch (e) {
      console.error('Logout request failed:', e);
    }
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setCurrentUser(null);
    setStudents([]);
    setSocieties([]);
    setSocietyAnnouncements([]);
    setGlobalMessages([]);
    setPrivateMessages([]);
    setGroups([]);
    setGroupMessages([]);
    setPosts([]);
    setNotifications([]);
    setOnlineUsersCount(0);
    setActiveTab('dashboard');
    showToast('Logged out successfully.', 'success');
  };

  const createDummyAccount = () => {
    if (localUser && !localUser.isDummy) {
      localStorage.setItem('cp_admin_backup', JSON.stringify(localUser));
    }
    const dummyUser = {
      _id: 'dummy_' + Date.now(),
      name: 'Test Admin',
      email: 'test@indoreinstitute.com',
      collegeId: '0832CS999999',
      role: 'user',
      isOnboarded: false,
      token: 'dummy_token',
      isDummy: true
    };
    setCurrentUser(dummyUser);
    setActiveTab('chat');
    showToast('Dummy session started! Sandbox mode active.', 'success');
  };

  const exitDummyMode = () => {
    const backup = localStorage.getItem('cp_admin_backup');
    if (backup) {
      setCurrentUser(JSON.parse(backup));
      localStorage.removeItem('cp_admin_backup');
      setActiveTab('admin');
      showToast('Sandbox mode exited. Restored admin session.', 'success');
    } else {
      handleLogout();
    }
  };

  const sendGlobalMessage = (text, attachment = null, replyToId = null) => {
    if ((!text.trim() && !attachment) || !currentUser || !socketRef.current) return;

    // Rate Limiting for Global Messages (Max 10 per minute)
    const now = Date.now();
    const recentMessages = globalMessageHistory.filter(time => now - time < 60000);
    if (recentMessages.length >= 10) {
      showToast("Thoda slow karo! 1 minute mein max 10 messages hi bhej sakte ho.", "error");
      return;
    }
    setGlobalMessageHistory([...recentMessages, now]);

    socketRef.current.emit('send_global_message', { text: text.trim(), attachment, replyToId });
  };

  const editGlobalMessage = (id, newText) => {
    if (!socketRef.current) return;
    socketRef.current.emit('edit_global_message', { messageId: id, newText: newText.trim() });
  };

  const deleteGlobalMessage = (id) => {
    if (!socketRef.current) return;
    socketRef.current.emit('delete_global_message', id);
  };

  const addReactionToMessage = (messageId, emoji) => {
    if (!socketRef.current) return;
    socketRef.current.emit('react_global_message', { messageId, emoji });
  };

  const sendConnectRequest = async (id) => {
    const now = Date.now();
    const recentConnections = connectionHistory.filter(time => now - time < 86400000);
    
    const targetStudent = students.find(s => s.id === id);
    if (targetStudent && targetStudent.connectionStatus === 'not_connected') {
      if (recentConnections.length >= 10) {
        showToast("Daily limit reached. You can only send 10 connection requests per 24 hours.", "error");
        return;
      }
      setConnectionHistory([...recentConnections, now]);
    }

    setStudents(prev => prev.map(std => {
      if (std.id !== id) return std;
      if (std.connectionStatus === 'not_connected') return { ...std, connectionStatus: 'pending_sent' };
      return std;
    }));

    try {
      const res = await fetch(`${API_BASE_URL}/api/users/connect/${id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentUser.token}` }
      });
      if (!res.ok) {
        const data = await res.json();
        showToast(data.message || 'Failed to connect', 'error');
        setStudents(prev => prev.map(std => std.id === id ? { ...std, connectionStatus: 'not_connected' } : std));
        return;
      }
      showToast('Connection request sent!', 'success');
      fetchNotifications();
    } catch (e) {
      setStudents(prev => prev.map(std => std.id === id ? { ...std, connectionStatus: 'not_connected' } : std));
      showToast('Network error', 'error');
    }
  };

  const acceptConnectRequest = async (id) => {
    const student = students.find(s => s.id === id);
    // Optimistic UI update
    setStudents(prev => prev.map(std => std.id === id ? { ...std, connectionStatus: 'connected' } : std));
    setNotifications(prev => prev.filter(n => !(n.type === 'connection_request' && n.senderId === id)));
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/accept/${id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentUser.token}` }
      });
      if (res.ok) {
        showToast('Connection accepted!', 'success');
        fetchStudents();
        fetchNotifications();
      } else {
        const data = await res.json();
        showToast(data.message || 'Failed to accept request', 'error');
        fetchStudents(); // Revert on failure
        fetchNotifications();
      }
    } catch (e) {
      showToast('Network error', 'error');
      fetchStudents();
      fetchNotifications();
    }
  };

  const rejectConnectRequest = async (id) => {
    const student = students.find(s => s.id === id);
    // Optimistic UI update
    setStudents(prev => prev.map(std => std.id === id ? { ...std, connectionStatus: 'not_connected' } : std));
    setNotifications(prev => prev.filter(n => !( (n.type === 'connection_request' || (n.message && n.message.toLowerCase().includes('request'))) && (n.senderId === id || n.relatedUserId === id || n.userId === id || n.fromUserId === id || (student && n.message && (n.message.includes(student.name) || n.message.includes(student.anonUsername)))) )));
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/reject/${id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentUser.token}` }
      });
      if (res.ok) {
        showToast('Connection rejected', 'info');
        fetchStudents();
        fetchNotifications();
      } else {
        showToast('Failed to reject request', 'error');
        fetchStudents(); // Revert on failure
        fetchNotifications();
      }
    } catch (e) {
      showToast('Network error', 'error');
      fetchStudents();
      fetchNotifications();
    }
  };

  const toggleSocietyJoin = async (id) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/societies/${id}/toggle-join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentUser.token}` }
      });
      if (res.ok) {
        const data = await res.json();
        showToast(data.message, 'success');
        setSocieties(prev => prev.map(soc => 
          soc.id === id ? { ...soc, joined: data.joined, membersCount: data.membersCount } : soc
        ));
      } else {
        showToast('Failed to toggle society membership', 'error');
      }
    } catch (e) {
      showToast('Network error', 'error');
    }
  };

  const updateProfile = async (updatedProfile) => {
    if (currentUser?.isDummy) {
      setCurrentUser(prev => ({ ...prev, ...updatedProfile }));
      showToast('Profile updated (sandbox mode)!', 'success');
      return true;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/profile`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify(updatedProfile)
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Failed to update profile', 'error');
        return false;
      }
      setCurrentUser(prev => ({ ...prev, ...data, id: data._id, token: prev.token }));
      showToast('Profile updated successfully!', 'success');
      return true;
    } catch (e) {
      console.error('Error updating profile:', e);
      showToast('Network error while updating profile', 'error');
      return false;
    }
  };

  const updateSettings = async (settings) => {
    if (currentUser?.isDummy) {
      setCurrentUser(prev => ({ ...prev, settings }));
      showToast('Settings saved (sandbox mode)!', 'success');
      return true;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/settings`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify(settings)
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Failed to save settings', 'error');
        return false;
      }
      setCurrentUser(prev => ({ ...prev, settings: data.settings }));
      showToast('Settings saved successfully!', 'success');
      return true;
    } catch (e) {
      console.error('Error saving settings:', e);
      showToast('Network error while saving settings', 'error');
      return false;
    }
  };

  const updatePassword = async (currentPassword, newPassword) => {
    if (currentUser?.isDummy) {
      showToast('Password change disabled in sandbox mode.', 'error');
      return false;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/password`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Failed to update password', 'error');
        return false;
      }
      showToast('Password updated successfully!', 'success');
      return true;
    } catch (e) {
      console.error('Error updating password:', e);
      showToast('Network error while updating password', 'error');
      return false;
    }
  };

  const completeOnboarding = async (onboardingData) => {
    if (currentUser?.isDummy) {
      setCurrentUser(prev => ({ 
        ...prev, 
        ...onboardingData, 
        isOnboarded: true 
      }));
      showToast('Dummy Onboarding Complete! 🚀', 'success');
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/onboarding`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${currentUser?.token}`
        },
        body: JSON.stringify(onboardingData),
      });

      if (!response.ok) {
        showToast('Failed to save profile. Please try again.', 'error');
        return;
      }

      const updatedUser = await response.json();
      setCurrentUser(prev => ({ 
        ...prev, 
        ...updatedUser, 
        ...onboardingData, // Merge local choices last to override backend generic defaults
        id: updatedUser._id, 
        token: prev.token, 
        isOnboarded: true 
      }));
      showToast('Welcome to CampusPulse! 🚀', 'success');
    } catch (error) {
      console.error(error);
      showToast('Network error while saving profile.', 'error');
    }
  };

  const markNotificationsAsRead = async () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    if (!isLiveSession) return;
    try {
      await fetch(`${API_BASE_URL}/api/users/notifications/read`, {
        method: 'PUT',
        headers: authHeaders(),
        credentials: 'include'
      });
    } catch (e) {
      console.error('Error marking notifications read', e);
    }
  };

  const sendPrivateMessage = (receiverId, text, attachment = null, replyToId = null) => {
    if ((!text.trim() && !attachment) || !currentUser || !socketRef.current) return;

    if (currentUser.blockedUsers?.includes(receiverId)) {
      showToast("You cannot send messages to a blocked user.", "error");
      return;
    }

    const encryptedText = text.trim() ? encryptMessage(text.trim(), currentUser.id, receiverId) : '';
    socketRef.current.emit('send_private_message', { receiverId, text: encryptedText, attachment, replyToId });
  };

  const editPrivateMessage = (id, newText) => {
    if (!socketRef.current) return;
    const msg = privateMessages.find(m => m.id === id);
    if (!msg) return;
    // Use senderId + receiverId directly for consistent E2EE key
    const senderId = String(msg.senderId?._id || msg.senderId);
    const receiverId = String(msg.receiverId?._id || msg.receiverId);
    const encryptedText = encryptMessage(newText.trim(), senderId, receiverId);
    socketRef.current.emit('edit_private_message', { messageId: id, newText: encryptedText });
  };

  const deletePrivateMessage = (id) => {
    if (!socketRef.current) return;
    socketRef.current.emit('delete_private_message', id);
  };

  const markPrivateConversationAsRead = (conversationUserId) => {
    if (!socketRef.current) return;
    socketRef.current.emit('mark_private_read', conversationUserId);
    
    // Optimistically update local state
    setPrivateMessages(prev => prev.map(msg => {
      if (msg.senderId === conversationUserId && !msg.read) {
        return { ...msg, read: true };
      }
      return msg;
    }));
  };

  const reportUser = async (userId) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/${userId}/report`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentUser.token}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.isSuspended) {
          showToast(`User has been automatically suspended due to multiple reports.`, "info");
        } else {
          showToast("User reported successfully. Thank you for keeping the campus safe.", "success");
        }
        setStudents(prev => prev.map(std => std.id === userId ? { ...std, reportCount: data.reportCount, isSuspended: data.isSuspended } : std));
      } else {
        showToast('Failed to report user', 'error');
      }
    } catch (e) {
      showToast('Network error', 'error');
    }
  };

  const blockUser = async (userId) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/${userId}/block`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentUser.token}` }
      });
      if (res.ok) {
        const data = await res.json();
        showToast("User blocked. You will no longer see their messages or profile.", "success");
        setCurrentUser(prev => ({ ...prev, blockedUsers: data.blockedUsers }));
        
        // Also refetch students/messages to remove them from view immediately
        fetchStudents();
        fetchPrivateMessages();
        fetchGlobalMessages();
      } else {
        showToast('Failed to block user', 'error');
      }
    } catch (e) {
      showToast('Network error', 'error');
    }
  };

  const fetchAdminUsers = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/users`, {
        headers: { Authorization: `Bearer ${currentUser.token}` }
      });
      if (res.ok) {
        return await res.json();
      }
      return [];
    } catch (e) {
      console.error('Error fetching admin users', e);
      return [];
    }
  };

  const toggleSuspendUserAdmin = async (userId) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/users/${userId}/toggle-suspend`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentUser.token}` }
      });
      if (res.ok) {
        const data = await res.json();
        showToast(data.message, 'success');
        return true;
      } else {
        const err = await res.json();
        showToast(err.message || 'Failed to toggle suspension', 'error');
        return false;
      }
    } catch (e) {
      showToast('Network error', 'error');
      return false;
    }
  };

  const installPWA = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      showToast('App installed successfully!', 'success');
    }
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        activeTab,
        setActiveTab,
        students,
        globalMessages,
        onlineUsersCount,
        societies,
        societyAnnouncements,
        notifications,
        privateMessages,
        posts,
        setPosts,
        createPost,
        togglePostLike,
        addPostComment,
        groups,
        groupMessages,
        createGroup,
        sendGroupMessage,
        editGroupMessage,
        deleteGroupMessage,
        fetchGroupMessages,
        leaveGroup,
        deleteGroup,
        uploadImage,
        unreadPrivateCount,
        toast,
        showToast,
        handleLogin,
        requestOtp,
        handleRegister,
        handleResetPassword,
        handleLogout,
        createDummyAccount,
        exitDummyMode,
        sendGlobalMessage,
        editGlobalMessage,
        deleteGlobalMessage,
        addReactionToMessage,
        sendConnectRequest,
        acceptConnectRequest,
        rejectConnectRequest,
        toggleSocietyJoin,
        updateProfile,
        updateSettings,
        updatePassword,
        completeOnboarding,
        markNotificationsAsRead,
        sendPrivateMessage,
        editPrivateMessage,
        deletePrivateMessage,
        markPrivateConversationAsRead,
        reportUser,
        blockUser,
        fetchAdminUsers,
        toggleSuspendUserAdmin,
        fetchPosts,
        createAnnouncement,
        createSociety,
        deferredPrompt,
        installPWA
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
