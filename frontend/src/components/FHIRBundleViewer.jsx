import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Download, Copy, ChevronDown, ChevronRight, CheckCircle2,
  AlertCircle, User, Building2, Shield, FileText, Activity, MessageSquare, Stethoscope
} from 'lucide-react';
import clsx from 'clsx';

const RESOURCE_ICONS = {
  Patient: User,
  Organization: Building2,
  Coverage: Shield,
  Claim: FileText,
  CoverageEligibilityRequest: Activity,
  Communication: MessageSquare,
  Condition: Stethoscope,
  Procedure: Activity,
};

const RESOURCE_COLORS = {
  Patient: '#0ea5e9',
  Organization: '#0d9488',
  Coverage: '#f97316',
  Claim: '#10b981',
  CoverageEligibilityRequest: '#6366f1',
  Communication: '#8b5cf6',
  Condition: '#ef4444',
  Procedure: '#f59e0b',
};

function JsonNode({ data, depth = 0 }) {
  const [expanded, setExpanded] = useState(depth < 2);
  if (data === null) return <span className="text-slate-500">null</span>;
  if (typeof data === 'boolean') return <span className="text-purple-400">{String(data)}</span>;
  if (typeof data === 'number') return <span className="text-yellow-400">{data}</span>;
  if (typeof data === 'string') return <span className="text-emerald-400">"{data}"</span>;

  if (Array.isArray(data)) {
    if (data.length === 0) return <span className="text-slate-400">[]</span>;
    return (
      <span>
        <button onClick={() => setExpanded(v => !v)} className="text-slate-400 hover:text-slate-200">
          {expanded ? '▼' : '▶'} [{data.length}]
        </button>
        {expanded && (
          <div className="ml-4 border-l border-slate-700 pl-3 mt-1 space-y-1">
            {data.map((item, i) => (
              <div key={i}>
                <span className="text-slate-500 text-xs">{i}: </span>
                <JsonNode data={item} depth={depth + 1} />
              </div>
            ))}
          </div>
        )}
      </span>
    );
  }

  if (typeof data === 'object') {
    const keys = Object.keys(data);
    if (keys.length === 0) return <span className="text-slate-400">{'{}'}</span>;
    return (
      <span>
        <button onClick={() => setExpanded(v => !v)} className="text-slate-400 hover:text-slate-200 text-xs">
          {expanded ? '▼' : '▶'} {'{'}…{'}'}
        </button>
        {expanded && (
          <div className="ml-4 border-l border-slate-700/50 pl-3 mt-0.5 space-y-0.5">
            {keys.map(key => (
              <div key={key} className="flex gap-2 items-start">
                <span className="text-sky-400 text-xs flex-shrink-0">{key}:</span>
                <JsonNode data={data[key]} depth={depth + 1} />
              </div>
            ))}
          </div>
        )}
      </span>
    );
  }
  return <span className="text-slate-300">{String(data)}</span>;
}

function ResourceCard({ entry }) {
  const [open, setOpen] = useState(false);
  const rt = entry.resource?.resourceType;
  const Icon = RESOURCE_ICONS[rt] || FileText;
  const color = RESOURCE_COLORS[rt] || '#64748b';

  const getTitle = () => {
    const r = entry.resource;
    if (rt === 'Patient') return r.name?.[0]?.text || r.id;
    if (rt === 'Organization') return r.name || r.id;
    if (rt === 'Coverage') return `Policy: ${r.subscriberId || r.id}`;
    if (rt === 'Claim') return `Claim: ${r.id}`;
    if (rt === 'Condition') return r.code?.text || r.id;
    if (rt === 'Procedure') return r.code?.text || r.id;
    return r.id || rt;
  };

  return (
    <div className="rounded-xl overflow-hidden transition-all duration-150"
      style={{ background: 'rgba(6,13,26,0.7)', border: `1px solid ${color}25` }}>
      <button onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-800/20 transition-colors">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ background: `${color}18`, border: `1px solid ${color}30` }}>
          <Icon className="w-4 h-4" style={{ color }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono" style={{ color }}>{rt}</span>
            <span className="text-slate-300 text-xs truncate">{getTitle()}</span>
          </div>
        </div>
        <ChevronDown className={clsx('w-4 h-4 text-slate-500 transition-transform', open && 'rotate-180')} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }}
            className="overflow-hidden border-t border-slate-800/50">
            <div className="p-4 font-mono text-xs text-slate-300 leading-relaxed overflow-x-auto max-h-80 overflow-y-auto">
              <JsonNode data={entry.resource} depth={0} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function FHIRBundleViewer({ bundle, index, onDownload, onCopy, validation }) {
  const [viewMode, setViewMode] = useState('resources'); // resources | raw
  const entries = bundle.entry || [];
  const resourceTypes = [...new Set(entries.map(e => e.resource?.resourceType))];

  return (
    <div className="card space-y-4">
      <div className="flex items-center gap-4">
        <div>
          <div className="font-display font-semibold text-white">Bundle #{index + 1}</div>
          <div className="text-slate-400 text-xs mt-0.5 font-mono">{bundle.id}</div>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {resourceTypes.map(rt => (
            <span key={rt} className="tag-blue text-xs font-mono">{rt}</span>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex rounded-lg overflow-hidden border border-slate-700">
            <button onClick={() => setViewMode('resources')}
              className={clsx('px-3 py-1.5 text-xs transition-colors', viewMode === 'resources' ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-200')}>
              Resources
            </button>
            <button onClick={() => setViewMode('raw')}
              className={clsx('px-3 py-1.5 text-xs transition-colors border-l border-slate-700', viewMode === 'raw' ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-200')}>
              Raw JSON
            </button>
          </div>
          <button onClick={onCopy} className="btn-secondary text-xs flex items-center gap-1.5">
            <Copy className="w-3.5 h-3.5" /> Copy
          </button>
          <button onClick={onDownload} className="btn-primary text-xs flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> Download
          </button>
        </div>
      </div>

      {/* Validation */}
      {validation && (
        <div className="space-y-2">
          {validation.errors?.map((e, i) => (
            <div key={i} className="flex items-center gap-2 text-xs text-red-400 p-2 rounded-lg bg-red-400/10 border border-red-400/20">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{e}
            </div>
          ))}
          {validation.warnings?.map((w, i) => (
            <div key={i} className="flex items-center gap-2 text-xs text-yellow-400 p-2 rounded-lg bg-yellow-400/10 border border-yellow-400/20">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{w}
            </div>
          ))}
          {validation.suggestions?.map((s, i) => (
            <div key={i} className="flex items-center gap-2 text-xs text-sky-400 p-2 rounded-lg bg-sky-400/10 border border-sky-400/20">
              <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />{s}
            </div>
          ))}
        </div>
      )}

      {/* Content */}
      <AnimatePresence mode="wait">
        {viewMode === 'resources' ? (
          <motion.div key="resources" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-2">
            {entries.map((entry, i) => (
              <ResourceCard key={i} entry={entry} />
            ))}
          </motion.div>
        ) : (
          <motion.div key="raw" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="p-4 rounded-xl font-mono text-xs text-slate-300 leading-relaxed overflow-auto max-h-[600px]"
              style={{ background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(30,58,95,0.4)' }}>
              <JsonNode data={bundle} depth={0} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
