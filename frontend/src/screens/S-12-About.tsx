import React from 'react';
import { HeartPulse, Link as LinkIcon, Cpu, ShieldCheck, Database, Award, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const AboutScreen: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/cases')}
          className="p-1.5 rounded-md hover:bg-slate-200 text-text-muted hover:text-text transition-colors"
          title="Retour"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-text">À propos de SAAMSTIAHF</h1>
          <p className="text-sm text-text-muted mt-0.5">
            Système Agentique d'Analyse Médicale Sécurisée & Traçable par IA et Hyperledger Fabric.
          </p>
        </div>
      </div>

      {/* Hero card */}
      <div className="bg-surface p-6 rounded-xl border border-border shadow-1 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <HeartPulse className="w-6 h-6 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-text">Projet GI3 — Blockchain & IA Médicale (2026)</h2>
            <p className="text-xs text-text-muted">Équipe de 4 membres · Soutenance Novembre 2026</p>
          </div>
        </div>

        <p className="text-sm text-text-muted leading-relaxed">
          Ce mini-projet propose une solution innovante combinant <strong>Intelligence Artificielle</strong> et{' '}
          <strong>Blockchain de consortium (Hyperledger Fabric)</strong> : l'IA effectue l'analyse de données médicales
          (signaux ECG 12 dérivations PTB-XL et rapports cliniques), tandis que Fabric constitue un registre permanent,
          immuable et traçable de chaque étape du pipeline de traitement.
        </p>

        <div className="p-3 bg-amber-50 rounded-md border border-amber-200 text-amber-800 text-xs">
          <strong>Avertissement éthique & médical :</strong> Il s'agit d'un prototype pédagogique académique.
          Il n'a pas vocation à remplacer un médecin ni à fournir un diagnostic médical autonome dans un cadre clinique.
        </div>
      </div>

      {/* 3 Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface p-5 rounded-lg border border-border shadow-1 space-y-2">
          <div className="w-8 h-8 rounded bg-primary/10 text-primary flex items-center justify-center mb-2">
            <Cpu className="w-4 h-4" />
          </div>
          <h3 className="font-semibold text-sm text-text">1. L'IA Analyse</h3>
          <p className="text-xs text-text-muted">
            7 agents autonomes LangGraph orchestrent l'ingestion, le filtrage FIR 40 Hz bit-exact, l'extraction de
            caractéristiques, la prédiction par CNN-1D, la validation multi-règles et l'explication clinique.
          </p>
        </div>

        <div className="bg-surface p-5 rounded-lg border border-border shadow-1 space-y-2">
          <div className="w-8 h-8 rounded bg-accent-bg text-accent flex items-center justify-center mb-2">
            <LinkIcon className="w-4 h-4" />
          </div>
          <h3 className="font-semibold text-sm text-text">2. La Blockchain Prouve</h3>
          <p className="text-xs text-text-muted">
            Hyperledger Fabric 2.5 (2 organisations : Plateforme Org1 et Audit Org2) enregistre l'empreinte SHA-256 et la
            provenance parent-enfant de chaque artefact. Aucune donnée personnelle ni médicale brute n'est stockée on-chain.
          </p>
        </div>

        <div className="bg-surface p-5 rounded-lg border border-border shadow-1 space-y-2">
          <div className="w-8 h-8 rounded bg-emerald-50 text-emerald-700 flex items-center justify-center mb-2">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <h3 className="font-semibold text-sm text-text">3. Le Matériel Confirme</h3>
          <p className="text-xs text-text-muted">
            Volet matériel VHDL sur FPGA Zybo Z7-10 (cœur SHA-256 et filtre FIR 111 coefficients Q1.15) pour la co-vérification
            bit à bit hors ligne indépendante du logiciel.
          </p>
        </div>
      </div>

      {/* Dataset & Attribution */}
      <div className="bg-surface p-5 rounded-lg border border-border shadow-1 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-text">
          <Database className="w-4 h-4 text-primary" />
          <span>Jeu de données médicales PTB-XL</span>
        </div>
        <p className="text-xs text-text-muted leading-relaxed">
          Le projet utilise le jeu de données public <strong>PTB-XL v1.0.3</strong> comprenant 21 837 enregistrements ECG 12 dérivations
          de 10 secondes (5 superclasses : NORM, MI, STTC, CD, HYP), sous licence libre Creative Commons Attribution 4.0 International (CC BY 4.0).
        </p>
      </div>

      {/* Team & Roles */}
      <div className="bg-surface p-5 rounded-lg border border-border shadow-1 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-text">
          <Award className="w-4 h-4 text-primary" />
          <span>Organisation de l'Équipe</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 bg-background rounded border border-border">
            <div className="font-bold text-text">L — Ledger & Hardware</div>
            <div className="text-text-muted mt-0.5">Nasr Siala (Réseau Fabric, Chaincode, Cœurs VHDL)</div>
          </div>
          <div className="p-3 bg-background rounded border border-border">
            <div className="font-bold text-text">I — IA, Données & Traitement du Signal</div>
            <div className="text-text-muted mt-0.5">Modèle CNN 1D, Prétraitement DSP FIR, Agents IA</div>
          </div>
          <div className="p-3 bg-background rounded border border-border">
            <div className="font-bold text-text">B — Backend & Sécurité</div>
            <div className="text-text-muted mt-0.5">API FastAPI, PostgreSQL, Authentification JWT, Stockage chiffré</div>
          </div>
          <div className="p-3 bg-background rounded border border-border ring-1 ring-primary/30">
            <div className="font-bold text-primary">F — Frontend & Design System (Votre Rôle)</div>
            <div className="text-text-muted mt-0.5">Interface React, Design Tokens, Tracé ECG, Audit d'intégrité</div>
          </div>
        </div>
      </div>
    </div>
  );
};
