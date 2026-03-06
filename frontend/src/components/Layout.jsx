import React, { useState, useEffect } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard, Wand2, Database, History, BookOpen,
  Activity, Menu, X, ChevronRight, Zap, Shield
} from 'lucide-react';
import { healthAPI } from '../services/api';
import clsx from 'clsx';

const NAV = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard', exact: true },
  { to: '/convert', icon: Wand2, label: 'Converter' },
  { to: '/schema', icon: Database, label: 'Schema Explorer' },
  { to: '/history', icon: History, label: 'History' },
  { to: '/docs', icon: BookOpen, label: 'API Docs' },
];

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [health, setHealth] = useState(null);
  const location = useLocation();

  useEffect(() => {
    healthAPI.check().then(r => setHealth(r.data)).catch(() => {});
  }, []);

  const llmCount = health ? Object.values(health.llmProviders || {}).filter(Boolean).length : 0;

  return (
    <div className="flex h-screen bg-[#060d1a] overflow-hidden relative">
      {/* Background orbs */}
      <div className="orb orb-1" />
      <div className="orb orb-2" />
      <div className="absolute inset-0 bg-grid pointer-events-none" />

      {/* Sidebar */}
      <AnimatePresence initial={false}>
        {sidebarOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 260, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            className="relative z-20 flex-shrink-0 flex flex-col h-full overflow-hidden"
            style={{ background: 'rgba(8, 15, 30, 0.95)', borderRight: '1px solid rgba(30, 58, 95, 0.4)' }}
          >
            {/* Logo */}
            <div className="px-6 py-6 border-b border-slate-800/50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #0ea5e9, #0d9488)' }}>
                  <Zap className="w-5 h-5 text-white" />
                </div>
                <div>
                  <div className="font-display font-700 text-sm text-white leading-tight">NHCX</div>
                  <div className="text-[10px] text-slate-400 font-body tracking-wider">FHIR CONVERTOR</div>
                </div>
              </div>
            </div>

            {/* Nav */}
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV.map(({ to, icon: Icon, label, exact }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={exact}
                  className={({ isActive }) => clsx(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 group',
                    isActive
                      ? 'text-white' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
                  )}
                  style={({ isActive }) => isActive ? {
                    background: 'rgba(14, 165, 233, 0.1)',
                    border: '1px solid rgba(14, 165, 233, 0.2)'
                  } : { border: '1px solid transparent' }}
                >
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  <span className="font-body">{label}</span>
                  <ChevronRight className="w-3 h-3 ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
                </NavLink>
              ))}
            </nav>

            {/* Health status */}
            <div className="px-4 py-4 border-t border-slate-800/50">
              <div className="rounded-xl p-3" style={{ background: 'rgba(6, 13, 26, 0.8)', border: '1px solid rgba(30, 58, 95, 0.4)' }}>
                <div className="flex items-center gap-2 mb-2">
                  <Activity className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-xs text-slate-400 font-body">System Status</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className={clsx('w-2 h-2 rounded-full', health ? 'bg-emerald-400' : 'bg-slate-600')}
                    style={health ? { boxShadow: '0 0 6px #34d399' } : {}} />
                  <span className="text-xs text-slate-300">{health ? 'Backend Online' : 'Connecting...'}</span>
                </div>
                {health && (
                  <div className="mt-2 flex items-center gap-1">
                    <Shield className="w-3 h-3 text-sky-400" />
                    <span className="text-xs text-slate-400">{llmCount} LLM{llmCount !== 1 ? 's' : ''} Active</span>
                  </div>
                )}
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative z-10">
        {/* Top bar */}
        <header className="flex items-center gap-4 px-6 py-4 border-b border-slate-800/50 flex-shrink-0"
          style={{ background: 'rgba(8, 15, 30, 0.8)', backdropFilter: 'blur(12px)' }}>
          <button onClick={() => setSidebarOpen(v => !v)}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-all">
            {sidebarOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <span className="tag-blue text-xs">ABDM Compliant</span>
            <span className="tag-green text-xs">NHCX v2.0</span>
            <span className="tag-orange text-xs">FHIR R4</span>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="h-full"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
