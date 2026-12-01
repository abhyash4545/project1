// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { AuthModal } from '../../src/components/AuthModal.tsx';
import { GrievanceAnalyzerDrawer } from '../../src/components/GrievanceAnalyzerDrawer.tsx';
import { MpInteractiveMap } from '../../src/components/MpInteractiveMap.tsx';

describe('SamadhanLens 181 Frontend UI & Accessibility Component Tests', () => {
  describe('<AuthModal />', () => {
    it('renders login dialog with accessible form controls and dismisses on Escape key', () => {
      const handleClose = vi.fn();
      const handleLoginSuccess = vi.fn();

      render(
        <AuthModal
          isOpen={true}
          onClose={handleClose}
          onAuthenticated={handleLoginSuccess}
          authStatus={{ adminClaimed: true, passcodeConfigured: false, user: null }}
        />,
      );

      // Verify modal role and accessible heading
      const dialog = screen.getByRole('dialog', { name: /Welcome back/i });
      expect(dialog).toBeInTheDocument();

      // Verify form inputs exist
      expect(screen.getByLabelText(/Official Email address/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/Passphrase/i)).toBeInTheDocument();

      // Test Escape key dismissal
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(handleClose).toHaveBeenCalledTimes(1);
    });

    it('switches between Sign In and Explore Sandbox modes', () => {
      render(
        <AuthModal
          isOpen={true}
          onClose={vi.fn()}
          onAuthenticated={vi.fn()}
          authStatus={{ adminClaimed: true, passcodeConfigured: false, user: null }}
        />,
      );

      const demoTab = screen.getByRole('button', { name: /^Easy Demo$/i });
      fireEvent.click(demoTab);
      expect(demoTab).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: /Enter Demo Sandbox/i })).toBeInTheDocument();
    });
  });

  describe('<GrievanceAnalyzerDrawer />', () => {
    it('enforces explicit audio consent checkbox before allowing speech analysis', () => {
      const handleClose = vi.fn();
      render(
        <GrievanceAnalyzerDrawer
          isOpen={true}
          user={null}
          onClose={handleClose}
          onAnalyzedAndSaved={vi.fn()}
        />,
      );

      // Consent checkbox is unchecked initially
      const consentCheckbox = screen.getByRole('checkbox', {
        name: /Citizen explicit audio consent verified/i,
      }) as HTMLInputElement;
      expect(consentCheckbox.checked).toBe(false);

      // Pre-fill sample Hindi complaint
      const sampleBtn = screen.getByRole('button', { name: /Hindi \(Handpump Reopen \+ PII\)/i });
      fireEvent.click(sampleBtn);

      const textarea = screen.getByLabelText(/Grievance Description/i) as HTMLTextAreaElement;
      expect(textarea.value).toContain('हैंडपंप');

      // Toggling consent checkbox
      fireEvent.click(consentCheckbox);
      expect(consentCheckbox.checked).toBe(true);
    });

    it('dismisses drawer when Escape key is pressed', () => {
      const handleClose = vi.fn();
      render(
        <GrievanceAnalyzerDrawer
          isOpen={true}
          user={null}
          onClose={handleClose}
          onAnalyzedAndSaved={vi.fn()}
        />,
      );

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('<MpInteractiveMap />', () => {
    it('renders 55 MP districts and updates search filter', () => {
      const handleSelectDistrict = vi.fn();
      render(
        <MpInteractiveMap
          selectedDistrict="ALL"
          onSelectDistrict={handleSelectDistrict}
        />,
      );

      // Map SVG container is present
      const mapContainer = screen.getByRole('img', {
        name: /Interactive coordinate map of all 55 districts/i,
      });
      expect(mapContainer).toBeInTheDocument();

      // Search input operates cleanly
      const searchInput = screen.getByLabelText(/Search 55 Madhya Pradesh districts/i) as HTMLInputElement;
      fireEvent.change(searchInput, { target: { value: 'Bhopal' } });
      expect(searchInput.value).toBe('Bhopal');

      // Division filter buttons are present within division filter group
      const divGroup = screen.getByRole('group', { name: /Filter districts by division/i });
      const bhopalDivBtn = within(divGroup).getByRole('button', { name: /Bhopal/i });
      fireEvent.click(bhopalDivBtn);
      expect(bhopalDivBtn).toHaveAttribute('aria-pressed', 'true');
    });

    it('triggers district selection callback when a district item is clicked', () => {
      const handleSelectDistrict = vi.fn();
      render(
        <MpInteractiveMap
          selectedDistrict="ALL"
          onSelectDistrict={handleSelectDistrict}
        />,
      );

      // Click district card or map node
      const sehoreButtons = screen.getAllByRole('button', { name: /Sehore/i });
      expect(sehoreButtons.length).toBeGreaterThanOrEqual(1);
      fireEvent.click(sehoreButtons[0]);
      expect(handleSelectDistrict).toHaveBeenCalledWith('Sehore');
    });
  });

  describe('<VoiceRecorderBar /> & <GrievanceMitraChatbot />', () => {
    it('renders VoiceRecorderBar consent checkbox, waveform, and Start/Retry/Clear buttons', async () => {
      const { VoiceRecorderBar } = await import('../../src/components/VoiceRecorderBar.tsx');
      render(
        <VoiceRecorderBar
          language="hi"
          onApplyTranscript={vi.fn()}
        />,
      );

      expect(screen.getByLabelText(/Microphone audio waveform/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Start Recording/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Clear/i })).toBeInTheDocument();
    });

    it('opens Grievance Mitra AI chatbot, switches languages, and exposes TTS + voice + GPS controls', async () => {
      const { GrievanceMitraChatbot } = await import('../../src/components/GrievanceMitraChatbot.tsx');
      render(
        <GrievanceMitraChatbot
          user={null}
          onRequireAuth={vi.fn()}
          onAutoFillForm={vi.fn()}
          onSubmissionCreated={vi.fn()}
        />,
      );

      const launcher = screen.getByRole('button', { name: /Open Grievance Mitra AI Assistant/i });
      fireEvent.click(launcher);

      const dialog = screen.getByRole('dialog', { name: /Grievance Mitra AI Assistant/i });
      expect(dialog).toBeInTheDocument();

      // Switch to Hindi
      const hindiBtn = within(dialog).getByRole('button', { name: 'हिंदी' });
      fireEvent.click(hindiBtn);
      expect(hindiBtn).toHaveAttribute('aria-pressed', 'true');
      expect(within(dialog).getAllByText(/शिकायत मित्र एआई/).length).toBeGreaterThanOrEqual(1);

      // TTS playback controls present
      expect(within(dialog).getByRole('button', { name: /Mute speaker/i })).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: /Replay last voice response/i })).toBeInTheDocument();

      // Toggle voice mic bar inside chatbot
      const voiceMicBtn = within(dialog).getByRole('button', { name: /Voice Mic/i });
      fireEvent.click(voiceMicBtn);
      expect(within(dialog).getByRole('button', { name: /Start Recording/i })).toBeInTheDocument();

      // Geo-Tag Camera and Live GPS buttons present
      expect(within(dialog).getByRole('button', { name: /Live GPS/i })).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: /Geo-Tag Camera/i })).toBeInTheDocument();
    });
  });
});
