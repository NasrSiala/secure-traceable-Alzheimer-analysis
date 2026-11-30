import React, { useEffect, useRef, useState } from 'react';
import { Activity, ZoomIn, ZoomOut, RefreshCw } from 'lucide-react';

interface ECGViewerProps {
  signal?: number[][]; // 12 leads x N points
  recordName?: string;
}

const LEAD_NAMES = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];

export const ECGViewer: React.FC<ECGViewerProps> = ({ signal, recordName = 'ECG' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedLead, setSelectedLead] = useState<number | 'all'>('all');
  const [zoom, setZoom] = useState<number>(1);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle high DPI displays
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.parentElement?.clientWidth || 800;
    const height = selectedLead === 'all' ? 420 : 260;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    ctx.scale(dpr, dpr);

    // 1. Draw pink ECG paper grid
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Minor grid (1mm ~ 4px)
    const gridSize = 8;
    ctx.strokeStyle = '#FDECEE';
    ctx.lineWidth = 0.5;

    ctx.beginPath();
    for (let x = 0; x < width; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 0; y < height; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Major grid (5mm ~ 40px)
    ctx.strokeStyle = '#F4B6C2';
    ctx.lineWidth = 1;

    ctx.beginPath();
    for (let x = 0; x < width; x += gridSize * 5) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 0; y < height; y += gridSize * 5) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    if (!signal || signal.length < 12) {
      // Empty / loading message
      ctx.fillStyle = '#64748B';
      ctx.font = '14px Inter, sans-serif';
      ctx.fillText('Signal en cours de chargement ou absent...', width / 2 - 120, height / 2);
      return;
    }

    // 2. Plot ECG Signal
    ctx.strokeStyle = '#111827'; // --ecg-trace
    ctx.lineWidth = 1.35;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (selectedLead === 'all') {
      // 3x4 layout (rows: 3, cols: 4) + Lead II rhythm strip at bottom
      const rowHeight = (height - 80) / 3;
      const colWidth = width / 4;

      // Draw grid divisions for 3x4
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      for (let c = 1; c < 4; c++) {
        ctx.beginPath();
        ctx.moveTo(c * colWidth, 0);
        ctx.lineTo(c * colWidth, height - 80);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, height - 80);
      ctx.lineTo(width, height - 80);
      ctx.stroke();

      // Lead layout mapping
      const matrix = [
        [0, 3, 6, 9],  // I, aVR, V1, V4
        [1, 4, 7, 10], // II, aVL, V2, V5
        [2, 5, 8, 11], // III, aVF, V3, V6
      ];

      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const leadIdx = matrix[r][c];
          const leadData = signal[leadIdx] || [];
          const leadName = LEAD_NAMES[leadIdx];

          const startX = c * colWidth;
          const centerY = r * rowHeight + rowHeight / 2;

          // Draw lead label
          ctx.fillStyle = '#1E40AF';
          ctx.font = 'bold 11px JetBrains Mono, monospace';
          ctx.fillText(leadName, startX + 6, r * rowHeight + 14);

          // Plot segment (250 points per 2.5s window)
          ctx.beginPath();
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 1.25;

          const pointsToPlot = Math.min(leadData.length, 250);
          const xStep = colWidth / pointsToPlot;

          for (let i = 0; i < pointsToPlot; i++) {
            const x = startX + i * xStep;
            const y = centerY - leadData[i] * 32 * zoom;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }

      // Rhythm Strip: Lead II continuous at bottom
      const rhythmY = height - 40;
      ctx.fillStyle = '#6D28D9';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.fillText('II (Rythme continu - 10 s)', 6, height - 64);

      const lead2Data = signal[1] || [];
      const rhythmPoints = lead2Data.length;
      const rxStep = width / rhythmPoints;

      ctx.beginPath();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.3;
      for (let i = 0; i < rhythmPoints; i++) {
        const x = i * rxStep;
        const y = rhythmY - lead2Data[i] * 28 * zoom;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else {
      // Single Lead View
      const leadIdx = selectedLead as number;
      const leadData = signal[leadIdx] || [];
      const leadName = LEAD_NAMES[leadIdx];
      const centerY = height / 2;

      ctx.fillStyle = '#1E40AF';
      ctx.font = 'bold 13px JetBrains Mono, monospace';
      ctx.fillText(`Dérivation ${leadName} (10 secondes)`, 12, 22);

      const pointsToPlot = leadData.length;
      const xStep = width / pointsToPlot;

      ctx.beginPath();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.5;

      for (let i = 0; i < pointsToPlot; i++) {
        const x = i * xStep;
        const y = centerY - leadData[i] * 50 * zoom;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, [signal, selectedLead, zoom]);

  return (
    <div className="bg-surface rounded-lg border border-border shadow-1 overflow-hidden">
      {/* Header controls */}
      <div className="p-3 bg-surface border-b border-border flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-primary" />
          <span className="font-semibold text-text">Tracé ECG 12 Dérivations ({recordName})</span>
          <span className="px-2 py-0.5 rounded bg-background font-mono text-text-muted border border-border">
            25 mm/s · 10 mm/mV · 100 Hz
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Lead selector */}
          <select
            value={selectedLead}
            onChange={(e) => setSelectedLead(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            className="px-2 py-1 bg-background border border-border-strong rounded text-xs font-medium focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="all">Vue standard 12 dérivations (3×4 + DII)</option>
            {LEAD_NAMES.map((name, i) => (
              <option key={name} value={i}>
                Dérivation {name} seule
              </option>
            ))}
          </select>

          {/* Zoom controls */}
          <div className="flex items-center gap-1 border border-border rounded p-0.5 bg-background">
            <button
              onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
              className="p-1 hover:text-primary rounded"
              title="Réduire l'amplitude"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-[11px] px-1">{zoom.toFixed(2)}x</span>
            <button
              onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
              className="p-1 hover:text-primary rounded"
              title="Augmenter l'amplitude"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoom(1)}
              className="p-1 hover:text-primary rounded border-l border-border ml-0.5"
              title="Réinitialiser zoom"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* ECG Canvas */}
      <div className="w-full overflow-x-auto bg-white p-1">
        <canvas ref={canvasRef} className="block w-full cursor-crosshair" />
      </div>

      <div className="px-3 py-1.5 bg-background border-t border-border flex justify-between items-center text-[11px] text-text-muted">
        <span>Prétraitement : Décimation bit-exacte ×5 + Filtre FIR passe-bas 40 Hz (111 coefficients)</span>
        <span className="font-mono">Artefact source : processed (anonymisé)</span>
      </div>
    </div>
  );
};
