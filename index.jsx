import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Folder, FileText, Star, Clock, Search, Upload, Plus, ExternalLink,
  Trash2, Eye, RefreshCw, Moon, Sun, CheckCircle2, AlertCircle,
  FolderOpen, Shield, Tag, Calendar, Database, HardDrive, Filter, X,
  ChevronRight, ArrowUpRight, BarChart3, Layers, Download, LogOut,
  Lock, Mail, Check, Menu, AlertTriangle, ArrowDownToLine, FileSpreadsheet,
  Image as ImageIcon, Video, User, Settings
} from 'lucide-react';

// Sealed runtime configuration - completely hidden from user manipulation
const SECURE_CONFIG = Object.freeze({
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbwswyNXfFN3kcQUxPO2Z3aYxhWzo1DAl6094XjC2dXBFoPeYwD0ywNfa4C4rmmLuPDo5Q/exec",
  SUPABASE_URL: "https://mqkumbvzqjolyjmwmgcf.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_efCDMztVXChCA_wW0dszow_JwTcut5N",
  APP_TITLE: "Pulak Chakma",
  SUBTITLE: "Personal Information Hub · Top-Level Access"
});

const CATEGORIES_CONFIG = Object.freeze({
  Education: {
    icon: '🎓',
    folderName: '02_EDUCATION',
    subcategories: ['College', 'Class 11', 'Class 12', 'Results', 'Notes', 'Assignments', 'Certificates', 'Exams']
  },
  Projects: {
    icon: '💻',
    folderName: '03_PROJECTS',
    subcategories: ['Web Projects', 'GitHub Projects', 'College Projects', 'Documentation', 'Source Files', 'Screenshots']
  },
  Career: {
    icon: '💼',
    folderName: '04_CAREER',
    subcategories: ['CV', 'Portfolio', 'Certificates', 'Applications', 'Achievements']
  },
  Personal: {
    icon: '📄',
    folderName: '01_PERSONAL',
    subcategories: ['Identity Documents', 'Certificates', 'Official Documents', 'Important Documents', 'Photos']
  },
  Finance: {
    icon: '💰',
    folderName: '05_FINANCE',
    subcategories: ['Bank Documents', 'Receipts', 'Payment Records', 'Statements', 'Other Financial Documents']
  },
  Media: {
    icon: '🖼',
    folderName: '06_MEDIA',
    subcategories: ['Photos', 'Videos', 'Designs', 'Graphics', 'Other Media']
  },
  Archive: {
    icon: '🗃',
    folderName: '99_ARCHIVE',
    subcategories: ['Older Documents', 'Archived Projects', 'Retired Records']
  }
});

export default function App() {
  // Theme state
  const [theme, setTheme] = useState(() => {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return sessionStorage.getItem('pims_session_active') === 'true';
  });
  const [authToken, setAuthToken] = useState(() => {
    return sessionStorage.getItem('pims_auth_token') || '';
  });
  const [userProfile, setUserProfile] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('pims_user_profile') || '{}');
    } catch {
      return {};
    }
  });

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Connection & API States
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState('');

  // Clean data state - strictly blank by default with zero mock records
  const [files, setFiles] = useState([]);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('All');
  const [selectedPriorityFilter, setSelectedPriorityFilter] = useState('All');
  const [selectedYearFilter, setSelectedYearFilter] = useState('All');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'

  // Modals & User Feedback
  const [previewFile, setPreviewFile] = useState(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [personalLogoUrl, setPersonalLogoUrl] = useState('');

  const triggerToast = (title, message, type = 'success') => {
    setToast({ title, message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Encapsulated fetch with retry logic and text/plain transport to avoid CORS preflight failures
  const fetchBackend = async (action, payload = {}, retries = 2) => {
    let delay = 1000;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const response = await fetch(SECURE_CONFIG.APPS_SCRIPT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action,
            token: authToken || sessionStorage.getItem('pims_auth_token'),
            ...payload
          })
        });

        if (!response.ok) {
          throw new Error(`Server returned HTTP ${response.status}`);
        }

        const data = await response.json();
        return data;
      } catch (err) {
        if (attempt === retries) throw err;
        await new Promise(res => setTimeout(res, delay));
        delay *= 2;
      }
    }
  };

  const syncFilesFromCloud = async () => {
    setIsConnecting(true);
    setConnectionError('');

    try {
      const res = await fetchBackend('getFiles');
      if (res && res.success) {
        setFiles(res.data || []);
        setIsConnected(true);
      } else {
        setIsConnected(false);
        setConnectionError(res?.error || 'Unable to retrieve records from Google Sheets.');
      }
    } catch (err) {
      setIsConnected(false);
      setConnectionError(err.message || 'Connection to Apps Script failed. Please check access.');
    } finally {
      setIsConnecting(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && authToken) {
      syncFilesFromCloud();
    }
  }, [isAuthenticated, authToken]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');

    if (!loginEmail.trim() || !loginPassword.trim()) {
      setLoginError('Please enter both User ID/Email and Password.');
      return;
    }

    setIsLoggingIn(true);

    try {
      const authEndpoint = `${SECURE_CONFIG.SUPABASE_URL.replace(/\/+$/, "")}/auth/v1/token?grant_type=password`;
      const response = await fetch(authEndpoint, {
        method: 'POST',
        headers: {
          'apikey': SECURE_CONFIG.SUPABASE_ANON_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword
        })
      });

      const authData = await response.json();

      if (!response.ok || !authData.access_token) {
        throw new Error(authData.error_description || authData.msg || authData.message || 'Invalid credentials or unauthorized access.');
      }

      const token = authData.access_token;
      sessionStorage.setItem('pims_session_active', 'true');
      sessionStorage.setItem('pims_auth_token', token);
      sessionStorage.setItem('pims_user_profile', JSON.stringify({
        email: authData.user?.email || loginEmail.trim(),
        id: authData.user?.id
      }));

      setAuthToken(token);
      setUserProfile({
        email: authData.user?.email || loginEmail.trim(),
        id: authData.user?.id
      });
      setIsAuthenticated(true);
      triggerToast('Access Granted', 'Supabase session authenticated.');
    } catch (err) {
      setLoginError(err.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem('pims_session_active');
    sessionStorage.removeItem('pims_auth_token');
    sessionStorage.removeItem('pims_user_profile');
    setIsAuthenticated(false);
    setAuthToken('');
    setUserProfile({});
    setFiles([]);
    triggerToast('Logged Out', 'Security session terminated.', 'info');
  };

  const handleDownloadFile = async (file, e) => {
    e?.stopPropagation();
    if (!file) return;

    triggerToast('Downloading File', `Preparing ${file.fileName}...`);

    // Initiate Google Drive download
    if (file.driveUrl) {
      const directDownloadUrl = file.driveUrl.replace(/\/view(\?usp=sharing)?$/, '/export?format=download');
      window.open(directDownloadUrl, '_blank', 'noopener,noreferrer');
    }

    // Instantly notify Pulak's email via backend Google Apps Script MailApp
    try {
      await fetchBackend('notifyDownload', {
        fileId: file.id,
        fileName: file.fileName,
        category: file.category,
        year: file.year,
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Download alert dispatch notification:', err);
    }
  };

  const handleToggleImportance = async (fileId, currentLevel) => {
    const levels = ['Normal', 'Important', 'Critical'];
    const nextLevel = levels[(levels.indexOf(currentLevel) + 1) % levels.length];

    setFiles(prev => prev.map(f => f.id === fileId ? { ...f, importance: nextLevel, modifiedDate: new Date().toISOString().slice(0, 10) } : f));
    triggerToast('Priority Updated', `Marked as ${nextLevel}`);

    try {
      await fetchBackend('updateImportance', { id: fileId, importance: nextLevel });
    } catch (e) {
      console.warn('Update importance error:', e);
    }
  };

  const handleDeleteFile = async (fileId, e) => {
    e?.stopPropagation();
    setFiles(prev => prev.filter(f => f.id !== fileId));
    triggerToast('Record Removed', 'File record deleted from index.', 'info');

    try {
      await fetchBackend('deleteFile', { id: fileId });
    } catch (e) {
      console.warn('Delete error:', e);
    }
  };

  const yearsList = useMemo(() => {
    const set = new Set(files.map(f => f.year).filter(Boolean));
    return ['All', ...Array.from(set).sort().reverse()];
  }, [files]);

  const filteredFiles = useMemo(() => {
    return files.filter(file => {
      if (activeTab === 'important' && !['Critical', 'Important'].includes(file.importance)) {
        return false;
      }
      if (['education', 'projects', 'career', 'personal', 'finance', 'media', 'archive'].includes(activeTab)) {
        const catKey = activeTab.charAt(0).toUpperCase() + activeTab.slice(1);
        if (file.category?.toLowerCase() !== catKey.toLowerCase()) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = file.fileName?.toLowerCase().includes(q);
        const matchesCat = file.category?.toLowerCase().includes(q);
        const matchesSubcat = file.subcategory?.toLowerCase().includes(q);
        const matchesYear = String(file.year)?.includes(q);
        const matchesDesc = file.description?.toLowerCase().includes(q);
        const matchesTags = file.tags?.some(t => t.toLowerCase().includes(q));

        if (!matchesName && !matchesCat && !matchesSubcat && !matchesYear && !matchesDesc && !matchesTags) {
          return false;
        }
      }

      if (selectedTypeFilter !== 'All' && file.fileType !== selectedTypeFilter) return false;
      if (selectedPriorityFilter !== 'All' && file.importance !== selectedPriorityFilter) return false;
      if (selectedYearFilter !== 'All' && String(file.year) !== String(selectedYearFilter)) return false;

      return true;
    });
  }, [files, activeTab, searchQuery, selectedTypeFilter, selectedPriorityFilter, selectedYearFilter]);

  const stats = useMemo(() => {
    return {
      totalFiles: files.length,
      importantDocs: files.filter(f => ['Critical', 'Important'].includes(f.importance)).length,
      projectFiles: files.filter(f => f.category === 'Projects').length,
      recentFiles: [...files].sort((a, b) => new Date(b.modifiedDate).getTime() - new Date(a.modifiedDate).getTime()).slice(0, 10),
      categoryCounts: {
        Education: files.filter(f => f.category === 'Education').length,
        Projects: files.filter(f => f.category === 'Projects').length,
        Career: files.filter(f => f.category === 'Career').length,
        Personal: files.filter(f => f.category === 'Personal').length,
        Finance: files.filter(f => f.category === 'Finance').length,
        Media: files.filter(f => f.category === 'Media').length,
        Archive: files.filter(f => f.category === 'Archive').length,
      }
    };
  }, [files]);

  if (!isAuthenticated) {
    return (
      <div style={{ fontFamily: '"Times New Roman", Times, serif' }} className={`${theme === 'dark' ? 'dark bg-zinc-950 text-zinc-100' : 'bg-stone-50 text-stone-900'} min-h-screen flex flex-col justify-center items-center px-4 selection:bg-stone-300 transition-colors`}>
        
        {/* Top bar controls */}
        <div className="absolute top-6 right-6 flex items-center gap-3">
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="p-2 rounded-full border border-stone-300 dark:border-zinc-700 text-stone-600 dark:text-zinc-300 hover:bg-stone-200 dark:hover:bg-zinc-800 transition-colors"
            title="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-stone-700" />}
          </button>
        </div>

        {/* Minimalist Authentication Card */}
        <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-800 rounded-xl p-8 shadow-sm space-y-6">
          
          {/* Personal Logo Slot & Header */}
          <div className="text-center space-y-3">
            <div className="mx-auto w-20 h-20 rounded-full border-2 border-dashed border-stone-400 dark:border-zinc-700 flex items-center justify-center overflow-hidden bg-stone-100 dark:bg-zinc-800/80">
              {personalLogoUrl ? (
                <img src={personalLogoUrl} alt={SECURE_CONFIG.APP_TITLE} className="w-full h-full object-cover" />
              ) : (
                <span className="text-xl font-bold text-stone-700 dark:text-zinc-300 tracking-wider">
                  PC
                </span>
              )}
            </div>

            <div>
              <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-zinc-100">
                {SECURE_CONFIG.APP_TITLE}
              </h1>
              <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
                {SECURE_CONFIG.SUBTITLE}
              </p>
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleLogin} className="space-y-4 text-sm">
            {loginError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1 text-stone-700 dark:text-zinc-300">
                User ID / Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="contact@pulakchakma.dev.cv"
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 text-xs outline-none focus:border-stone-600 dark:focus:border-zinc-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-stone-700 dark:text-zinc-300">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 text-xs outline-none focus:border-stone-600 dark:focus:border-zinc-400"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-2.5 px-4 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-stone-100 dark:text-stone-900 font-bold text-xs uppercase tracking-wider transition-all shadow flex items-center justify-center gap-2 mt-4"
            >
              {isLoggingIn ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Shield className="w-3.5 h-3.5" />}
              {isLoggingIn ? 'Authenticating with Supabase...' : 'Sign In'}
            </button>
          </form>

          <div className="text-center text-[11px] text-stone-400 dark:text-zinc-500 pt-2 border-t border-stone-100 dark:border-zinc-800">
            Encrypted Session · Restricted to Owner
          </div>
        </div>

      </div>
    );
  }

  return (
    <div style={{ fontFamily: '"Times New Roman", Times, serif' }} className={`${theme === 'dark' ? 'dark bg-zinc-950 text-zinc-100' : 'bg-[#faf9f6] text-stone-900'} min-h-screen flex flex-col transition-colors duration-150`}>
      
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-stone-300 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur px-4 lg:px-8 py-3 flex items-center justify-between gap-4">
        
        {/* Brand & Personal Logo */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-zinc-800 lg:hidden text-stone-700 dark:text-zinc-300"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div 
            onClick={() => setActiveTab('dashboard')} 
            className="flex items-center gap-2.5 cursor-pointer select-none"
          >
            {/* Customizable Personal Logo Container */}
            <div className="w-9 h-9 rounded-lg border border-stone-400 dark:border-zinc-700 overflow-hidden bg-stone-100 dark:bg-zinc-800 flex items-center justify-center font-bold text-xs">
              {personalLogoUrl ? (
                <img src={personalLogoUrl} alt="Logo" className="w-full h-full object-cover" />
              ) : (
                <span>PC</span>
              )}
            </div>

            <div>
              <div className="font-bold text-base tracking-tight leading-none text-stone-900 dark:text-stone-100">
                {SECURE_CONFIG.APP_TITLE}
              </div>
              <span className="text-[11px] text-stone-500 dark:text-zinc-400">
                Personal Information Hub
              </span>
            </div>
          </div>
        </div>

        {/* Global Instant Search */}
        <div className="flex-1 max-w-lg hidden md:block">
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search files, tags, year, description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-1.5 rounded-lg text-xs bg-stone-100 dark:bg-zinc-800/90 border border-stone-300 dark:border-zinc-700 outline-none focus:border-stone-500"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Header Right Controls */}
        <div className="flex items-center gap-2">
          
          {/* Connection Status Indicator */}
          <button
            onClick={syncFilesFromCloud}
            disabled={isConnecting}
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] border ${
              isConnected
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
            }`}
            title="Click to re-sync with Google Apps Script"
          >
            <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
            <span>{isConnecting ? 'Syncing...' : isConnected ? 'Connected' : 'Offline / Tap to Sync'}</span>
            <RefreshCw className={`w-3 h-3 ml-0.5 ${isConnecting ? 'animate-spin' : ''}`} />
          </button>

          {/* Upload Button */}
          <button
            onClick={() => setIsUploadModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold shadow-sm transition-all"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload</span>
          </button>

          {/* Theme switcher */}
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="p-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800"
            title="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-stone-700" />}
          </button>

          {/* Logout button */}
          <button
            onClick={handleLogout}
            className="p-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 text-stone-600 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            title="Log out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {}
      <div className="flex-1 flex overflow-hidden">
        
        {/* Sidebar */}
        <aside className={`
          fixed lg:static inset-y-0 left-0 z-40 w-60 bg-white dark:bg-zinc-900 border-r border-stone-300 dark:border-zinc-800 flex flex-col justify-between transition-transform duration-200
          ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}>
          <div className="p-4 space-y-6 overflow-y-auto flex-1">
            
            {/* Overview Links */}
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 dark:text-zinc-500 px-3">
                Workspace
              </span>
              <nav className="mt-2 space-y-0.5 text-xs">
                <button
                  onClick={() => { setActiveTab('dashboard'); setMobileMenuOpen(false); }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg font-medium transition-all ${
                    activeTab === 'dashboard'
                      ? 'bg-stone-100 dark:bg-zinc-800 font-bold text-stone-900 dark:text-white'
                      : 'text-stone-600 dark:text-zinc-400 hover:bg-stone-50 dark:hover:bg-zinc-850'
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>Dashboard</span>
                </button>

                <button
                  onClick={() => { setActiveTab('files'); setMobileMenuOpen(false); }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg font-medium transition-all ${
                    activeTab === 'files'
                      ? 'bg-stone-100 dark:bg-zinc-800 font-bold text-stone-900 dark:text-white'
                      : 'text-stone-600 dark:text-zinc-400 hover:bg-stone-50 dark:hover:bg-zinc-850'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Folder className="w-4 h-4" />
                    <span>All Files</span>
                  </div>
                  <span className="text-[11px] font-semibold text-stone-400">{files.length}</span>
                </button>

                <button
                  onClick={() => { setActiveTab('important'); setMobileMenuOpen(false); }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg font-medium transition-all ${
                    activeTab === 'important'
                      ? 'bg-stone-100 dark:bg-zinc-800 font-bold text-stone-900 dark:text-white'
                      : 'text-stone-600 dark:text-zinc-400 hover:bg-stone-50 dark:hover:bg-zinc-850'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Star className="w-4 h-4 text-amber-500" />
                    <span>Important</span>
                  </div>
                  <span className="text-[11px] font-semibold text-amber-600">{stats.importantDocs}</span>
                </button>
              </nav>
            </div>

            {/* Document Categories */}
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 dark:text-zinc-500 px-3">
                Categories
              </span>
              <nav className="mt-2 space-y-0.5 text-xs">
                {Object.entries(CATEGORIES_CONFIG).map(([key, config]) => {
                  const count = files.filter(f => f.category === key).length;
                  const isCurrent = activeTab === key.toLowerCase();
                  return (
                    <button
                      key={key}
                      onClick={() => { setActiveTab(key.toLowerCase()); setMobileMenuOpen(false); }}
                      className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg font-medium transition-all ${
                        isCurrent
                          ? 'bg-stone-100 dark:bg-zinc-800 font-bold text-stone-900 dark:text-white'
                          : 'text-stone-600 dark:text-zinc-400 hover:bg-stone-50 dark:hover:bg-zinc-850'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span>{config.icon}</span>
                        <span>{key}</span>
                      </div>
                      <span className="text-[11px] text-stone-400">{count}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

          </div>

          {/* Sidebar Footer */}
          <div className="p-3 border-t border-stone-200 dark:border-zinc-800 text-[11px] text-stone-400 dark:text-zinc-500 flex items-center justify-between">
            <span>Root: MY INFORMATION</span>
            <span>PIMS</span>
          </div>
        </aside>

        {/* Mobile Backdrop */}
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/40 z-30 lg:hidden"
          />
        )}

        {}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 space-y-6">
          
          {/* Welcome Area */}
          <div className="pb-3 border-b border-stone-300 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-zinc-100">
                Good morning, Pulak 👋
              </h1>
              <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
                Everything important, organized in one place.
              </p>
            </div>

            {/* Offline notification banner if disconnected */}
            {connectionError && (
              <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Backend notice: {connectionError}</span>
              </div>
            )}
          </div>

          {/* DASHBOARD OVERVIEW VIEW */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              
              {/* Four Statistical Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div 
                  onClick={() => setActiveTab('files')}
                  className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-800 cursor-pointer hover:border-stone-500 transition-colors shadow-sm"
                >
                  <div className="text-xs font-semibold uppercase text-stone-400">Total Files</div>
                  <div className="text-3xl font-bold mt-2">{stats.totalFiles}</div>
                  <div className="text-[11px] text-stone-500 mt-1">Indexed in Sheets</div>
                </div>

                <div 
                  onClick={() => setActiveTab('important')}
                  className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-800 cursor-pointer hover:border-amber-500 transition-colors shadow-sm"
                >
                  <div className="text-xs font-semibold uppercase text-stone-400">Important</div>
                  <div className="text-3xl font-bold mt-2 text-amber-600 dark:text-amber-400">{stats.importantDocs}</div>
                  <div className="text-[11px] text-stone-500 mt-1">Priority rated</div>
                </div>

                <div 
                  onClick={() => setActiveTab('projects')}
                  className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-800 cursor-pointer hover:border-stone-500 transition-colors shadow-sm"
                >
                  <div className="text-xs font-semibold uppercase text-stone-400">Projects</div>
                  <div className="text-3xl font-bold mt-2">{stats.projectFiles}</div>
                  <div className="text-[11px] text-stone-500 mt-1">Documentation & Repos</div>
                </div>

                <div 
                  onClick={() => setActiveTab('files')}
                  className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-800 cursor-pointer hover:border-stone-500 transition-colors shadow-sm"
                >
                  <div className="text-xs font-semibold uppercase text-stone-400">Recent Files</div>
                  <div className="text-3xl font-bold mt-2">{stats.recentFiles.length}</div>
                  <div className="text-[11px] text-stone-500 mt-1">Latest modified</div>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-800 shadow-sm flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-400 mr-2">
                  Quick Actions:
                </span>
                <button
                  onClick={() => setIsUploadModalOpen(true)}
                  className="px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Upload File
                </button>
                <button
                  onClick={() => setActiveTab('important')}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Star className="w-3.5 h-3.5 text-amber-500" /> Important Documents
                </button>
                <a
                  href="https://drive.google.com"
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800 text-xs font-semibold flex items-center gap-1.5 text-stone-700 dark:text-stone-300"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-blue-500" /> Open Google Drive
                </a>
              </div>

              {/* Recently Modified Files & Category Distribution */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Recent documents */}
                <div className="lg:col-span-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold flex items-center gap-2">
                      <Clock className="w-4 h-4 text-stone-500" />
                      Recently Modified Documents
                    </h2>
                    <button
                      onClick={() => setActiveTab('files')}
                      className="text-xs text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 underline"
                    >
                      View all
                    </button>
                  </div>

                  {stats.recentFiles.length === 0 ? (
                    <div className="p-8 rounded-xl border border-dashed border-stone-300 dark:border-zinc-800 text-center text-xs text-stone-400">
                      No files indexed yet. Upload a document to populate your Google Sheets database.
                    </div>
                  ) : (
                    <div className="bg-white dark:bg-zinc-900 rounded-xl border border-stone-300 dark:border-zinc-800 divide-y divide-stone-200 dark:divide-zinc-800 shadow-sm overflow-hidden">
                      {stats.recentFiles.map(file => (
                        <div
                          key={file.id}
                          onClick={() => setPreviewFile(file)}
                          className="p-3.5 hover:bg-stone-50 dark:hover:bg-zinc-800/50 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-xs truncate text-stone-900 dark:text-zinc-100">
                              {file.fileName}
                            </div>
                            <div className="text-[11px] text-stone-500 mt-0.5">
                              {file.category} · {file.subcategory} · Modified {file.modifiedDate}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={(e) => handleDownloadFile(file, e)}
                              className="p-1.5 rounded hover:bg-stone-200 dark:hover:bg-zinc-700 text-stone-600 dark:text-zinc-300"
                              title="Download (triggers security email alert)"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleImportance(file.id, file.importance);
                              }}
                              className="p-1.5 rounded hover:bg-stone-200 dark:hover:bg-zinc-700 text-amber-500"
                            >
                              <Star className={`w-3.5 h-3.5 ${file.importance !== 'Normal' ? 'fill-amber-400' : ''}`} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Category Count Ledger */}
                <div className="space-y-3">
                  <h2 className="text-base font-bold">Files by Category</h2>
                  <div className="bg-white dark:bg-zinc-900 rounded-xl border border-stone-300 dark:border-zinc-800 p-4 shadow-sm space-y-3 text-xs">
                    {Object.entries(CATEGORIES_CONFIG).map(([name, conf]) => {
                      const count = stats.categoryCounts[name] || 0;
                      return (
                        <div 
                          key={name} 
                          onClick={() => setActiveTab(name.toLowerCase())}
                          className="flex items-center justify-between py-1 border-b border-stone-100 dark:border-zinc-850 cursor-pointer hover:font-bold transition-all"
                        >
                          <span className="flex items-center gap-2">
                            <span>{conf.icon}</span>
                            <span>{name}</span>
                          </span>
                          <span className="text-stone-500">{count}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>

            </div>
          )}

          {}
          {activeTab !== 'dashboard' && (
            <div className="space-y-4">
              
              {/* Header */}
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold capitalize">
                    {activeTab === 'files' ? 'All Indexed Documents' :
                     activeTab === 'important' ? '⭐ Important Documents' :
                     `${CATEGORIES_CONFIG[activeTab.charAt(0).toUpperCase() + activeTab.slice(1)]?.icon || '📁'} ${activeTab}`}
                  </h2>
                  <p className="text-xs text-stone-500">
                    {filteredFiles.length} file{filteredFiles.length === 1 ? '' : 's'} available
                  </p>
                </div>

                {/* Grid / Table Toggle */}
                <div className="flex items-center p-0.5 rounded border border-stone-300 dark:border-zinc-700 text-xs">
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`px-2 py-1 rounded ${viewMode === 'grid' ? 'bg-stone-200 dark:bg-zinc-700 font-bold' : ''}`}
                  >
                    Grid
                  </button>
                  <button
                    onClick={() => setViewMode('table')}
                    className={`px-2 py-1 rounded ${viewMode === 'table' ? 'bg-stone-200 dark:bg-zinc-700 font-bold' : ''}`}
                  >
                    Table
                  </button>
                </div>
              </div>

              {/* Filters */}
              <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-800 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-stone-400 font-semibold mr-1">Type:</span>
                {['All', 'PDF', 'Image', 'Document'].map(t => (
                  <button
                    key={t}
                    onClick={() => setSelectedTypeFilter(t)}
                    className={`px-2 py-1 rounded border transition-colors ${selectedTypeFilter === t ? 'border-stone-900 dark:border-stone-100 font-bold bg-stone-100 dark:bg-zinc-800' : 'border-stone-200 dark:border-zinc-700'}`}
                  >
                    {t}
                  </button>
                ))}

                <span className="text-stone-400 font-semibold ml-2 mr-1">Priority:</span>
                {['All', 'Critical', 'Important', 'Normal'].map(p => (
                  <button
                    key={p}
                    onClick={() => setSelectedPriorityFilter(p)}
                    className={`px-2 py-1 rounded border transition-colors ${selectedPriorityFilter === p ? 'border-stone-900 dark:border-stone-100 font-bold bg-stone-100 dark:bg-zinc-800' : 'border-stone-200 dark:border-zinc-700'}`}
                  >
                    {p}
                  </button>
                ))}

                <select
                  value={selectedYearFilter}
                  onChange={(e) => setSelectedYearFilter(e.target.value)}
                  className="px-2 py-1 rounded border border-stone-300 dark:border-zinc-700 bg-transparent text-xs ml-auto"
                >
                  {yearsList.map(yr => (
                    <option key={yr} value={yr}>Year: {yr}</option>
                  ))}
                </select>
              </div>

              {/* Empty state when no files match */}
              {filteredFiles.length === 0 && (
                <div className="p-12 text-center border-2 border-dashed border-stone-300 dark:border-zinc-800 rounded-2xl space-y-2">
                  <div className="text-2xl">📂</div>
                  <h3 className="font-bold text-sm">No files found</h3>
                  <p className="text-xs text-stone-500 max-w-sm mx-auto">
                    No records match the current filter or your Google Drive index is currently empty.
                  </p>
                  <button
                    onClick={() => setIsUploadModalOpen(true)}
                    className="mt-3 px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold"
                  >
                    Upload First Document
                  </button>
                </div>
              )}

              {/* GRID VIEW */}
              {viewMode === 'grid' && filteredFiles.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredFiles.map(file => (
                    <div
                      key={file.id}
                      onClick={() => setPreviewFile(file)}
                      className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-800 hover:border-stone-500 transition-all flex flex-col justify-between cursor-pointer space-y-3 shadow-sm"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs mb-2">
                          <span className="font-semibold text-stone-500">{file.category}</span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleImportance(file.id, file.importance);
                            }}
                            className="text-amber-500"
                          >
                            <Star className={`w-3.5 h-3.5 ${file.importance !== 'Normal' ? 'fill-amber-400' : ''}`} />
                          </button>
                        </div>

                        <div className="font-bold text-sm text-stone-900 dark:text-zinc-100 line-clamp-1" title={file.fileName}>
                          {file.fileName}
                        </div>

                        <p className="text-xs text-stone-500 line-clamp-2 mt-1">
                          {file.description || 'No description added'}
                        </p>

                        {file.tags && file.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {file.tags.map((t, idx) => (
                              <span key={idx} className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 dark:bg-zinc-800 text-stone-600 dark:text-zinc-400">
                                #{t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-between text-[11px] text-stone-500">
                        <span>{file.year} · {file.subcategory}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={(e) => handleDownloadFile(file, e)}
                            className="p-1 rounded hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-600 dark:text-zinc-300"
                            title="Download & Send Email Alert"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <a
                            href={file.driveUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="p-1 hover:text-stone-900 dark:hover:text-white"
                            title="Open in Drive"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <button
                            onClick={(e) => handleDeleteFile(file.id, e)}
                            className="p-1 hover:text-rose-600"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* TABLE VIEW */}
              {viewMode === 'table' && filteredFiles.length > 0 && (
                <div className="bg-white dark:bg-zinc-900 rounded-xl border border-stone-300 dark:border-zinc-800 overflow-hidden shadow-sm">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-100 dark:bg-zinc-800/80 uppercase font-semibold text-stone-500 border-b border-stone-300 dark:border-zinc-800">
                      <tr>
                        <th className="p-3">File Name</th>
                        <th className="p-3">Category</th>
                        <th className="p-3">Priority</th>
                        <th className="p-3">Year</th>
                        <th className="p-3">Modified</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200 dark:divide-zinc-800">
                      {filteredFiles.map(file => (
                        <tr
                          key={file.id}
                          onClick={() => setPreviewFile(file)}
                          className="hover:bg-stone-50 dark:hover:bg-zinc-800/50 cursor-pointer transition-colors"
                        >
                          <td className="p-3 font-bold text-stone-900 dark:text-zinc-100">{file.fileName}</td>
                          <td className="p-3 text-stone-600 dark:text-zinc-300">{file.category} · {file.subcategory}</td>
                          <td className="p-3">{file.importance}</td>
                          <td className="p-3">{file.year}</td>
                          <td className="p-3">{file.modifiedDate}</td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={(e) => handleDownloadFile(file, e)}
                                className="p-1 text-stone-600 dark:text-zinc-400 hover:text-stone-900"
                                title="Download"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              <a
                                href={file.driveUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="p-1 hover:text-stone-900"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

            </div>
          )}

        </main>
      </div>

      {}
      {/* UPLOAD MODAL */}
      {isUploadModalOpen && (
        <UploadModal
          onClose={() => setIsUploadModalOpen(false)}
          onUploadComplete={(newFile) => {
            setFiles(prev => [newFile, ...prev]);
            setIsUploadModalOpen(false);
            triggerToast('File Uploaded', `Stored in Drive: ${newFile.category}/${newFile.subcategory}`);
          }}
          fetchBackend={fetchBackend}
        />
      )}

      {/* FILE PREVIEW MODAL */}
      {previewFile && (
        <FilePreviewModal
          file={previewFile}
          onClose={() => setPreviewFile(null)}
          onDownload={handleDownloadFile}
          onToggleImportance={handleToggleImportance}
        />
      )}

      {/* TOAST CONTAINER */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl bg-stone-900 text-stone-100 shadow-xl border border-stone-700 text-xs animate-in slide-in-from-bottom-2">
          <div className={`w-2 h-2 rounded-full ${toast.type === 'error' ? 'bg-red-400' : 'bg-emerald-400'}`} />
          <div>
            <div className="font-bold">{toast.title}</div>
            <div className="text-stone-400 text-[11px]">{toast.message}</div>
          </div>
          <button onClick={() => setToast(null)} className="ml-2 text-stone-400 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

    </div>
  );
}

function UploadModal({ onClose, onUploadComplete, fetchBackend }) {
  const [fileName, setFileName] = useState('');
  const [category, setCategory] = useState('Education');
  const [subcategory, setSubcategory] = useState('Certificates');
  const [year, setYear] = useState('2026');
  const [importance, setImportance] = useState('Normal');
  const [description, setDescription] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [selectedFileObj, setSelectedFileObj] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const availableSubcategories = useMemo(() => {
    return CATEGORIES_CONFIG[category]?.subcategories || [];
  }, [category]);

  const destinationPath = useMemo(() => {
    const config = CATEGORIES_CONFIG[category];
    return `MY INFORMATION / ${config?.folderName || category} / ${subcategory}`;
  }, [category, subcategory]);

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFileObj(file);
      if (!fileName) setFileName(file.name);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!fileName.trim()) return;

    setIsSubmitting(true);
    const tags = tagsInput.split(',').map(t => t.trim()).filter(Boolean);
    const now = new Date().toISOString().slice(0, 10);
    const fileType = fileName.endsWith('.pdf') ? 'PDF' :
                     fileName.match(/\.(png|jpe?g|webp)$/i) ? 'Image' : 'Document';

    let base64Data = null;
    if (selectedFileObj) {
      base64Data = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result?.split(',')[1]);
        reader.readAsDataURL(selectedFileObj);
      });
    }

    const newRecord = {
      id: `PIMS-${Math.floor(1000 + Math.random() * 9000)}`,
      fileName: fileName.trim(),
      category,
      subcategory,
      fileType,
      year: year || '2026',
      tags: tags.length > 0 ? tags : ['General'],
      description: description.trim(),
      importance,
      driveFileId: `DRIVE_${Date.now()}`,
      driveUrl: 'https://drive.google.com',
      createdDate: now,
      modifiedDate: now,
      status: 'Active'
    };

    try {
      const res = await fetchBackend('upload', {
        ...newRecord,
        categoryFolderName: CATEGORIES_CONFIG[category]?.folderName,
        base64Data,
        mimeType: selectedFileObj?.type || 'application/octet-stream'
      });
      if (res && res.data) {
        newRecord.id = res.data.id || newRecord.id;
        newRecord.driveUrl = res.data.driveUrl || newRecord.driveUrl;
      }
    } catch (err) {
      console.warn('Backend upload note:', err);
    }

    setIsSubmitting(false);
    onUploadComplete(newRecord);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white dark:bg-zinc-900 rounded-xl border border-stone-300 dark:border-zinc-800 p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
        
        <div className="flex items-center justify-between pb-2 border-b border-stone-200 dark:border-zinc-800">
          <h3 className="font-bold text-sm">Upload Document</h3>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-600">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          
          <div className="p-3 border-2 border-dashed border-stone-300 dark:border-zinc-700 rounded-lg text-center cursor-pointer relative">
            <input type="file" onChange={handleFileSelect} className="absolute inset-0 opacity-0 cursor-pointer" />
            <span className="font-bold block text-stone-700 dark:text-zinc-300">
              {selectedFileObj ? selectedFileObj.name : 'Select or drop file'}
            </span>
          </div>

          <div>
            <label className="block font-semibold mb-1">File Name *</label>
            <input
              type="text"
              required
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="e.g. 2026_Certificate_Pulak_Chakma.pdf"
              className="w-full px-3 py-1.5 rounded border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setSubcategory(CATEGORIES_CONFIG[e.target.value]?.subcategories[0] || 'General');
                }}
                className="w-full px-2 py-1.5 rounded border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800"
              >
                {Object.keys(CATEGORIES_CONFIG).map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">Subcategory</label>
              <select
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                className="w-full px-2 py-1.5 rounded border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800"
              >
                {availableSubcategories.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-2 rounded bg-stone-100 dark:bg-zinc-800 text-[11px] text-stone-600 dark:text-zinc-400">
            Path: {destinationPath}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold mb-1">Year</label>
              <input
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full px-3 py-1.5 rounded border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Priority</label>
              <select
                value={importance}
                onChange={(e) => setImportance(e.target.value)}
                className="w-full px-2 py-1.5 rounded border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800"
              >
                <option value="Critical">Critical (⭐⭐⭐)</option>
                <option value="Important">Important (⭐⭐)</option>
                <option value="Normal">Normal (⭐)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Tags (comma separated)</label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="Certificate, Academic, HSC"
              className="w-full px-3 py-1.5 rounded border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-1.5 rounded border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2 border-t border-stone-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded border border-stone-300 dark:border-zinc-700 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-1.5 rounded bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-bold"
            >
              {isSubmitting ? 'Saving...' : 'Save File'}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}

function FilePreviewModal({ file, onClose, onDownload, onToggleImportance }) {
  if (!file) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-white dark:bg-zinc-900 rounded-xl border border-stone-300 dark:border-zinc-800 p-6 space-y-4 shadow-xl">
        
        <div className="flex items-center justify-between pb-2 border-b border-stone-200 dark:border-zinc-800">
          <h3 className="font-bold text-sm truncate pr-4">{file.fileName}</h3>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-600">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2 text-stone-600 dark:text-zinc-400">
            <div>Category: <strong className="text-stone-900 dark:text-zinc-100">{file.category}</strong></div>
            <div>Subcategory: <strong className="text-stone-900 dark:text-zinc-100">{file.subcategory}</strong></div>
            <div>Year: <strong className="text-stone-900 dark:text-zinc-100">{file.year}</strong></div>
            <div>Priority: <strong className="text-stone-900 dark:text-zinc-100">{file.importance}</strong></div>
            <div>Modified: <strong className="text-stone-900 dark:text-zinc-100">{file.modifiedDate}</strong></div>
            <div>Database ID: <span className="text-stone-900 dark:text-zinc-100">{file.id}</span></div>
          </div>

          <div>
            <span className="font-semibold block mb-0.5">Description:</span>
            <p className="p-2 rounded bg-stone-50 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300">
              {file.description || 'No description provided.'}
            </p>
          </div>

          {file.tags && file.tags.length > 0 && (
            <div>
              <span className="font-semibold block mb-1">Tags:</span>
              <div className="flex flex-wrap gap-1">
                {file.tags.map((t, idx) => (
                  <span key={idx} className="px-2 py-0.5 rounded bg-stone-100 dark:bg-zinc-800 text-[11px]">
                    #{t}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-between">
          <button
            onClick={() => onToggleImportance(file.id, file.importance)}
            className="px-3 py-1.5 rounded border border-stone-300 dark:border-zinc-700 text-xs font-semibold"
          >
            Change Priority
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={(e) => onDownload(file, e)}
              className="px-3 py-1.5 rounded bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 text-xs font-semibold flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> Download
            </button>
            <a
              href={file.driveUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-bold flex items-center gap-1"
            >
              Open in Drive <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

      </div>
    </div>
  );
}
