import React, { useContext, useState } from 'react';
import { AppContext } from '../context/AppContext';
import { Bell, User, Shield, Check, Lock } from 'lucide-react';

export default function SettingsView() {
  const { currentUser, setActiveTab, updateSettings, updatePassword, showToast } = useContext(AppContext);

  const initialSettings = currentUser?.settings || {};
  const [messagePermission, setMessagePermission] = useState(initialSettings.messagePermission || 'connections');
  const [notificationsEnabled, setNotificationsEnabled] = useState(initialSettings.notificationsEnabled ?? true);
  const [publicProfile, setPublicProfile] = useState(initialSettings.publicProfile ?? false);
  const [isSaving, setIsSaving] = useState(false);
  const [showSaveMessage, setShowSaveMessage] = useState(false);

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const handleSaveSettings = async () => {
    if (isSaving) return;
    setIsSaving(true);
    const ok = await updateSettings({
      messagePermission,
      publicProfile,
      notificationsEnabled,
    });
    setIsSaving(false);
    if (ok) {
      setShowSaveMessage(true);
      setTimeout(() => setShowSaveMessage(false), 3000);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast('New password must be at least 6 characters.', 'error');
      return;
    }
    setIsUpdatingPassword(true);
    const ok = await updatePassword(currentPassword, newPassword);
    setIsUpdatingPassword(false);
    if (ok) {
      setCurrentPassword('');
      setNewPassword('');
      setShowPasswordForm(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white md:pt-0 pt-[53px] overflow-y-auto pb-[60px] md:pb-0">
      {/* Header */}
      <div className="px-6 md:px-12 py-8 bg-white flex-shrink-0 sticky top-0 z-10 border-b border-zinc-100">
        <div>
          <h2 className="font-black text-[#0f172a] text-[28px] tracking-tight">Settings</h2>
          <p className="text-[15px] text-zinc-500 font-medium mt-1">
            Manage your account preferences, privacy, and security settings.
          </p>
        </div>
      </div>

      <div className="flex-1 px-6 md:px-12 py-8 max-w-4xl w-full space-y-12 pb-20">
        {/* Account Section */}
        <section>
          <h3 className="flex items-center gap-2 text-[15px] font-bold text-emerald-600 tracking-tight mb-6">
            <User className="w-5 h-5" />
            Account
          </h3>

          <div className="border border-zinc-200 rounded-3xl divide-y divide-zinc-200 bg-white shadow-sm overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between p-6 gap-4">
              <div className="flex items-center gap-4">
                <img src={currentUser?.avatar} alt="Profile" className="w-12 h-12 rounded-full border border-zinc-200 object-cover" />
                <div>
                  <h4 className="text-[15px] font-bold text-[#0f172a]">Profile Information</h4>
                  <p className="text-[13px] font-medium text-zinc-500 mt-0.5">Update your display name, bio, branch, year, and avatar.</p>
                </div>
              </div>
              <button
                onClick={() => setActiveTab('profile')}
                className="px-5 py-2 bg-white border border-zinc-200 rounded-xl text-[13px] font-bold text-zinc-700 hover:bg-zinc-50 transition-colors"
              >
                Edit Profile
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between p-6 gap-4">
              <div>
                <h4 className="text-[15px] font-bold text-[#0f172a]">College Email Address</h4>
                <p className="text-[13px] font-medium text-zinc-500 mt-0.5">{currentUser?.email}</p>
              </div>
              <span className="text-xs font-bold text-zinc-400 bg-zinc-50 border border-zinc-200 px-3 py-1.5 rounded-full w-fit">
                Verified · Fixed
              </span>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h4 className="text-[15px] font-bold text-[#0f172a] flex items-center gap-2">
                    <Lock className="w-4 h-4 text-zinc-400" />
                    Password
                  </h4>
                  <p className="text-[13px] font-medium text-zinc-500 mt-0.5">Update your account login password.</p>
                </div>
                <button
                  onClick={() => setShowPasswordForm(prev => !prev)}
                  className="px-5 py-2 bg-white border border-zinc-200 rounded-xl text-[13px] font-bold text-zinc-700 hover:bg-zinc-50 transition-colors w-fit"
                >
                  {showPasswordForm ? 'Cancel' : 'Update Password'}
                </button>
              </div>

              {showPasswordForm && (
                <form onSubmit={handlePasswordSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 6)"
                    className="bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <button
                    type="submit"
                    disabled={isUpdatingPassword}
                    className="px-5 py-2.5 bg-zinc-950 hover:bg-zinc-800 disabled:opacity-50 text-white rounded-xl text-sm font-bold transition-colors"
                  >
                    {isUpdatingPassword ? 'Updating...' : 'Save Password'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* Privacy Section */}
        <section>
          <h3 className="flex items-center gap-2 text-[15px] font-bold text-emerald-600 tracking-tight mb-6">
            <Shield className="w-5 h-5" />
            Privacy
          </h3>

          <div className="border border-zinc-200 rounded-3xl divide-y divide-zinc-200 bg-white shadow-sm overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between p-6 gap-4">
              <div>
                <h4 className="text-[15px] font-bold text-[#0f172a]">Message Permissions</h4>
                <p className="text-[13px] font-medium text-zinc-500 mt-0.5">Control who can send you direct messages.</p>
              </div>
              <select
                value={messagePermission}
                onChange={(e) => setMessagePermission(e.target.value)}
                className="px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-[13px] font-bold text-zinc-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              >
                <option value="connections">Connections Only</option>
                <option value="everyone">Everyone</option>
                <option value="nobody">Nobody</option>
              </select>
            </div>

            <div className="flex items-center justify-between p-6 gap-4">
              <div>
                <h4 className="text-[15px] font-bold text-[#0f172a]">Public Profile Visibility</h4>
                <p className="text-[13px] font-medium text-zinc-500 mt-0.5">Allow non-connections to view your societies and posts.</p>
              </div>
              <button
                type="button"
                onClick={() => setPublicProfile(!publicProfile)}
                className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors shadow-inner ${publicProfile ? 'bg-emerald-500' : 'bg-zinc-300'}`}
              >
                <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform shadow-sm ${publicProfile ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
          </div>
        </section>

        {/* Notifications Section */}
        <section>
          <h3 className="flex items-center gap-2 text-[15px] font-bold text-emerald-600 tracking-tight mb-6">
            <Bell className="w-5 h-5" />
            Notifications
          </h3>

          <div className="border border-zinc-200 rounded-3xl divide-y divide-zinc-200 bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between p-6 gap-4">
              <div>
                <h4 className="text-[15px] font-bold text-[#0f172a]">Push Notifications</h4>
                <p className="text-[13px] font-medium text-zinc-500 mt-0.5">Receive alerts for messages and connection requests.</p>
              </div>
              <button
                type="button"
                onClick={() => setNotificationsEnabled(!notificationsEnabled)}
                className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors shadow-inner ${notificationsEnabled ? 'bg-emerald-500' : 'bg-zinc-300'}`}
              >
                <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform shadow-sm ${notificationsEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
          </div>
        </section>

        <div className="flex items-center gap-4 pt-6">
          <button
            onClick={handleSaveSettings}
            disabled={isSaving}
            className="px-8 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-[14px] transition-all shadow-md hover:shadow-lg"
          >
            {isSaving ? 'Saving...' : 'Save Settings'}
          </button>

          {showSaveMessage && (
            <span className="flex items-center gap-2 px-4 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-[13px] font-bold text-emerald-700 animate-fade-in shadow-sm">
              <Check className="w-4 h-4" />
              Saved!
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
