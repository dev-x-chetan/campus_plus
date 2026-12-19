import React, { useContext, useState } from 'react';
import { AppContext } from '../context/AppContext';
import { Search, ChevronLeft, Share2, Users, ChevronDown, Pin } from 'lucide-react';

const TABS = ['All Societies', 'Academic', 'Arts & Culture', 'Sports', 'Technology'];

const getSocietyCategory = (name = '') => {
  const lower = name.toLowerCase();
  if (lower.includes('code') || lower.includes('coding') || lower.includes('tech') || lower.includes('robot') || lower.includes('ai') || lower.includes('ml') || lower.includes('cyber')) {
    return 'TECHNOLOGY';
  }
  if (lower.includes('culture') || lower.includes('photo') || lower.includes('art') || lower.includes('dance') || lower.includes('sing') || lower.includes('music') || lower.includes('drama')) {
    return 'ARTS & CULTURE';
  }
  if (lower.includes('sport') || lower.includes('esport') || lower.includes('e-sport')) {
    return 'SPORTS';
  }
  return 'ACADEMIC';
};

export default function SocietyHub() {
  const { currentUser, societies, societyAnnouncements, toggleSocietyJoin, createAnnouncement, createSociety, showToast } = useContext(AppContext);
  
  const [activeTab, setActiveTab] = useState('All Societies');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSocietyId, setSelectedSocietyId] = useState(null);
  const [detailTab, setDetailTab] = useState('About');

  const selectedSociety = selectedSocietyId
    ? societies.find(s => s.id === selectedSocietyId) || null
    : null;

  // Announcement state
  const [annTitle, setAnnTitle] = useState('');
  const [annText, setAnnText] = useState('');
  const [isSubmittingAnn, setIsSubmittingAnn] = useState(false);

  // Create Society state
  const [showCreateSociety, setShowCreateSociety] = useState(false);
  const [newSocName, setNewSocName] = useState('');
  const [newSocDesc, setNewSocDesc] = useState('');
  const [newSocIcon, setNewSocIcon] = useState('🎓');
  const [isSubmittingSoc, setIsSubmittingSoc] = useState(false);

  const handleCreateAnnouncement = async (e) => {
      e.preventDefault();
      if (!annTitle.trim() || !annText.trim() || isSubmittingAnn) return;
      setIsSubmittingAnn(true);
      const success = await createAnnouncement(selectedSociety.id, annTitle, annText);
      if (success) {
          setAnnTitle('');
          setAnnText('');
      }
      setIsSubmittingAnn(false);
  };

  const handleCreateSociety = async (e) => {
      e.preventDefault();
      if (!newSocName.trim() || !newSocDesc.trim() || !newSocIcon.trim() || isSubmittingSoc) return;
      setIsSubmittingSoc(true);
      const success = await createSociety(newSocName, newSocDesc, newSocIcon);
      if (success) {
          setNewSocName('');
          setNewSocDesc('');
          setNewSocIcon('🎓');
          setShowCreateSociety(false);
      }
      setIsSubmittingSoc(false);
  };

  // Filter logic based on mockup categories
  const filteredSocieties = societies.filter(s => {
      const matchesSearch = s.name.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;
      
      if (activeTab === 'All Societies') return true;
      
      const name = s.name.toLowerCase();
      if (activeTab === 'Technology') {
          return name.includes('code') || name.includes('tech') || name.includes('robotic') || name.includes('ai') || name.includes('cyber');
      }
      if (activeTab === 'Arts & Culture') {
          return name.includes('culture') || name.includes('photo') || name.includes('art') || name.includes('dance') || name.includes('sing') || name.includes('music') || name.includes('drama');
      }
      if (activeTab === 'Sports') {
          return name.includes('sport') || name.includes('esport') || name.includes('e-sport');
      }
      if (activeTab === 'Academic') {
          return name.includes('academic') || name.includes('science') || name.includes('debate') || name.includes('mun');
      }
      
      return false;
  });

  if (selectedSociety) {
      const societyAnns = (societyAnnouncements || []).filter(a => a.societyId === selectedSociety.id);
      const category = getSocietyCategory(selectedSociety.name);

      const handleShare = async () => {
        try {
          await navigator.clipboard.writeText(`${selectedSociety.name} — ${selectedSociety.description} (${window.location.origin})`);
          showToast('Society link copied to clipboard!', 'success');
        } catch {
          showToast('Could not copy link', 'error');
        }
      };

      return (
          <div className="flex flex-col h-full bg-zinc-50 overflow-y-auto md:pt-0 pt-[53px]">
              {/* Banner Area */}
              <div className="relative h-64 md:h-72 w-full bg-zinc-800 flex-shrink-0">
                  <img 
                    src="https://images.unsplash.com/photo-1541339907198-e08756dedf3f?ixlib=rb-4.0.3&auto=format&fit=crop&w=1200&q=80" 
                    alt="Campus" 
                    className="w-full h-full object-cover opacity-60"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0f172a] via-transparent to-transparent"></div>
                  
                  <button 
                    onClick={() => { setSelectedSocietyId(null); setDetailTab('About'); }}
                    className="absolute top-4 left-4 md:top-6 md:left-6 flex items-center gap-2 bg-white/20 hover:bg-white/30 backdrop-blur-md text-white px-4 py-2 rounded-full text-sm font-bold transition-colors"
                  >
                      <ChevronLeft className="w-4 h-4" />
                      Back to Societies
                  </button>
              </div>

              {/* Society Info Header */}
              <div className="relative px-6 md:px-12 -mt-16 md:-mt-20 z-10 max-w-5xl mx-auto w-full">
                  <div className="flex flex-col md:flex-row md:items-end gap-6 justify-between">
                      <div className="flex flex-col md:flex-row gap-6 md:items-end">
                          <div className="w-24 h-24 md:w-32 md:h-32 rounded-2xl bg-white border-4 border-white shadow-lg overflow-hidden flex items-center justify-center text-4xl">
                              {selectedSociety.icon}
                          </div>
                          <div className="mb-2">
                              <span className="text-emerald-400 font-black tracking-widest text-xs uppercase mb-1 block">{category}</span>
                              <h1 className="text-3xl md:text-5xl font-black text-white tracking-tight mb-2 drop-shadow-md">
                                  {selectedSociety.name}
                              </h1>
                              <p className="text-zinc-200 font-medium max-w-xl text-sm md:text-base leading-relaxed drop-shadow">
                                  {selectedSociety.description}
                              </p>
                          </div>
                      </div>
                      
                      <div className="flex items-center gap-3 md:mb-2 bg-white/10 md:bg-transparent p-4 md:p-0 rounded-2xl backdrop-blur-md md:backdrop-blur-none">
                          <button
                            onClick={handleShare}
                            className="p-3 bg-white hover:bg-zinc-100 text-zinc-900 rounded-xl font-bold flex items-center gap-2 shadow-sm transition-colors border border-zinc-200"
                          >
                              <Share2 className="w-4 h-4" />
                              <span className="hidden md:inline">Share</span>
                          </button>
                          <button 
                            onClick={() => toggleSocietyJoin(selectedSociety.id)}
                            className={`px-8 py-3 rounded-xl font-bold shadow-sm transition-colors
                                ${selectedSociety.joined 
                                    ? 'bg-zinc-200 text-zinc-800 hover:bg-zinc-300' 
                                    : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-500/20'
                                }`}
                          >
                              {selectedSociety.joined ? 'Joined' : 'Join Society'}
                          </button>
                      </div>
                  </div>

                  <div className="flex items-center gap-6 mt-8 border-b border-zinc-200 pb-px text-sm font-bold">
                      {['About', `Announcements (${societyAnns.length})`].map(tab => (
                          <button 
                            key={tab}
                            onClick={() => setDetailTab(tab.startsWith('Announcements') ? 'Announcements' : tab)}
                            className={`pb-4 border-b-2 transition-colors ${
                              (detailTab === tab || (detailTab === 'Announcements' && tab.startsWith('Announcements')))
                                ? 'border-emerald-500 text-zinc-950'
                                : 'border-transparent text-zinc-500 hover:text-zinc-800'
                            }`}
                          >
                              {tab}
                          </button>
                      ))}
                  </div>
              </div>

              {/* Detail Content Area */}
              <div className="max-w-5xl mx-auto w-full px-6 md:px-12 py-8 grid grid-cols-1 md:grid-cols-3 gap-8 pb-20">
                  <div className="md:col-span-1 space-y-6">
                      <div className="bg-white rounded-3xl p-6 border border-zinc-200 shadow-sm">
                          <h3 className="font-black text-xl text-zinc-950 mb-4">About</h3>
                          <p className="text-[14px] text-zinc-600 leading-relaxed font-medium mb-4">
                              {selectedSociety.description}
                          </p>
                          <div className="flex items-center gap-2 text-sm text-zinc-700 font-bold pt-4 border-t border-zinc-100">
                              <Users className="w-4 h-4 text-emerald-600" />
                              {selectedSociety.membersCount} Members
                          </div>
                      </div>

                      {currentUser?.role === 'admin' && (
                          <div className="bg-white rounded-3xl p-6 border border-emerald-200 shadow-sm bg-emerald-50/30">
                              <h3 className="font-black text-lg text-emerald-900 mb-4">Post Announcement</h3>
                              <form onSubmit={handleCreateAnnouncement} className="space-y-3">
                                  <input 
                                      type="text" 
                                      placeholder="Announcement Title"
                                      value={annTitle}
                                      onChange={(e) => setAnnTitle(e.target.value)}
                                      className="w-full bg-white border border-zinc-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500 transition-all"
                                  />
                                  <textarea 
                                      placeholder="Announcement details..."
                                      value={annText}
                                      onChange={(e) => setAnnText(e.target.value)}
                                      className="w-full bg-white border border-zinc-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500 transition-all resize-none min-h-[80px]"
                                  />
                                  <button 
                                      type="submit" 
                                      disabled={isSubmittingAnn || !annTitle.trim() || !annText.trim()}
                                      className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 disabled:bg-emerald-300 text-white font-bold rounded-xl text-sm transition-all"
                                  >
                                      {isSubmittingAnn ? 'Posting...' : 'Post to Campus'}
                                  </button>
                              </form>
                          </div>
                      )}
                  </div>

                  <div className="md:col-span-2 space-y-4">
                      <h3 className="font-black text-xl text-zinc-950">
                        {detailTab === 'Announcements' ? 'All Announcements' : 'Recent Announcements'}
                      </h3>
                      {societyAnns.length === 0 ? (
                        <div className="bg-white rounded-3xl border border-dashed border-zinc-200 p-10 text-center text-zinc-500 text-sm font-medium">
                          No announcements posted for {selectedSociety.name} yet.
                        </div>
                      ) : (
                        societyAnns.map(ann => (
                          <div key={ann.id} className="bg-white rounded-3xl border border-zinc-200 p-6 shadow-sm space-y-2">
                            <div className="flex items-start justify-between gap-3">
                              <h4 className="font-black text-zinc-950 text-base flex items-center gap-2">
                                {ann.isPinned && <Pin className="w-4 h-4 text-emerald-600 shrink-0" />}
                                {ann.title}
                              </h4>
                              <span className="text-xs font-semibold text-zinc-400 whitespace-nowrap">{ann.date}</span>
                            </div>
                            <p className="text-sm text-zinc-600 font-medium leading-relaxed whitespace-pre-wrap">{ann.text}</p>
                          </div>
                        ))
                      )}
                  </div>
              </div>
          </div>
      );
  }

  // --- List View ---
  return (
    <div className="flex flex-col h-full bg-zinc-50 md:pt-0 pt-[53px] overflow-y-auto pb-[60px] md:pb-0">

      {/* Header */}
      <div className="px-6 py-8 bg-white flex-shrink-0 sticky top-0 z-10 border-b border-zinc-200">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h2 className="font-black text-[#0f172a] text-[28px] tracking-tight">Societies</h2>
                <p className="text-[15px] text-zinc-500 font-medium mt-1">
                  Discover communities, connect with peers, and find your space on campus.
                </p>
              </div>

              <div className="relative w-full md:w-72">
                <Search className="absolute left-4 top-3 w-5 h-5 text-zinc-400" />
                <input 
                    type="text" 
                    placeholder="Search societies..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-zinc-100 border-none rounded-2xl pl-11 pr-4 py-3 text-[14px] font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:bg-white transition-all"
                />
              </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-8 pb-2 relative z-20">
              <div className="relative w-full sm:w-64">
                  <button 
                      onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                      className="flex items-center justify-between w-full px-5 py-3 rounded-2xl bg-white border border-zinc-200 shadow-sm text-sm font-bold text-zinc-800 hover:bg-zinc-50 transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  >
                      {activeTab}
                      <ChevronDown className={`w-4 h-4 text-zinc-400 transition-transform duration-300 ${isDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>
                  
                  {isDropdownOpen && (
                      <>
                          <div 
                              className="fixed inset-0 z-20" 
                              onClick={() => setIsDropdownOpen(false)}
                          />
                          <div className="absolute top-full left-0 mt-2 w-full bg-white border border-zinc-200 rounded-2xl shadow-xl overflow-hidden py-2 z-30 animate-in fade-in slide-in-from-top-2 duration-200">
                              {TABS.map(tab => (
                                  <button 
                                    key={tab}
                                    onClick={() => {
                                        setActiveTab(tab);
                                        setIsDropdownOpen(false);
                                    }}
                                    className={`w-full text-left px-5 py-3 text-sm font-bold transition-colors
                                        ${activeTab === tab 
                                            ? 'bg-emerald-50 text-emerald-600' 
                                            : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
                                        }`}
                                  >
                                      {tab}
                                  </button>
                              ))}
                          </div>
                      </>
                  )}
              </div>
              {currentUser?.role === 'admin' && (
                  <button 
                      onClick={() => setShowCreateSociety(!showCreateSociety)}
                      className="whitespace-nowrap px-5 py-2 rounded-full text-sm font-bold bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm transition-all flex-shrink-0"
                  >
                      {showCreateSociety ? 'Cancel' : '+ New Society'}
                  </button>
              )}
          </div>
      </div>

      <div className="flex-1 p-6 max-w-7xl mx-auto w-full">
          
          {showCreateSociety && currentUser?.role === 'admin' && (
              <div className="bg-white rounded-3xl p-6 border border-emerald-200 shadow-sm bg-emerald-50/30 mb-6">
                  <h3 className="font-black text-lg text-emerald-900 mb-4">Create New Society</h3>
                  <form onSubmit={handleCreateSociety} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <input 
                              type="text" 
                              placeholder="Society Name (e.g. Coding Club)"
                              value={newSocName}
                              onChange={(e) => setNewSocName(e.target.value)}
                              className="w-full bg-white border border-zinc-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500 transition-all"
                          />
                          <input 
                              type="text" 
                              placeholder="Icon Emoji (e.g. 💻)"
                              value={newSocIcon}
                              onChange={(e) => setNewSocIcon(e.target.value)}
                              className="w-full bg-white border border-zinc-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500 transition-all"
                          />
                      </div>
                      <textarea 
                          placeholder="Society description..."
                          value={newSocDesc}
                          onChange={(e) => setNewSocDesc(e.target.value)}
                          className="w-full bg-white border border-zinc-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500 transition-all resize-none min-h-[80px]"
                      />
                      <div className="flex justify-end">
                          <button 
                              type="submit" 
                              disabled={isSubmittingSoc || !newSocName.trim() || !newSocDesc.trim()}
                              className="px-6 py-2.5 bg-emerald-500 hover:bg-emerald-600 disabled:bg-emerald-300 text-white font-bold rounded-xl text-sm transition-all"
                          >
                              {isSubmittingSoc ? 'Creating...' : 'Create Society'}
                          </button>
                      </div>
                  </form>
              </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredSocieties.map((society) => (
              <div
                key={society.id}
                className="bg-white rounded-3xl border border-zinc-200 p-6 flex flex-col gap-4 shadow-sm hover:shadow-md hover:border-zinc-300 transition-all duration-300 group"
              >
                  <div className="flex justify-between items-start">
                      <div className="w-14 h-14 rounded-2xl bg-zinc-50 border border-zinc-100 flex items-center justify-center text-2xl shadow-inner group-hover:scale-105 transition-transform duration-300">
                          {society.icon}
                      </div>
                      <span className="text-[10px] font-black tracking-widest text-zinc-400 uppercase bg-zinc-50 px-2.5 py-1 rounded-full border border-zinc-100">
                          {getSocietyCategory(society.name)}
                      </span>
                  </div>

                  <div>
                      <h4 className="font-black text-[#0f172a] text-[19px] tracking-tight">{society.name}</h4>
                      <p className="text-[13px] text-zinc-500 font-medium mt-2 leading-relaxed line-clamp-2 min-h-[40px]">{society.description}</p>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-500 mt-2">
                      <Users className="w-4 h-4 text-zinc-400" />
                      {society.membersCount} Members
                  </div>

                  <div className="flex items-center gap-3 mt-4 pt-4 border-t border-zinc-100">
                      <button 
                        onClick={() => setSelectedSocietyId(society.id)}
                        className="flex-1 py-2.5 rounded-xl text-sm font-bold bg-white text-zinc-600 border border-zinc-200 hover:bg-zinc-50 hover:text-zinc-900 transition-colors"
                      >
                          View Society
                      </button>
                      <button
                        onClick={() => toggleSocietyJoin(society.id)}
                        className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all duration-300 shadow-sm
                            ${society.joined
                            ? 'bg-zinc-100 border border-zinc-200 text-zinc-700 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200'
                            : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-500/20'
                            }`}
                      >
                        {society.joined ? 'Joined' : 'Join'}
                      </button>
                  </div>
              </div>
            ))}
          </div>
      </div>
    </div>
  );
}
