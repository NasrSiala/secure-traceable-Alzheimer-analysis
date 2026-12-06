import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { StatusBadge } from '../components/C-status-badge';
import { HashDisplay } from '../components/C-hash';
import { Banner } from '../components/C-banner';

describe('Frontend Component Suite (Role F)', () => {
  it('renders decision status badge correctly', () => {
    render(<StatusBadge type="decision" value="accepte" />);
    expect(screen.getByText('Accepté pour le prototype')).toBeInTheDocument();
  });

  it('renders revision required badge correctly', () => {
    render(<StatusBadge type="decision" value="revision_requise" />);
    expect(screen.getByText('Révision requise')).toBeInTheDocument();
  });

  it('renders integrity alert when modified', () => {
    render(<StatusBadge type="integrity" value="modifie" />);
    expect(screen.getByText(/Modifié/)).toBeInTheDocument();
  });

  it('truncates SHA-256 hash according to 8...4 rule', () => {
    const fullHash = '4a9b5c28e932ff18721ad6829104b2a951d8b94172f8832a8761c56b0921ec56';
    render(<HashDisplay value={fullHash} type="hash" truncate={true} />);
    expect(screen.getByText('4a9b5c28…ec56')).toBeInTheDocument();
  });

  it('renders alert banner with informative message', () => {
    render(<Banner variant="info">Prototype pédagogique</Banner>);
    expect(screen.getByText('Prototype pédagogique')).toBeInTheDocument();
  });
});
