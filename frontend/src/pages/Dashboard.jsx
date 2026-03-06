import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Wand2, FileSpreadsheet, Code2, MessageSquare, CheckCircle2,
  ArrowRight, Zap, Shield, Globe, Layers, Activity, TrendingUp, FileText
} from 'lucide-react';
import { healthAPI, schemaAPI } from '../services/api';

const USE_CASES = [
  {
    id: 'coverage-eligibility',
    icon: Shield,
    title: 'Coverage Eligibility',
    description: 'Check patient insurance coverage and benefits in real-time via NHCX',
    color: '#0ea5e9',
    tag: 'CoverageEligibilityRequest'
  },
  {
    id: 'claim',
    icon: FileText,
    title: 'Claim Submission',
    description: 'Convert and submit institutional claims conforming to NHCX FHIR profiles',
    color: '#0d9488',
    tag: 'Claim'
  },
  {
    id: 'preauth',
    icon: CheckCircle2,
    title: 'Pre-Authorization',
    description: 'Generate pre-auth request bundles for planned procedures and surgeries',
    color: '#f97316',
    tag: 'Claim (preauthorization)'
  },
  {
    id: 'communication',
    icon: MessageSquare,
    title: 'Communication',
    description: 'Bundle medical records, discharge summaries, and documents for NHCX',
    color: '#8b5cf6',
    tag: 'Communication'
  }
];

const INPUT_FORMATS = [
  { icon: FileSpreadsheet, label: 'CSV / Excel', desc: 'Flat file exports from HMIS' },
  { icon: Code2, label: 'HL7 v2.x', desc: 'ADT, ORM, ORU messages' },
  { icon: Globe, label: 'XML / JSON', desc: 'Legacy API responses' },
  { icon: Wand2, label: 'Free Text', desc: 'LLM-powered extraction' },
];

const STATS = [
  { label: 'FHIR Resources', value: '12+' },
  { label: 'SNOMED Codes', value: '50+' },
  { label: 'Input Formats', value: '6' },
  { label: 'NHCX Profiles', value: '8' },
];

const stagger = { animate: { transition: { staggerChildren: 0.07 } } };
const fadeUp = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.4 } }
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [health, setHealth] = useState(null);

  useEffect(() => {
    healthAPI.check().then(r => setHealth(r.data)).catch(() => {});
  }, []);

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-10">
      {/* Hero */}
      <motion.div variants={stagger} initial="initial" animate="animate">
        <motion.div variants={fadeUp} className="mb-2">
          <span className="tag-blue text-xs tracking-widest uppercase font-display">ABDM · NHCX · FHIR R4</span>
        </motion.div>
        <motion.h1 variants={fadeUp} className="font-display text-4xl font-bold text-white leading-tight mb-3">
          Legacy to FHIR,{' '}
          <span className="gradient-text">Intelligently</span>
        </motion.h1>
        <motion.p variants={fadeUp} className="text-slate-400 text-lg max-w-2xl font-body leading-relaxed">
          Transform HL7 v2.x, CSV, XML, and proprietary HMIS data into NHCX-aligned FHIR bundles
          with AI-powered schema mapping and SNOMED CT coding.
        </motion.p>

        <motion.div variants={fadeUp} className="flex items-center gap-4 mt-6">
          <button onClick={() => navigate('/convert')} className="btn-primary flex items-center gap-2">
            <Wand2 className="w-4 h-4" />
            Start Converting
            <ArrowRight className="w-4 h-4" />
          </button>
          <button onClick={() => navigate('/docs')} className="btn-secondary flex items-center gap-2">
            API Documentation
          </button>
        </motion.div>
      </motion.div>

      {/* Stats */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="grid grid-cols-4 gap-4"
      >
        {STATS.map(s => (
          <div key={s.label} className="card text-center">
            <div className="font-display text-3xl font-bold gradient-text mb-1">{s.value}</div>
            <div className="text-slate-400 text-xs font-body">{s.label}</div>
          </div>
        ))}
      </motion.div>

      {/* Use Cases */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
      >
        <div className="flex items-center gap-3 mb-5">
          <Layers className="w-5 h-5 text-sky-400" />
          <h2 className="font-display text-xl font-semibold text-white">Supported Use Cases</h2>
        </div>
        <div className="grid grid-cols-2 gap-4">
          {USE_CASES.map((uc, i) => {
            const Icon = uc.icon;
            return (
              <motion.div
                key={uc.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 * i }}
                onClick={() => navigate(`/convert?useCase=${uc.id}`)}
                className="card cursor-pointer group relative overflow-hidden"
                style={{ borderColor: 'rgba(30, 58, 95, 0.4)' }}
                whileHover={{ y: -2, transition: { duration: 0.15 } }}
              >
                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                  style={{ background: `radial-gradient(circle at 0% 0%, ${uc.color}10, transparent 60%)` }} />
                <div className="relative">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ background: `${uc.color}18`, border: `1px solid ${uc.color}30` }}>
                      <Icon className="w-5 h-5" style={{ color: uc.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-display font-semibold text-white text-sm">{uc.title}</h3>
                      </div>
                      <p className="text-slate-400 text-xs leading-relaxed font-body">{uc.description}</p>
                      <div className="mt-3">
                        <span className="text-xs font-mono" style={{ color: uc.color }}>{uc.tag}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.div>

      {/* Input Formats */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
        <div className="flex items-center gap-3 mb-5">
          <TrendingUp className="w-5 h-5 text-sky-400" />
          <h2 className="font-display text-xl font-semibold text-white">Input Formats</h2>
        </div>
        <div className="grid grid-cols-4 gap-3">
          {INPUT_FORMATS.map(({ icon: Icon, label, desc }, i) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.1 * i }}
              className="card text-center glass-hover cursor-default"
            >
              <div className="w-10 h-10 rounded-xl mx-auto mb-3 flex items-center justify-center"
                style={{ background: 'rgba(14, 165, 233, 0.1)', border: '1px solid rgba(14, 165, 233, 0.2)' }}>
                <Icon className="w-5 h-5 text-sky-400" />
              </div>
              <div className="font-display font-semibold text-white text-sm mb-1">{label}</div>
              <div className="text-slate-500 text-xs font-body">{desc}</div>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* System status */}
      {health && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="card"
        >
          <div className="flex items-center gap-3 mb-4">
            <Activity className="w-5 h-5 text-emerald-400" />
            <h2 className="font-display text-lg font-semibold text-white">System Status</h2>
            <div className="ml-auto flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-400" style={{ boxShadow: '0 0 8px #34d399' }} />
              <span className="text-xs text-emerald-400 font-medium">All Systems Operational</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {Object.entries(health.llmProviders || {}).map(([provider, active]) => (
              <div key={provider} className="flex items-center gap-3 p-3 rounded-xl"
                style={{ background: 'rgba(6, 13, 26, 0.6)', border: '1px solid rgba(30, 58, 95, 0.4)' }}>
                <Zap className={`w-4 h-4 ${active ? 'text-sky-400' : 'text-slate-600'}`} />
                <div>
                  <div className="text-white text-xs font-semibold capitalize">{provider}</div>
                  <div className={`text-xs ${active ? 'text-emerald-400' : 'text-slate-500'}`}>
                    {active ? 'Connected' : 'Not configured'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  );
}
